import {useId} from 'react';
import {TactileSlider} from '../../../ui/TactileSlider';
import type {SurveyGnssGeometryProps as Survey} from '../../gis-primitives/types';
import {candidates,fan,gnssPlans,gnssReading,radians,stations,wrap,type GnssFocus} from '../../gis-primitives/gnss-lesson';
import {computeGnssDop} from '../../gis-primitives/math/survey-gnss';
import {PlotSvg} from './PlotSvg';
import './gnss-lesson.css';

type Props={value:Survey;focus:GnssFocus;onChange:(p:Survey)=>void};
type Reading=ReturnType<typeof gnssReading>;
const teal='var(--gp-teal)',blue='var(--gp-cobalt)',orange='var(--gp-ochre)',muted='var(--gp-muted)';
const names=Object.keys(gnssPlans) as GnssFocus[];
const n=(x:number)=>x.toFixed(2);
const deg=(x:number)=>Number(x.toFixed(1))+'°';
const fmt=(x:number)=>x<.01 && x>0?x.toPrecision(2):n(x);

// All circles use the same metres-to-viewBox scale. The nested clips implement
// exact set intersection of the three annuli, independent of the DOP model.
function Ranges({value,focus,onChange}:Props){
  const id=useId().replace(/[^a-zA-Z0-9_-]/g,'');
  const bands=focus==='bands', three=bands||value.third;
  const t=value.tolerance??6;
  return <>
    <p className="gn-key">二维示意 · 钟差已校正。基站 A、B 相距 120 m，各测得 75 m。{three?'C 测得 60 m。':''}</p>
    <PlotSvg viewBox={three?'0 0 320 268':'0 0 320 176'} role="img" aria-label="已知基站的测距约束">
      {stations.slice(0,three?3:2).map(({x,y,r},i)=>{
        const color=[blue,teal,orange][i];
        const loop=(radius:number)=>'M'+(x-radius)+' '+y+'a'+radius+' '+radius+' 0 1 0 '+2*radius+' 0a'+radius+' '+radius+' 0 1 0 '+(-2*radius)+' 0Z';
        return <g key={i}>
          {bands && <clipPath id={id+i}><path d={loop(r+t)+loop(r-t)} clipRule="evenodd"/></clipPath>}
          <circle data-constraint={i} cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={bands?2*t:1.8} opacity={bands?.24:1}/>
          <circle cx={x} cy={y} r="4" fill={color}/>
          <text x={x} y={y+21} textAnchor="middle">{'ABC'[i]}</text>
        </g>;
      })}
      {bands?<g clipPath={'url(#'+id+'0)'}><g clipPath={'url(#'+id+'1)'}>
        <rect data-overlap="" width="320" height="268" clipPath={'url(#'+id+'2)'} fill="currentColor"/>
      </g></g>:candidates.map(({x,y},i)=>
        <circle data-candidate={i} key={y} cx={x} cy={y} r="5" fill={three&&!i?'none':'currentColor'}
          stroke={three&&!i?muted:'var(--gp-card-bg)'} strokeWidth="1.5"/>)}
    </PlotSvg>
    {bands?<><TactileSlider label="允许距离偏差" min={1} max={10} step={1} value={t} valueText={'±'+t+' m'}
      onChange={tolerance=>onChange({...value,tolerance})}/>
      <p>每条色带都允许一定的测距偏差。中间的实心区域同时满足三个限制。增大容差，可能的位置就更多。</p>
      <p className="gn-key">这里给的是误差界限，不能据此推断置信概率。</p></>:
      <><output>{three?'只剩下方交点':'两处可能位置，相距 90 m'}</output>
      <button onClick={()=>onChange({...value,third:!three})}>{three?'移除 C 的测距':'加入第三次测距 · C'}</button>
      <p>{three?'上方交点离 C 有 150 m，与测得的 60 m 不符。下方交点同时满足三次测距。':'到一个基站距离相同的位置落在同一个圆上。两个圆相交，两个交点都符合测距。'}</p></>}
  </>;
}

function Sky({angles,cy,radius}:{angles:number[];cy:number;radius:number}){
  return <>
    <circle cx="160" cy={cy} r={radius} stroke="currentColor" strokeOpacity=".19" fill="none"/>
    {angles.map((angle,i)=>{
      if(angles.indexOf(angle)!==i) return null;
      const dx=Math.cos(radians(angle)),dy=-Math.sin(radians(angle));
      const x=160+radius*dx,y=cy+radius*dy;
      const copies=angles.filter(a=>a===angle).length;
      const crowded=angles.some(a=>a!==angle && Math.min(wrap(a-angle),wrap(angle-a))<21);
      return <g key={i}>
        <line x1="160" y1={cy} x2={x} y2={y} stroke={blue} opacity=".46" strokeDasharray="3 3"/>
        <circle data-sat={i} cx={x} cy={y} r="4.6" fill={blue}/>
        {!crowded && <text x={x+16*dx} y={y+16*dy+4} textAnchor="middle">{copies>1?'×'+copies:'S'+(i+1)}</text>}
      </g>;
    })}
    <circle cx="160" cy={cy} r="3.4" fill="currentColor"/>
  </>;
}

function Cluster({value,onChange,r}:Props & {r:Reading}){
  const {d,step,trial,uniform}=r;
  const direction=value.direction??63;
  const mixed=trial.changes.some(v=>v>.005)&&trial.changes.some(v=>v<-.005);
  const maxDifference=Math.max(...trial.changes.map(v=>Math.abs(v-trial.common)));
  const y=(i:number)=>211+i*23;
  const x=(v:number)=>141+96*v;
  const end=y(value.satAngles.length-1);
  return <>
    <p className="gn-key">钟差未知。沿橙箭头（{deg(direction)}）走 1 m，负数表示靠近卫星。</p>
    <PlotSvg viewBox={'0 0 320 '+(end+16)} role="img" aria-label="卫星方向与沿箭头位移引起的距离变化">
      <Sky angles={value.satAngles} cy={87} radius={62}/>
      <path data-step="" d="M0 0H42M34 -5L42 0L34 5" transform={'translate(160 87) rotate('+(-direction)+')'} fill="none" stroke={orange} strokeWidth="3"/>
      <text x="45" y="189">靠近</text><text x={x(0)} y="189" textAnchor="middle">0</text>
      <text x="237" y="189" textAnchor="end">远离</text><text x="312" y="189" textAnchor="end">变化 / m</text>
      <path d={'M141 197V'+(end+9)} stroke="currentColor" opacity=".3"/>
      {trial.changes.map((v,i)=><g key={i}>
        <text x="7" y={y(i)+5}>S{i+1}</text>
        <line data-change={i} x1={x(0)} x2={x(v)} y1={y(i)} y2={y(i)} stroke={teal} strokeWidth="8"/>
        <text x="312" y={y(i)+5} textAnchor="end">{v>0.005?'+':''}{n(Math.abs(v)<.005?0:v)}</text>
      </g>)}
      <path data-mean="" d={'M'+x(trial.common)+' 198V'+(end+9)} stroke={orange} strokeWidth="2" strokeDasharray="4 3"/>
    </PlotSvg>
    {!d.illConditioned && <output>预计平面均方根误差　<strong>{n(d.positionSigmaM)} m</strong><br/>
      同星数均匀分布 {n(uniform)} m · 当前为 {(d.positionSigmaM/uniform).toFixed(1)} 倍</output>}
    {step!==null?<TactileSlider label="相邻卫星夹角" min={22} max={90} step={2} value={step} valueText={step+'°'}
      onChange={v=>onChange({...value,satAngles:fan(v,r.centre)})}/>:null}
    <div className="gn-actions">
      <button onClick={()=>onChange({...value,satAngles:fan(step===90?22:90,r.centre)})}>{step===90?'集中四星':'均匀四星'}</button>
      <button onClick={()=>onChange({...value,direction:wrap(direction+90)})}>换垂直方向走</button>
    </div>
    <p>接收机的钟走快或走慢，会让所有测距读数偏移相同的量。{mixed?'这一步让有的距离变长、有的变短，钟差无法同时解释。':
      '若把平均变化 '+n(trial.common)+' m 当成钟差，各星的差值最大约 '+n(maxDifference)+' m。'}</p>
    <p className="gn-key">扣除平均变化（橙虚线），剩余差异 <b>{trial.contrast.toFixed(3)} m</b>。测距噪声 σ = {value.rangeSigmaM} m，差异越小，位移越难分辨。</p>
  </>;
}

function Ellipse({value,onChange,r}:Props & {r:Reading}){
  const {d,circular,major,along,across}=r;
  // Keep the scale fixed across the two four-star presets and their rotations.
  const reference=computeGnssDop(fan(22),value.rangeSigmaM);
  const extent=Math.max(reference.semiMajorM,d.semiMajorM);
  const scale=83/extent;
  const bar=10**Math.floor(Math.log10(extent));
  const tick=bar*scale<24?bar*3:bar;
  return <>
    <p className="gn-key">蓝点只表示卫星方向。椭圆以接收机为中心，半轴长度表示各主方向的位置标准差。</p>
    <PlotSvg viewBox="0 0 320 288" role="img" aria-label="误差椭圆及位置协方差主轴">
      <path d="M48 131H272M160 19V243" stroke="currentColor" opacity=".16"/>
      <Sky angles={value.satAngles} cy={131} radius={104}/>
      <g data-axes="" transform={'translate(160 131) rotate('+(-major)+')'}>
        <ellipse data-uncertainty="" rx={d.semiMajorM*scale} ry={d.semiMinorM*scale} fill="var(--gp-teal-soft)" stroke={teal} strokeWidth="1.8"/>
        {!circular && <>
          <line x1={-d.semiMajorM*scale} x2={d.semiMajorM*scale} y1="0" y2="0" stroke={orange} strokeWidth="2.6"/>
          <line y1={-d.semiMinorM*scale} y2={d.semiMinorM*scale} stroke={teal} strokeWidth="2.6"/>
        </>}
      </g>
      <circle cx="160" cy="131" r="3.4" fill="currentColor"/>
      <path data-scale="" d={'M12 269v5h'+tick*scale+'v-5'} fill="none" stroke="currentColor" strokeWidth="1.5"/>
      <text x={21+tick*scale} y="278">{Number(tick.toPrecision(3))} m</text>
      <text x="308" y="278" textAnchor="end">{circular?'各向相同':'长轴 '+deg(major)}</text>
    </PlotSvg>
    {circular?<p>所有方向的位置标准差都为 {fmt(d.semiMajorM)} m。误差椭圆变成圆，没有唯一长轴。</p>:<>
      <output>长半轴 <strong style={{color:orange}}>{fmt(d.semiMajorM)} m</strong>　短半轴 <strong>{fmt(d.semiMinorM)} m</strong></output>
      <p>沿两轴各走 1 m，比较扣除共同变化后的剩余差异。差异最小的方向最难定位，椭圆沿这个方向拉长。</p>
      <div className="gn-contrasts">
        {[along,across].map((move,i)=><button key={i} style={{color:i?teal:orange}}
          onClick={()=>onChange({...value,focus:'cluster',direction:wrap(major+90*i)})}>
          <span>沿{ i?'短':'长' }轴走</span>
          <span className="gn-meter"><span style={{width:(100*move.contrast/across.contrast)+'%'}}/></span>
          <span>{move.contrast.toFixed(3)} m ↗</span>
        </button>)}
      </div>
    </>}
    <div className="gn-actions">
      <button onClick={()=>onChange({...value,satAngles:value.satAngles.map(a=>wrap(a+30))})}>整组逆时针转 30°</button>
      <button onClick={()=>onChange({...value,satAngles:fan(circular?22:90,r.centre)})}>{circular?'集中四星':'均匀四星'}</button>
    </div>
    <p className="gn-key">从右逆时针读角度。两组四星预设共用比例尺。椭圆不表示 95% 置信范围。</p>
  </>;
}

function Dop({value,onChange,r}:Props & {r:Reading}){
  const {d}=r;
  const w=195*d.hdop/d.gdop,h=195*d.tdop/d.gdop;
  return <>
    <p className="gn-key">位置与钟差分别贡献一条直角边。斜边给出含钟差的二维 GDOP。</p>
    <PlotSvg viewBox="0 0 320 220" role="img" aria-label="二维 GDOP 的平方等于 HDOP 与 TDOP 的平方和">
      <path d={'M18 175h'+w} stroke={teal} strokeWidth="3"/>
      <path d={'M'+(18+w)+' 175v'+(-h)} stroke={orange} strokeWidth="3"/>
      <path data-hypotenuse="" d={'M18 175l'+w+' '+(-h)} stroke="currentColor" strokeWidth="2"/>
      <text x="14" y="21">GDOP　{n(d.gdop)}</text>
      <text x="18" y="204" style={{fill:teal}}>平面 HDOP　{n(d.hdop)}</text>
      <text x="310" textAnchor="end" y="104" style={{fill:orange}}>钟差 TDOP</text>
      <text x="310" textAnchor="end" y="126">{n(d.tdop)}</text>
    </PlotSvg>
    <output>平面均方根误差 ≈ {n(d.hdop)} × {value.rangeSigmaM} m ≈ <strong>{n(d.positionSigmaM)} m</strong></output>
    <TactileSlider label="伪距标准差 σ" min={.5} max={10} step={.5} value={value.rangeSigmaM} valueText={value.rangeSigmaM+' m'} onChange={rangeSigmaM=>onChange({...value,rangeSigmaM})}/>
    <p>星位不动，精度因子就不变。测距标准差翻倍，预计位置误差也翻倍。钟差用光速换算成距离，真实三维 GDOP 还包括高程。</p>
  </>;
}

export function GnssLesson(props:Props){
  const {value,focus,onChange}=props;
  const r=gnssReading(value);
  const intro=focus==='circles'||focus==='bands';
  const go=(next:GnssFocus)=>onChange({...value,focus:next});
  const next=names[(names.indexOf(focus)+1)%names.length];
  return <div className="gis-prim-body gn-lesson" data-primitive="survey_gnss_geometry" data-focus={focus}>
    <div className="gn-actions">
      <select aria-label="GNSS 推导阶段" value={focus} onChange={e=>go(e.target.value as GnssFocus)}>
        {names.map((k,i)=><option key={k} value={k}>{i+1} / 5　{gnssPlans[k].label}</option>)}
      </select>
      <button onClick={()=>go(next)}>{gnssPlans[next].label} →</button>
    </div>
    {intro?<Ranges {...props}/>:r.d.illConditioned?<><p>交会几何退化或接近退化，无法可靠估计位置和钟差。分散方向后再试。</p>
      <button onClick={()=>onChange({...value,satAngles:fan(90)})}>恢复均匀四星</button></>:
      focus==='cluster'?<Cluster {...props} r={r}/>:focus==='ellipse'?<Ellipse {...props} r={r}/>:<Dop {...props} r={r}/>}
    {!intro && <details key={focus}><summary>核对星位与模型假设</summary>
      <p>卫星方向从右逆时针 {value.satAngles.join('°、')}°。二维位置和未知钟差同时估计。伪距误差独立、零均值、同标准差 {value.rangeSigmaM} m。</p>
      {focus==='cluster' && <p>只换行走方向时，卫星没有移动，整体预计精度不变。伪距指含钟差的测距读数。</p>}
      {focus!=='dop' && <p>沿角度 θ 位移 1 m，指向卫星的方向为 α，距离一阶变化为 −cos(α − θ) m。各变化减去平均后，取平方和的平方根。沿主轴时，伪距标准差除以这个数值即该方向的位置标准差。</p>}
      <TactileSlider label="S1 方向角" min={0} max={359} step={1} value={value.satAngles[0]} valueText={value.satAngles[0]+'°'}
        onChange={v=>onChange({...value,satAngles:[v,...value.satAngles.slice(1)]})}/>
    </details>}
  </div>;
}
