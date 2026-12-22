'use strict';
// Bounded offline collection of already-captured responses. The current
// version cannot connect to any ECU. Results and handoffs are preview-only.
const crypto=require('crypto');
const {decodeDtcReply}=require('./fault-decode');
const MAX_MODULES=16,MAX_AGE=30000,MAX_QR_BYTES=504,MAX_REVIEW_ROWS=5;
const OWN=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function createPreviewCollector(plan,clock){
  clock=clock||Date.now;
  if(!Array.isArray(plan)||!plan.length||plan.length>MAX_MODULES)throw Error('Invalid preview module plan');
  const expected=Object.create(null),labels=new Set();
  for(const item of plan){
    if(!item||typeof item.key!=='string'||!/^fixture-[a-z0-9-]{1,32}$/.test(item.key)||
       typeof item.module!=='string'||!/^TEST [A-Za-z0-9 -]{1,34}$/.test(item.module)||
       OWN(expected,item.key)||labels.has(item.module))throw Error('Invalid or duplicate fixture identity');
    expected[item.key]=item.module;labels.add(item.module);
  }
  const keys=Object.keys(expected);
  let generation=0,scan=null;
  function begin(){
    const at=clock();
    if(!Number.isSafeInteger(at)||!Number.isFinite(new Date(at).getTime()))throw Error('Invalid clock');
    scan={generation:++generation,startedAt:at,lastAt:at,replies:Object.create(null),finished:false};
    return scan.generation;
  }
  function cancel(){scan=null;generation++;}
  function current(token){
    if(!scan||scan.generation!==token||scan.finished)return false;
    const at=clock(),age=at-scan.startedAt;
    if(!Number.isSafeInteger(at)||at<scan.lastAt||age<0||age>MAX_AGE){cancel();return false;}
    scan.lastAt=at;return true;
  }
  function ingest(token,key,reply){
    if(!current(token)||typeof key!=='string'||!OWN(expected,key))return false;
    // Duplicated deliveries are not accepted as independent source evidence.
    // Refuse the entire module if a duplicate reply is received.
    if(OWN(scan.replies,key)){scan.replies[key]={at:scan.lastAt,decoded:{ok:false,reason:'duplicate-module-reply',records:[]}};return false;}
    const decoded=decodeDtcReply(reply);
    scan.replies[key]={at:scan.lastAt,decoded};
    return decoded.ok;
  }
  function finish(token){
    if(!current(token))return null;
    scan.finished=true;
    const modules=[],faults=[];
    let earliest=null;
    for(const key of keys){
      const r=scan.replies[key],module=expected[key];
      if(!r||!r.decoded.ok){
        modules.push(Object.freeze({module,state:r?'invalid':'missing',reason:r?r.decoded.reason:'no-reply',count:null}));
        continue;
      }
      modules.push(Object.freeze({module,state:'answered',reason:null,count:r.decoded.records.length}));
      earliest=earliest===null?r.at:Math.min(earliest,r.at);
      for(const row of r.decoded.records)faults.push(Object.freeze({module,code:row.code,status:row.status,classification:row.classification,statusByte:row.statusByte,availability:row.availability,observedAt:r.at}));
    }
    const answered=modules.filter(m=>m.state==='answered').length;
    const completedAt=scan.lastAt;
    // Object is immutable and its identity must survive in the collector
    // before it can generate a preview handoff; arbitrary JSON isn't trusted.
    const result=Object.freeze({mode:'preview',generation:token,completedAt,observedAt:earliest,complete:answered===keys.length,answered,expected:keys.length,modules:Object.freeze(modules),faults:Object.freeze(faults)});
    scan.result=result;
    return result;
  }
  // Never export partial results, pending/unclassified rows or an empty list
  // as a clearance inference. Never exceed the minimum module size in the QR.
  function preparePreview(result){
    if(!scan||scan.result!==result||!result.complete||result.observedAt===null||result.faults.length>MAX_REVIEW_ROWS)return null;
    const at=clock(),age=at-result.observedAt;
    if(!Number.isSafeInteger(at)||at<result.completedAt||age<0||age>MAX_AGE){cancel();return null;}
    const faults=result.faults.filter(f=>f.status==='Active'||f.status==='Stored').map(f=>Object.freeze({code:f.code,module:f.module,status:f.status}));
    if(!faults.length)return null;
    if(scan.batch)return scan.batch;
    const batch=Object.freeze({schemaVersion:1,source:'DADDA 5 Garage',mode:'preview',batchId:'test-d5-'+crypto.randomBytes(16).toString('hex'),observedAt:new Date(result.observedAt).toISOString(),faults:Object.freeze(faults)});
    if(Buffer.byteLength(JSON.stringify(batch),'utf8')>MAX_QR_BYTES)return null;
    scan.batch=batch;
    return batch;
  }
  return {begin,ingest,finish,cancel,preparePreview};
}
module.exports={createPreviewCollector,MAX_MODULES,MAX_AGE,MAX_QR_BYTES,MAX_REVIEW_ROWS};
