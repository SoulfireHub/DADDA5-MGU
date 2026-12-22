'use strict';
// Audit the exact bundled source without initializing a TASU proxy. All response
// events / send verdicts below are synthetic; no BMW SDK or vehicle is used.
const assert=require('assert'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const kit=path.resolve(process.argv[2]||'candidate/kit/runtime');
const expected={
  'diag.js':'a34f33c5a35d308e2e3c6abd0ae66fb5a9643177',
  'readonly-diag.js':'1e84cc2ab045d3a810a323fb8a4882b977b03376',
  'ecus.js':'2c8a55c93f8b9d8bf8d84555e63e68467d75f901'
};
const blob=b=>crypto.createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
for(const [name,sha] of Object.entries(expected))assert.equal(blob(fs.readFileSync(path.join(kit,name))),sha,'pinned runtime changed: '+name);
const {check,ReadOnlyDiag}=require(path.join(kit,'readonly-diag'));
const {Diag}=require(path.join(kit,'diag'));
const log={info(){},warn(){},error(){}};
const sampleTarget=0x01; // arbitrary synthetic address; never a real validated ECU
assert.throws(()=>check(sampleTarget,0x19,[0x02,0x0D],false),/not allowed/);
assert.throws(()=>check(0xDF,0x19,[0x02,0x0D],true),/not allowed/);
assert.throws(()=>check(sampleTarget,0x14,[0xFF,0xFF,0xFF],false),/not allowed/);
assert.throws(()=>check(sampleTarget,0x10,[0x01],false),/not allowed/);
assert.doesNotThrow(()=>check(sampleTarget,0x22,[0xF1,0x50],false));
const noSignals=new Proxy({}, {get(){throw Error('Unexpected access to a live signal');}});
(async()=>{
  // A response notification only exposes ECU + UDS, not a request identifier.
  const a=new Diag(noSignals,log),b=new Diag(noSignals,log);
  // Test double replaces transport completely; init() is never called.
  let syntheticCalls=0;
  for(const d of [a,b])d.send=async()=>{syntheticCalls++;return 'NO_ERROR';};
  const data=[0x62,0xF1,0x50,0x01,0x02,0x03];
  const envelope=[0,0,0,0,0,0,sampleTarget,0,0,...data];
  let emitted;
  a.once('frame',f=>{emitted=f;});
  const accepts=u=>u[0]===0x62&&u[1]===0xF1&&u[2]===0x50;
  const p1=a.physical(sampleTarget,0x22,[0xF1,0x50],200,accepts);
  const p2=b.physical(sampleTarget,0x22,[0xF1,0x50],200,accepts);
  a._onResponse({errorCode:'NO_ERROR',udsResponse:envelope});
  b._onResponse({errorCode:'NO_ERROR',udsResponse:envelope});
  assert.equal(syntheticCalls,2);
  assert.deepEqual(Object.keys(emitted).sort(),['ecu','uds']);
  assert.deepEqual(await Promise.all([p1,p2]),[data,data]);
  // A single shared notification satisfies both indistinguishable test listeners.
  // Queue cancellation also does not cancel work already in flight.
  const guarded=new ReadOnlyDiag(noSignals,log);
  let entered,release;
  const started=new Promise(r=>{entered=r;});
  const running=guarded.queue(()=>{entered();return new Promise(r=>{release=r;});});
  await started;
  let queuedRan=false;
  const queued=guarded.queue(()=>{queuedRan=true;});
  guarded.cancel();release('already-started');
  assert.equal(await running,'already-started');
  assert.equal(await queued,undefined);assert(!queuedRan);
  console.log('Pinned runtime audit passed: fault-memory service refused, shared notification lacks request correlation, cancellation only drops queued work.');
})().catch(e=>{console.error(e);process.exitCode=1;});
