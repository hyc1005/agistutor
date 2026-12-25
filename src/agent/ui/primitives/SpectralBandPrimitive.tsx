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
  const W = 420;
  const H = 220;
  const padL = 44;
  const padR = 14;
  const padT = 18;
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

  return (
    <div className="gis-prim-body" data-primitive="spectral_band_lab">
      <div className="gis-prim-toolbar">
        <div className="gis-prim-pills">
          {COMPOSITE_PRESETS.map((p) => {
            const active =
              value.redChannel === p.r &&
              value.greenChannel === p.g &&
              value.blueChannel === p.b;
            return (
              <button
                key={p.id}
                type="button"
                className={`gis-prim-pill${active ? ' is-active' : ''}`}
                onClick={() =>
                  onChange({
                    ...value,
                    redChannel: p.r,
                    greenChannel: p.g,
                    blueChannel: p.b,
                  })
                }
              >
                {p.label}
              </button>
            );
          })}
        </div>
        <div className="gis-prim-pills">
          {(['NDVI', 'NDWI', 'NDBI'] as SpectralIndexKind[]).map((idx) => (
            <button
              key={idx}
              type="button"
              className={`gis-prim-pill${value.indexKind === idx ? ' is-active' : ''}`}
              onClick={() => onChange({ ...value, indexKind: idx })}
            >
              {idx}
            </button>
          ))}
        </div>
      </div>

      <div className="gis-prim-pills" aria-label="切换对比地物（最多4类）">
        {ALL_TARGETS.map((tid) => {
          const active = value.targets.includes(tid);
          return (
            <button
              key={tid}
              type="button"
              className={`gis-prim-pill${active ? ' is-active' : ''}`}
              onClick={() => toggleTarget(tid)}
            >
              {SPECTRAL_TARGETS[tid].label}
            </button>
          );
        })}
      </div>

      <div className="gis-prim-stage">
        <svg className="gis-prim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="典型地物光谱反射率曲线">
          {/* Atmospheric absorption windows */}
          {value.showAtmosphere &&
            ATMOSPHERE_ABSORPTION_BANDS.map((ab, i) => (
              <rect
                key={i}
                x={xOf(ab.minUm)}
                y={padT}
                width={xOf(ab.maxUm) - xOf(ab.minUm)}
                height={plotH}
                fill="var(--gp-slate-soft)"
              />
            ))}

          {/* Assigned RGB band columns */}
          {[
            { id: value.redChannel, color: 'rgba(220, 38, 38, 0.16)', tag: 'R' },
            { id: value.greenChannel, color: 'rgba(22, 163, 74, 0.16)', tag: 'G' },
            { id: value.blueChannel, color: 'rgba(37, 99, 235, 0.16)', tag: 'B' },
          ].map((ch, idx) => {
            const b = SPECTRAL_BANDS.find((sb) => sb.id === ch.id)!;
            const bx = xOf(b.minUm);
            const bw = Math.max(10, xOf(b.maxUm) - bx);
            return (
              <g key={`${ch.tag}_${idx}`}>
                <rect x={bx} y={padT} width={bw} height={plotH} fill={ch.color} />
                <text x={bx + bw / 2} y={padT + 13} textAnchor="middle" fontSize="13" fontWeight={700}>
                  {ch.tag}
                </text>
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
              <text x={padL - 6} y={yOf(yVal) + 4} textAnchor="end" fontSize="13" className="is-mono">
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
              fontSize="13"
              className="is-mono"
            >
              {um}μm
            </text>
          ))}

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
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}
        </svg>
      </div>

      {/* Synthesized RGB swatches + spectral index table */}
      <div className="gis-prim-table-wrap">
        <table className="gis-prim-table">
          <thead>
            <tr>
              <th>地物</th>
              <th>合成显色 ({value.redChannel}/{value.greenChannel}/{value.blueChannel})</th>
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
                  <td>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 10,
                        height: 10,
                        borderRadius: 99,
                        background: prof.strokeVar,
                        marginRight: 6,
                      }}
                    />
                    {prof.label}
                  </td>
                  <td>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 24,
                        height: 14,
                        borderRadius: 4,
                        background: hex,
                        border: '1px solid var(--gp-border)',
                        verticalAlign: 'middle',
                        marginRight: 6,
                      }}
                    />
                    <code>{hex}</code>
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

      {/* Interactive custom NDVI calculator */}
      <div className="gis-prim-controls">
        <div className="gis-prim-split">
          <TactileSlider
            label="自定义红光 Red"
            value={value.customRed}
            min={0.02}
            max={0.8}
            step={0.01}
            valueText={value.customRed.toFixed(2)}
            onChange={(customRed) => onChange({ ...value, customRed })}
          />
          <TactileSlider
            label="自定义近红外 NIR"
            value={value.customNir}
            min={0.02}
            max={0.85}
            step={0.01}
            valueText={value.customNir.toFixed(2)}
            onChange={(customNir) => onChange({ ...value, customNir })}
          />
        </div>
        <p className="gis-prim-note">
          实时像元 NDVI = <strong>{customNdvi.toFixed(3)}</strong>（{interpretNdvi(customNdvi)}）
        </p>
      </div>
    </div>
  );
}
