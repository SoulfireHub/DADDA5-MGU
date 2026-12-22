'use strict';
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const {live}=require('../apps/dadda5/telemetry');
const {prepareOdometerBatch}=require('../apps/dadda5/garage-batch');
const src=fs.readFileSync(path.join(__dirname,'../apps/dadda5/main.js'),'utf8');
const CDS='de.bmw.infotainment.vehicle.CDS',V2='de.bmw.infotainment.vehicle.Vehicle2',V='de.bmw.infotainment.vehicle.Vehicle',TP='de.bmw.infotainment.vehicle.TPMS',K='de.bmw.infotainment.KombiIF';
const VI='de.bmw.infrastructure.VehicleInformation';
const ENV='de.bmw.infrastructure.EnvironmentalInformation';
function fixture(){
  let now=1700000000000;const watches={},subs={};
  const ctx={signals:{watch:async(i,inst,h,log,opts)=>{assert.equal(inst,'1');watches[i]=h;const sub=subs[i]={available:true,opts};opts.onAvailability(true);return sub;}}};
  const vehicle=live(ctx,()=>now);
  return {vehicle,watches,subs,emit:(i,f,v)=>watches[i][f](v),advance:ms=>now+=ms,now:()=>now};
}
async function labels(vehicle,settings={}){
  let app,draw,out=[];
  const canvas=new Proxy({}, {get:(_,k)=>k==='text'?(s)=>{out.push(s);return canvas;}:()=>canvas});
  vm.runInNewContext(src,{require:p=>p.endsWith('/mgu')?{run:a=>app=a}:p.endsWith('/telemetry')?{live:()=>vehicle}:p.endsWith('/garage-screen')?{wireGarage(){}}:p.endsWith('/fault-screen')?{wireFaultScreen(){}}:p.endsWith('/qr')?{encode(){}}:{frame(){}},Date,Number,Math,Object,String});
  await app.start({theme:()=>({}),canvas:()=>canvas,loop:(_,__,fn)=>draw=fn,settings:{get:k=>settings[k]!==false},ui:{image(){}}});
  draw();return out;
}
(async()=>{
  const f=fixture();await f.vehicle.ready;
  const send=(...args)=>f.emit(...args);
  assert((await labels(f.vehicle)).includes('Waiting for current vehicle data'));
  assert.equal(prepareOdometerBatch(f.vehicle,f.now()),null);
  send(CDS,'statusEngineTemperature',{temperatureEngineOilDrive:128,temperatureEngineDrive:143});
  send(CDS,'statusEngineSpeed2',{actualValueRPMEngineCrankshaft:2800});
  send(V2,'statusCarSpeed2',{speedVehicleCentreOfGravity:0});
  let a=await labels(f.vehicle);
  assert(a.includes('176 F'));assert(a.includes('203 F'));assert(a.includes('0 mph'));
  assert(!(await labels(f.vehicle,{showOil:false})).includes('Engine oil'));
  send(CDS,'statusEngineTemperature',{temperatureEngineOilDrive:255,temperatureEngineDrive:143});
  assert(!(await labels(f.vehicle)).includes('Engine oil'));
  send(TP,'statusTyrePressure',{actualValuePressureTyreFLH:360});
  assert.equal(f.vehicle.get('pFLH'),null);
  send(V,'statusNewCurrentUnitsStatusExt',{unitOfMeasurementAirPressure:'PSI'});
  send(TP,'statusTyrePressure',{actualValuePressureTyreFLH:360,actualValuePressureTyreFRH:65535});
  assert.equal(f.vehicle.get('pFLH'),36);assert.equal(f.vehicle.get('pFRH'),null);
  assert((await labels(f.vehicle)).some(x=>x.includes('FL  36.0 psi')));
  send(V,'statusNewCurrentUnitsStatusExt',{unitOfMeasurementAirPressure:'BAR'});
  assert.equal(f.vehicle.get('pFLH'),null);
  send(TP,'statusTyrePressure',{actualValuePressureTyreFLH:25});
  assert(Math.abs(f.vehicle.get('pFLH')-36.2595)<0.0001);
  assert(!(await labels(f.vehicle,{showTyres:false})).some(x=>x.includes('psi')));
  send(K,'statusRangeTankStatus',{mileageKilometre:96500});
  a=await labels(f.vehicle);assert(a.includes('59962 mi'));
  assert.equal(prepareOdometerBatch(f.vehicle,f.now()),null); // zero speed alone is not P
  send(VI,'statusGearboxDrive',{statusActualStageDrive:'P'});
  const batch=prepareOdometerBatch(f.vehicle,f.now());
  assert.deepEqual(batch.odometer,{unit:'km',value:96500});
  assert.equal(batch.observedAt,new Date(f.now()).toISOString());
  assert.equal(batch.mode,'vehicle');assert(!('faults' in batch));
  assert.notEqual(batch.batchId,prepareOdometerBatch(f.vehicle,f.now()).batchId);
  f.subs[K].available=false;assert.equal(prepareOdometerBatch(f.vehicle,f.now()),null);
  f.subs[K].available=true;f.subs[K].opts.onAvailability(true);
  assert.equal(prepareOdometerBatch(f.vehicle,f.now()),null); // no cached mileage after disconnect
  send(K,'statusRangeTankStatus',{mileageKilometre:96500});
  assert(prepareOdometerBatch(f.vehicle,f.now()));
  f.advance(31000);send(CDS,'statusEngineSpeed2',{actualValueRPMEngineCrankshaft:3200});
  a=await labels(f.vehicle);
  assert(a.includes('800'));assert(!a.includes('203 F'));assert(!a.includes('59962 mi'));
  assert.equal(prepareOdometerBatch(f.vehicle,f.now()),null);
  assert.equal(f.vehicle.get('pFLH'),null);
  f.advance(8100);assert.equal(f.vehicle.get('rpm'),null);
  send(CDS,'statusEngineSpeed2',0);assert.equal(f.vehicle.get('rpm'),null);
  send(V,'statusNewCurrentUnitsStatusExt',{unitOfMeasurementAirPressure:'toString'});
  send(TP,'statusTyrePressure',{actualValuePressureTyreFLH:25});assert.equal(f.vehicle.get('pFLH'),null);
  // Getter polling only where upstream documents a getter.
  assert.equal(f.subs[ENV].opts.pollMs,undefined);assert.equal(f.subs[VI].opts.pollMs,undefined);assert.equal(f.subs[TP].opts.pollMs,10000);
  console.log('Live telemetry, rendering, expiry, pressure units and local Garage batch tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
