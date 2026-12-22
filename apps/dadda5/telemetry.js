'use strict';
// Live SOME/IP only. No simulation, diagnostic requests, writes, or network.
const CDS='de.bmw.infotainment.vehicle.CDS',V2='de.bmw.infotainment.vehicle.Vehicle2',
  V='de.bmw.infotainment.vehicle.Vehicle',TP='de.bmw.infotainment.vehicle.TPMS',
  K='de.bmw.infotainment.KombiIF',FES='de.bmw.infotainment.drivingexcitement.FES',
  ENV='de.bmw.infrastructure.EnvironmentalInformation';
const corners=['FLH','FRH','RLH','RRH'];
const units=Object.freeze({1:'BAR',2:'KPA',3:'PSI',BAR:'BAR',KPA:'KPA',PSI:'PSI'});
const ttl={rpm:8000,speed:8000,outside:120000};
const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
const field=(v,key)=>v&&typeof v==='object'&&Object.prototype.hasOwnProperty.call(v,key)?v[key]:undefined;
function live(ctx,clock){
  clock=clock||Date.now;
  const values=Object.create(null),subs=Object.create(null);
  let unit=null,unitAt=null;
  function duration(t){return clock()-t;}
  function ageOK(t,limit){const a=duration(t);return a>=0&&a<=limit;}
  function put(iface,key,raw,max,scale){
    if(!valid(raw,max)){delete values[key];return;}
    const v=scale?scale(raw):raw;
    if(!Number.isFinite(v)){delete values[key];return;}
    values[key]={v,t:clock(),iface};
  }
  function providerOK(iface){const s=subs[iface];return !!s&&!s.error&&s.available===true;}
  function snapshot(key){
    const e=values[key];
    if(!e)return null;
    if(!providerOK(e.iface)){
      if(subs[e.iface])Object.keys(values).forEach(k=>{if(values[k].iface===e.iface)delete values[k];});
      return null;
    }
    if(!ageOK(e.t,ttl[key]||30000))return null;
    if((key.indexOf('p')===0||key.indexOf('target')===0)&&(!unit||!providerOK(V)||!ageOK(unitAt,30000))){clearPressures();return null;}
    return {value:e.v,observedAt:e.t};
  }
  function get(key){const e=snapshot(key);return e?e.value:null;}
  function clearPressures(){corners.forEach(c=>{delete values['p'+c];delete values['target'+c];});}
  function pressure(prefix,v,member){
    corners.forEach(c=>{
      const key=prefix+c,raw=field(v,member+c);
      if(!unit||!ageOK(unitAt,30000)||!valid(raw,65531)){delete values[key];return;}
      const p=raw*(unit==='PSI'?0.1:unit==='BAR'?1.45038:0.0145038);
      if(p>100){delete values[key];return;}
      put(TP,key,raw,65531,()=>p);
    });
  }
  // The runtime initial getter plus bounded re-reads handle change-only signals.
  // All other values expire independently; never let fresh RPM validate stale oil.
  const watches=[
    [CDS,5000,{
      statusEngineSpeed2:v=>put(CDS,'rpm',field(v,'actualValueRPMEngineCrankshaft'),40000,x=>x*0.25),
      statusEngineTemperature:v=>{put(CDS,'oil',field(v,'temperatureEngineOilDrive'),254,x=>x-48);put(CDS,'coolant',field(v,'temperatureEngineDrive'),254,x=>x-48);},
      statusBattery2:v=>put(CDS,'battery',field(v,'conditionBatteryChargingCondition'),100)
    }],
    [V2,5000,{statusCarSpeed2:v=>put(V2,'speed',field(v,'speedVehicleCentreOfGravity'),65534,x=>x/64)}],
    [V,10000,{statusNewCurrentUnitsStatusExt:v=>{
      const raw=field(v,'unitOfMeasurementAirPressure');
      const next=(typeof raw==='string'||typeof raw==='number')&&Object.prototype.hasOwnProperty.call(units,raw)?units[raw]:null;
      if(!next||next!==unit||!ageOK(unitAt,30000))clearPressures();
      unit=next;unitAt=next?clock():null;
    }}],
    [TP,10000,{
      statusTyrePressure:v=>pressure('p',v,'actualValuePressureTyre'),
      statusTargetTyrePressure:v=>pressure('target',v,'targetPressureTyre'),
      statusTyreTemperature:v=>corners.forEach(c=>put(TP,'temp'+c,field(v,'actualValueTemperatureTyre'+c),190,x=>(x-40)*1.8+32))
    }],
    [K,10000,{statusRangeTankStatus:v=>{put(K,'odo',field(v,'mileageKilometre'),16777214);put(K,'fuel',field(v,'fluidLevelFuelTank'),254);put(K,'range',field(v,'range'),4094);}}],
    [FES,10000,{statusActualValueTorque2:v=>put(FES,'torque',field(v,'actualValueTorqueCrankshaft'),4094)}],
    [ENV,0,{ExteriorTemperature:v=>put(ENV,'outside',field(v,'temperatureExterior'),254)}]
  ];
  const ready=Promise.all(watches.map(([iface,pollMs,handlers])=>
    Promise.resolve().then(()=>ctx.signals.watch(iface,'1',handlers,ctx.log,pollMs?{pollMs}:undefined))
      .then(s=>{subs[iface]=s;}).catch(()=>{subs[iface]={error:true};})));
  return {ready,get,snapshot};
}
module.exports={live};
