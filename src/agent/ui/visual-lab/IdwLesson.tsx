import { useMemo, useState } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import { field, contours } from './surface-model';
import { type SamplePoint } from '../../../geostat-math';
import { normalizeStudy, samplesFor, scenes, type Study } from '../../gis-widgets/experiment';
import { idwLesson } from '../../gis-widgets/idw-lesson';
import type { IdwSurfaceProps } from '../../gis-widgets/types';
import type { idwPlans, IdwFocus } from '../../visual-plan';
import { PlotSvg } from '../primitives/PlotSvg';
import './idw-lesson.css';

type Props = {
  value: IdwSurfaceProps;
  study: Study;
  plan: typeof idwPlans[IdwFocus];
  change: (next: IdwSurfaceProps) => void;
};
type Reading = ReturnType<typeof idwLesson>;
const percent = (w:number) => (100*w).toFixed(1)+'%';
const nearColor = 'var(--study)';
const farColor = 'var(--far)';
const accent = 'var(--probe)';

function Share({fraction, left, right}: {fraction:number; left:string; right:string}) {
  return <div className="idw-share">
    <div className="field-row"><span>{left}　{percent(fraction)}</span><span>{right}　{percent(1-fraction)}</span></div>
    <div aria-hidden="true"><div style={{width:percent(fraction)}}/></div>
  </div>;
}

function Distance({reading, x}: {reading:Reading; x:number}) {
  const [left,right] = reading.rows;
  const probe = 36+(x-left.x)*248/(right.x-left.x);
  return <>
    <PlotSvg viewBox="0 0 320 112" role="img" aria-label="探针到左右观测点的真实距离">
      <path d="M36 61H284" stroke="currentColor" opacity=".45"/>
      {[left,right].map((p,i)=>{
        const cx = i ? 284 : 36;
        return <g key={p.id}>
          <circle cx={cx} cy="61" r="6" fill={i ? farColor : nearColor}/>
          <text x={cx} y="93" textAnchor="middle">{p.id} · {p.z}%</text>
          <text x={Math.max(32,Math.min(288,(cx+probe)/2))} y="26" textAnchor="middle">{p.distance} m</text>
        </g>;
      })}
      <path d={'M'+probe+' 38v34'} stroke={accent} strokeWidth="2"/>
      <circle cx={probe} cy="61" r="5" fill={accent} stroke="var(--panel)" strokeWidth="1.5"/>
    </PlotSvg>
    <Share fraction={left.weight} left="S1" right="S2"/>
  </>;
}

// A fixed scale makes the surfaces before and after removing a point comparable.
function surface(points:SamplePoint[], power:number, peak:boolean) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=101;
  const ctx=canvas.getContext('2d');
  if (!ctx) return undefined;
  const values=points.map(p=>p.z);
  const lo=Math.min(...values),hi=Math.max(...values);
  const grid=field(power,100,points);
  const image=ctx.createImageData(101,101);
  grid.data.forEach((z,i)=>{
    // Clamp only round-off at the observed extrema, including constant fields.
    const t=Math.max(lo,Math.min(hi,z))/100;
    image.data.set([248-240*t,239-181*t,196-130*t,255],4*i);
  });
  ctx.putImageData(image,0,0);
  const lowCenter=peak && points[4]?.z===lo;
  const levels=lowCenter ? [25,35] : [35,45];
  return {url:canvas.toDataURL(), levels, paths:lo===hi ? [] : contours(grid,levels).paths};
}

function MapView({value, reading, raster, change, pick}: {
  value:IdwSurfaceProps; reading:Reading; raster?:ReturnType<typeof surface>; change:Props['change']; pick:(i:number)=>void;
}) {
  const X=(x:number)=>50+2.2*x, Y=(y:number)=>224-2.2*y;
  const px=X(value.probeX),py=Y(value.probeY);
  const density=value.focus==='density';
  const peak=raster && value.study?.scene==='peak';
  const labels=value.study?.scene==='symmetric' && !raster && !density;
  return <PlotSvg viewBox="0 0 320 234" role="img" aria-label="等比例样点图，橙色探针，横纵均为一百米"
    onPointerDown={event=>{
      const matrix=event.currentTarget.getScreenCTM();
      if(!matrix) return;
      const pos=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
      const probeX=Math.round((pos.x-50)/2.2),probeY=Math.round((224-pos.y)/2.2);
      if(probeX>=0 && probeX<=100 && probeY>=0 && probeY<=100)change({...value,probeX,probeY});
    }}>
    {raster && <>
      {/* Pixel centres at x,y = 0…100 coincide with sample coordinates. */}
      <image href={raster.url} x="48.9" y="2.9" width="222.2" height="222.2"/>
      {peak && <path d="M160 48L226 114L160 180L94 114Z" fill="none" stroke="#183c43" strokeDasharray="4 3"/>}
      <g transform="translate(50 4) scale(0.6111111111)" fill="none" strokeLinecap="round">
        {raster.paths.map((d,i)=>d && <path key={i} d={d} stroke={i?'white':'#173c46'} strokeWidth="2.2"/>)}
      </g>
    </>}
    {density && <><rect x="160" y="4" width="110" height="220" fill={farColor} opacity=".08"/>
      <path d="M160 4V224" stroke="currentColor" strokeDasharray="3 5" opacity=".45"/>
      <text x="104" y="29" textAnchor="middle">左半区</text><text x="216" y="29" textAnchor="middle">右半区</text></>}
    {reading.equal && !raster && reading.nearest.distance<=50 && <circle cx={px} cy={py} r={reading.nearest.distance*2.2} stroke="currentColor" opacity=".24" fill="none"/>}
    {!raster && reading.rows.slice().sort((a,b)=>b.weight-a.weight).slice(0,5).map(row=>
      <line key={row.id} x1={px} y1={py} x2={X(row.x)} y2={Y(row.y)} stroke={density && row.x>50 ? farColor : nearColor} strokeWidth="1.5"/>)}
    {reading.rows.map((row,index)=>{
      const cx=X(row.x),cy=Y(row.y);
      const dx=row.x===50 ? 0 : row.x<50 ? -14 : 14;
      const labelY=cy+(dx?5:row.y>50?-14:25);
      const nearProbe=Math.abs(py-labelY+5)<17 && Math.abs(px-cx-2.3*dx)<32;
      return <g key={row.id} onPointerDown={e=>{e.stopPropagation();pick(index)}}>
        <circle cx={cx} cy={cy} r={reading.rows.length>10?4:6}
          fill={raster ? '#153842' : density && row.x>50 ? farColor : nearColor} stroke="var(--panel)" strokeWidth="1.4">
          <title>{row.id} · {row.z}%</title>
        </circle>
        {peak && index<4 && <text x={cx+dx*1.05} y={nearProbe ? cy+(py<cy?26:-16) : labelY} pointerEvents="none"
          textAnchor={dx<0?'end':dx>0?'start':'middle'} style={{fill:'#12343d',stroke:'#fff',strokeWidth:3,paintOrder:'stroke'}}>{row.z}%</text>}
        {labels && <text x={cx+dx} y={nearProbe ? cy+(py<cy?26:-16) : labelY} pointerEvents="none" textAnchor={dx<0?'end':dx>0?'start':'middle'}>{row.id} · {row.z}%</text>}
      </g>;
    })}
    <circle cx={px} cy={py} r={reading.exact?10:6} fill={reading.exact?'none':accent}
      stroke={reading.exact?accent:'var(--panel)'} strokeWidth="2" pointerEvents="none"/>
  </PlotSvg>;
}

export function IdwLesson({value,study,plan,change}:Props) {
  const pick=(index:number)=>change({...value,selectedSample:'S'+(index+1)});
  const [history,save]=useState<Study[]>([]);
  const points=useMemo(()=>samplesFor(study),[study]);
  const reading=idwLesson(value,study,points);
  const {rows,nearest,equal,reason}=reading;
  const point=points.find(p=>p.id===value.selectedSample) ?? points[0];
  const isSurface=plan.relationship==='localExtremum';
  const raster=useMemo(()=>isSurface ? surface(points,value.power,study.scene==='peak') : undefined,[points,value.power,isSurface,study.scene]);
  const pair=study.scene==='pair' && value.probeY===50 && value.probeX>=20 && value.probeX<=50;
  const compactDistance=pair && plan.relationship==='inverseDistance';
  const power=plan.relationship==='powerRatio';
  const hand=plan.relationship==='weightedMean';
  const density=plan.relationship==='groupShare';
  const subset=(isSurface && study.scene==='peak') || (density && study.scene==='cluster');
  const update=(next:Study)=>change({...value,study:next,
    selectedSample:next.scene===study.scene&&next.count===study.count?value.selectedSample:undefined});
  function edit(z:number) {
    save([...history.slice(-19),study]);
    update({...study,auto:false,edits:{...study.edits,[point.id]:z}});
  }
  const observation=<TactileSlider label={point.id+' 含水量'} value={point.z} min={0} max={100} step={1}
    valueText={point.z+'%'} onChange={edit}/>;
  const exponent=<TactileSlider label="幂指数 p" value={value.power} min={1} max={4} step={0.1}
    valueText={String(value.power)} onChange={power=>change({...value,power})}/>;
  const east=<TactileSlider label="探针 X" value={value.probeX} min={compactDistance?20:0} max={compactDistance?50:100} step={1}
    valueText={value.probeX+' m'} onChange={probeX=>change({...value,probeX})}/>;
  const control=subset ? <button className="idw-action" onClick={()=>{
    save([]);update(normalizeStudy({...study,reduced:!study.reduced}));
  }}>{study.reduced?'恢复':'移除'}{density?'右侧两个邻点':'中心样点'}</button>
    : plan.control==='observation' ? observation : plan.control==='probeX' ? east : exponent;
  return <div className="field-study idw-lesson" data-focus={value.focus}>
    <div className="idw-key">{power ? '固定探针和观测值，比较 '+nearest.id+' 的权重' :
      isSurface ? (study.scene==='peak' ? (rows[4]?'中心 '+rows[4].z+'%':'已移除中心点')+' · 虚线外为外推区' : '全域 IDW')+' · p = '+value.power :
      equal ? '各点距橙色探针均为 '+nearest.distance.toFixed(1)+' m' :
      '橙色为探针 · '+(rows.length>5?'仅连最近五点':'连线表示距离')+'，p = '+value.power}</div>
    {power ? <>
      <p>{pair ? rows.map(r=>r.id+' '+r.z+'%（'+r.distance+' m）').join('　') :
        nearest.id+'　观测 '+nearest.z+'%　距离 '+nearest.distance.toFixed(1)+' m'}</p>
      <Share fraction={nearest.reference} left={'参考 p = '+value.referencePower} right="其余"/>
      <Share fraction={nearest.weight} left={'当前 p = '+value.power} right="其余"/>
    </> : compactDistance ? <Distance reading={reading} x={value.probeX}/> :
      <MapView value={value} reading={reading} raster={raster} change={change} pick={pick}/>}
    {raster && <div className="idw-key">
      <div className="idw-scale">0% <span/> 100%</div>
      橙点为探针{raster.paths[0] && '　深线 '+raster.levels[0]+'%'}{raster.paths[1] && '　白线 '+raster.levels[1]+'%'}
    </div>}
    {density && <Share fraction={1-reading.share} left="左区" right="右区"/>}
    {density && study.scene==='cluster' && <div>左侧观测 {rows[0].z}%　右侧 {rows.slice(1).map(r=>r.z+'%').join('、')}</div>}
    {hand && equal && rows.length<=5 && <div className="idw-sum">({rows.map(p=>p.z).join(' + ')}) ÷ {rows.length}</div>}
    {hand && !equal && <p>按各点权重乘以观测值后求和。展开下方明细核对每一项。</p>}
    <output>探针估值　<strong>{reading.value.toFixed(2)}%</strong></output>
    {control}
    <p>{reason}</p>
    {power && equal && <button className="idw-action" onClick={()=>change({...value,probeX:value.probeX>50?value.probeX-10:value.probeX+10})}>把探针移开 10 m</button>}
    <details open={value.showWeights}><summary>核对 {rows.length} 个样点的权重</summary>
      <table><thead><tr><th>样点</th><th>距离 m</th><th>观测</th><th>权重</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.id}><td>{row.id}</td><td>{row.distance.toFixed(2)}</td><td>{row.z}%</td><td>{percent(row.weight)}</td></tr>)}</tbody>
      </table>
    </details>
    <details><summary>调整样点与探针 · {scenes[study.scene]}</summary>
      <div className="field-row">
        <select aria-label="模拟样点场景" value={study.scene} onChange={e=>{
          save([]);update(normalizeStudy({scene:e.target.value,seed:study.seed}));
        }}>{Object.entries(scenes).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select>
        <select aria-label="选择样点" value={point.id} onChange={e=>pick(e.target.selectedIndex)}>
          {points.map(p=><option key={p.id}>{p.id}</option>)}</select>
        <button disabled={!history.length} onClick={()=>{update(history.at(-1)!);save(history.slice(0,-1))}}>撤销</button>
        <button onClick={()=>{save([]);update({...study,edits:{},auto:false})}}>还原观测值</button>
      </div>
      {control!==observation && observation}
      {control!==exponent && exponent}
      {control!==east && east}
      <TactileSlider label="探针 Y" min={0} max={100} step={1} value={value.probeY}
        valueText={value.probeY+' m'} onChange={probeY=>change({...value,probeY})}/>
    </details>
  </div>;
}
