'use strict';
// Only offline test fixtures are used; generated QR mode="preview" so the
// signed-in Garage importer must reject it. Never instantiate a diagnostic link.
const assert=require('assert'),fs=require('fs'),path=require('path');
const stage=path.resolve(process.argv[2]||'candidate/dist/dadda5','source/javascript');
const out=path.resolve(process.argv[3]||'rendered-preview');
const {Canvas}=require(path.join(stage,'kit/canvas'));
const {theme}=require(path.join(stage,'kit/themes'));
const {encode}=require(path.join(stage,'kit/qr'));
const {createPreviewCollector}=require(path.join(stage,'fault-collection'));
const {drawFixture}=require(path.join(stage,'fault-screen'));
const t=theme('m_tricolour'),plan=[{key:'fixture-a',module:'TEST Engine A'},{key:'fixture-b',module:'TEST Engine B'}];
const at=1700000000000;
function frame(name,partial,showQR){
  const c=createPreviewCollector(plan,()=>at),token=c.begin();
  assert(c.ingest(token,'fixture-a',[0x59,2,0x0D,0xA1,0xB2,0xC3,0x09,0xD4,0xE5,0xF6,0x04]));
  if(!partial)assert(c.ingest(token,'fixture-b',[0x59,2,0x0D,0xB1,0xC2,0xD3,0x08]));
  const result=c.finish(token);assert.equal(result.complete,!partial);
  const batch=showQR?c.preparePreview(result):null;
  assert.equal(!!batch,showQR);
  let calls=0;
  const safeQR=(bytes,opts)=>{calls++;const data=JSON.parse(bytes.toString());assert.equal(data.mode,'preview');assert.equal(data.faults.length,2);assert(data.faults.every(f=>f.module.startsWith('TEST ')));return encode(bytes,opts);};
  const cv=drawFixture(new Canvas(1600,520).clear(t.bg),t,result,batch,safeQR);
  assert.equal(calls,showQR?1:0);
  cv.fillRect(0,478,1600,42,'#18212b');
  cv.text('SIMULATED TEST FRAME - NOT VEHICLE DATA',800,505,20,'#f2c879',{align:'center'});
  const png=cv.png(9);assert.equal(png.slice(1,4).toString(),'PNG');
  fs.writeFileSync(path.join(out,name+'.png'),png);
}
if(!fs.existsSync(out))fs.mkdirSync(out);
frame('faults-preview-partial',true,false);
frame('faults-preview-review',false,false);
frame('faults-preview-qr',false,true);
console.log('Rendered three offline fault collection test states; preview QR is not a vehicle batch');
