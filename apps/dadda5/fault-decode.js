'use strict';
// Offline UDS ReportDTCByStatusMask response decoding only. No transport.
const REPORT_MASK=0x0D; // most-recent-test failed, pending, confirmed
const MAX_RECORDS=128;
const byte=x=>Number.isInteger(x)&&x>=0&&x<=255;
const hex=x=>('0'+x.toString(16)).slice(-2).toUpperCase();
function fail(reason,nrc){return Object.freeze({ok:false,reason,nrc:nrc===undefined?null:nrc,records:Object.freeze([])});}
function decodeDtcReply(input){
  // Complete, reassembled positive UDS payload, not CAN frames or TASU envelope.
  if(!Array.isArray(input)&&!(input instanceof Uint8Array))return fail('missing-or-invalid-reply');
  if(input.length<3||input.length>3+4*MAX_RECORDS)return fail('invalid-length');
  const data=Array.from(input);
  if(!data.every(byte))return fail('invalid-byte');
  if(data[0]===0x7F){
    return data.length===3&&data[1]===0x19?fail(data[2]===0x78?'response-pending':'negative-response',data[2]):fail('unexpected-response');
  }
  if(data[0]!==0x59||data[1]!==0x02)return fail('unexpected-response');
  if((data.length-3)%4!==0)return fail('truncated-record');
  const availability=data[2];
  if(!(availability&REPORT_MASK))return fail('requested-status-unsupported');
  const records=[],seen=new Set();
  for(let i=3;i<data.length;i+=4){
    const code=hex(data[i])+hex(data[i+1])+hex(data[i+2]),statusByte=data[i+3];
    // Until real BMW captures are verified, reject ambiguous placeholder values.
    if(code==='000000'||code==='FFFFFF')return fail('ambiguous-code');
    if((statusByte&~availability)!==0||!(statusByte&availability&REPORT_MASK))return fail('status-mask-mismatch');
    if(seen.has(code))return fail('duplicate-record');
    seen.add(code);
    // Garage Active: last diagnostic test reported failed. Stored: confirmed
    // memory and supported last-test-failed bit explicitly false.
    // A pending-only record or unknown current-test status is not "Stored".
    let status=null;
    if(availability&1){
      if(statusByte&1)status='Active';
      else if((availability&8)&&(statusByte&8))status='Stored';
    }
    const classification=status||(statusByte&4?'Pending / unclassified':'Unclassified');
    records.push(Object.freeze({code,statusByte,availability,status,classification}));
  }
  return Object.freeze({ok:true,availability,records:Object.freeze(records)});
}
module.exports={decodeDtcReply,REPORT_MASK,MAX_RECORDS};
