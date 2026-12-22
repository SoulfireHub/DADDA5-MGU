'use strict';
// Live DTC transport is explicitly unavailable on this release. No mock
// scan, diagnostic send, auto-scan, clear command, or simulated data is
// reachable from the app's Faults screen. Offline test renderer uses the
// separate drawFixture function below with preview-only collector results.
const {MAX_REVIEW_ROWS}=require('./fault-collection');
function header(cv,t){cv.text('DADDA 5 FAULTS',48,55,30,t.text);}
function drawLocked(cv,t){
  header(cv,t);
  cv.text('LIVE SCAN NOT ENABLED',800,205,44,t.warn,{align:'center'});
  cv.text('Read-only fault transport: not authorized by runtime',800,260,28,t.text,{align:'center'});
  cv.text('Module identity and response correlation: not verified',800,310,27,t.dim,{align:'center'});
  cv.text('No vehicle faults have been read or cleared.',800,365,26,t.dim,{align:'center'});
  return cv;
}
function drawFixture(cv,t,result,batch,encode){
  // Refuse any live-looking data in this offline renderer.
  if(!result||result.mode!=='preview'||(batch&&batch.mode!=='preview'))return drawLocked(cv,t);
  header(cv,t);
  cv.text('SIMULATED FAULT REVIEW',48,108,27,t.warn);
  cv.text('Modules answered: '+result.answered+' / '+result.expected,48,150,24,t.text);
  let y=205;
  const displayLimit=MAX_REVIEW_ROWS;
  for(const row of result.faults.slice(0,displayLimit)){
    cv.text(row.code,48,y,27,t.text);
    cv.text(row.module,225,y,25,t.dim);
    cv.text(row.classification,655,y,25,row.status==='Active'?t.crit:row.status==='Stored'?t.warn:t.dim);
    y+=40;
  }
  if(!result.faults.length)cv.text('No matching records in answered fixture modules.',48,205,27,t.dim);
  if(result.faults.length>displayLimit)cv.text('+'+(result.faults.length-displayLimit)+' more records (not displayed)',48,415,23,t.dim);
  if(!result.complete)cv.text('Partial result - no export prepared',48,458,25,t.warn);
  if(batch&&result.complete&&result.faults.length<=displayLimit){
    cv.text('QR includes '+batch.faults.length+' eligible records; '+(result.faults.length-batch.faults.length)+' omitted',48,415,23,t.dim);
    const q=encode(Buffer.from(JSON.stringify(batch),'utf8'),{ecl:'M'});
    const k=Math.floor(382/(q.size+8));
    if(k<4)throw Error('Preview QR too dense');
    const size=(q.size+8)*k,x=1150+Math.floor((400-size)/2),y0=76+Math.floor((382-size)/2);
    cv.fillRect(x,y0,size,size,'#ffffff');
    for(let r=0;r<q.size;r++)for(let c=0;c<q.size;c++)if(q.get(c,r))cv.fillRect(x+(c+4)*k,y0+(r+4)*k,k,k,'#000000');
    cv.text('PREVIEW QR - NOT IMPORTABLE',48,458,24,t.warn);
  }
  return cv;
}
function wireFaultScreen(ctx){
  ctx.loop('FAULTS',2,()=>ctx.ui.image('FAULTS_GFX',drawLocked(ctx.canvas(1600,520).clear(ctx.theme().bg),ctx.theme())));
  ctx.ui.onClick('BTN_FAULTS',()=>ctx.ui.open('FAULTS'));
  ctx.ui.onClick('BTN_FAULTS_BACK',()=>ctx.ui.open('MAIN'));
}
module.exports={wireFaultScreen,drawFixture,drawLocked};
