import {geoArea,geoAzimuthalEqualArea,geoMercator,geoPath,type GeoProjection} from 'd3-geo';
import type {FeatureCollection,Geometry} from 'geojson';
import {useMemo,useState} from 'react';


type Region=FeatureCollection<Geometry>;
function shape(region:Region,p:GeoProjection){
  const path=geoPath(p.scale(1000).translate([0,0]).precision(.2));
  const [[left,top],[right,bottom]]=path.bounds(region);
  return {d:path(region)??'',x:(left+right)/2,y:(top+bottom)/2,area:path.area(region),w:right-left,h:bottom-top};
}
type Shape=ReturnType<typeof shape>;
function Outline({s,x,y,k,color,line}:{s:Shape,x:number,y:number,k:number,color:string,line:string}){
  return <path d={s.d} transform={`translate(${x} ${y}) scale(${k}) translate(${-s.x} ${-s.y})`}
    fill={color} stroke={line} strokeWidth=".65" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>;
}
function Pair({land,island}:{land:Shape,island:Shape}){
  const k=Math.min(145/land.w,156/land.h,128/island.w,156/island.h);
  return <svg viewBox="0 0 334 204" role="img" aria-label="非洲和格陵兰岛移到一起，保留各自图上比例">
    <Outline s={land} x={90} y={89} k={k} color="#447e7d" line="#f6f9f9"/>
    <Outline s={island} x={252} y={89} k={k} color="#cc6941" line="#a34c2c"/>
    <g fontSize="12" textAnchor="middle" fill="#233f48">
      <text x="90" y="192">非洲</text><text x="252" y="192">格陵兰岛</text>
    </g>
  </svg>;
}
export default function ProjectionStudy({
  regions,
  i,
  initialShowMerc = false,
  onShowMercChange,
}: {
  regions: Region[];
  i: number;
  initialShowMerc?: boolean;
  onShowMercChange?: (v: boolean) => void;
}) {
  const [showMerc, setMercState] = useState(initialShowMerc);
  const setMerc = (next: boolean) => {
    setMercState(next);
    onShowMercChange?.(next);
  };
  const [island,land]=regions;
  const geo=useMemo(()=>{
    const a=shape(land,geoAzimuthalEqualArea().rotate([-20,-4]));
    const g=shape(island,geoAzimuthalEqualArea().rotate([42,-72]));
    const ma=shape(land,geoMercator()),mg=shape(island,geoMercator());
    return {a,g,ma,mg,real:geoArea(land)/geoArea(island),map:ma.area/mg.area};
  },[land,island]);
  const {a,g,ma,mg,real,map}=geo;
  if(i===0)return <section className="vl-study">
    <h4>把非洲的面积记作 100，格陵兰岛占多少？</h4>
    <div className="vl-pairs">{[map,real].map((r,j)=><div key={j}>
      <header>{j?'等积投影':'墨卡托投影'} <b>{(100/r).toFixed(1)}</b></header>
      <Pair land={j?a:ma} island={j?g:mg}/>
    </div>)}</div>
    <p>同一组边界，格陵兰岛相对非洲的面积比在墨卡托图上放大了 <b>{(real/map).toFixed(1)} 倍</b>。每组内部保留比例，轮廓已平移，按简化边界估算。</p>
  </section>;
  const k=188/Math.max(a.w,a.h);
  const factor=showMerc?Math.sqrt(real/map):1;
  return <section className="vl-study vl-atlas">
    <div className="vl-pairs">
      <svg viewBox="0 0 332 234" role="img" aria-label="将格陵兰岛轮廓移到非洲中央比较面积">
        <Outline s={a} x={164} y={114} k={k} color="#7ab6a9" line="#224b50"/>
        <Outline s={g} x={160} y={104} k={k*factor} color="#ffc683d9" line="#fff4cc"/>
        <text x="9" y="222" fontSize="11" fill="#e7f4ee">轮廓平移示意 · 不代表实际位置</text>
      </svg>
      <div>
        <h4>把格陵兰岛放进非洲</h4>
        <strong className="vl-big">{(100*factor**2/real).toFixed(1)}%</strong>
        <p>{showMerc?'只放大岛的轮廓，模拟墨卡托图上的相对面积，保留等积轮廓形状。':'按球面面积估算，非洲约有 '+real.toFixed(1)+' 个格陵兰岛那么大。'}</p>
        <div className="vl-tabs">{['等积比例','墨卡托面积比'].map((name,j)=><button key={j} aria-pressed={showMerc===!!j} onClick={()=>setMerc(!!j)}>{name}</button>)}</div>
      </div>
    </div>
  </section>
}
