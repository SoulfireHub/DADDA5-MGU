'use strict';
// Standard OBD current-data only. No discovery, writes, sessions or fault clearing.
const specs=Object.freeze({
  0x04:['load','%',1,a=>a[0]*100/255],
  0x0B:['manifoldAbsolute','psi',1,a=>a[0]*0.145037738],
  0x0F:['intake','F',1,a=>(a[0]-40)*1.8+32],
  0x11:['throttle','%',1,a=>a[0]*100/255],
  0x33:['barometric','psi',1,a=>a[0]*0.145037738],
  0x42:['moduleVoltage','V',2,a=>(a[0]*256+a[1])/1000]
});
function decode(pid,reply){
 const s=specs[pid];
 if(!s||!reply||reply.length!==2+s[2]||reply[0]!==0x41||reply[1]!==pid)return null;
 const a=Array.from(reply).slice(2);
 if(!a.every(v=>Number.isInteger(v)&&v>=0&&v<=255))return null;
 return {key:s[0],unit:s[1],value:s[3](a)};
}
async function read(link,address,pid){
 if(!Object.prototype.hasOwnProperty.call(specs,pid)||!Number.isInteger(address)||address<0||address>255||address===0xDF)throw Error('Unapproved diagnostic request');
 return decode(pid,await link.physical(address,0x01,[pid],1500));
}
module.exports={decode,read};
