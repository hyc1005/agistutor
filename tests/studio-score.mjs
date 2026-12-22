// Calibrated 2026-12-22 against human visual review of Stage C drafts
// (standard ~5/10 -> <60/hard-fail clipped; refine ~7/10 -> ~70 < 80 pass line;
// visual craft: layout/hierarchy/distance|legibility now carries 45–50% weight).
export const calibration={
  date:'2026-12-22',
  thresholds:{pass:80,excellent:90},
  anchors:{standardClipped:50,refineVisualClutter:70},
};
export const profiles={
  presentation:{intent:20,gis:20,standards:10,layout:15,hierarchy:15,distance:20},
  publication:{intent:20,gis:20,sources:5,units:5,dimensions:5,layout:15,hierarchy:15,legibility:15}
};
const hard=['wrongTarget','fabricated','wrongProjection','blank','clipped'];
export function score(purpose,review={}){
  const weights=profiles[purpose];
  if(!weights)throw Error('unknown purpose');
  const failed=hard.filter(k=>review[k]===true);
  if(failed.length)return {grade:'不合格',failed};
  let points=0,assessed=0;
  for(const [key,w] of Object.entries(weights)){
    const value=review[key];
    if(value==null)continue;
    if(!Number.isFinite(value)||value<0||value>1)throw Error('invalid rating '+key);
    points+=w*value;
    assessed+=w;
  }
  if(assessed!==100||hard.some(k=>review[k]!==false))return {grade:'待评',assessed};
  return {grade:points>=90?'优秀':points>=80?'合格':'不合格',points:Math.round(points*10)/10,assessed};
}
export function metrics(run){
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const total=sum(run.turns);
  const files=run.artifacts.map(a=>sum(run.turns.slice(0,a.turn))+a.ms);
  const tokens=[0,1,2].map(i=>run.requests.length&&run.requests.every(r=>Number.isFinite(r.usage?.[i]))?
    sum(run.requests.map(r=>r.usage[i])):'—');
  return {total:Math.max(total,...files),first:files.length?Math.min(...files):null,
    modelMs:run.requests.every(r=>Number.isFinite(r.ms))?sum(run.requests.map(r=>r.ms)):null,tokens};
}
