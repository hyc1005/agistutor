import { SpectrumEvidence } from '../SpectrumEvidence';
import { PlotChoice } from './PlotChoice';
import { PlotSvg, usePlotWidth } from './PlotSvg';
import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  ATMOSPHERE_ABSORPTION_BANDS,
  COMPOSITE_PRESETS,
  computeSpectralIndex,
  interpretNdvi,
  SPECTRAL_BANDS,
  SPECTRAL_TARGETS,
  SPECTRAL_WAVELENGTHS_UM,
  synthesizeBandColor,
} from '../../gis-primitives/math/spectral';
import type {
  SpectralBandLabProps,
  SpectralIndexKind,
  SpectralTargetId,
} from '../../gis-primitives/types';

interface Props {
  value: SpectralBandLabProps;
  onChange: (next: SpectralBandLabProps) => void;
}

const ALL_TARGETS: SpectralTargetId[] = [
  'healthy_veg',
  'stressed_veg',
  'clear_water',
  'turbid_water',
  'dry_soil',
  'wet_soil',
  'urban',
  'snow_ice',
];

export function SpectralBandPrimitive({ value, onChange }: Props) {
  const { ref, width: W } = usePlotWidth(354);
  const H = 228;
  const padL = 52;
  const padR = 20;
  const padT = 32;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xOf = (um: number) => padL + ((um - 0.4) / (2.4 - 0.4)) * plotW;
  const yOf = (refl: number) => padT + (1 - Math.max(0, Math.min(1, refl))) * plotH;

  const customNdvi = useMemo(
    () =>
      computeSpectralIndex('NDVI', {
        red: value.customRed,
        green: 0.12,
        nir: value.customNir,
        swir1: 0.24,
      }),
    [value.customRed, value.customNir],
  );

  function toggleTarget(id: SpectralTargetId) {
    const exists = value.targets.includes(id);
    if (exists && value.targets.length <= 1) return;
    const next = exists
      ? value.targets.filter((t) => t !== id)
      : [...value.targets, id].slice(-4);
    onChange({ ...value, targets: next });
  }

  const preset = COMPOSITE_PRESETS.find((p) =>
    p.r === value.redChannel && p.g === value.greenChannel && p.b === value.blueChannel,
  );
  const view=value.view??'compare';
  const bands = [value.redChannel, value.greenChannel, value.blueChannel].join('/');

  return (
    <div ref={ref} className="gis-prim-body" data-primitive="spectral_band_lab">
      <div className="gis-prim-toolbar">
        <PlotChoice<'compare'|'curve'|'index'> label="光谱视图" value={view}
          options={[{id:'compare',label:'地物对比'},{id:'curve',label:'光谱形态'},{id:'index',label:'NDVI 计算'}]}
          onChange={view=>onChange({...value,view})}/>
      <details className="gis-spectral-targets" hidden={view==='index'}>
        <summary aria-label="更换对比地物">
          {view==='curve' && value.targets.map((id) => (
            <span key={id}>
              <i style={{ background: SPECTRAL_TARGETS[id].strokeVar }} />
              {SPECTRAL_TARGETS[id].label}
            </span>
          ))}
          <span className="gis-spectral-edit">更换地物</span>
        </summary>
        <div className="gis-prim-pills">
          {ALL_TARGETS.map((id) => {
            const active = value.targets.includes(id);
            return (
              <button key={id} type="button" aria-pressed={active}
                className={`gis-prim-pill${active ? ' is-active' : ''}`}
                disabled={active ? value.targets.length === 1 : value.targets.length >= 4}
                onClick={() => toggleTarget(id)}>
                {SPECTRAL_TARGETS[id].label}
              </button>
            );
          })}
        </div>
        <p className="gis-prim-note">选择 1–4 类地物进行对比。</p>
      </details>

      </div>
      {view==='curve' && <div className="experiment-spectrum">
        <label>观察波段　<select value={value.observedBand??'nir'} onChange={e=>onChange({...value,observedBand:e.target.value as SpectralBandLabProps['observedBand']})}>
          {SPECTRAL_BANDS.map(b=><option key={b.id} value={b.id}>{b.label} · {b.centerUm} μm</option>)}
        </select></label>
        <SpectrumEvidence value={value} band={value.observedBand??'nir'}/>
      </div>}
      {view==='compare' && <div className="gis-prim-stage">
        <PlotSvg className="gis-prim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="典型地物光谱反射率曲线">
          {/* Atmospheric absorption windows */}
          {value.showAtmosphere &&
            ATMOSPHERE_ABSORPTION_BANDS.map((ab, i) => (
              <rect
                key={i}
                x={xOf(ab.minUm)}
                y={padT}
                width={xOf(ab.maxUm) - xOf(ab.minUm)}
                height={plotH}
                fill="var(--gp-slate-soft)" opacity={0.62}
              />
            ))}

          {/* Assigned RGB band columns */}
          {[
            { id: value.redChannel, color: 'var(--gp-terracotta)', tag: 'R' },
            { id: value.greenChannel, color: 'var(--gp-moss)', tag: 'G' },
            { id: value.blueChannel, color: 'var(--gp-cobalt)', tag: 'B' },
          ].map((ch, idx) => {
            const b = SPECTRAL_BANDS.find((sb) => sb.id === ch.id)!;
            const bx = xOf(b.minUm);
            const bw = xOf(b.maxUm) - bx;
            return (
              <g key={`${ch.tag}_${idx}`}>
                <rect x={bx} y={padT} width={bw} height={plotH} fill={ch.color} opacity={0.10} />
                <rect x={bx} y={padT - 5} width={bw} height={3} fill={ch.color}>
                  <title>{ch.tag} · {b.label}</title>
                </rect>
              </g>
            );
          })}

          {/* Axes & Y ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((yVal) => (
            <g key={yVal}>
              <line
                x1={padL}
                y1={yOf(yVal)}
                x2={W - padR}
                y2={yOf(yVal)}
                stroke="var(--gp-border)"
                strokeWidth={1}
              />
              <text x={padL - 6} y={yOf(yVal) + 4} textAnchor="end" className="gis-axis is-mono">
                {(yVal * 100).toFixed(0)}%
              </text>
            </g>
          ))}
          {[0.5, 0.86, 1.2, 1.61, 2.2].map((um) => (
            <text
              key={um}
              x={xOf(um)}
              y={H - 8}
              textAnchor="middle"
              className="gis-axis is-mono"
            >
              {um}
            </text>
          ))}

          <text x={padL} y={16} className="gis-axis">反射率</text>
          <text x={W - padR} y={16} textAnchor="end" className="gis-axis">波长 μm</text>
          {/* Reflectance curves */}
          {value.targets.map((tid) => {
            const prof = SPECTRAL_TARGETS[tid];
            const d = prof.curve
              .map((refl, i) => `${i === 0 ? 'M' : 'L'} ${xOf(SPECTRAL_WAVELENGTHS_UM[i]).toFixed(1)} ${yOf(refl).toFixed(1)}`)
              .join(' ');
            return (
              <path
                key={tid}
                d={d}
                fill="none"
                stroke={prof.strokeVar}
                strokeWidth={2.2}
                vectorEffect="non-scaling-stroke"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        </PlotSvg>
      </div>}
      {view==='compare' && <>

      <div className="gis-prim-toolbar">
        <PlotChoice label="波段合成方式" value={preset?.id ?? 'custom'}
          options={preset ? COMPOSITE_PRESETS : [{ id: 'custom', label: bands }, ...COMPOSITE_PRESETS]}
          onChange={(id) => {
            const p = COMPOSITE_PRESETS.find((item) => item.id === id);
            if (p) onChange({ ...value, redChannel: p.r, greenChannel: p.g, blueChannel: p.b });
          }} />
        <PlotChoice<SpectralIndexKind> label="光谱指数" value={value.indexKind}
          options={(['NDVI', 'NDWI', 'NDBI'] as const).map((id) => ({ id, label: id }))}
          onChange={(indexKind) => onChange({ ...value, indexKind })} />
      </div>
      <div className="gis-prim-table-wrap">
        <table className="gis-prim-table gis-spectral-table">
          <thead>
            <tr>
              <th>地物</th>
              <th>显色</th>
              <th>Red / NIR</th>
              <th>{value.indexKind}</th>
            </tr>
          </thead>
          <tbody>
            {value.targets.map((tid) => {
              const prof = SPECTRAL_TARGETS[tid];
              const hex = synthesizeBandColor(tid, value.redChannel, value.greenChannel, value.blueChannel);
              const idxVal = computeSpectralIndex(value.indexKind, prof.bands);
              return (
                <tr key={tid}>
                  <td><span aria-hidden="true" style={{color:prof.strokeVar}}>━ </span>{prof.label}</td>
                  <td>
                    <span className="gis-spectral-swatch" title={hex} role="img"
                      aria-label={`合成色 ${hex}`} style={{ background: hex }} />
                  </td>
                  <td>
                    {prof.bands.red.toFixed(2)} / {prof.bands.nir.toFixed(2)}
                  </td>
                  <td>
                    <strong>{idxVal.toFixed(2)}</strong>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      </>}
      {view!=='curve' && (
      <details key={view} open={view==='index'} className="gis-prim-more">
        <summary>自定义像元 · NDVI {customNdvi.toFixed(3)}</summary>
        <div className="gis-prim-split">
          <TactileSlider
            label="自定义红光 Red"
            value={value.customRed}
            min={0.02}
            max={0.9}
            step={0.01}
            valueText={value.customRed.toFixed(2)}
            onChange={(customRed) => onChange({ ...value, customRed })}
          />
          <TactileSlider
            label="自定义近红外 NIR"
            value={value.customNir}
            min={0.02}
            max={0.9}
            step={0.01}
            valueText={value.customNir.toFixed(2)}
            onChange={(customNir) => onChange({ ...value, customNir })}
          />
        </div>
        <p className="gis-prim-note">
          ({value.customNir.toFixed(2)} − {value.customRed.toFixed(2)}) / ({value.customNir.toFixed(2)} + {value.customRed.toFixed(2)}) = <strong>{customNdvi.toFixed(3)}</strong>（{interpretNdvi(customNdvi)}）
        </p>
      </details>)}
    </div>
  );
}
