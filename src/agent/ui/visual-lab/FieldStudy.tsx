import { useMemo, useState } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import { estimateIDW } from '../../../geostat-math';
import { PlotSvg } from '../primitives/PlotSvg';
import type { IdwSurfaceProps, VariogramCurveProps } from '../../gis-widgets/types';
import { analysisFor, gamma, loss, normalizeStudy, scenes, type Study } from '../../gis-widgets/experiment';
import './study.css';

type Experiment = IdwSurfaceProps | VariogramCurveProps;
export function FieldStudy({value, change}: {value:Experiment; change:(p:Experiment)=>void}) {
  const s=value.study!;
  const [selected,pick]=useState(0);
  const [history,save]=useState<Study[]>([]);
  const {points,bins,bin,auto}=analysisFor(s);
  const point=points[selected]??points[0];
  const example=bin.items[0];
  const idw='power' in value?value:null;
  const estimate=idw && estimateIDW(idw.probeX,idw.probeY,points,idw.power);
  const power=idw?.power;
  const surface=useMemo(()=>{
    if(!power) return null;
    const canvas=document.createElement('canvas');
    canvas.width=96; canvas.height=96;
    const ctx=canvas.getContext('2d')!;
    for(let y=0;y<96;y++) for(let x=0;x<96;x++){
      const z=estimateIDW(x*100/95,100-y*100/95,points,power).value;
      ctx.fillStyle=shade(z);
      ctx.fillRect(x,y,1,1);
    }
    return canvas.toDataURL();
  },[points,power]);
  const model=s.manual??{range:50,nugget:12,partialSill:75};

  const max=Math.ceil(Math.max(100,...bins.map(b=>b.g),model.nugget+model.partialSill,
    auto?auto.nugget+auto.partialSill:0)/20)*20;
  const X=(h:number)=>40+h*1.78, Y=(g:number)=>142-118*g/max;
  const curve=(m:typeof model)=>Array.from({length:151},(_,h)=>
    (h?'L':'M')+X(h)+' '+Y(h?gamma(h,m):m.nugget)).join(' ');
  const rms=(m:typeof model)=>Math.sqrt(loss(bins,m)/(points.length*(points.length-1)/2)).toFixed(2);
  const update=(study:Study)=>change('range' in value ? {...value,study,range:study.manual!.range} : {...value,study});
  const px=(x:number)=>60+2*x,py=(y:number)=>207-2*y;
  function shade(z:number){return 'hsl('+(38+z*1.7)+' 45% '+(78-z*.46)+'%)'}
  function edit(z:number){
    save([...history.slice(-19),s]);
    update({...s,auto:false,edits:{...s.edits,[point.id]:z}});
  }
  return <div className="field-study">
    <div className="field-row">
      <select aria-label="模拟样点场景" value={s.scene} onChange={e=>{
        save([]);pick(0);update(normalizeStudy({scene:e.target.value,seed:s.seed}));
      }}>{Object.entries(scenes).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select>
      <span>{points.length} 点 · 模拟含水量 %</span>
    </div>
    <PlotSvg viewBox="0 0 320 230" aria-label="模拟样点分布，水平与竖直方向均为一百米，等比例显示">
      <rect x="60" y="7" width="200" height="200" fill="currentColor" opacity=".045"/>
      {surface && <image href={surface} x="60" y="7" width="200" height="200" preserveAspectRatio="none"/>}
      {!idw && bin.items.slice(0,5).map(({a,b})=><line key={a.id+b.id} x1={px(a.x)} y1={py(a.y)} x2={px(b.x)} y2={py(b.y)} stroke="currentColor" strokeDasharray="4 2"/>)}
      {points.map((p,i)=><circle key={p.id} cx={px(p.x)} cy={py(p.y)} r={p===point?6:4}
        fill={shade(p.z)} stroke={p===point?'currentColor':'#284e50'} strokeWidth={p===point?2:1}
        onClick={()=>pick(i)}><title>{p.id} · {p.z}%</title></circle>)}
      {idw && <circle cx={px(idw.probeX)} cy={py(idw.probeY)} r="6" fill="#b33836" stroke="white" strokeWidth="2"/>}
      <text x="16" y="226">低</text>
      {[0,20,40,60,80,100].map((z,i)=><rect key={z} x={35+10*i} y={216} width="10" height="9" fill={shade(z)}/>)}
      <text x="99" y="226">高</text><text x="304" y="226" textAnchor="end">100 × 100 m · 等比例</text>
    </PlotSvg>
    <details open={selected!==0}><summary>修改样点 · {point.id}　{point.z}%</summary>
      <div className="field-row"><select aria-label="选择样点" value={point.id} onChange={e=>pick(e.target.selectedIndex)}>
        {points.map(p=><option key={p.id}>{p.id}</option>)}</select>
        <button disabled={!history.length} onClick={()=>{update(history.at(-1)!);save(history.slice(0,-1))}}>撤销</button>
        <button onClick={()=>{save([]);update({...s,edits:{},auto:false})}}>还原观测值</button></div>
      <TactileSlider label="含水量" value={point.z} min={0} max={100} step={1} valueText={point.z+'%'} onChange={edit}/>
    </details>
    {idw && estimate ? <>
      <strong>红点估值 {estimate.value.toFixed(2)}%</strong>
      {(['power','probeX','probeY'] as const).map(k=><TactileSlider key={k}
        label={{power:'幂指数',probeX:'探针 X',probeY:'探针 Y'}[k]} value={idw[k]}
        min={k==='power'?1:0} max={k==='power'?4:100} step={k==='power'?.1:1}
        valueText={String(idw[k])} onChange={v=>change({...idw,[k]:v})}/>)}
      <details open={idw.showWeights}><summary>样点贡献 · 按权重排序</summary>
        <table><thead><tr><th>样点</th><th>观测值</th><th>权重</th></tr></thead>
        <tbody>{points.map((p,i)=>({...p,w:estimate.weights[i]})).sort((a,b)=>b.w-a.w).map(p=>
          <tr key={p.id}><td>{p.id}</td><td>{p.z}%</td><td>{(100*p.w).toFixed(2)}%</td></tr>)}</tbody></table>
      </details>
    </> : <>
      <PlotSvg viewBox="0 0 320 168" aria-label="经验半变异点与球状曲线">
        <text x="40" y="15">半变异值（百分点²）</text>
        {[0,max/2,max].map(v=><g key={v}><text x="36" y={Y(v)+4} textAnchor="end">{v}</text>
          <path d={'M40 '+Y(v)+'h267'} stroke="currentColor" opacity=".14"/></g>)}
        {[0,40,80,120].map(h=><text key={h} x={X(h)} y={160}>{h}</text>)}
        <text x="309" y="160" textAnchor="end">m</text>
        <path d={curve(model)} stroke="var(--study)" strokeWidth="2" fill="none"/>
        {model.nugget>0 && <circle cx="40" cy={Y(model.nugget)} r="3" stroke="var(--study)" fill="var(--panel)"/>}
        <circle cx="40" cy="142" r="2" fill="var(--study)"/>
        {auto && <path d={curve(auto)} fill="none" stroke="currentColor" strokeDasharray="5 3" strokeWidth="2"/>}
        {bins.map(b=><circle key={b.k} cx={X(b.h)} cy={Y(b.g)} r={b===bin?6:3.6}
          fill={b===bin?'#dc6c26':'currentColor'} onClick={()=>update({...s,group:b.k})}>
          <title>{b.h.toFixed(1)} m · {b.n} 对</title></circle>)}
      </PlotSvg>
      <div className="field-row"><select aria-label="距离组" value={bin.k} onChange={e=>update({...s,group:+e.target.value})}>
        {bins.map(b=><option key={b.k} value={b.k}>{8*b.k}–{8*(b.k+1)} m · {b.n} 对</option>)}
      </select><strong>经验值 {bin.g.toFixed(2)}</strong></div>
      <details><summary>点对如何得到这个值？</summary>
        上图画出本组前 {Math.min(5,bin.n)} 对。横坐标为平均距离 {bin.h.toFixed(1)} m。
        <p>{example.a.id} 与 {example.b.id} 的贡献为 ({example.a.z} − {example.b.z})² / 2 = {example.g}。</p>
        本组贡献之和 {(bin.g*bin.n).toFixed(2)} ÷ {bin.n} = {bin.g.toFixed(2)}。距离组含左端，不含右端。
      </details>
      <div className="field-row"><span style={{color:'var(--study)'}}>实线 · 手调</span>
        <button aria-pressed={!!s.auto} onClick={()=>update({...s,auto:!s.auto})}>{s.auto?'关闭对照':'自动拟合'}</button></div>
      {model.partialSill===0 && <p>偏基台为零，正距离上的曲线是常数，无法据此确定变程。</p>}
      {s.auto && (auto?<div aria-live="polite">虚线 · {auto.range<=bins[0].h||auto.range===150||auto.partialSill<1e-6?'变程难以确定':('变程 '+auto.range+' m')}，块金 {auto.nugget.toFixed(1)}，基台 {(auto.nugget+auto.partialSill).toFixed(1)}。
        <br/>加权均方根残差　手调 {rms(model)} / 自动 {rms(auto)}。残差不代表预测精度。</div>:<p>观测值恒定或有效距离组不足，无法可靠拟合。</p>)}
      {(['range','nugget','partialSill'] as const).map(k=><TactileSlider key={k}
        label={{range:'变程 m',nugget:'块金',partialSill:'偏基台'}[k]}
        min={k==='range'?1:0} max={k==='range'?150:Math.max(200,model[k],Math.ceil(Math.max(...bins.map(b=>b.g))))}
        step={1} value={model[k]} valueText={String(model[k])}
        onChange={v=>update({...s,manual:{...model,[k]:v}})}/>)}
    </>}
  </div>
}
