'use strict';
const assert=require('assert'),fs=require('fs'),vm=require('vm'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'../apps/dadda5/main.js'),'utf8');
async function run(data,age,settings={}){
 let app,draw,labels=[];
 const canvas=new Proxy({}, {get:(_,k)=>k==='text'?(s)=>labels.push(s):()=>canvas});
 class Car {constructor(){this.lastCar=Date.now()-age;} data(){return data;}}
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
 console.log('Dashboard mock tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
