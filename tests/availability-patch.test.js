'use strict';
// Execute the actual candidate signals.js with a fake native module. The
// only proxy is the mock below; the SDK and real signal providers are absent.
const assert=require('assert'),fs=require('fs'),path=require('path'),vm=require('vm');
const file=path.resolve(process.argv[2]||'candidate/kit/runtime/signals.js');
const ticks=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r));};
async function run(){
  let availability,notify,reads=[],received=[],seen=[],shutdown=false;
  const proxy={
    init:async()=>{},subscribeToAvailability:fn=>{availability=fn;},
    subscribe:async spec=>{notify=spec.onReceive;},isAvailable:()=>true,
    getValue:()=>new Promise(resolve=>reads.push(resolve)),shutdown:()=>{shutdown=true;}
  };
  const module={exports:{}};
  const context={module,exports:module.exports,__dirname:path.dirname(file),
    require:name=>name==='someip'?{buildProxy:async()=>proxy}:name==='fs'?{readFileSync:()=>JSON.stringify({fields:{sample:{getter:true}}})}:name==='path'?path:(()=>{throw Error('unexpected require '+name);})(),
    setImmediate,setInterval,clearInterval,Promise,Map};
  vm.runInNewContext(fs.readFileSync(file,'utf8'),context);
  const w=await module.exports.watch('fixture','1',{sample:v=>received.push(v)},{warn(){}},{onAvailability:a=>seen.push(a)});
  await ticks();assert.equal(w.available,true);assert.equal(seen.length,0,'getter alone must not imply observed availability');
  assert.equal(reads.length,1);const old=reads.shift();
  availability(true);await ticks();assert.deepEqual(seen,[true]);assert.equal(reads.length,1);
  const beforeDisconnect=reads.shift();
  availability(false);notify('while disconnected');availability(true);await ticks();
  assert.deepEqual(seen,[true,false,true]);assert.equal(reads.length,1);
  old('old init');beforeDisconnect('old connection');reads.shift()('new connection');await ticks();
  assert.deepEqual(received,['new connection']);
  notify('new notifier');assert.deepEqual(received,['new connection','new notifier']);
  availability('UNKNOWN');assert.equal(w.available,false);assert.equal(seen[seen.length-1],false);
  availability(true);await ticks();const afterShutdown=reads.shift();await w.shutdown();
  afterShutdown('late shutdown');notify('late notifier');availability(true);await ticks();
  assert(shutdown);assert.equal(w.available,false);assert.deepEqual(received,['new connection','new notifier']);
  assert.equal(seen[seen.length-1],false);
  console.log('Actual patched watch: initial getter not proof, brief reconnect, late getter/drop, unavailable notifier and shutdown verified.');
}
run().catch(e=>{console.error(e);process.exitCode=1;});
