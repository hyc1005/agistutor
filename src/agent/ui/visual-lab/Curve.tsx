import { PlotSvg } from '../primitives/PlotSvg';
import {useState} from 'react';
import {sphericalSemivariogram} from '../../../geostat-math';
import CurveStudy from './CurveStudy';
import {Plates,Slider,type Mode} from './visual-primitives';
import type {VariogramCurveProps} from '../../gis-widgets/types';

export default function Curve(mode:Mode){
  const [range,setRange]=useState(50),[nugget,setNugget]=useState(.2),[partialSill,setPartial]=useState(.8);
  const [probe,read]=useState(25);
  const [reference,freeze]=useState(80);
  const study=mode.detail?.action==='对比曲线'||mode.detail?.action==='查看原点';
  const params={range,nugget,partialSill};
  const sill=nugget+partialSill;
  const gamma=(h:number)=>sphericalSemivariogram(h,{range,nugget,partialSill});
  const X=(h:number)=>44+2.9*h,Y=(z:number)=>218-115*z;
  const line=(a:number)=>'M44 '+Y(nugget)+Array.from({length:120},(_,k)=>' L'+X(k+1)+' '+Y(sphericalSemivariogram(k+1,{...params,range:a}))).join('');
  const curve=line(range);
  return <>
    <div className="vl-tools">
      {!study&&<Slider name="距离 h" min={0} max={120} value={probe} change={read}/>}
      <Slider name="变程 a" value={range} min={10} max={100} change={setRange}/>
      <output>基台 {sill.toFixed(2)}　γ({probe}) = <b>{gamma(probe).toFixed(3)}</b></output>
    </div>
    <Plates {...mode}>{i=>{
      const ink=['#19354d','#097c73','#87401d'][i];
      const accent=['#b74b34','#cd572d','#186351'][i];
      const x=X(range),y=Y(sill);
      return <>
      {study&&<>
        <CurveStudy {...{i,params,h:probe,read,reference,freeze:()=>freeze(range)}}/>
        <div className="vl-tools vl-params">
          {i!==1&&<Slider name="距离 h" min={0} max={120} value={probe} change={read}/>}
          <Slider name="块金值" min={0} max={.4} step={.05} value={nugget} change={setNugget}/>
          <Slider name="偏基台值" min={.1} max={1.2} step={.05} value={partialSill} change={setPartial}/>
        </div>
      </>}
      <svg className="vl-curve" viewBox="0 0 430 266" role="img" aria-label="球状半变异函数，点击曲线区域选择距离"
        style={{cursor:'crosshair',touchAction:'pan-y'}} onPointerDown={e=>{
          const pt=new DOMPoint(e.clientX,e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
          read(Math.min(120,Math.max(0,Math.round((pt.x-44)/2.9))));
        }}>
        <g fontSize="12" fill={ink}>
          {i===1&&<path d={curve+' V218 H44Z'} fill="#19a79519"/>}
          {i===2&&<rect x={x} width={392-x} y={y} height={218-y} fill="#296e5a10"/>}
          {[0,.4,.8,1.2,1.6].map(v=><g key={v}>
            <path d={'M44 '+Y(v)+' H392'} stroke="#49606b30" strokeDasharray={i===0?'2 3':undefined}/>
            <text x="35" y={Y(v)+4} textAnchor="end">{v}</text>
          </g>)}
          {[0,20,40,60,80,100,120].map(v=><text key={v} x={X(v)} y="235" textAnchor="middle">{v}</text>)}
          <path d="M44 24V218H398" stroke={ink} fill="none"/>
          <text x="17" y="17" fontSize="14">γ(h)</text>
          <text x="220" y="257" textAnchor="middle">距离 h</text>
          <path d={'M44 '+y+' H392 M'+x+' '+y+' V218'} stroke={accent} fill="none" strokeDasharray="5 4"/>
          {study&&i===0&&<path d={line(reference)} fill="none" stroke="#bb693d" strokeDasharray="4 3" strokeWidth="1.7"/>}
          <path d={curve} stroke={ink} strokeWidth={i===1?3.5:2.1} fill="none"/>
          <text x="393" y={y-10} textAnchor="end">基台 {sill.toFixed(2)}</text>
          <circle cx={x} cy={y} r="4" fill={accent}/>
          <text x={x+5} y={y>187?y-12:y+22} fill={accent}>a = {range}</text>
          <circle cx="44" cy="218" r="3.4" fill={ink}/>
          {nugget>0&&<circle cx="44" cy={Y(nugget)} r="3.8" stroke={ink} strokeWidth="1.5" fill="white"/>}
          {i===2&&<g stroke={accent} fill="none">
            <path d={'M57 '+y+' h8 m-4 0 V'+Y(nugget)+' m-4 0 h8'}/>
            <path d={'M44 209 V202 M44 206 H'+x+' m0 -4 v7'}/>
          </g>}
          {i===1&&<line x1={X(probe)} x2={X(probe)} y1="28" y2="218" stroke="#0d756d" strokeOpacity=".55"/>}
          <circle cx={X(probe)} cy={Y(gamma(probe))} r="5" stroke="white" strokeWidth="2" fill={accent}/>
        </g>
      </svg>
      {i===1&&<CurveStudy {...{i,params,h:probe,read,reference,freeze:()=>freeze(range)}}/>}
      {!study&&i!==1&&<div className="vl-note">{i===0?'球状模型 · 无量纲示例':'偏基台 '+partialSill.toFixed(2)+'　·　块金值 '+nugget.toFixed(2)}</div>}
      {study&&<div className="vl-note">球状模型　0 &lt; h &lt; a 时，γ(h) = {nugget} + {partialSill} × [1.5(h/a) − 0.5(h/a)³]　·　h ≥ a 时，γ(h) = {sill.toFixed(2)}</div>}
      </>;
    }}</Plates>
  </>
}

export function EmbeddedCurve({
  initialProps,
  onChange,
}: {
  initialProps: VariogramCurveProps;
  onChange?: (next: VariogramCurveProps) => void;
}) {
  const [range, setRange] = useState(initialProps.range);
  const [nugget, setNugget] = useState(initialProps.nugget);
  const [partialSill, setPartialSill] = useState(() =>
    Math.max(0.1, Math.min(1.2, Number((initialProps.sill - initialProps.nugget).toFixed(2)))),
  );
  const [probe, setProbe] = useState(initialProps.distance);
  const [showParams, setShowParams] = useState(initialProps.showParams);
  const [reference, setReference] = useState(80);

  const emit = (r: number, n: number, p: number, d: number, sp: boolean) => {
    onChange?.({
      range: r,
      nugget: n,
      sill: Number((n + p).toFixed(2)),
      distance: d,
      showParams: sp,
    });
  };

  const params = { range, nugget, partialSill };
  const sill = nugget + partialSill;
  const gamma = (h: number) => sphericalSemivariogram(h, params);
  const X = (h: number) => 44 + 2.9 * h;
  const Y = (z: number) => 218 - 115 * z;
  const line = (a: number) =>
    'M44 ' +
    Y(nugget) +
    Array.from({ length: 120 }, (_, k) => ' L' + X(k + 1) + ' ' + Y(sphericalSemivariogram(k + 1, { ...params, range: a }))).join('');
  const curve = line(range);
  const ink = '#097c73';
  const accent = '#cd572d';
  const x = X(range);
  const y = Y(sill);

  return (
    <>
      <div className="vl-tools">
        <Slider
          name="距离 h"
          min={0}
          max={120}
          value={probe}
          change={(d) => {
            setProbe(d);
            emit(range, nugget, partialSill, d, showParams);
          }}
        />
        <Slider
          name="变程 a"
          value={range}
          min={10}
          max={100}
          change={(r) => {
            setRange(r);
            emit(r, nugget, partialSill, probe, showParams);
          }}
        />
        <output>
          基台 {sill.toFixed(2)}　γ({probe}) = <b>{gamma(probe).toFixed(3)}</b>
        </output>
        <button
          type="button"
          aria-pressed={showParams}
          onClick={() => {
            const next = !showParams;
            setShowParams(next);
            emit(range, nugget, partialSill, probe, next);
          }}
        >
          {showParams ? '收起块金/偏基台' : '调节块金/偏基台'}
        </button>
      </div>
      <div className="vl-plates" data-many={false}>
        <figure className="vl-plate vl-1">
          {showParams && (
            <div className="vl-tools vl-params">
              <Slider
                name="块金值"
                min={0}
                max={0.4}
                step={0.05}
                value={nugget}
                change={(n) => {
                  setNugget(n);
                  emit(range, n, partialSill, probe, showParams);
                }}
              />
              <Slider
                name="偏基台值"
                min={0.1}
                max={1.2}
                step={0.05}
                value={partialSill}
                change={(p) => {
                  setPartialSill(p);
                  emit(range, nugget, p, probe, showParams);
                }}
              />
            </div>
          )}
          <PlotSvg
            className="vl-curve"
            viewBox="0 0 430 266"
            role="img"
            aria-label="球状半变异函数，点击曲线区域选择距离"
            style={{ cursor: 'crosshair', touchAction: 'pan-y' }}
            onPointerDown={(e) => {
              const ctm = e.currentTarget.getScreenCTM();
              if (!ctm) return;
              const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
              const next = Math.min(120, Math.max(0, Math.round((pt.x - 44) / 2.9)));
              setProbe(next);
              emit(range, nugget, partialSill, next, showParams);
            }}
          >
            <g fontSize="var(--plot-label, 14px)" fill={ink}>
              <path d={curve + ' V218 H44Z'} fill="#19a79519" />
              {[0, 0.4, 0.8, 1.2, 1.6].map((v) => (
                <g key={v}>
                  <path d={'M44 ' + Y(v) + ' H392'} stroke="#49606b30" />
                  <text x="35" y={Y(v) + 4} textAnchor="end">{v}</text>
                </g>
              ))}
              {[0, 20, 40, 60, 80, 100, 120].map((v) => (
                <text key={v} x={X(v)} y="235" textAnchor="middle">{v}</text>
              ))}
              <path d="M44 24V218H398" stroke={ink} fill="none" />
              <text x="17" y="18" fontSize="var(--plot-label, 14px)">γ(h)</text>
              <text x="220" y="257" textAnchor="middle">距离 h</text>
              <path d={'M44 ' + y + ' H392 M' + x + ' ' + y + ' V218'} stroke={accent} fill="none" strokeDasharray="5 4" />
              <path d={curve} stroke={ink} strokeWidth={3.2} fill="none" />
              <text x="393" y={y - 10} textAnchor="end">基台 {sill.toFixed(2)}</text>
              <circle cx={x} cy={y} r="4" fill={accent} />
              <text x={x + 5} y={y > 187 ? y - 12 : y + 24} fill={accent}>a = {range}</text>
              <circle cx="44" cy="218" r="3.4" fill={ink} />
              {nugget > 0 && <circle cx="44" cy={Y(nugget)} r="3.8" stroke={ink} strokeWidth="1.5" fill="white" />}
              <line x1={X(probe)} x2={X(probe)} y1="28" y2="218" stroke="#0d756d" strokeOpacity=".55" />
              <circle cx={X(probe)} cy={Y(gamma(probe))} r="5" stroke="white" strokeWidth="2" fill={accent} />
            </g>
          </PlotSvg>
          <CurveStudy
            i={1}
            params={params}
            h={probe}
            read={(d) => {
              setProbe(d);
              emit(range, nugget, partialSill, d, showParams);
            }}
            reference={reference}
            freeze={() => setReference(range)}
          />
          {showParams && (
            <div className="vl-note">
              球状模型　0 &lt; h &lt; a 时，γ(h) = {nugget.toFixed(2)} + {partialSill.toFixed(2)} × [1.5(h/a) − 0.5(h/a)³]　·　h ≥ a 时，γ(h) = {sill.toFixed(2)}
            </div>
          )}
        </figure>
      </div>
    </>
  );
}
