'use strict';
const mgu = require('./kit/mgu');
const G = require('./kit/gauges');
const {live} = require('./telemetry');
const {wireGarage}=require('./garage-screen');
const {encode}=require('./kit/qr');
const {wireFaultScreen}=require('./fault-screen');
mgu.run({async start(ctx) {
  const vehicle = live(ctx);
  wireGarage(ctx,vehicle,encode);
  wireFaultScreen(ctx);
  const corners=['FLH','FRH','RLH','RRH'];
  const recent=key=>vehicle.get(key);
  const history = {};
  let last = 0;
  ctx.loop('MAIN', 10, () => {
    const t = ctx.theme();
    const cv = ctx.canvas(1600,520).clear(t.bg);
    G.frame(cv,t,['DADDA 5'],0,[]);
    const valid = v => typeof v === 'number' && Number.isFinite(v);
    const rpm = recent('rpm');
    if (rpm !== null && ctx.settings.get('showRpm')) {
    cv.text('ENGINE RPM',40,90,28,t.dim);
    cv.text(rpm === null ? '--' : String(Math.round(rpm)),1550,90,40,t.text,{align:'right'});
    for(let i=0;i<40;i++) cv.fillRect(40+i*38,110,32,48,rpm !== null && rpm/8000*40 > i ? (i>=34?'#e52d40':i>=20?'#2855bc':'#41b9ef') : '#303844');
    }
    const tiles = [['oil','Engine oil',valid(recent('oil'))?recent('oil')*1.8+32:null,'F','showOil'],['coolant','Coolant',valid(recent('coolant'))?recent('coolant')*1.8+32:null,'F','showCoolant'],['speed','Speed',valid(recent('speed'))?recent('speed')/1.609344:null,'mph','showSpeed'],['odo','Odometer',valid(recent('odo'))?recent('odo')/1.609344:null,'mi','showOdo'],['battery','Battery charge',recent('battery'),'%','showBattery']].filter(a=>valid(a[2])&&ctx.settings.get(a[4]));
    for(const key of Object.keys(history)) if(!tiles.some(a=>a[0]===key))delete history[key];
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
    const engineVisible=engine.filter(a=>recent(a[0])!==null&&ctx.settings.get(a[4]));
    engineVisible.forEach((a,i)=>cv.text(a[1]+' '+Math.round(a[2](recent(a[0]))*10)/10+' '+a[3],40+i*390,398,22,t.text));
    let tyreVisible=false;
    if(ctx.settings.get('showTyres')) corners.forEach((c,i)=>{
      const p=recent('p'+c),target=recent('target'+c),f=recent('temp'+c);
      const parts=[];if(p!==null)parts.push(p.toFixed(1)+' psi');if(target!==null)parts.push('Target '+target.toFixed(1));if(f!==null)parts.push(Math.round(f)+' F');
      if(parts.length){tyreVisible=true;cv.text(c.slice(0,2)+'  '+parts.join(' / '),40+i*390,448,20,t.text);}
    });
    if(!(rpm!==null&&ctx.settings.get('showRpm'))&&!tiles.length&&!engineVisible.length&&!tyreVisible)cv.text('Waiting for current vehicle data',800,250,36,t.text,{align:'center'});
    return ctx.ui.image('MAIN_GFX',cv);
  });
}});
