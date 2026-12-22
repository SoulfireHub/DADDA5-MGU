'use strict';
const assert=require('assert');
const {decode,read}=require('../apps/dadda5/obd-read');
(async()=>{
 assert.equal(decode(0x0F,[0x41,0x0F,70]).value,86);
 assert.equal(decode(0x11,[0x41,0x11,255]).value,100);
 assert.equal(decode(0x42,[0x41,0x42,0x36,0xB0]).value,14);
 assert.equal(decode(0x0B,[0x7F,1,0x31]),null);
 assert.equal(decode(0x0B,[0x41,0x0B]),null);
 let calls=0;
 const link={physical:async(...args)=>{calls++;assert.deepEqual(args,[0x12,1,[0x0F],1500]);return [0x41,0x0F,70];}};
 assert.equal((await read(link,0x12,0x0F)).value,86);
 await assert.rejects(read(link,0xDF,0x0F));
 await assert.rejects(read(link,0x12,0x99));
 assert.equal(calls,1);
 console.log('OBD decoder tests passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
