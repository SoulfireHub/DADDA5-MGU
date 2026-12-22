'use strict';
// Prepare (never send) an odometer-only batch for explicit owner review.
// The real importer is the signed-in Garage connector, not a public endpoint.
const crypto=require('crypto');
function prepareOdometerBatch(vehicle,now){
  now=now===undefined?Date.now():now;
  const s=vehicle.snapshot('odo');
  if(!s||!Number.isInteger(s.value)||s.value<0||s.value>=16777215||
     !Number.isFinite(s.observedAt)||!Number.isFinite(now)||
     now-s.observedAt<0||now-s.observedAt>30000)return null;
  return {
    schemaVersion:1,source:'DADDA 5 Garage',mode:'vehicle',
    batchId:'d5-'+crypto.randomBytes(16).toString('hex'),
    observedAt:new Date(s.observedAt).toISOString(),
    odometer:{unit:'km',value:s.value}
  };
}
module.exports={prepareOdometerBatch};
