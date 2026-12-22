'use strict';
// Render with pinned upstream Canvas/gauges; fixtures are never sent or packaged as live data.
const fs=require('fs'),path=require('path'),vm=require('vm'),assert=require('assert');
const stage=path.resolve(process.argv[2]||'candidate/dist/dadda5','source/javascript');
const out=path.resolve(process.argv[3]||'rendered-preview');
const {Canvas}=require(path.join(stage,'kit/canvas'));
const {theme}=require(path.join(stage,'kit/themes'));
const gauges=require(path.join(stage,'kit/gauges'));
const telemetry=require(path.join(stage,'telemetry'));
const garageScreen=require(path.join(stage,'garage-screen'));
const faultScreen=require(path.join(stage,'fault-screen'));
const qr=require(path.join(stage,'kit/qr'));
const previewQR={encode:(bytes,opts)=>{
  const test=JSON.parse(bytes.toString());assert.equal(test.mode,'vehicle');
  test.mode='preview'; // exported fixture images must be rejected by the real importer
  return qr.encode(Buffer.from(JSON.stringify(test),'utf8'),opts);
}};
const src=fs.readFileSync(path.join(stage,'app.js'),'utf8');
const VI='de.bmw.infrastructure.VehicleInformation';
const C='de.bmw.infotainment.vehicle.CDS',V2='de.bmw.infotainment.vehicle.Vehicle2',V='de.bmw.infotainment.vehicle.Vehicle',TP='de.bmw.infotainment.vehicle.TPMS',K='de.bmw.infotainment.KombiIF',F='de.bmw.infotainment.drivingexcitement.FES',ENV='de.bmw.infrastructure.EnvironmentalInformation';
async function render(name,scenario){
  let app,frame,visible;
  const draws={},handlers={};
  const watches={}, t=theme('m_tricolour');
  const ctx={
    theme:()=>t,canvas:(w,h)=>new Canvas(w,h),loop:(state,__,fn)=>{draws[state]=fn;return{kick(){}};},
    settings:{get:()=>true},signals:{watch:async(i,inst,h,log,opts)=>{watches[i]=h;opts.onAvailability(true);return{available:true};}},
    ui:{image:(target,cv)=>{assert(['MAIN_GFX','GARAGE_GFX','FAULTS_GFX'].includes(target));frame=cv;},
      onClick:(id,fn)=>{handlers[id]=fn;},onVisible:fn=>{visible=fn;},open:name=>visible(name,true),enabled(){}}
  };
  vm.runInNewContext(src,{require:p=>p.endsWith('/mgu')?{run:a=>app=a}:p.endsWith('/gauges')?gauges:p.endsWith('/telemetry')?telemetry:p.endsWith('/garage-screen')?garageScreen:p.endsWith('/fault-screen')?faultScreen:p.endsWith('/qr')?previewQR:require(p),Date,Math,Number,Object,String});
  await app.start(ctx);
  await new Promise(r=>setImmediate(r));
  const sample=(i,f,v)=>{assert(watches[i]&&watches[i][f]);watches[i][f](v);};
  const garage=scenario.indexOf('garage-')===0;
  if(scenario!=='empty'&&!garage){
    sample(C,'statusEngineSpeed2',{actualValueRPMEngineCrankshaft:12600});
    sample(C,'statusEngineTemperature',{temperatureEngineOilDrive:146,temperatureEngineDrive:141});
    sample(V2,'statusCarSpeed2',{speedVehicleCentreOfGravity:0});
    if(scenario==='full'){
      sample(C,'statusBattery2',{conditionBatteryChargingCondition:86});
      sample(K,'statusRangeTankStatus',{mileageKilometre:12345,fluidLevelFuelTank:48,range:400});
      sample(F,'statusActualValueTorque2',{actualValueTorqueCrankshaft:2497});
      sample(ENV,'ExteriorTemperature',{temperatureExterior:110});
      sample(V,'statusNewCurrentUnitsStatusExt',{unitOfMeasurementAirPressure:'PSI'});
      sample(TP,'statusTyrePressure',{actualValuePressureTyreFLH:360,actualValuePressureTyreFRH:362,actualValuePressureTyreRLH:375,actualValuePressureTyreRRH:376});
      sample(TP,'statusTargetTyrePressure',{targetPressureTyreFLH:350,targetPressureTyreFRH:350,targetPressureTyreRLH:370,targetPressureTyreRRH:370});
      sample(TP,'statusTyreTemperature',{actualValueTemperatureTyreFLH:70,actualValueTemperatureTyreFRH:71,actualValueTemperatureTyreRLH:68,actualValueTemperatureTyreRRH:69});
    }
  }
  if(garage){
    if(scenario!=='garage-blocked'){
      sample(V2,'statusCarSpeed2',{speedVehicleCentreOfGravity:0});
      sample(VI,'statusGearboxDrive',{statusActualStageDrive:'P'});
      sample(K,'statusRangeTankStatus',{mileageKilometre:12345});
    }
    handlers.BTN_GARAGE();
    if(scenario!=='garage-blocked')handlers.BTN_GARAGE_REVIEW();
    if(scenario==='garage-qr')handlers.BTN_GARAGE_QR();
    draws.GARAGE();
  }else if(scenario==='faults-locked'){handlers.BTN_FAULTS();draws.FAULTS();}else draws.MAIN();
  assert(frame&&frame.w===1600&&frame.h===520);
  frame.fillRect(0,478,1600,42,'#18212b');
  frame.text('SIMULATED TEST FRAME - NOT VEHICLE DATA',800,505,20,'#f2c879',{align:'center'});
  const png=frame.png(9);assert.equal(png.slice(1,4).toString(),'PNG');
  fs.writeFileSync(path.join(out,name+'.png'),png);
}
(async()=>{
  if(!fs.existsSync(out))fs.mkdirSync(out);
  await render('full-dashboard','full');await render('partial-sensors','partial');await render('no-vehicle-data','empty');
  await render('garage-blocked','garage-blocked');await render('garage-review','garage-review');await render('garage-preview-qr','garage-qr');
  await render('faults-locked','faults-locked');
  console.log('Rendered seven 1600 x 520 offline test PNGs; QR fixture mode is preview');
})().catch(e=>{console.error(e);process.exitCode=1;});
