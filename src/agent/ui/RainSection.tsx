import {useId} from 'react';
import {TactileSlider} from '../../ui/TactileSlider';
import {budget} from '../gis-diagrams/rain-budget';
import './rain-section.css';

const fmt=(v:number)=>Number(v.toFixed(2)).toString();

export function RainSection({hard,initial,change,commit}:{hard:number;initial:number;change:(n:number)=>void;commit?:(n:number)=>void}){
  const id=useId();
  const {runoff,infiltration,storage}=budget(hard);
  const x=3*(100-hard);
  const base=3*(100-initial);
  const amount=(a:number,b:number)=>fmt((a*(100-hard)+b*hard)/100);
  return <div className="rain-section" data-hard={hard}>
    <div className="rain-kicker">教学算例 · 同一场雨 30 mm</div>
    <svg viewBox="0 0 300 162" role="img" aria-label={'左侧透水地面占'+(100-hard)+'%，右侧不透水铺装占'+hard+'%'}>
      <defs>
        <pattern id={id+'pavers'} width="30" height="13" patternUnits="userSpaceOnUse" y="69">
          <rect width="30" height="13" fill="#6a7883"/>
          <path d="M0 1H30M1 1V13" stroke="#c5d0d6" fill="none" strokeWidth="1.5"/>
        </pattern>
        <pattern id={id+'soil'} width="19" height="13" patternUnits="userSpaceOnUse">
          <path d="M2 5l4 -1m5 5h3" stroke="currentColor" opacity=".18"/>
        </pattern>
        <marker id={id+'tip'} orient="auto" markerWidth="5" markerHeight="6" refX="5" refY="3">
          <path d="M0 0L5 3 0 6Z" fill="var(--accent)"/>
        </marker>
      </defs>
      <path fill="#aa804d" opacity=".19" d="M0 74H300V162H0Z"/>
      <path fill="#986640" opacity=".21" d="M0 74H300V97Q205 90 137 101T0 96Z"/>
      <path fill="#5894b5" opacity=".18" d={'M0 78H'+x+'V146H0Z'}/>
      <path fill={'url(#'+id+'soil)'} d="M0 74H300V162H0Z"/>
      {Array.from({length:15},(_,i)=><path key={i} stroke="#609dbb" strokeLinecap="round" strokeWidth="1.7"
        d={'M'+(9+20*i)+' '+(3+i%3*5)+'v12m0 7v5'}/>)}
      <path stroke="#639566" strokeWidth="5" d={'M0 72H'+x}/>
      <rect x={x} width={300-x} y="69" height="13" fill={'url(#'+id+'pavers)'}/>
      {Array.from({length:Math.floor(x/16)},(_,i)=><path key={i} stroke="#59865b" fill="none" d={'M'+(7+i*16)+' 70l-5 -8m5 8l3 -11'}/>)}
      <path d={'M'+base+' 65V155'} stroke="currentColor" strokeDasharray="2 4" opacity=".6"/>
      <g stroke="var(--accent)" fill="none" strokeWidth="2.3" markerEnd={'url(#'+id+'tip)'}>
        {hard<100&&Array.from({length:Math.max(1,Math.floor(x/44))},(_,i)=>{
          const px=x*(i+.5)/Math.max(1,Math.floor(x/44));
          return <path key={i} data-infiltration="" d={'M'+px+' 79v61'}/>;
        })}
        <path d="M22 48H282" strokeWidth={1.4+runoff/14}/>
      </g>
      <path fill="#438fb5" opacity=".85" d="M110 62Q144 76 185 62Z"/>
    </svg>
    <div className="rain-key"><span>透水地面 {100-hard}%</span><span>不透水铺装 {hard}%</span></div>
    <div onPointerUp={()=>commit?.(hard)} onPointerCancel={()=>commit?.(hard)}
      onKeyUp={()=>commit?.(hard)} onBlur={()=>commit?.(hard)}>
      <TactileSlider label="硬化面积占比" min={0} max={100} step={1} value={hard} valueText={hard+'%'} onChange={change}/>
    </div>
    <output aria-live="polite"><span>→ 径流 <b>{fmt(runoff)}</b> mm</span><span>↓ 入渗 <b>{fmt(infiltration)}</b> mm</span></output>
    <div className="rain-key"><span>虚线标出初始边界 · 箭头示意方向</span><button type="button" onClick={()=>{change(initial);commit?.(initial)}}>复位</button></div>
    <details>
      <summary>算一算，30 mm 的雨去了哪里？</summary>
      <p>按全区面积折算水深。假设短时均匀降雨，初始地面无水，两区独立排水，忽略蒸发、截留和外来水。</p>
      <p>每行依次为透水区和铺装区的假设水深，按各自面积占比加权（mm）。</p>
      {([['径流',8,29],['入渗',20,0],['暂存增加',2,1]] as const).map(([key,a,b])=>
        <div key={key}>{key}　{a} × {100-hard}% + {b} × {hard}% = {amount(a,b)}</div>)}
      <p>{fmt(runoff)} + {fmt(infiltration)} + {fmt(storage)} = 30 mm</p>
      小水洼表示期末地表暂存。算例不用于预测实际洪水或积水深度。
    </details>
  </div>;
}
