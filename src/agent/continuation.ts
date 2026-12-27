import type { Snapshot } from './experiment-memory.ts';
import { weights } from './experiment-memory.ts';
import { SPECTRAL_TARGETS } from './gis-primitives/math/spectral.ts';
import type { SpectralBandId } from './gis-primitives/types.ts';

export type Action =
  | { mode:'derive'|'text' }
  | { mode:'emphasize'|'switch'; view:'weights'|'surface'|'band'|'index'; band?:SpectralBandId; point?:string };

export function decide(s:Snapshot,q:string):Action {
  if(/只用文字|不用图/.test(q))return {mode:'text'};
  if(/新实验|重新采样|换数据|重画|重新画|另画|对照|换成|改成|改为|设为|调到|调成|增大|减小|提高|降低|更换|再画/.test(q))return {mode:'derive'};
  if(/公式含义|定义|什么意思|是什么/.test(q))return {mode:'text'};
  if(s.kind==='idw'){
    if(/牛眼|闭合|等值线/.test(q))return {mode:'switch',view:'surface'};
    if(/权重|最近|距离|这个点|选中|S\d+/i.test(q)){
      const point=q.match(/S\d+/i)?.[0].toUpperCase()??(/这个点|选中|该点/.test(q)?s.props.selectedSample:undefined);
      if(point&&!s.points.some(p=>p.id===point))return {mode:'text'};
      return {mode:'emphasize',view:'weights',point};
    }
  }else{
    if(/NDVI|归一化植被/i.test(q))return {mode:'switch',view:'index'};
    const band:SpectralBandId|undefined=/近红外|NIR/i.test(q)?'nir':/红光/.test(q)?'red':/绿光/.test(q)?'green':/蓝光/.test(q)?'blue':/短波红外2/.test(q)?'swir2':/短波红外1/.test(q)?'swir1':undefined;
    if(band||/这里|差多少|这一段|该波段/.test(q))return {mode:'emphasize',view:'band',band:band??s.props.observedBand??'nir'};
  }
  return {mode:'text'};
}

export function facts(s:Snapshot,q:string){
  const action=decide(s,q);
  const instruction=action.mode==='derive'?'只变更学生要求的参数，沿用实验数据。':'由前端处理原图，请用文字解释，勿重复出图。';
  if(s.kind==='spectral')return instruction+JSON.stringify({observedBand:s.props.observedBand,view:s.props.view,targets:s.props.targets.map(t=>{
    const {label,bands}=SPECTRAL_TARGETS[t];return {label,bands};
  }),customRed:s.props.customRed,customNir:s.props.customNir});
  const reading=weights(s);
  const top=s.points.map((p,i)=>({id:p.id,x:p.x,y:p.y,z:p.z,w:Number(reading.weights[i].toPrecision(10))}))
    .sort((a,b)=>b.w-a.w);
  const selected=action.mode==='emphasize'?top.find(p=>p.id===action.point):undefined;
  return instruction+JSON.stringify({power:s.props.power,probe:[s.props.probeX,s.props.probeY],
    count:top.length,estimate:Number(reading.value.toPrecision(10)),leading:top.slice(0,5),selected});
}
