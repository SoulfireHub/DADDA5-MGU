'use strict';
const {createSession}=require('./garage-batch');
// Local plain-text QR: no URL, network, VIN, tokens, diagnostic data or upload.
// The signed-in Garage importer separately requires actual owner authorization.
function wireGarage(ctx,vehicle,encode,clock){
  const session=createSession(vehicle,clock);
  let qr=null,qrId=null,active=false,focused=true,paused=false,lastControls=null;
  function clear(){session.clear();qr=null;qrId=null;}
  function forgetQR(){qr=null;qrId=null;}
  function controls(status){
    if(status===lastControls)return;lastControls=status;
    if(ctx.ui.enabled){ctx.ui.enabled('BTN_GARAGE_REVIEW',status==='ready');ctx.ui.enabled('BTN_GARAGE_QR',status==='review');ctx.ui.enabled('BTN_GARAGE_CLEAR',status==='review'||status==='qr');}
  }
  function draw(){
    const t=ctx.theme(),cv=ctx.canvas(1600,520).clear(t.bg);
    cv.text('DADDA 5 GARAGE',48,55,30,t.text);
    const s=paused||!active||!focused?{status:'blocked',reason:paused?'Stopped by safety control':'Open Garage to begin a new review'}:session.state();
    controls(s.status);
    if(s.status!=='qr')forgetQR();
    if(s.status==='blocked'){
      cv.text('EXPORT LOCKED',800,210,48,t.warn,{align:'center'});
      cv.text(s.reason,800,270,30,t.text,{align:'center'});
      cv.text('No data prepared or sent',800,330,25,t.dim,{align:'center'});
    }else if(s.status==='ready'){
      cv.text('ODOMETER HANDOFF',48,115,24,t.dim);
      cv.text(String(s.value)+' km',48,210,64,t.text);
      cv.text(Math.round(s.value/1.609344)+' mi (rounded)',50,265,30,t.dim);
      cv.text('Select Review mileage to prepare a batch.',48,367,30,t.text);
      cv.text('Nothing is sent from the car.',48,413,26,t.dim);
    }else{
      const b=s.batch;
      cv.text(s.status==='review'?'REVIEW MILEAGE':'READY TO SCAN',48,115,26,t.dim);
      cv.text(String(b.odometer.value)+' km',48,200,60,t.text);
      cv.text(Math.round(b.odometer.value/1.609344)+' mi (rounded)',48,253,29,t.dim);
      cv.text('Observed: '+b.observedAt,48,306,24,t.dim);
      if(s.status==='review'){
        cv.text('Select Show QR only if the mileage is correct.',48,370,29,t.text);
        cv.text('Review again in ChatGPT before Garage import.',48,415,26,t.dim);
      }else{
        if(qrId!==b.batchId){
          try{qr=encode(Buffer.from(JSON.stringify(b),'utf8'),{ecl:'M'});qrId=b.batchId;}
          catch(e){clear();return draw();}
        }
        const moduleSize=Math.floor(382/(qr.size+8)),size=(qr.size+8)*moduleSize;
        const x=1150+Math.floor((400-size)/2),y=75+Math.floor((382-size)/2);
        cv.fillRect(x,y,size,size,'#ffffff');
        for(let r=0;r<qr.size;r++)for(let c=0;c<qr.size;c++)if(qr.get(c,r))cv.fillRect(x+(c+4)*moduleSize,y+(r+4)*moduleSize,moduleSize,moduleSize,'#000000');
        cv.text('Scan as text, then review and authorize import.',48,370,27,t.text);
        cv.text('No upload has occurred.',48,413,26,t.dim);
      }
    }
    return ctx.ui.image('GARAGE_GFX',cv);
  }
  const loop=ctx.loop('GARAGE',8,draw);
  const kick=()=>{if(loop&&loop.kick)loop.kick();};
  ctx.ui.onClick('BTN_GARAGE',()=>{clear();if(!paused)return ctx.ui.open('GARAGE');});
  ctx.ui.onClick('BTN_GARAGE_REVIEW',()=>{if(active&&focused&&!paused){session.review();kick();}});
  ctx.ui.onClick('BTN_GARAGE_QR',()=>{if(active&&focused&&!paused){session.reveal();kick();}});
  ctx.ui.onClick('BTN_GARAGE_CLEAR',()=>{clear();kick();});
  ctx.ui.onVisible((name,on)=>{if(name==='GARAGE'){active=!!on;focused=true;clear();if(active)kick();else draw();}});
  if(ctx.ui.onFocus)ctx.ui.onFocus((name,on)=>{if(name==='GARAGE'){focused=!!on;clear();kick();}});
  if(ctx.onPanic)ctx.onPanic(on=>{paused=!!on;clear();kick();});
  return session;
}
module.exports={wireGarage};
