// Single event, no lateral run-on. All depths normalized by total area.
// The fractions describe this teaching scenario only, never a calibrated forecast.
export function budget(hard:number, rain=30){
  if(!Number.isInteger(hard)||hard<0||hard>100||!Number.isFinite(rain)||rain<0||rain>30)
    throw new RangeError('超出教学算例范围');
  const f=hard/100;
  const runoff=rain*((1-f)*8+f*29)/30;
  const infiltration=rain*(1-f)*20/30;
  const storage=rain*((1-f)*2+f)/30;
  if(Math.abs(runoff+infiltration+storage-rain)>1e-9)throw new Error('水量不守恒');
  return {rain,runoff,infiltration,storage};
}
export function waterTruth(hard:number){
  const {runoff,infiltration,storage}=budget(hard);
  return '教学假设：降雨30 mm，硬化'+hard+'%，全区等效水深（mm）：径流'+runoff.toFixed(2)+'，入渗'+infiltration.toFixed(2)+'，暂存增加'+storage.toFixed(2)+'。不能推断积水深度。';
}
