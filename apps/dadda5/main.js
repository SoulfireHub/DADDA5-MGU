'use strict';
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const Car = require('./kit/car');
mgu.run({async start(ctx) {
  const extra = {};
  function sample(key,v,max){ if(typeof v==='number' && Number.isFinite(v) && v>=0 && v<=max) extra[key]={v,t:Date.now()}; else delete extra[key]; }
  function recent(key){const x=extra[key];return x && Date.now()-x.t<=30000 ? x.v : null;}
  const car = new Car(ctx, ['rpm','speed','temps'], {
    'de.bmw.infotainment.vehicle.CDS': {statusBattery2:v=>sample('battery',v && v.conditionBatteryChargingCondition,100)},
    'de.bmw.infotainment.KombiIF': {statusRangeTankStatus:v=>sample('odo',v && v.mileageKilometre,16777214)}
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
      cv.roundRect(x,y,w,270,12,'#1b2330');
      cv.text(a[1],x+20,y+40,28,t.dim);
      cv.text(Math.round(a[2])+' '+a[3],x+20,y+110,36,t.text);
      const h=history[a[0]]||[],lo=Math.min(...h),hi=Math.max(...h);
      for(let j=1;j<h.length;j++)cv.line(x+20+(j-1)*4,y+240-(h[j-1]-lo)/Math.max(hi-lo,1)*80,x+20+j*4,y+240-(h[j]-lo)/Math.max(hi-lo,1)*80,'#41b9ef',2);
    });
    return ctx.ui.image('MAIN_GFX',cv);
  });
}});
