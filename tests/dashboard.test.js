'use strict';
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../apps/dadda5/main.js'),'utf8');
async function run(data,age,settings={},events=[]){
 let app,draw,labels=[];
 const canvas=new Proxy({}, {get:(_,k)=>k==='text'?(s)=>labels.push(s):()=>canvas});
 class Car {constructor(ctx,groups,extra){this.lastCar=Date.now()-age;for(const [i,f,v] of events)extra[i][f](v);} data(){return data;}}
 vm.runInNewContext(src,{require:p=>p.endsWith('/mgu')?{run:a=>app=a}:p.endsWith('/car')?Car:{frame(){}},Date,Number,Math,Object,String});
 await app.start({theme:()=>({}),canvas:()=>canvas,loop:(_,__,fn)=>draw=fn,settings:{get:k=>settings[k]!==false},ui:{image(){}}});
 draw();return labels;
}
(async()=>{
 let a=await run({demo:false,rpm:700,oil:80,coolant:95,speed:0},0);
 assert(a.includes('176 F'));assert(a.includes('203 F'));assert(a.includes('0 mph'));
 a=await run({demo:true,rpm:700,oil:80},0);assert(a.includes('Waiting for vehicle data'));assert(!a.includes('176 F'));
 a=await run({demo:false,rpm:700,oil:80},6000);assert(a.includes('Waiting for vehicle data'));
 a=await run({demo:false,oil:80,speed:0},0,{showOil:false});assert(!a.includes('Engine oil'));assert(!a.includes('ENGINE RPM'));assert(a.includes('0 mph'));
 const TP='de.bmw.infotainment.vehicle.TPMS',V='de.bmw.infotainment.vehicle.Vehicle',C='de.bmw.infotainment.vehicle.CDS',K='de.bmw.infotainment.KombiIF';
 const pressure=[TP,'statusTyrePressure',{actualValuePressureTyreFLH:360,actualValuePressureTyreFRH:65535}];
 const unit=[V,'statusNewCurrentUnitsStatusExt',{unitOfMeasurementAirPressure:'PSI'}];
 a=await run({demo:false,rpm:700},0,{},[unit,pressure,[C,'statusBattery2',{conditionBatteryChargingCondition:84}],[K,'statusRangeTankStatus',{mileageKilometre:96500}]]);
 assert(a.some(x=>x.includes('FL  36.0 psi')));assert(!a.some(x=>x.startsWith('FR  ')));assert(a.includes('84 %'));assert(a.includes('59962 mi'));
 a=await run({demo:false,rpm:700},0,{},[pressure]);assert(!a.some(x=>x.includes('psi')));
 a=await run({demo:false,rpm:700},0,{showTyres:false},[unit,pressure]);assert(!a.some(x=>x.includes('psi')));
 for(const [u,raw] of [['BAR',25],['KPA',2500]]){a=await run({demo:false,rpm:700},0,{},[[V,'statusNewCurrentUnitsStatusExt',{unitOfMeasurementAirPressure:u}],[TP,'statusTyrePressure',{actualValuePressureTyreFLH:raw}]]);assert(a.some(x=>x.includes('36.3 psi')));}
 console.log('Dashboard mock tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
