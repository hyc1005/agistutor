import { PlotSvg } from '../primitives/PlotSvg';
import {sphericalSemivariogram as gamma,type VariogramParams} from '../../../geostat-math';

type Props={i:number,params:VariogramParams,h:number,read:(h:number)=>void,reference:number,freeze:()=>void};
export default function CurveStudy({i,params,h,read,reference,freeze}:Props){
  const {nugget,partialSill,range}=params;
  const sill=nugget+partialSill;
  const value=gamma(h,params),before=gamma(h,{...params,range:reference});
  const remaining=Math.max(0,range-h);
  if(i===0)return <section className="vl-study">
    <h4>固定距离 {h}，只改变变程</h4>
    <div className="vl-readouts">
      <div>虚线 · 参考 a = {reference}<b>{before.toFixed(3)}</b></div>
      <div>实线 · 当前 a = {range}<b>{value.toFixed(3)}</b></div>
      <div>半变异值之差<b>{value>before?'+':''}{(value-before).toFixed(3)}</b></div>
    </div>
    <p>{range===reference?'调节上方变程，与当前参考曲线对照。':h===0?'同一点与自身比较，半变异值始终为零。':h>=Math.max(range,reference)?'两个模型都已到达基台，继续拉远距离不会产生差异。':'同一距离下，变程越长，模型给出的半变异值越低。'} <button onClick={freeze}>将当前变程设为参考</button></p>
  </section>;
  if(i===1)return <section className="vl-distance">
    <PlotSvg viewBox="0 0 460 92" role="img" aria-label="两点间距与变程的相对位置" style={{maxHeight:142}}>
      <rect x="26" y="37" rx="4" width="408" height="8" fill="#d7e4df"/>
      <rect x="26" y="37" rx="4" width={range*3.4} height="8" fill="#77b8aa"/>
      <line x1={26+range*3.4} x2={26+range*3.4} y1="30" y2="62" stroke="#1a6962" strokeDasharray="3 2"/>
      <path d={'M26 41H'+(26+h*3.4)} stroke="#213f4f" strokeWidth="2"/>
      <circle cx="26" cy="41" r="6" fill="#144d56"/>
      <circle cx={26+h*3.4} cy="41" r="6.5" stroke="white" strokeWidth="2" fill="#d66032"/>
      <g fill="#19424a" fontSize="var(--plot-label, 14px)">
        <text x="26" y="78" textAnchor="middle">{range > 20 ? 0 : null}</text>
        <text x={26+h*3.4} y="21" textAnchor={h < 15 ? "start" : h > 100 ? "end" : "middle"}>h = {h}</text>
        <text x={26+range*3.4} y="78" textAnchor={range > 90 ? "end" : "middle"}>a = {range}</text>
      </g>
    </PlotSvg>
    <p>协方差 <b>{(sill-value).toFixed(3)}</b>　{remaining?'距变程还差 '+remaining+' 个距离单位':'已到达基台'} <button onClick={()=>read(range)}>移到变程处</button></p>
  </section>;
  return <section className="vl-study">
    <div className="vl-pairs">
      <PlotSvg viewBox="0 0 310 160" aria-label="球状模型在零距离附近的右极限">
        <path d="M34 15V132H289" stroke="#927655" fill="none"/>
        <path d={'M34 '+(132-nugget*178)+Array.from({length:100},(_,j)=>' L'+(34+2.5*(j+1))+' '+(132-gamma((j+1)/100,params)*178)).join('')} fill="none" stroke="#8a421d" strokeWidth="2"/>
        {nugget>0&&<circle cx="34" cy={132-nugget*178} r="4" fill="#fff" stroke="#8a421d" strokeWidth="2"/>}
        <circle cx="34" cy="132" r="4" fill="#8a421d"/>
        <g fontSize="var(--plot-label, 14px)" fill="#684731">
          <text x="45" y={118-nugget*178}>右极限 {nugget.toFixed(2)}</text>
          <text x="30" y="149">0</text><text x="254" y="149">h = 1</text>
        </g>
      </PlotSvg>
      <div><h4>为什么曲线从零处跳起？</h4>
        <p>同一点与自身比较，γ(0) = 0。两个不同位置无限靠近时，模型右极限为 <b>{nugget.toFixed(2)}</b>。</p>
        <p>{nugget?'把块金值调到 0，观察空心点与实心点合并。':'此时模型在原点连续。'}</p>
      </div>
    </div>
  </section>;
}
