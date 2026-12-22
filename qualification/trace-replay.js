'use strict';
// Desktop-only qualification model. No transport, SDK, sockets, timers, vehicle
// permissions, or live data. Correlation and state are *fixture assertions*:
// matching a replay token does not prove a real TASU event is authenticated.
const {createPreviewCollector,MAX_AGE}=require('../apps/dadda5/fault-collection');
const {decodeDtcReply}=require('../apps/dadda5/fault-decode');
const LIMITS=Object.freeze({stateAge:1000,gap:250,firstReply:1000,pendingReply:1500,hardReply:4000,maxPending:2,maxEvents:256,maxModules:16,maxDuration:MAX_AGE});
const safetyFields=Object.freeze(['parkSelected','zeroSpeed','awake','ignitionOn','engineOff','foreground','linkAvailable','defaultSession']);
const isSafe=s=>s&&s.mode==='fixture'&&safetyFields.every(k=>s[k]===true);
const fixtureId=v=>typeof v==='string'&&/^fixture-[a-z0-9-]{1,32}$/.test(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function replay(plan,events){
  const reject=(reason,at=null)=>Object.freeze({mode:'preview',ok:false,reason,at,result:null});
  if(!Array.isArray(plan)||!plan.length||plan.length>LIMITS.maxModules||
     !Array.isArray(events)||!events.length||events.length>LIMITS.maxEvents)return reject('invalid-trace');
  const modules=Object.create(null),identities=new Set();
  for(const p of plan){
    if(!p||!fixtureId(p.key)||!fixtureId(p.identity)||own(modules,p.key)||identities.has(p.identity))return reject('invalid-fixture-topology');
    modules[p.key]={identity:p.identity,module:p.module};identities.add(p.identity);
  }
  let t,collector,token,armed=false,started,lastState=null,state=null,inflight=null,lastEnd=null,finished=false,result=null;
  const visited=new Set(),correlations=new Set();
  try{collector=createPreviewCollector(plan,()=>t);}catch(_){return reject('invalid-fixture-topology');}
  for(const event of events){
    const at=event&&event.at;
    if(!Number.isSafeInteger(at)||at<0||!Number.isFinite(new Date(at).getTime())||(t!==undefined&&at<t))return reject('invalid-clock',t??null);
    t=at;
    const abort=reason=>{collector.cancel();return reject(reason,t);};
    if(finished)return abort('event-after-finish');
    if(!armed&&event.kind!=='state'&&event.kind!=='arm')return abort('not-armed');
    if(armed){
      if(t-started>LIMITS.maxDuration)return abort('scan-deadline');
      // Evaluate before accepting a new sample so a gap cannot be hidden by refresh.
      if(lastState===null||t-lastState>LIMITS.stateAge||!isSafe(state))return abort('safety-stale-or-unknown');
      if(inflight&&(t>=inflight.deadline||t>=inflight.hard))return abort('reply-deadline');
    }
    switch(event.kind){
      case 'state':
        state=event.state;lastState=t;
        if(armed&&!isSafe(state))return abort('safety-lost');
        break;
      case 'arm':
        if(armed||event.mode!=='fixture'||lastState===null||t-lastState>LIMITS.stateAge||!isSafe(state))return abort('unsafe-arm');
        armed=true;started=t;token=collector.begin();
        break;
      case 'dispatch': {
        // The trace only records a hypothetical read. No bytes are sent.
        if(event.operation!=='report-dtc-by-status-mask'||event.mode!=='fixture'||event.physical!==true||
           !own(modules,event.key)||event.identity!==modules[event.key].identity||
           !fixtureId(event.correlation)||correlations.has(event.correlation)||visited.has(event.key))return abort('unqualified-dispatch');
        if(inflight)return abort('request-overlap');
        if(lastEnd!==null&&t-lastEnd<LIMITS.gap)return abort('rate-limit');
        visited.add(event.key);correlations.add(event.correlation);
        inflight={key:event.key,identity:event.identity,correlation:event.correlation,pending:0,deadline:t+LIMITS.firstReply,hard:t+LIMITS.hardReply};
        break;
      }
      case 'reply': {
        if(event.mode!=='fixture'||!inflight||event.key!==inflight.key||event.identity!==inflight.identity||
           event.correlation!==inflight.correlation)return abort('unmatched-response');
        const decoded=decodeDtcReply(event.uds);
        if(!decoded.ok&&decoded.reason==='response-pending'){
          if(++inflight.pending>LIMITS.maxPending)return abort('pending-limit');
          inflight.deadline=Math.min(t+LIMITS.pendingReply,inflight.hard);
          break;
        }
        if(!decoded.ok)return abort('invalid-final-response:'+decoded.reason);
        if(!collector.ingest(token,event.key,event.uds))return abort('collector-rejected');
        inflight=null;lastEnd=t;
        break;
      }
      case 'tick':break;
      case 'cancel':return abort('cancelled');
      case 'finish':
        if(inflight||visited.size!==plan.length)return abort('incomplete-coverage');
        result=collector.finish(token);
        if(!result||!result.complete)return abort('incomplete-coverage');
        finished=true;break;
      default:return abort('unknown-event');
    }
  }
  if(!finished){collector.cancel();return reject('unfinished-trace',t);}
  // No batch or live approval is generated; only the existing preview result.
  return Object.freeze({mode:'preview',ok:true,reason:null,at:t,result});
}
module.exports={replay,LIMITS,safetyFields};
