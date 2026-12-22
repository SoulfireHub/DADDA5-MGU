'use strict';
const assert=require('assert');
const {live}=require('../apps/dadda5/telemetry');
const {prepareOdometerBatch,createSession}=require('../apps/dadda5/garage-batch');
const {wireGarage}=require('../apps/dadda5/garage-screen');
const VI='de.bmw.infrastructure.VehicleInformation',V2='de.bmw.infotainment.vehicle.Vehicle2',K='de.bmw.infotainment.KombiIF';
async function fixture(notify=true){
 let now=1700000000000;const watches={},subs={};
 const v=live({signals:{watch:async(i,inst,handlers,log,opts)=>{watches[i]=handlers;const sub=subs[i]={available:true,opts};if(notify)opts.onAvailability(true);return sub;}}},()=>now);
 await v.ready;
 return {v,subs,now:()=>now,advance:n=>now+=n,
   stage:x=>watches[VI].statusGearboxDrive({statusActualStageDrive:x}),
   selection:x=>watches[VI].DataPowerTrain2({statusGearSelectionDrive:x}),
   speed:x=>watches[V2].statusCarSpeed2({speedVehicleCentreOfGravity:x}),
   odo:x=>watches[K].statusRangeTankStatus({mileageKilometre:x})};
}
(async()=>{
 let f=await fixture(),s=createSession(f.v,f.now);
 assert.equal(s.state().status,'blocked');
 f.speed(0);f.odo(12345);assert(!prepareOdometerBatch(f.v,f.now()));
 f.stage('P');assert.equal(s.state().status,'ready');
 assert.equal(s.reveal().status,'ready'); // no reveal without review
 const review=s.review();assert.equal(review.status,'review');
 const b=review.batch;
 assert.deepEqual(b.odometer,{unit:'km',value:12345});
 assert.equal(s.review().batch.batchId,b.batchId); // repeated review doesn't generate another batch
 assert.equal(s.reveal().status,'qr');assert.equal(s.state().batch.batchId,b.batchId);
 f.speed(1);f.speed(0);assert.equal(s.state().status,'ready'); // movement between frames revokes
 assert.equal(s.reveal().status,'ready');
 s.review();f.stage('D');f.stage('P');assert.equal(s.reveal().status,'ready'); // gear event between frames revokes
 s.review();f.selection('NP');assert.equal(s.state().status,'blocked'); // conflicting or ambiguous source
 f.selection(3);assert.equal(s.state().status,'ready'); // explicit alternate P
 s.review();f.selection('R');assert.equal(s.reveal().status,'blocked');
 f.selection('P');s.review();f.odo(12346);f.odo(12345);assert.equal(s.reveal().status,'ready');
 s.review();f.speed(65535);assert.equal(s.state().status,'blocked');
 f.speed(0);s.review();f.subs[VI].available=false;assert.equal(s.reveal().status,'blocked');
 f.subs[VI].available=true;f.subs[VI].opts.onAvailability(true);assert.equal(s.state().status,'blocked'); // no cached P after observed disconnect
 f.selection(3);assert.equal(s.state().status,'ready'); // alternate source only works without contradiction
 s.review();f.advance(8100);assert.equal(s.reveal().status,'blocked');
 f.speed(0);s.review();f.advance(13000);f.speed(0);assert.equal(s.reveal().status,'blocked'); // P aged out
 f.selection(3);f.speed(0);s.review();f.advance(10000);f.speed(0);f.selection(3);assert.equal(s.state().status,'blocked'); // mileage aged out
 f.odo(12345);f.speed(0);s.review();f.advance(-50000);assert.equal(s.state().status,'blocked');
 f=await fixture();f.selection(3);f.speed(0);f.odo(12345);s=createSession(f.v,f.now);
 s.review();f.advance(9000);f.speed(0);assert.equal(s.reveal().status,'ready'); // missed movement freshness window even if new 0
 s.review();f.speed(0);f.odo(16777215);assert.equal(s.state().status,'blocked');
 // A short disconnect between frames invalidates the whole review and cached samples.
 for(const iface of [V2,VI,K]){
   f=await fixture();f.speed(0);f.stage('P');f.odo(12345);s=createSession(f.v,f.now);assert.equal(s.review().status,'review');
   f.subs[iface].available=false;f.subs[iface].opts.onAvailability(false);
   f.subs[iface].available=true;f.subs[iface].opts.onAvailability(true);
   assert.equal(s.reveal().status,'blocked');
   f.speed(0);f.stage('P');f.odo(12345);assert.equal(s.reveal().status,'ready'); // new review mandatory
 }
 f=await fixture(false);f.speed(0);f.stage('P');f.odo(12345);
 assert.equal(createSession(f.v,f.now).state().status,'blocked'); // older binding with no availability notification
 // Real screen wiring through a fake HMI; QR encoder gets exact payload only after separate review.
 f=await fixture();f.speed(0);f.stage(1);f.odo(12345);
 let draw,vis,focus,panic,texts=[],qrCalls=0,encoded=null;
 const handlers={},buttons={};const cv={clear(){return this;},text(x){texts.push(x);},fillRect(){}};
 const ctx={theme:()=>({}),canvas:()=>{texts=[];return cv;},loop:(state,rate,fn)=>{assert.equal(state,'GARAGE');draw=fn;return {kick(){}};},
   onPanic:fn=>{panic=fn;},ui:{image(){},enabled:(name,on)=>{buttons[name]=on;},onClick:(name,fn)=>{handlers[name]=fn;},
   onVisible:fn=>{vis=fn;},onFocus:fn=>{focus=fn;},open:()=>vis('GARAGE',true)}};
 wireGarage(ctx,f.v,(bytes,opts)=>{qrCalls++;encoded=JSON.parse(bytes.toString());assert.equal(opts.ecl,'M');return {size:41,get:()=>false};},f.now);
 handlers.BTN_GARAGE_QR();draw();assert.equal(qrCalls,0); // hidden screen
 handlers.BTN_GARAGE();draw();assert(texts.includes('ODOMETER HANDOFF'));assert(buttons.BTN_GARAGE_REVIEW&&!buttons.BTN_GARAGE_QR);
 handlers.BTN_GARAGE_QR();draw();assert.equal(qrCalls,0);
 handlers.BTN_GARAGE_REVIEW();draw();assert(texts.includes('REVIEW MILEAGE'));assert.equal(qrCalls,0);assert(buttons.BTN_GARAGE_QR);
 handlers.BTN_GARAGE_QR();draw();assert(texts.includes('READY TO SCAN'));assert.equal(qrCalls,1);
 assert.deepEqual(encoded.odometer,{unit:'km',value:12345});assert.equal(encoded.mode,'vehicle');assert(!encoded.faults);
 draw();assert.equal(qrCalls,1);
 f.speed(64);draw();assert(texts.includes('EXPORT LOCKED'));assert(!buttons.BTN_GARAGE_QR);
 f.speed(0);handlers.BTN_GARAGE_REVIEW();handlers.BTN_GARAGE_QR();draw();assert.equal(qrCalls,2);
 focus('GARAGE',false);draw();assert(texts.includes('EXPORT LOCKED'));focus('GARAGE',true);draw();assert(texts.includes('ODOMETER HANDOFF'));
 handlers.BTN_GARAGE_REVIEW();handlers.BTN_GARAGE_QR();draw();vis('GARAGE',false);assert(texts.includes('EXPORT LOCKED'));
 vis('GARAGE',true);draw();assert(texts.includes('ODOMETER HANDOFF'));
 handlers.BTN_GARAGE_REVIEW();handlers.BTN_GARAGE_QR();draw();panic(true);draw();assert(texts.includes('EXPORT LOCKED'));
 panic(false);draw();assert(texts.includes('ODOMETER HANDOFF'));
 handlers.BTN_GARAGE_REVIEW();handlers.BTN_GARAGE_QR();handlers.BTN_GARAGE_CLEAR();draw();assert(texts.includes('ODOMETER HANDOFF'));
 console.log('Park-only review/QR, unavailable/conflicting/stale inputs, brief movement, disconnect, cancel and screen lifecycle tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
