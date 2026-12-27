import type { SpectralBandId, SpectralBandLabProps } from '../gis-primitives/types';
import { ATMOSPHERE_ABSORPTION_BANDS, SPECTRAL_BANDS, SPECTRAL_TARGETS, SPECTRAL_WAVELENGTHS_UM } from '../gis-primitives/math/spectral';
import { bandReadings, ndviEvidence } from '../gis-primitives/math/band-evidence';
import { PlotSvg } from './primitives/PlotSvg';

const dash=['','7 4','2 4','10 3 2 3'];
const x=(w:number)=>48+(w-.4)*126;
const y=(r:number)=>178-r*144;
export function SpectrumEvidence({value,band,index=false}:{value:SpectralBandLabProps;band:SpectralBandId;index?:boolean}){
  const wavelength=SPECTRAL_BANDS.find(b=>b.id===band)!;
  const {rows,difference}=bandReadings(value,band);
  if(index)return <><strong>从红光和近红外算 NDVI</strong>
    <p>用反射率的差除以和。先看同一地物的两个波段。</p>
    {value.targets.map(t=>{
      const {label,bands:{red,nir}}=SPECTRAL_TARGETS[t];
      const v=ndviEvidence(red,nir);
      return <section key={t}><strong>{label} · {v===undefined?'未定义':v.toFixed(3)}</strong>
        <p>红光 {red}　近红外 {nir}</p>
        <div style={{width:100*red+'%',height:7,background:'#bf6b56'}}/>
        <div style={{width:100*nir+'%',height:7,marginBlock:4,background:'var(--study)'}}/>
        <p>{v===undefined?'分母为零，无法计算':('('+nir+' − '+red+') ÷ ('+nir+' + '+red+')')}</p>
      </section>
    })}
    <p>典型教学曲线 · 长度表示反射率，不能单凭指数判定健康状态。</p></>;
  return <>
    <PlotSvg width="100%" viewBox="0 0 320 206" aria-label={wavelength.label+'反射率对比'} role="img">
      <g fill="currentColor" style={{fontSize:"var(--plot-label,19px)"}}>
        <text x="2" y="18">反射率</text>
        {[0,.5,1].map(r=><text key={r} x="44" y={y(r)+5} textAnchor="end">{100*r}%</text>)}
        <text x="48" y="199">0.4</text><text x="300" y="199" textAnchor="end">2.4 μm</text>
      </g>
      {value.showAtmosphere&&ATMOSPHERE_ABSORPTION_BANDS.map(b=>
        <rect key={b.minUm} x={x(b.minUm)} width={x(b.maxUm)-x(b.minUm)} y="34" height="144"
          fill="currentColor" opacity=".07"><title>{b.label}</title></rect>)}
      <path d="M48 34V178H300" fill="none" stroke="currentColor" opacity=".65"/>
      <path d="M48 106H300" stroke="currentColor" opacity=".2"/>
      <path d={'M'+x(wavelength.centerUm)+' 34V178'} stroke="currentColor" opacity=".65" strokeWidth="2"/>
      {value.targets.map((t,i)=><polyline key={t} fill="none" stroke={rows[i].strokeVar} strokeWidth="2.5"
        strokeDasharray={dash[i]} points={SPECTRAL_TARGETS[t].curve.map((v,j)=>x(SPECTRAL_WAVELENGTHS_UM[j])+','+y(v)).join(' ')}/>)}
      {rows.map((r,i)=><circle key={r.label} cx={x(wavelength.centerUm)} cy={y(r.value)} r={6-i}
        fill={r.strokeVar} stroke="currentColor" strokeWidth="1"/>)}
    </PlotSvg>
    {rows.map((r,i)=><div key={r.label}>
      <svg width="30" height="12" aria-hidden><path d="M0 6H28" strokeWidth="3" strokeDasharray={dash[i]} stroke={r.strokeVar}/></svg>
      {r.label}　{+(100*r.value).toFixed(2)}%</div>)}
    {difference!==undefined&&<p>反射率相差 <strong>{difference} 个百分点</strong></p>}
    <small>竖线为所选代表波长，折线连接 15 个教学采样点。{value.showAtmosphere?'灰带示水汽强吸收区。':''}</small>
  </>;
}
