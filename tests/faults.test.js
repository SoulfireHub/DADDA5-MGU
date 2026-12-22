'use strict';
const assert=require('assert');
const {decodeDtcReply,MAX_RECORDS,REPORT_MASK}=require('../apps/dadda5/fault-decode');
const {createPreviewCollector,MAX_AGE,MAX_QR_BYTES,MAX_REVIEW_ROWS}=require('../apps/dadda5/fault-collection');
const {wireFaultScreen,drawFixture}=require('../apps/dadda5/fault-screen');
const active=[0x59,2,0x0D,0xA1,0xB2,0xC3,0x09],
  stored=[0x59,2,0x0D,0xA1,0xB2,0xC3,0x08],
  pending=[0x59,2,0x0D,0xD4,0xE5,0xF6,0x04],
  noActiveBit=[0x59,2,0x08,0xA1,0xB2,0xC3,0x08],
  empty=[0x59,2,0x0D];
assert.equal(REPORT_MASK,0x0D);
let a=decodeDtcReply(Buffer.from(active));
assert(a.ok);assert.equal(a.records[0].code,'A1B2C3');assert.equal(a.records[0].status,'Active');
assert.equal(decodeDtcReply(stored).records[0].status,'Stored');
assert.equal(decodeDtcReply(pending).records[0].status,null);
assert.equal(decodeDtcReply(noActiveBit).records[0].status,null);
assert(decodeDtcReply(empty).ok);assert.equal(decodeDtcReply(empty).records.length,0);
for(const bad of [null,{},[0x59,2],[0x59,2,0x0D,1],[0x59,3,0x0D],
  [0x59,2,0],[0x59,2,0x0D,1,2,3,0],[0x59,2,8,1,2,3,9],
  [0x59,2,0x0D,0,0,0,1],[0x59,2,0x0D,255,255,255,1],
  [0x59,2,0x0D,1,2,256,1],[0x59,2,0x0D,1,2,3,1,1,2,3,1],
  [0x59,2,0x0D, ...Array(4*(MAX_RECORDS+1)).fill(1)]]){
  const got=decodeDtcReply(bad);assert(!got.ok);assert.equal(got.records.length,0);
}
assert.equal(decodeDtcReply([0x7F,0x19,0x78]).reason,'response-pending');
assert.equal(decodeDtcReply([0x7F,0x19,0x31]).nrc,0x31);
assert.equal(decodeDtcReply([0x7F,0x22,0x31]).reason,'unexpected-response');
let now=1700000000000;
const clock=()=>now,plan=[{key:'fixture-a',module:'TEST Engine A'},{key:'fixture-b',module:'TEST Engine B'}];
assert.throws(()=>createPreviewCollector([{key:'real-engine',module:'DME'}],clock));
assert.throws(()=>createPreviewCollector([plan[0],plan[0]],clock));
assert.throws(()=>createPreviewCollector([plan[0],{key:'fixture-x',module:plan[0].module}],clock));
let c=createPreviewCollector(plan,clock),token=c.begin();
assert(!c.ingest(token,'unplanned',active));assert(c.ingest(token,'fixture-a',active));
let result=c.finish(token);assert(!result.complete);assert.equal(result.answered,1);assert.equal(result.modules[1].state,'missing');
assert(!c.preparePreview(result));assert(!c.ingest(token,'fixture-b',stored)); // cannot accept late reply
token=c.begin();assert(c.ingest(token,'fixture-a',active));assert(!c.ingest(token,'fixture-a',stored));
assert(c.ingest(token,'fixture-b',stored));result=c.finish(token);assert(!result.complete);assert.equal(result.modules[0].reason,'duplicate-module-reply');assert(!c.preparePreview(result));
token=c.begin();assert(c.ingest(token,'fixture-a',active));c.cancel();assert(!c.ingest(token,'fixture-b',stored));assert(!c.finish(token));
token=c.begin();assert(c.ingest(token,'fixture-a',active));now+=100;
assert(c.ingest(token,'fixture-b',[...stored,...pending.slice(3)]));
result=c.finish(token);assert(result.complete);assert.equal(result.faults.length,3);
const batch=c.preparePreview(result);assert(batch);assert.equal(batch.mode,'preview');assert.equal(batch.faults.length,2);
assert.equal(batch.faults[0].module,'TEST Engine A');assert.equal(batch.faults[1].module,'TEST Engine B');assert.equal(batch.faults[0].code,batch.faults[1].code); // same code distinct module
assert.equal(batch.faults[0].status,'Active');assert.equal(batch.faults[1].status,'Stored');assert(!batch.odometer);
assert(!batch.faults.some(f=>f.status==='Cleared'));assert(Object.isFrozen(batch.faults[0]));assert.equal(c.preparePreview(result).batchId,batch.batchId);
assert.equal(batch.observedAt,new Date(now-100).toISOString());
assert(!c.preparePreview({...result})); // reject forged snapshot
now+=MAX_AGE;assert(!c.preparePreview(result)); // no stale export
token=c.begin();assert(!c.preparePreview(result));assert(c.ingest(token,'fixture-a',empty));assert(c.ingest(token,'fixture-b',empty));
result=c.finish(token);assert(result.complete);assert.equal(result.faults.length,0);assert(!c.preparePreview(result)); // empty != cleared
token=c.begin();assert(c.ingest(token,'fixture-a',pending));assert(c.ingest(token,'fixture-b',noActiveBit));result=c.finish(token);assert(!c.preparePreview(result));
token=c.begin();c.ingest(token,'fixture-a',active);now+=100;now-=200;assert(!c.ingest(token,'fixture-b',stored));assert(!c.finish(token));
token=c.begin();c.ingest(token,'fixture-a',active);now+=MAX_AGE+1;assert(!c.ingest(token,'fixture-b',stored));assert(!c.finish(token));
token=c.begin();let many=[0x59,2,0x0D];for(let i=1;i<=30;i++)many.push(0xAA,0xBB,i,1);
assert(c.ingest(token,'fixture-a',many));assert(c.ingest(token,'fixture-b',many));result=c.finish(token);assert(result.complete);assert(!c.preparePreview(result)); // oversized QR refuses rather than truncates
assert(MAX_QR_BYTES<=504);assert.equal(MAX_REVIEW_ROWS,5);
// Even with all five review rows visible, a large JSON payload is refused.
const longCollector=createPreviewCollector([{key:'fixture-long',module:'TEST '+'A'.repeat(34)}],clock);
const longToken=longCollector.begin();
let five=[0x59,2,0x0D];for(let i=1;i<=5;i++)five.push(0xAA,0xCC,i,1);
assert(longCollector.ingest(longToken,'fixture-long',five));
const longResult=longCollector.finish(longToken);
assert.equal(longResult.faults.length,MAX_REVIEW_ROWS);
assert(!longCollector.preparePreview(longResult));
// Production screen cannot send a message and never displays fixture faults.
let labels=[],draw,buttons={},opened;
const cv={clear(){return this;},text(x){labels.push(x);},fillRect(){}},theme={};
wireFaultScreen({theme:()=>theme,canvas:()=>cv,loop:(id,_,fn)=>{assert.equal(id,'FAULTS');draw=fn;},ui:{image:(id)=>assert.equal(id,'FAULTS_GFX'),onClick:(id,fn)=>buttons[id]=fn,open:id=>opened=id}});
buttons.BTN_FAULTS();assert.equal(opened,'FAULTS');draw();assert(labels.includes('LIVE SCAN NOT ENABLED'));assert(!labels.some(x=>x==='A1B2C3'));assert.deepEqual(Object.keys(buttons).sort(),['BTN_FAULTS','BTN_FAULTS_BACK']);
labels=[];drawFixture(cv,theme,{mode:'vehicle'},null,()=>{throw Error('should not encode');});assert(labels.includes('LIVE SCAN NOT ENABLED'));
console.log('Strict UDS decoder, status availability, fixture identity/coverage, cancellation, preview-only handoff and no-live-transport UI tests passed');
