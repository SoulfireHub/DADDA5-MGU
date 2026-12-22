'use strict';
const assert=require('assert');
const {replay,LIMITS,safetyFields}=require('../qualification/trace-replay');
const plan=[{key:'fixture-a',identity:'fixture-id-a',module:'TEST Engine A'},{key:'fixture-b',identity:'fixture-id-b',module:'TEST Engine B'}];
const start=1700000000000;
const safe={mode:'fixture',...Object.fromEntries(safetyFields.map(k=>[k,true]))};
const state=(ms,s=safe)=>({kind:'state',at:start+ms,state:s});
const arm=(ms=0)=>({kind:'arm',at:start+ms,mode:'fixture'});
const dispatch=(ms,i=0,overrides={})=>({kind:'dispatch',at:start+ms,mode:'fixture',operation:'report-dtc-by-status-mask',physical:true,key:plan[i].key,identity:plan[i].identity,correlation:'fixture-req-'+i,...overrides});
const positive=[0x59,2,0x0D,0xA1,0xB2,0xC3,9];
const reply=(ms,i=0,overrides={})=>({kind:'reply',at:start+ms,mode:'fixture',key:plan[i].key,identity:plan[i].identity,correlation:'fixture-req-'+i,uds:positive,...overrides});
const finish=ms=>({kind:'finish',at:start+ms});
const tick=ms=>({kind:'tick',at:start+ms});
const pre=[state(0),arm(),dispatch(0)];
const good=[...pre,reply(100),dispatch(350,1),reply(500,1),finish(500)];
const pass=replay(plan,good);
assert(pass.ok);assert(pass.result.complete);assert.equal(pass.result.faults.length,2);
assert.equal(pass.mode,'preview');assert(!('batch'in pass));assert.equal(pass.result.faults[0].code,pass.result.faults[1].code);
assert.notEqual(pass.result.faults[0].module,pass.result.faults[1].module);
let cases=0;
function fail(seq,reason,p=plan){const r=replay(p,seq);assert.equal(r.ok,false);assert.equal(r.result,null);assert.equal(r.reason,reason);cases++;}
for(const key of safetyFields){
  fail([state(0,{...safe,[key]:false}),arm()],'unsafe-arm');
  fail([...pre,state(100,{...safe,[key]:false}),state(101),reply(200)],'safety-lost');
  const missing={...safe};delete missing[key];fail([state(0,missing),arm()],'unsafe-arm');
}
fail([arm()],'unsafe-arm');
fail([state(0),arm(LIMITS.stateAge+1)],'unsafe-arm');
fail([state(0),arm(),state(LIMITS.stateAge+1)],'safety-stale-or-unknown');
fail([state(0),arm(),dispatch(0),state(900),tick(1000)],'reply-deadline');
fail([...pre,reply(100),dispatch(349,1)],'rate-limit');
fail([...pre,dispatch(250,1)],'request-overlap');
for(const override of [{physical:false},{operation:'clear'},{operation:'session'},{key:'fixture-unknown'},{identity:'fixture-id-b'},{correlation:'missing'},{mode:'vehicle'}])
  fail([state(0),arm(),dispatch(0,0,override)],'unqualified-dispatch');
for(const override of [{key:'fixture-b'},{identity:'fixture-id-b'},{correlation:'fixture-other'},{correlation:undefined},{mode:'vehicle'}])
  fail([...pre,reply(100,0,override)],'unmatched-response');
fail([...pre,reply(100),reply(101)],'unmatched-response');
fail([...pre,reply(100),dispatch(350,1,{correlation:'fixture-req-0'})],'unqualified-dispatch');
fail([...pre,reply(100),dispatch(350)],'unqualified-dispatch');
fail([...pre,reply(100),dispatch(350,1),reply(400,0)],'unmatched-response');
fail([...pre,reply(100,0,{uds:[0x7F,0x19,0x21]})],'invalid-final-response:negative-response');
fail([...pre,reply(100,0,{uds:[0x59,2,0x0D,1]})],'invalid-final-response:truncated-record');
const pending=[0x7F,0x19,0x78];
assert(replay(plan,[...pre,reply(800,0,{uds:pending}),state(900),reply(1200),dispatch(1450,1),reply(1600,1),finish(1600)]).ok);
fail([...pre,reply(100,0,{uds:pending}),reply(200,0,{uds:pending}),reply(300,0,{uds:pending})],'pending-limit');
fail([...pre,reply(900,0,{uds:pending}),state(1000),state(1900),tick(2400)],'reply-deadline');
// A valid response before finish still cannot survive later loss of eligibility.
fail([...good.slice(0,-1),state(501,{...safe,foreground:false}),finish(505)],'safety-lost');
fail([...pre,{kind:'cancel',at:start+10},reply(20)],'cancelled');
fail([...pre,finish(1)],'incomplete-coverage');
fail([...pre,reply(100),finish(101)],'incomplete-coverage');
fail([...pre,reply(100)],'unfinished-trace');
fail([...pre,tick(-1)],'invalid-clock');
fail([...good,tick(501)],'event-after-finish');
fail(good,'invalid-fixture-topology',[plan[0],{...plan[1],identity:plan[0].identity}]);
fail(good,'invalid-fixture-topology',[{...plan[0],module:'DME'}]);
fail([],'invalid-trace');
console.log('Offline replay: success path, pending response, '+cases+' fail-closed scenarios passed; no transport or actual vehicle data');
