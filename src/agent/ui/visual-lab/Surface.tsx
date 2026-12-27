import { PlotSvg } from '../primitives/PlotSvg';
import {useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import {estimateIDW} from '../../../geostat-math';
import {samples,field,contours,lo,hi} from './surface-model';
import {Plates,Slider,type Mode} from './visual-primitives';
import type {IdwSurfaceProps} from '../../gis-widgets/types';

const palettes=[
  ['#f9fcf7','#e6f1e9','#cbe5dc','#a6d4cc','#7bb8b9','#559ba6'],
  ['#302366','#31548b','#19888d','#31b57a','#a6dc55','#ffed7c'],
  ['#204a68','#53969e','#becfb1','#fbebbd','#e29d61','#a84b32']
];
function Raster({grid,i}:{grid:ReturnType<typeof field>,i:number}){
  const ref=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const ctx=ref.current!.getContext('2d')!;
    const stops=palettes[i].map(hex=>[1,3,5].map(a=>parseInt(hex.slice(a,a+2),16)));
    const image=ctx.createImageData(grid.n+1,grid.n+1);
    grid.data.forEach((v,k)=>{
      const t=(v-lo)/(hi-lo)*5;
      const x=i===2?Math.round(t*4)/4:t;
      const s=Math.min(4,Math.floor(x));
      for(let j=0;j<3;j++)image.data[4*k+j]=stops[s][j]+(x-s)*(stops[s+1][j]-stops[s][j]);
      image.data[4*k+3]=255;
    });
    ctx.putImageData(image,0,0);
  },[grid,i]);
  return <canvas width={grid.n+1} height={grid.n+1} ref={ref}/>;
}
export default function Surface(mode:Mode){
  const [power,setPower]=useState(2),[[x,y],probe]=useState([43,44]);
  const zoom=mode.detail?.action==='放大原图';
  const weightsView=mode.detail?.action==='查看权重';
  const table=weightsView||mode.detail?.action==='查看数据';
  const grid=useMemo(()=>field(power,zoom?240:120),[power,zoom]);
  const {paths:lines,labels}=useMemo(()=>contours(grid),[grid]);
  const {value,weights}=estimateIDW(x,y,samples,power);
  function pick(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect();
    const a=(e.clientX-r.left)*100/r.width,b=(r.bottom-e.clientY)*100/r.height;
    const near=samples.find(s=>Math.hypot(s.x-a,s.y-b)<2);
    if(near)probe([near.x,near.y]);
    else if(a>=0&&a<=100&&b>=0&&b<=100)probe([Math.round(a),Math.round(b)]);
  }
  return <>
    <div className="vl-tools"><Slider name="幂次 p" value={power} min={1} max={4} step={.1} change={setPower}/>
      <output>探针 ({x}, {y})　估值 <b>{value.toFixed(2)}</b></output></div>
    <Plates {...mode}>{i=><>
      <div className="vl-field">
        <Raster grid={grid} i={i}/>
        <svg viewBox="0 0 360 360" aria-label="插值面，点击定位探针" role="img"
          onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);pick(e)}}
          onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))pick(e)}}>
          {i!==1&&lines.map((d,j)=> <g key={j}>
            <path id={'vl-iso-'+i+'-'+j} d={d} stroke={i===0?'#164a60':'#63391e'} opacity={j%2?.36:.72} strokeWidth={j%2?.52:1} fill="none"/>
          </g>)}
          {i===0&&labels.map(l=><text key={l.z} x={l.x} y={l.y+4} textAnchor="middle" fill="#194454" stroke="white" strokeWidth="3" paintOrder="stroke" fontSize="11">{l.z}</text>)}
          {samples.map((s,j)=><g key={s.id} transform={'translate('+s.x*3.6+' '+(100-s.y)*3.6+')'}>
            {i===1&&<circle r={6+weights[j]*28} fill="#ffffff36" stroke="#ffffffab"/>}
            <circle r="4.2" fill={i===0?'none':'#193345'} stroke={i===0?'#153d50':'white'} strokeWidth="1.6"/>
            <text y="-10" fontSize="12" textAnchor="middle" fill="#122f38" stroke="#fffcf4" strokeWidth="3" paintOrder="stroke">{i===2?s.label:s.id}{(zoom||i===0)?' · '+s.z:''}</text>
          </g>)}
          <g transform={'translate('+x*3.6+' '+(100-y)*3.6+')'} fill="none">
            <circle r="8" stroke="white" strokeWidth="3"/><circle r="8" stroke="#142c3b" strokeWidth="1.4"/>
            <path d="M-12 0H12M0 -12V12" stroke="#142c3b"/>
          </g>
        </svg>
      </div>
      <div className="vl-key" style={{background:'linear-gradient(to right,'+palettes[i].join(',')+')'}}><i style={{left:100*(value-lo)/(hi-lo)+'%'}}/></div>
      <div className="vl-ticks">{[14,21,28,35,42].map(n=><span key={n}>{n}</span>)}</div>
      <div className="vl-note">{['空心点为观测值 · 等值距 3','白色光圈随样点权重增大','分层设色 · 由低到高'][i]}　/　示例值</div>
      {table&&<table><caption>{weightsView?'探针 ('+x+', '+y+') · 权重从高到低':'教学样点 · 归一化坐标'}</caption><thead><tr><th>样点</th><th>坐标</th><th>观测</th>{weightsView&&<th>权重</th>}</tr></thead><tbody>
        {samples.map((s,j)=>({...s,w:weights[j]})).sort((a,b)=>weightsView?b.w-a.w:0).map(s=><tr key={s.id}><td>{s.id} {s.label}</td><td>{s.x}, {s.y}</td><td>{s.z}</td>{weightsView&&<td>{(s.w*100).toFixed(1)}%</td>}</tr>)}
      </tbody></table>}
    </>}</Plates>
    <div className="vl-tools">{[x,y].map((v,j)=><Slider key={j} name={j?'探针 Y':'探针 X'} value={v} min={0} max={100} change={n=>probe(j?[x,n]:[n,y])}/>)}</div>
  </>
}

export function EmbeddedSurface({
  initialProps,
  zoomed = false,
  onChange,
}: {
  initialProps: IdwSurfaceProps;
  zoomed?: boolean;
  onChange?: (next: IdwSurfaceProps) => void;
}) {
  const [power, setPower] = useState(initialProps.power);
  const [[x, y], setProbe] = useState<[number, number]>([initialProps.probeX, initialProps.probeY]);
  const [showWeights, setShowWeights] = useState(initialProps.showWeights);

  const emit = (nextPower: number, nextX: number, nextY: number, nextWeights: boolean) => {
    onChange?.({
      power: nextPower,
      probeX: nextX,
      probeY: nextY,
      showWeights: nextWeights,
    });
  };

  const grid = useMemo(() => field(power, zoomed ? 240 : 120), [power, zoomed]);
  const { value, weights } = estimateIDW(x, y, samples, power);

  function pick(e: PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const a = ((e.clientX - r.left) * 100) / r.width;
    const b = ((r.bottom - e.clientY) * 100) / r.height;
    const near = samples.find((s) => Math.hypot(s.x - a, s.y - b) < 2);
    if (near) {
      setProbe([near.x, near.y]);
      emit(power, near.x, near.y, showWeights);
    } else if (a >= 0 && a <= 100 && b >= 0 && b <= 100) {
      const rx = Math.round(a);
      const ry = Math.round(b);
      setProbe([rx, ry]);
      emit(power, rx, ry, showWeights);
    }
  }

  return (
    <>
      <div className="vl-tools">
        <Slider
          name="幂次 p"
          value={power}
          min={1}
          max={4}
          step={0.1}
          change={(v) => {
            setPower(v);
            emit(v, x, y, showWeights);
          }}
        />
        <output>
          探针 ({x}, {y})　估值 <b>{value.toFixed(2)}</b>
        </output>
        <button
          type="button"
          aria-pressed={showWeights}
          onClick={() => {
            const next = !showWeights;
            setShowWeights(next);
            emit(power, x, y, next);
          }}
        >
          {showWeights ? '隐藏权重表' : '查看权重'}
        </button>
      </div>
      <div className="vl-plates" data-many={false}>
        <figure className="vl-plate vl-1">
          <div className="vl-field">
            <Raster grid={grid} i={1} />
            <PlotSvg
              viewBox="0 0 360 360"
              aria-label="插值面，点击定位探针"
              role="img"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                pick(e);
              }}
              onPointerMove={(e) => {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) pick(e);
              }}
            >
              {samples.map((s, j) => (
                <g key={s.id} transform={'translate(' + s.x * 3.6 + ' ' + (100 - s.y) * 3.6 + ')'}>
                  <circle r={6 + weights[j] * 28} fill="#ffffff36" stroke="#ffffffab" />
                  <circle r="4.2" fill="#193345" stroke="white" strokeWidth="1.6" />
                  <text
                    y="-10"
                    fontSize="var(--plot-label, 14px)"
                    textAnchor="middle"
                    fill="#122f38"
                    stroke="#fffcf4"
                    strokeWidth="3"
                    paintOrder="stroke"
                  >
                    {s.id}
                    {zoomed ? ' · ' + s.z : ''}
                  </text>
                </g>
              ))}
              <g transform={'translate(' + x * 3.6 + ' ' + (100 - y) * 3.6 + ')'} fill="none">
                <circle r="8" stroke="white" strokeWidth="3" />
                <circle r="8" stroke="#142c3b" strokeWidth="1.4" />
                <path d="M-12 0H12M0 -12V12" stroke="#142c3b" />
              </g>
            </PlotSvg>
          </div>
          <div className="vl-key" style={{ background: 'linear-gradient(to right,' + palettes[1].join(',') + ')' }}>
            <i style={{ left: (100 * (value - lo)) / (hi - lo) + '%' }} />
          </div>
          <div className="vl-ticks">
            {[14, 21, 28, 35, 42].map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <div className="vl-note">白色光圈随样点权重增大 · 拖动或点击色面移动探针</div>
          {showWeights && (
            <table>
              <caption>探针 ({x}, {y}) · 权重从高到低</caption>
              <thead>
                <tr>
                  <th>样点</th>
                  <th>坐标</th>
                  <th>观测</th>
                  <th>权重</th>
                </tr>
              </thead>
              <tbody>
                {samples
                  .map((s, j) => ({ ...s, w: weights[j] }))
                  .sort((a, b) => b.w - a.w)
                  .map((s) => (
                    <tr key={s.id}>
                      <td>{s.id} {s.label}</td>
                      <td>{s.x}, {s.y}</td>
                      <td>{s.z}</td>
                      <td>{(s.w * 100).toFixed(1)}%</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
        </figure>
      </div>
      <div className="vl-tools">
        <Slider
          name="探针 X"
          value={x}
          min={0}
          max={100}
          change={(nx) => {
            setProbe([nx, y]);
            emit(power, nx, y, showWeights);
          }}
        />
        <Slider
          name="探针 Y"
          value={y}
          min={0}
          max={100}
          change={(ny) => {
            setProbe([x, ny]);
            emit(power, x, ny, showWeights);
          }}
        />
      </div>
    </>
  );
}
