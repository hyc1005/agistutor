import { useMemo } from 'react';
import { type IdwSnapshot, weights } from '../experiment-memory';
import { field, contours } from './visual-lab/surface-model';
import { examine, shownLevels } from './visual-lab/enclosure';

export function IdwEvidence({s,point,surface}:{s:IdwSnapshot;point?:string;surface:boolean}){
  const {probeX:x,probeY:y,power}=s.props;
  const result=weights(s);
  const ring=useMemo(()=>surface?examine(s.points,power,true):undefined,[s,surface,power]);
  const openLines=useMemo(()=>{
    if(!surface||ring)return;
    const zs=s.points.map(p=>p.z),lo=Math.min(...zs),hi=Math.max(...zs);
    if(lo===hi)return;
    const levels=shownLevels(lo,hi);
    return {levels,paths:contours(field(power,100,s.points),levels).paths};
  },[surface,ring,s,power]);
  const rows=s.points.map((p,i)=>({...p,d:Math.hypot(p.x-x,p.y-y),w:result.weights[i]})).sort((a,b)=>b.w-a.w);
  const selected=rows.find(p=>p.id===point)??rows[0];
  const shown=[selected,...rows.filter(p=>p!==selected).slice(0,3)];
  const unit=s.props.study?'%':'';
  const accent='var(--study, #398d83)';
  const pair=!surface && rows.length===2 && rows.every(p=>p.y===y) && x>=Math.min(...rows.map(p=>p.x)) && x<=Math.max(...rows.map(p=>p.x));
  const left=Math.min(...rows.map(p=>p.x));
  const pairX=(v:number)=>28+(v-left)*264/(Math.abs(rows[0].x-rows[1].x)||1);
  return <>
    <strong>{surface?'这里能看到闭合等值线吗？':selected.id+' 的权重从哪里来？'}</strong>
    {pair?<svg viewBox="0 0 320 114" width="100%" role="img" aria-label="探针到两个样点的距离">
      {rows.map(p=><g key={p.id}>
        <path d={'M'+pairX(p.x)+' 54H'+pairX(x)} stroke={selected===p?accent:'currentColor'} strokeWidth={selected===p?4:2}/>
        <circle cx={pairX(p.x)} cy={54} r="6" fill={selected===p?accent:'currentColor'}/>
        <text x={pairX(p.x)} y="90" fontSize="18" fill="currentColor" textAnchor="middle">{p.id}</text>
        <text x={p.x===left?70:250} y="25" fontSize="18" fill="currentColor" textAnchor="middle">{+p.d.toFixed(2)} m</text>
      </g>)}
      <circle cx={pairX(x)} cy={54} r="9" fill="none" stroke="#d88739" strokeWidth="4"/>
    </svg>:<svg viewBox="-10 -10 380 380" width="100%" role="img" aria-label={surface?'原样点与所检等值线':'样点及其到探针的距离'}>
      <rect width="360" height="360" fill="currentColor" opacity=".05"/>
      {openLines?.paths.map((path,i)=><path key={i} d={path} stroke="currentColor" strokeWidth="2" opacity=".6" fill="none"/>)}
      {ring&&<><path d={ring.path} fill="none" stroke={accent} strokeWidth="3"/>
        <path d={'M0 '+(100-ring.y)*3.6+'h360'} stroke="currentColor" strokeDasharray="6 6" strokeWidth="2"/></>}
      {!surface&&shown.map(p=><line key={p.id} x1={x*3.6} y1={(100-y)*3.6} x2={p.x*3.6} y2={(100-p.y)*3.6} stroke={p===selected?accent:'currentColor'} strokeWidth={p===selected?4:1.5}/>)}
      {rows.map(p=><circle key={p.id} cx={p.x*3.6} cy={(100-p.y)*3.6} r={(surface?ring?.peak.id===p.id:p===selected)?8:4} fill={(surface?ring?.peak.id===p.id:p===selected)?accent:'currentColor'}/>)}
      {!surface&&<circle cx={x*3.6} cy={(100-y)*3.6} r="9" stroke="#d88739" fill="none" strokeWidth="4"/>}
    </svg>}
    {surface?ring?<><p>{ring.peak.id} 附近出现围合区域 · 等值线 {+ring.level.toFixed(2)}{unit}。图中虚线为剖面位置。</p>
      <svg width="100%" viewBox="-2 -5 304 110" aria-label="东西向剖面 · 固定纵轴零至一百" role="img">
        <path d={'M0 '+(100-ring.level)+'h300'} stroke="currentColor" strokeDasharray="5 5"/>
        <polyline points={Array.from(ring.row,(z,i)=>i*3+','+(100-z)).join(' ')} fill="none" stroke={accent} strokeWidth="3"/>
      </svg><p>剖面从西向东，纵轴 0–100{unit}，虚线为等值线对应数值。{rows.length===2?'只有两点，连线外均为外推。':''}闭合线不能证明真实边界。</p></>:<p>{openLines?'图示等值线 '+openLines.levels.map(v=>+v.toFixed(2)+unit).join('、')+'。所示阈值未确认围住唯一全局极值的闭合线。这项检查只覆盖选定阈值。':'各点观测值相同，插值面没有局部起伏。'}</p>:
      <><p>橙圈为探针 · p = {power}。{rows.length>4?'仅列选中点和其余权重最大的三点。':''}</p>
        {shown.map(p=><div key={p.id}>{p.id} · 距离 {+p.d.toFixed(2)}{unit?' m':''} · 权重 {(100*p.w).toFixed(1)}%
          <div style={{height:5,width:p.w*100+'%',background:p===selected?accent:'currentColor'}}/></div>)}
        <p>{rows[0].d<1e-6?'探针命中样点，直接取该点观测值。':'先算每点距离的负幂，再除以这些数的总和。'}</p>
      </>}
  </>;
}
