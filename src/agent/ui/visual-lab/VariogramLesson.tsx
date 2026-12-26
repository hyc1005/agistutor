import { useState } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import { PlotSvg } from '../primitives/PlotSvg';
import { gamma, normalizeStudy, scenes, type Model, type Study } from '../../gis-widgets/experiment';
import { variogramLesson } from '../../gis-widgets/variogram-lesson';
import type { VariogramCurveProps } from '../../gis-widgets/types';
import { variogramPlans, type VariogramFocus } from '../../visual-plan';
import './variogram-lesson.css';

type Reading=ReturnType<typeof variogramLesson>;
type Props={value:VariogramCurveProps; study:Study; focus:VariogramFocus; change:(p:VariogramCurveProps)=>void};
const steps=Object.keys(variogramPlans) as VariogramFocus[];
const ink='var(--study)', hot='var(--vg-hot)';
const fmt=(n:number)=>Number(n.toFixed(2));
const x=(h:number)=>48+1.73*h;

function PairMap({r,choose}:{r:Reading;choose:(a:string,b:string)=>void}) {
  const {pair:{a,b},points}=r;
  const X=(v:number)=>62+1.96*v, Y=(v:number)=>204-1.96*v;
  return <PlotSvg viewBox="0 0 320 234" role="img" aria-label="等比例样点图，橙线两端是本次比较的样点">
    <rect x="62" y="8" width="196" height="196" fill="currentColor" opacity=".04"/>
    <path d="M62 217v5h98v-5" fill="none" stroke="currentColor"/>
    <text x="171" y="227">50 m</text>
    <path d={'M'+X(a.x)+' '+Y(a.y)+'H'+X(b.x)+'V'+Y(b.y)} fill="none" stroke="currentColor" strokeDasharray="3 3" opacity=".55"/>
    <line data-pair="" x1={X(a.x)} y1={Y(a.y)} x2={X(b.x)} y2={Y(b.y)} stroke={hot} strokeWidth="2.5"/>
    {[...points.filter(p=>p.id!==a.id && p.id!==b.id),a,b].map(p=>{
      const active=p.id===a.id||p.id===b.id;
      const right=p.id===(a.x>=b.x?a:b).id;
      return <g key={p.id} onClick={()=>{if(!active)choose(a.id,p.id)}}>
        <circle cx={X(p.x)} cy={Y(p.y)} r={active?5:3.6} fill={active?hot:'currentColor'} opacity={active?1:.29}>
          <title>{p.id} · {p.z}%</title>
        </circle>
        {active && <text x={right?X(p.x)+10:X(p.x)-10} y={Y(p.y)+4} textAnchor={right?'start':'end'}
          stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">{p.id}</text>}
      </g>;
    })}
  </PlotSvg>;
}

function Chart({r,focus,h,select,overlay}:{overlay:boolean;r:Reading;focus:VariogramFocus;h:number;select:(k:number)=>void}) {
  const {bin,bins,pairs,pair,width,model,auto,sill}=r;
  const cloud=focus==='group', range=focus==='range', fit=focus==='fit';
  const top=range?sill:cloud?pairs.reduce((m,p)=>Math.max(m,p.g),0):
    Math.max(...bins.map(b=>b.g),overlay?bin.items.reduce((m,p)=>Math.max(m,p.g),0):0,fit?sill:0,fit&&auto?auto.nugget+auto.partialSill:0);
  const max=Math.max(1,Math.ceil(top));
  const y=(g:number)=>182-148*g/max;
  const left=bin.k*width;
  const curve=(m:Model,dashed=false)=><g>
    <path d={'M'+x(0)+' '+y(m.nugget)+Array.from({length:150},(_,i)=>'L'+x(i+1)+' '+y(gamma(i+1,m))).join('')}
      data-model={dashed?'auto':'manual'} stroke={dashed?'currentColor':ink} strokeDasharray={dashed?'5 4':undefined} strokeWidth="2" fill="none"/>
    {m.nugget>0 && <circle cx={x(0)} cy={y(m.nugget)} r="3" fill="var(--panel)" stroke={dashed?'currentColor':ink}/>}
    <circle cx={x(0)} cy={y(0)} r="2.5" fill={ink}/>
  </g>;
  return <PlotSvg viewBox="0 0 320 232" role="img" aria-label={variogramPlans[focus].title}>
    <text x="48" y="16">{cloud?'半平方差':'半变异值'}（百分点²）</text>
    {[0,max/2,max].map(v=><g key={v}>
      <text x="42" y={y(v)+4} textAnchor="end">{v}</text>
      <path d={'M48 '+y(v)+'H308'} stroke="currentColor" opacity=".17"/>
    </g>)}
    {[0,30,60,90,120,150].map(v=><text key={v} x={x(v)} y="201" textAnchor="middle">{v}</text>)}
    <text x="178" y="225" textAnchor="middle">{focus==='point'&&!overlay?'组内平均距离':'距离 h'}（m）</text>
    {cloud && <>
      <rect data-band="" x={x(left)} y="28" width={width*1.73} height="154" fill={ink} opacity=".16"/>
      {[left,left+width].map(v=><path key={v} d={'M'+x(v)+' 28V182'} stroke={ink} strokeDasharray="3 3"/>)}
      <path d={pairs.map(p=>'M'+x(p.h)+' '+y(p.g)+'h.01').join('')} stroke="currentColor" strokeLinecap="round" strokeWidth="3" opacity=".22"/>
      <path d={bin.items.map(p=>'M'+x(p.h)+' '+y(p.g)+'h.01').join('')} stroke={ink} strokeLinecap="round" strokeWidth="3"/>
      <circle data-example="" cx={x(pair.h)} cy={y(pair.g)} r="5" fill={hot} stroke="var(--panel)"/>
    </>}
    {overlay && <path data-members="" d={bin.items.map(p=>'M'+x(p.h)+' '+y(p.g)+'h.01').join('')} stroke={ink} strokeLinecap="round" strokeWidth="4" opacity=".6"/>}
    {focus==='point' && <path d={'M48 '+y(bin.g)+'H'+x(bin.h)+'V182'} stroke={hot} strokeDasharray="4 3" fill="none"/>}
    {fit && <>
      {curve(model)}
      {auto && curve(auto,true)}
      {bins.map(b=><line key={b.k} x1={x(b.h)} x2={x(b.h)} y1={y(b.g)} y2={y(gamma(b.h,model))}
        stroke={hot} strokeWidth={b===bin?2.5:1.3} opacity={b===bin?1:.6}/>)}
    </>}
    {!range && !cloud && bins.map(b=><circle key={b.k} data-bin={b.k} cx={x(b.h)} cy={y(b.g)} r={b===bin?5.5:3.7}
      fill={b===bin?hot:'currentColor'} onClick={()=>select(b.k)}>
      <title>{b.n} 对 · {fmt(b.h)} m · {fmt(b.g)}</title>
    </circle>)}
    {range && <>
      {model.partialSill>0 && <rect x={x(model.range)} y="28" width={x(150)-x(model.range)} height="154" fill={ink} opacity=".1"/>}
      {curve(model)}
      {model.partialSill>0 && <path data-range="" d={'M'+x(model.range)+' '+y(sill)+'V182'} stroke={ink} strokeDasharray="4 3"/>}
      <line x1={x(h)} x2={x(h)} y1={y(sill)} y2={y(r.g)} stroke={hot} strokeWidth="3"/>
      <circle data-probe="" cx={x(h)} cy={y(r.g)} r="5" fill={hot} stroke="var(--panel)"/>
    </>}
  </PlotSvg>;
}

export function VariogramLesson({value,study:s,focus,change}:Props) {
  const [showMembers,toggle]=useState(false);
  const overlay=focus==='point' && showMembers;
  const [history,save]=useState<Study[]>([]);
  const [target,pick]=useState<string>();
  const r=variogramLesson(value,s);
  const {pair,bin,bins,points,width,model,auto}=r;
  const {a,b}=pair;
  const point=points.find(p=>p.id===target && (focus!=='pair'||p.id===a.id||p.id===b.id))??a;
  const index=steps.indexOf(focus);
  const update=(study:Study,patch:Partial<VariogramCurveProps>={})=>{
    const next={...value,study,range:study.manual!.range,...patch};
    const read=variogramLesson(next,study);
    change({...next,pair:[read.pair.a.id,read.pair.b.id],study:{...study,group:read.bin.k}});
  };
  const go=(stage:VariogramFocus)=>{
    if(stage==='pair') pick(undefined);
    update({...s,auto:stage==='fit'||s.auto},{focus:stage});
  };
  const choose=(first:string,second:string)=>{pick(undefined);update(s,{pair:[first,second]})};
  const select=(group:number)=>{pick(undefined);update({...s,group},{pair:undefined})};
  const edit=(z:number)=>{
    save([...history.slice(-19),s]);
    update({...s,edits:{...s.edits,[point.id]:z}});
  };
  const slider=(k:keyof Model)=><TactileSlider key={k} label={{range:'变程 a',nugget:'块金',partialSill:'偏基台'}[k]}
    min={k==='range'?1:0} max={k==='range'?150:Math.max(200,Math.ceil(Math.max(model[k],...bins.map(b=>b.g))))}
    step={1} value={model[k]} valueText={fmt(model[k])+(k==='range'?' m':'')}
    onChange={v=>update({...s,manual:{...model,[k]:v}})}/>;
  const groupSelect=<select aria-label="距离组" value={bin.k} onChange={e=>select(+e.target.value)}>
    {bins.map(b=><option key={b.k} value={b.k}>[{b.k*width}, {(b.k+1)*width}) m · {b.n} 对</option>)}
  </select>;
  const observation=<TactileSlider label={point.id+' 含水量'} min={0} max={100} step={1} value={point.z} valueText={point.z+'%'} onChange={edit}/>;
  const observations=<>
    <div className="field-row">
      <select aria-label="编辑样点" value={point.id} onChange={e=>pick(e.target.value)}>
        {(focus==='pair'?[a,b]:points).map(p=><option key={p.id}>{p.id}</option>)}
      </select>
      <button disabled={!history.length} onClick={()=>{update({...s,edits:history.at(-1)!.edits});save(history.slice(0,-1))}}>撤销</button>
      <button onClick={()=>{save([]);update({...s,edits:{}})}}>还原观测值</button>
    </div>
    {focus!=='pair' && observation}
  </>;
  return <div className="field-study vg" data-stage={focus}>
    <div role="group" aria-label="推导步骤" className="field-row vg-steps">
      <select aria-label="推导阶段" value={focus} onChange={e=>go(e.target.value as VariogramFocus)}>
        {steps.map((k,i)=><option key={k} value={k}>{i+1} / 5　{variogramPlans[k].label}</option>)}
      </select>
      {index>0 && <button onClick={()=>go(steps[index-1])}>上一步</button>}
      <button onClick={()=>go(steps[(index+1)%5])}>{focus==='fit'?'手调变程 →':index===4?'回到样点':variogramPlans[steps[index+1]].label+' →'}</button>
    </div>
    <p className="vg-key">{{
      pair:'橙线连着两个观测点。点击灰点可换一端。',
      group:'每个点代表一对样点。橙点是 '+r.ids+'，色带内的点归入同一组。',
      point:overlay?'绿色小点是组内各对，橙点是它们的平均位置。纵轴随数据缩放。':'每个点代表一个距离组。橙点汇总了 '+r.interval+' 内的 '+bin.n+' 对样点。',
      fit:'圆点是各组均值。实线是手调模型，橙线段是它与经验点的差。'+(auto?'虚线是自动拟合。':''),
      range:(r.fitted?'自动拟合参数 · ':'手调球状模型 · ')+(model.partialSill>0?'虚线标出变程。':'')+(r.covariance>0?'橙线段是基台与当前半变异值的差。':'橙点已到基台，协方差为零。')
    }[focus]}</p>
    {focus==='pair'?<PairMap r={r} choose={choose}/>:<Chart overlay={overlay} r={r} focus={focus} h={value.distance} select={select}/>}
    {focus==='pair' && <>
      <div className="field-row">{[a,b].map((p,i)=><label key={i}>
        <select aria-label={'端点'+(i+1)} value={p.id} onChange={e=>i?choose(a.id,e.target.value):choose(e.target.value,b.id)}>
          {points.map(pt=><option key={pt.id} disabled={pt.id===(i?a:b).id}>{pt.id}</option>)}
        </select>　{p.z}%
      </label>)}<strong>{pair.h.toFixed(2)} m</strong></div>
      <output>({a.z} − {b.z})² ÷ 2 = <strong>{fmt(pair.g)}</strong> 平方百分点</output>
      <p>交换两点，平方后的差不变。改动含水量，观察半平方差怎样变，点间距离会变吗？</p>
      {observation}
    </>}
    {focus==='group' && <>
      <output>{pair.h.toFixed(2)} m 落在 {r.interval}，共 <strong>{bin.n} 对</strong></output>
      <button onClick={()=>update(s,{width:width===8?16:8})}>组宽 {width} m → {width===8?16:8} m</button>
      <p>距离很少完全相同。将相近距离放在一起可以求平均。组越宽，可能纳入更多点对，也会掩盖更细的距离差别。</p>
      <p>{r.ids} 的半平方差仍为 {fmt(pair.g)}。左端计入，右端归下一组。</p>
    </>}
    {focus==='point' && <>
      <output>橙点坐标　<strong>({bin.h.toFixed(2)}, {bin.g.toFixed(2)})</strong></output>
      <p>横轴　距离总和 {(bin.h*bin.n).toFixed(2)} m ÷ {bin.n} ≈ {bin.h.toFixed(2)} m</p>
      <p>纵轴　半平方差之和 {fmt(r.total)} ÷ {bin.n} ≈ {bin.g.toFixed(2)}</p>
      <p>{r.ids} 贡献了其中的 {fmt(pair.g)}。图上用的是全组平均值。</p>
      <button aria-pressed={overlay} onClick={()=>toggle(!showMembers)}>{overlay?'只看经验点':'叠加本组 '+bin.n+' 对'}</button>
      <div className="field-row">换组核对 {groupSelect}</div>
    </>}
    {focus==='fit' && <>
      <output>加权均方根残差　手调 <strong>{r.rms(model).toFixed(2)}</strong>{auto && <>　自动 <strong>{r.rms(auto).toFixed(2)}</strong></>}</output>
      <p>经验点只给出若干距离的均值，模型能估算中间距离的半变异值。按点对数加权，残差小不保证预测更准。</p>
      <p>橙点 {fmt(bin.h)} m　经验 {fmt(bin.g)} − 手调 {fmt(gamma(bin.h,model))} ≈ {fmt(bin.g-gamma(bin.h,model))}</p>
      {slider('range')}
      <button onClick={()=>update({...s,auto:!s.auto})}>{s.auto?'关闭对照':'自动拟合'}</button>
      {s.auto && <p>{r.fitText}</p>}
      {auto && r.identifiable && <button onClick={()=>update({...s,manual:{...auto}},{focus:'range'})}>采用拟合参数查看相关性 →</button>}
    </>}
    {focus==='range' && <>
      <output>协方差　{fmt(r.sill)} − {fmt(r.g)} ≈ <strong>{fmt(r.covariance)}</strong></output>
      <p>{r.rho===null?'总基台为零，相关系数未定义。':'相关系数 '+r.rho.toFixed(3)+'。'}{model.partialSill>0 && (value.distance>=model.range?'已到达基台，模型协方差为零。':'距离增至 '+model.range+' m 时，曲线达到基台，模型协方差降为零。')}</p>
      <TactileSlider label="距离 h" min={0} max={150} step={1} value={value.distance}
        valueText={value.distance+' m'} onChange={distance=>update(s,{distance})}/>
      {slider('range')}
      <p>{value.distance===0 && '同一点与自身比较，半变异值为零。'}这里假设二阶平稳。零相关不一定意味着独立。</p>
    </>}
    {(focus==='fit'||focus==='range') && model.partialSill===0 && <p>偏基台为零，正距离上的曲线水平，无法确定变程。</p>}
    <details key={focus}><summary>{focus==='pair'?'核对距离 · 编辑与撤销':focus==='group'||focus==='point'?'核对本组点对与观测值':'调整模型与观测值'}</summary>
      {focus==='pair' && <p>为什么除以二？两个不相关、同均值、同方差的观测，其差的平方的期望等于单点方差的两倍。取一半使它回到单点方差的尺度。</p>}
      {focus==='pair' && <p>横差 {Math.abs(a.x-b.x)} m，纵差 {Math.abs(a.y-b.y)} m。勾股定理给出直线距离 √({Math.abs(a.x-b.x)}² + {Math.abs(a.y-b.y)}²) ≈ {pair.h.toFixed(2)} m。</p>}
      {(focus==='fit'||focus==='range') && <>{slider('nugget')}{slider('partialSill')}</>}
      {focus==='group' && groupSelect}
      {(focus==='group'||focus==='point') && <PairList r={r} choose={choose}/>}
      <div className="field-row"><select aria-label="模拟样点场景" value={s.scene} onChange={e=>{
        save([]);pick(undefined);update(normalizeStudy({scene:e.target.value,seed:s.seed,auto:s.auto}),{pair:undefined});
      }}>{Object.entries(scenes).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select>{points.length} 点 · {r.pairs.length} 对</div>
      {observations}
    </details>
  </div>;
}

function PairList({r,choose}:{r:Reading;choose:(a:string,b:string)=>void}) {
  return <div className="vg-list"><table>
    <thead><tr><th>选点对</th><th>距离 m</th><th>半平方差</th></tr></thead>
    <tbody>{r.bin.items.map(p=><tr key={p.a.id+p.b.id}>
      <td><button aria-pressed={p===r.pair} onClick={()=>choose(p.a.id,p.b.id)}>{p.a.id} · {p.b.id}</button></td>
      <td>{p.h.toFixed(2)}</td><td>{fmt(p.g)}</td>
    </tr>)}</tbody>
  </table></div>;
}
