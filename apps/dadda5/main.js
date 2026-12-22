'use strict';
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const Car = require('./kit/car');
mgu.run({async start(ctx) {
  const extra = {};
  let pressureUnit=null;
  const corners=['FLH','FRH','RLH','RRH'];
  function tyre(prefix,v,member){for(const c of corners)sample(prefix+c,v && v[member+c],prefix==='temp'?65534:65531);}
  function psi(v){if(typeof v!=='number')return null;const p=pressureUnit==='PSI'?v*0.1:pressureUnit==='BAR'?v*1.45038:pressureUnit==='KPA'?v*0.0145038:null;return p!==null&&p>=0&&p<=100?p:null;}
  function temp(v){return typeof v==='number'&&v>=0&&v<=190?(v-40)*1.8+32:null;}
  function sample(key,v,max){ if(typeof v==='number' && Number.isFinite(v) && v>=0 && v<=max) extra[key]={v,t:Date.now()}; else delete extra[key]; }
  function recent(key){const x=extra[key];return x && Date.now()-x.t<=30000 ? x.v : null;}
  const car = new Car(ctx, ['rpm','speed','temps'], {
    'de.bmw.infotainment.vehicle.Vehicle': {statusNewCurrentUnitsStatusExt:v=>{const u=v&&v.unitOfMeasurementAirPressure;pressureUnit=({1:'BAR',2:'KPA',3:'PSI',BAR:'BAR',KPA:'KPA',PSI:'PSI'})[u]||null;}},
    'de.bmw.infotainment.vehicle.TPMS': {statusTyrePressure:v=>tyre('p',v,'actualValuePressureTyre'),statusTargetTyrePressure:v=>tyre('target',v,'targetPressureTyre'),statusTyreTemperature:v=>tyre('temp',v,'actualValueTemperatureTyre')},
    'de.bmw.infotainment.vehicle.CDS': {statusBattery2:v=>sample('battery',v && v.conditionBatteryChargingCondition,100)},
    'de.bmw.infotainment.drivingexcitement.FES': {statusActualValueTorque2:v=>sample('torque',v&&v.actualValueTorqueCrankshaft,4094)},
    'de.bmw.infrastructure.EnvironmentalInformation': {ExteriorTemperature:v=>sample('outside',v&&v.temperatureExterior,254)},
    'de.bmw.infotainment.KombiIF': {statusRangeTankStatus:v=>{sample('odo',v&&v.mileageKilometre,16777214);sample('fuel',v&&v.fluidLevelFuelTank,254);sample('range',v&&v.range,4094);}}
  });
  const history = {};
  let last = 0;
  ctx.loop('MAIN', 10, () => {
    const t = ctx.theme(), d = car.data();
    const cv = ctx.canvas(1600,520).clear(t.bg);
    G.frame(cv,t,['DADDA 5'],0,[]);
    if (d.demo !== false || !car.lastCar || Date.now() - car.lastCar > 5000) {
      for (const key of Object.keys(history)) delete history[key];
      cv.text('Waiting for vehicle data',800,250,36,t.text,{align:'center'});
      return ctx.ui.image('MAIN_GFX',cv);
    }
    const valid = v => typeof v === 'number' && Number.isFinite(v);
    const rpm = valid(d.rpm) && d.rpm >= 0 && d.rpm <= 10000 ? d.rpm : null;
    if (rpm !== null && ctx.settings.get('showRpm')) {
    cv.text('ENGINE RPM',40,90,28,t.dim);
    cv.text(rpm === null ? '--' : String(Math.round(rpm)),1550,90,40,t.text,{align:'right'});
    for(let i=0;i<40;i++) cv.fillRect(40+i*38,110,32,48,rpm !== null && rpm/8000*40 > i ? (i>=34?'#e52d40':i>=20?'#2855bc':'#41b9ef') : '#303844');
    }
    const tiles = [['oil','Engine oil',valid(d.oil)?d.oil*1.8+32:null,'F','showOil'],['coolant','Coolant',valid(d.coolant)?d.coolant*1.8+32:null,'F','showCoolant'],['speed','Speed',valid(d.speed)?d.speed/1.609344:null,'mph','showSpeed'],['odo','Odometer',valid(recent('odo'))?recent('odo')/1.609344:null,'mi','showOdo'],['battery','Battery charge',recent('battery'),'%','showBattery']].filter(a=>valid(a[2])&&ctx.settings.get(a[4]));
    const now=Date.now();
    if(now-last>=1000){last=now;for(const a of tiles){const h=history[a[0]]||(history[a[0]]=[]);h.push(a[2]);if(h.length>60)h.shift();}}
    tiles.forEach((a,i)=>{
      const w=290,x=40+i*305,y=205;
      cv.roundRect(x,y,w,155,12,'#1b2330');
      cv.text(a[1],x+20,y+40,28,t.dim);
      cv.text(Math.round(a[2])+' '+a[3],x+20,y+110,36,t.text);
      const h=history[a[0]]||[],lo=Math.min(...h),hi=Math.max(...h);
      for(let j=1;j<h.length;j++)cv.line(x+20+(j-1)*4,y+145-(h[j-1]-lo)/Math.max(hi-lo,1)*25,x+20+j*4,y+145-(h[j]-lo)/Math.max(hi-lo,1)*25,'#41b9ef',2);
    });
    const engine=[['torque','Torque',v=>(v*0.5-1023.5)*0.737562,'lb-ft','showTorque'],['fuel','Fuel',v=>v/3.785411784,'gal','showFuel'],['range','Range',v=>v/1.609344,'mi','showRange'],['outside','Outside',v=>(v*0.5-40)*1.8+32,'F','showOutside']];
    engine.filter(a=>recent(a[0])!==null&&ctx.settings.get(a[4])).forEach((a,i)=>cv.text(a[1]+' '+Math.round(a[2](recent(a[0]))*10)/10+' '+a[3],40+i*390,380,22,t.text));
    if(ctx.settings.get('showTyres')) corners.forEach((c,i)=>{
      const p=psi(recent('p'+c)),target=psi(recent('target'+c)),f=temp(recent('temp'+c));
      const parts=[];if(p!==null)parts.push(p.toFixed(1)+' psi');if(target!==null)parts.push('Target '+target.toFixed(1));if(f!==null)parts.push(Math.round(f)+' F');
      if(parts.length)cv.text(c.slice(0,2)+'  '+parts.join(' / '),40+i*390,425,20,t.text);
    });
    return ctx.ui.image('MAIN_GFX',cv);
  });
}});
