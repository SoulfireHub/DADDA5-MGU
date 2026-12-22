'use strict';
// Prepare an odometer-only batch for explicit owner review; no transport.
const crypto=require('crypto');
const MAX_AGE=30000;
function mileage(vehicle,now){
  const s=vehicle.snapshot('odo');
  if(!s||!Number.isInteger(s.value)||s.value<0||s.value>=16777215||
     !Number.isSafeInteger(s.observedAt)||!Number.isFinite(now)||
     now-s.observedAt<0||now-s.observedAt>MAX_AGE||
     !Number.isFinite(new Date(s.observedAt).getTime()))return null;
  return s;
}
function prepareOdometerBatch(vehicle,now){
  now=now===undefined?Date.now():now;
  if(!vehicle.parking().parked)return null;
  const s=mileage(vehicle,now);
  if(!s)return null;
  return Object.freeze({
    schemaVersion:1,source:'DADDA 5 Garage',mode:'vehicle',
    batchId:'d5-'+crypto.randomBytes(16).toString('hex'),
    observedAt:new Date(s.observedAt).toISOString(),
    odometer:Object.freeze({unit:'km',value:s.value})
  });
}
// A review requires a separate reveal click. Keep the same ID while it is shown;
// cancel on any observed unsafe event, changed mileage, expiry, or missing data.
function createSession(vehicle,clock){
  clock=clock||Date.now;
  let pending=null,shown=false,epoch=null;
  function clear(){pending=null;shown=false;epoch=null;}
  function state(){
    const p=vehicle.parking();
    if(!p.parked){clear();return {status:'blocked',reason:'Current zero speed and selector P required'};}
    const s=mileage(vehicle,clock());
    if(!s){clear();return {status:'blocked',reason:'Current odometer unavailable'};}
    if(pending){
      const age=clock()-Date.parse(pending.observedAt);
      if(p.epoch!==epoch||age<0||age>MAX_AGE||s.value!==pending.odometer.value)clear();
    }
    return pending?{status:shown?'qr':'review',batch:pending}:{status:'ready',value:s.value};
  }
  function review(){
    const a=state();
    if(a.status==='ready'){
      const p=vehicle.parking(),b=prepareOdometerBatch(vehicle,clock());
      if(p.parked&&b){pending=b;epoch=p.epoch;shown=false;}
    }
    return state();
  }
  function reveal(){
    if(state().status==='review')shown=true;
    return state();
  }
  return {state,review,reveal,clear};
}
module.exports={prepareOdometerBatch,createSession};
