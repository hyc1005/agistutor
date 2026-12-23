import {memo,useId,useMemo,useState} from 'react';
import {geoCircle,geoEqualEarth,geoGraticule10,geoMercator,geoOrthographic,geoPath,geoDistance} from 'd3-geo';
import ProjectionStudy from './ProjectionStudy';
import {useWorldMap} from '../../../world-map';
import {Plates,Slider,type Mode} from './VisualLab';

// Numeric country identifiers in the Natural Earth teaching boundaries.
const africa=new Set([12,24,72,108,120,132,140,148,174,178,180,204,226,231,232,262,266,270,288,324,384,404,426,430,434,450,454,466,478,480,504,508,516,562,566,624,646,678,686,690,694,706,710,716,728,729,732,748,768,788,800,818,834,854,894]);
const names=['正射地球','墨卡托','Equal Earth'];
const sphere={type:'Sphere' as const};
const grid=geoGraticule10();
const green:[number,number]=[-42,72], south:[number,number]=[20,5];
type World=NonNullable<ReturnType<typeof useWorldMap>['world']>;
function isAfrica(f:World['features'][number]){
  return africa.has(Number(f.id))||f.properties?.name==='Somaliland';
}
function geometry(world:World|null,projection:number,lon:number){
  const globe=projection===0, merc=projection===1;
  const p=globe?geoOrthographic().scale(130).rotate([-lon,-23]):merc?
    geoMercator().scale(65).center([0,32]).clipExtent([[8,8],[432,272]]):geoEqualEarth().scale(78);
  p.translate([220,140]).precision(.35);
  const path=geoPath(p);
  const regions=['','',''];
  for(const f of world?.features??[]){
    const code=Number(f.id);
    const group=code===304?1:isAfrica(f)?2:0;
    regions[group]+=path(f)??'';
  }
  return {p,globe,path,regions,outline:path(sphere)??'',graticule:path(grid)??''};
}
type Geography=ReturnType<typeof geometry>;
const Land=memo(function Land({geo,i,id}:{geo:Geography,i:number,id:string}){
  const {regions,outline,graticule}=geo;
  const ocean=['#f7faf9','#e0f1f3','#406e82'][i];
  const fills=[['#e1e5df','#b14f32','#317984'],['#aac9c7','#ff8655','#087976'],['#dddbbf','#ffc97e','#9bc794']][i];
  return <>
    <path d={outline} fill={i===2?'url(#'+id+')':ocean} stroke={i===0?'#8ca9ae':'none'} strokeWidth=".6"/>
    {regions.map((d,k)=><path key={k} d={d} data-region={k} fill={fills[k]} stroke={i===2?'#f9f4da':'#fff'} strokeWidth={i===1?.28:.45}/>)}
    {i!==1&&<path d={graticule} fill="none" stroke={i===2?'#fff':'#305765'} strokeOpacity=".32" strokeWidth=".43"/>}
  </>
});
// Local areal distortion relative to the equator along the same meridian.
function areaRatio(projection:number,lat:number) {
  const rad=Math.PI/180;
  if(projection===1)return 1/Math.cos(lat*rad)**2;
  if(projection===2)return 1;
  // Orthographic scale depends on angular distance from the visible centre.
  const depth=(y:number)=>Math.cos(geoDistance([0,23],[30,y]));
  return depth(lat)/depth(0);
}
function MapView({geo,i,projection,lat,lon,rotate,locate}:{geo:Geography,i:number,projection:number,lat:number,lon:number,rotate:(v:number)=>void,locate:(v:number)=>void}){
  const id=useId();
  const {globe,path,p}=geo;
  const visible=(xy:[number,number])=>!globe||geoDistance([lon,23],xy)<1.48;
  const label=(xy:[number,number],name:string)=>{
    if(!visible(xy))return null;
    const [x,y]=p(xy)!;
    return <text x={x} y={y} textAnchor="middle" fontSize="11" fontWeight="bold" stroke="#fff" paintOrder="stroke" strokeWidth="2.7" fill="#19363d">{name}</text>;
  };
  return <div className="vl-map"><svg viewBox="0 0 440 280" aria-label={names[projection]} role="img" style={globe?{cursor:'grab',touchAction:'pan-y'}:{}}
    onPointerDown={e=>{if(globe){e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.dataset.drag=[e.clientX,lon,(e.target as SVGElement).dataset.region].join(',')}}}
    onPointerUp={e=>{
      if(!globe||!e.currentTarget.dataset.drag)return;
      const [x,,region]=e.currentTarget.dataset.drag.split(',').map(Number);
      if(region&&Math.abs(x-e.clientX)<4) locate(region===2?20:-42);
    }}
    onPointerMove={e=>{
      if(!globe||!e.currentTarget.hasPointerCapture(e.pointerId))return;
      const [x,l]=e.currentTarget.dataset.drag!.split(',').map(Number);
      rotate(Math.round((l+(x-e.clientX)*220/e.currentTarget.clientWidth+540)%360-180));
    }}>
    <defs>
      <radialGradient id={id} cx=".38" cy=".32" r=".69"><stop stopColor="#87b3bd"/><stop offset=".68" stopColor="#43778d"/><stop offset="1" stopColor="#173e54"/></radialGradient>
      <radialGradient id={id+'v'}><stop offset=".82" stopColor="#082739" stopOpacity="0"/><stop offset="1" stopColor="#082739" stopOpacity=".32"/></radialGradient>
    </defs>
    <Land geo={geo} i={i} id={id}/>
    </svg>
    <svg viewBox="0 0 440 280" aria-hidden="true">
    <g pointerEvents="none">
    {i!==2&&<g className="vl-indicatrices">
      {[0,lat].map(y=>{
        const color=y?'#ac3b17':'#164574';
        const xs=i===0?[-120,-60,0,60,120]:[globe?lon+30:-110];
        return <g key={y} stroke={color}>
          <path d={path({type:'LineString',coordinates:Array.from({length:361},(_,j)=>[j-180,y])})??''}
            strokeDasharray="3 3" strokeWidth=".9" opacity=".8" fill="none"/>
          {xs.map(x=><path key={x} d={path(geoCircle().center([x,y]).radius(i===0?2.4:3.5)())??''}
            fill={color} fillOpacity=".26" strokeWidth={i===0?1:1.5}/>)}
        </g>;
      })}
    </g>}
    {i===2&&globe&&<circle cx="220" cy="140" r="130" fill={'url(#'+id+'v)'} pointerEvents="none"/>}
    {label(green,'格陵兰')}{label(south,'非洲')}
    {globe&&<text x="12" y="265" fill={i===2?'#bed6dc':'#52747a'} fontSize="12">{Math.abs(lon)}°{lon<0?'W':'E'}</text>}
    </g>
  </svg></div>
}

function Loaded({mode,retry}:{mode:Mode,retry:()=>void}){
  const {world,error}=useWorldMap();
  const [projection,project]=useState(0),[lat,setLat]=useState(60),[lon,rotate]=useState(-10);
  const locate=(l:number)=>{rotate(l);project(0)};
  const geo=useMemo(()=>geometry(world,projection,lon),[world,projection,lon]);
  if(!world)return error?<p>世界边界载入失败。<button onClick={retry}>重试</button></p>:<p>载入本地世界边界…</p>;
  return <>
    <div className="vl-tools">
      {names.map((n,j)=><button key={n} aria-pressed={j===projection} onClick={()=>project(j)}>{n}</button>)}
      {mode.variants.some(i=>i!==2)&&<Slider name={mode.variants.length>1?'A、B 北纬 °':'北纬 °'} min={10} max={75} value={lat} change={setLat}/>}
    </div>
    <Plates {...mode}>{i=><>
      <div className="vl-earth"><MapView {...{i,geo,projection,lat,lon,rotate,locate}}/></div>
      {i===2?<div className="vl-note">{projection===0?'拖动球面旋转 · 选择陆地定位':'经纬网间隔 10° · 比较海陆轮廓'}</div>:
        <div className="vl-note vl-comparison">
          <span>赤道</span><span>北纬 {lat}°</span>
          {i===0?'球面等大圆的投影形变':<output>局部面积比 <b>{areaRatio(projection,lat).toFixed(2)} 倍</b></output>}
        </div>}
    </>}</Plates>
    <div className="vl-tools"><button onClick={()=>locate(-42)}>定位格陵兰</button><button onClick={()=>locate(20)}>定位非洲</button>
      {projection===0?<Slider name="中央经度 °" min={-180} max={180} value={lon} change={rotate}/>:<small>{projection===1?'墨卡托 · 极区裁切':'等积投影 · 保留面积比例'}</small>}
    </div>
    {mode.variants.includes(1)&&<small>两圆在球面上等大。以同一经线的赤道处为 1，{['正射投影越靠近球缘，图上面积越小。','墨卡托局部面积比为 1 / cos²φ。','Equal Earth 改变形状，保留面积比例。'][projection]}</small>}
  </>
}

export function AreaExamples(){
  const {world,error}=useWorldMap();
  const regions=useMemo(()=>world && [world.features.filter(f=>Number(f.id)===304),world.features.filter(isAfrica)]
    .map(features=>({type:'FeatureCollection' as const,features})),[world]);
  if(!regions)return <p>{error?'边界加载失败，请重新打开案例。':'载入本地世界边界…'}</p>;
  return <>
    <h3>格陵兰岛与非洲的面积对比</h3>
    <ProjectionStudy regions={regions} i={0}/>
    <ProjectionStudy regions={regions} i={2}/>
  </>;
}
export default function Earth(mode:Mode){
  const [attempt,set]=useState(0);
  return <Loaded key={attempt} mode={mode} retry={()=>set(attempt+1)}/>
}
