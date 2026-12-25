import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  computeTerrainProfileLos,
  STRATIFIED_PRESETS,
} from '../../gis-primitives/math/profile';
import type {
  ProfileCrossSectionProps,
  ProfileMode,
  StratifiedPresetId,
} from '../../gis-primitives/types';

interface Props {
  value: ProfileCrossSectionProps;
  onChange: (next: ProfileCrossSectionProps) => void;
}

const TONE_FILL: Record<string, string> = {
  teal: 'var(--gp-teal-soft)',
  slate: 'var(--gp-slate-soft)',
  ochre: 'var(--gp-ochre-soft)',
  cobalt: 'var(--gp-cobalt-soft)',
  moss: 'var(--gp-moss-soft)',
  terracotta: 'var(--gp-terracotta-soft)',
};

const TONE_STROKE: Record<string, string> = {
  teal: 'var(--gp-teal)',
  slate: 'var(--gp-slate)',
  ochre: 'var(--gp-ochre)',
  cobalt: 'var(--gp-cobalt)',
  moss: 'var(--gp-moss)',
  terracotta: 'var(--gp-terracotta)',
};

export function ProfileCrossSectionPrimitive({ value, onChange }: Props) {
  const los = useMemo(
    () =>
      computeTerrainProfileLos(
        value.elevations,
        value.stepDistM,
        value.observerIdx,
        value.targetIdx,
        value.observerHeightM,
      ),
    [
      value.elevations,
      value.stepDistM,
      value.observerIdx,
      value.targetIdx,
      value.observerHeightM,
    ],
  );

  const preset = STRATIFIED_PRESETS[value.stratifiedPreset];
  const layers = value.customLayers ?? preset.layers;
  const selIdx = Math.max(0, Math.min(layers.length - 1, value.selectedLayerIdx));
  const selLayer = layers[selIdx];

  const W = 420;
  const H = 210;
  const padL = 44;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minZ = Math.min(...los.elevations) - 20;
  const maxZ = Math.max(...los.elevations, los.observerTopElev) + 25;
  const zSpan = Math.max(10, maxZ - minZ);
  const n = los.elevations.length;
  const xOf = (i: number) => padL + (i / Math.max(1, n - 1)) * plotW;
  const yOf = (z: number) => padT + (1 - (z - minZ) / zSpan) * plotH;

  const terrainLine = los.elevations
    .map((z, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(z).toFixed(1)}`)
    .join(' ');
  const terrainArea = `${terrainLine} L ${xOf(n - 1).toFixed(1)} ${(H - padB).toFixed(1)} L ${xOf(0).toFixed(1)} ${(H - padB).toFixed(1)} Z`;

  return (
    <div className="gis-prim-body" data-primitive="profile_cross_section">
      <div className="gis-prim-toolbar">
        <div className="gis-prim-pills" role="tablist" aria-label="剖面图解模式">
          {(
            [
              ['terrain_profile', '地形剖面与通视线 (LOS)'],
              ['stratified_layers', '地学垂直圈层剖面'],
            ] as Array<[ProfileMode, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={value.mode === id}
              className={`gis-prim-pill${value.mode === id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...value, mode: id })}
            >
              {label}
            </button>
          ))}
        </div>
        {value.mode === 'terrain_profile' && (
          <span className={`gis-prim-tag${los.visible ? '' : ' is-warn'}`}>
            {los.visible ? '视线通视' : `第 #${los.blockingIdx} 点遮挡`}
          </span>
        )}
      </div>

      {value.mode === 'terrain_profile' ? (
        <>
          <div className="gis-prim-stage">
            <svg className="gis-prim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="地形纵断面与通视线分析图">
              {/* Elevation baseline */}
              <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="var(--gp-border)" />
              <text x={padL - 6} y={padT + 6} textAnchor="end" fontSize="13" className="is-mono">
                {Math.round(maxZ)}m
              </text>
              <text x={padL - 6} y={H - padB} textAnchor="end" fontSize="13" className="is-mono">
                {Math.round(minZ)}m
              </text>

              {/* Filled terrain profile */}
              <path d={terrainArea} fill="var(--gp-ochre-soft)" />
              <path d={terrainLine} fill="none" stroke="var(--gp-ochre)" strokeWidth={2.5} />

              {/* Observer tower */}
              <line
                x1={xOf(los.observerIdx)}
                y1={yOf(los.elevations[los.observerIdx])}
                x2={xOf(los.observerIdx)}
                y2={yOf(los.observerTopElev)}
                stroke="var(--gp-cobalt)"
                strokeWidth={3}
              />

              {/* Line of Sight ray */}
              <line
                x1={xOf(los.observerIdx)}
                y1={yOf(los.observerTopElev)}
                x2={xOf(los.targetIdx)}
                y2={yOf(los.targetElev)}
                stroke={los.visible ? 'var(--gp-teal)' : 'var(--gp-terracotta)'}
                strokeWidth={2.4}
                strokeDasharray="6 4"
              />

              {/* Sample points */}
              {los.elevations.map((z, i) => {
                const isObs = i === los.observerIdx;
                const isTgt = i === los.targetIdx;
                const isBlk = i === los.blockingIdx;
                return (
                  <g key={i}>
                    <circle
                      cx={xOf(i)}
                      cy={yOf(z)}
                      r={isObs || isTgt || isBlk ? 6 : 3.5}
                      fill={
                        isBlk
                          ? 'var(--gp-terracotta)'
                          : isObs
                            ? 'var(--gp-cobalt)'
                            : isTgt
                              ? 'var(--gp-teal)'
                              : 'var(--gp-ochre)'
                      }
                    />
                    {i % 2 === 0 && (
                      <text x={xOf(i)} y={H - 10} textAnchor="middle" fontSize="13" className="is-mono">
                        {i * los.stepDistM}m
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="gis-prim-split">
            <TactileSlider
              label="观察站塔高"
              value={value.observerHeightM}
              min={0}
              max={80}
              step={1}
              valueText={`+${value.observerHeightM} m`}
              onChange={(observerHeightM) => onChange({ ...value, observerHeightM })}
            />
            <TactileSlider
              label="目标点位索引"
              value={value.targetIdx}
              min={1}
              max={n - 1}
              step={1}
              valueText={`#${value.targetIdx} (${value.targetIdx * los.stepDistM} m)`}
              onChange={(targetIdx) =>
                onChange({
                  ...value,
                  targetIdx: targetIdx === value.observerIdx ? Math.min(n - 1, targetIdx + 1) : targetIdx,
                })
              }
            />
          </div>

          <div className="gis-prim-metrics">
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">最小视线净空</span>
              <span className="gis-prim-metric-value">
                {los.minClearanceM >= 0 ? '+' : ''}
                {los.minClearanceM.toFixed(1)} m
              </span>
            </div>
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">累计爬升</span>
              <span className="gis-prim-metric-value">{los.totalAscentM} m</span>
            </div>
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">最大坡度</span>
              <span className="gis-prim-metric-value">{los.maxSlopePct.toFixed(1)}%</span>
            </div>
          </div>
        </>
      ) : (
        <>
          {!value.customLayers && (
            <div className="gis-prim-pills">
              {(Object.keys(STRATIFIED_PRESETS) as StratifiedPresetId[]).map((pid) => (
                <button
                  key={pid}
                  type="button"
                  className={`gis-prim-pill${value.stratifiedPreset === pid ? ' is-active' : ''}`}
                  onClick={() =>
                    onChange({
                      ...value,
                      stratifiedPreset: pid,
                      selectedLayerIdx: 0,
                    })
                  }
                >
                  {STRATIFIED_PRESETS[pid].title.replace('剖面', '').replace('结构', '')}
                </button>
              ))}
            </div>
          )}

          <div className="gis-prim-split">
            <div className="gis-prim-stage" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="gis-prim-note">{preset.axisNote}</span>
              {layers.map((layer, idx) => {
                const isSel = idx === selIdx;
                return (
                  <button
                    key={`${layer.name}_${idx}`}
                    type="button"
                    onClick={() => onChange({ ...value, selectedLayerIdx: idx })}
                    style={{
                      textAlign: 'left',
                      padding: `${Math.round(8 + layer.thickness * 4)}px 12px`,
                      borderRadius: 8,
                      border: `${isSel ? 2 : 1}px solid ${isSel ? TONE_STROKE[layer.tone] : 'var(--gp-border)'}`,
                      background: TONE_FILL[layer.tone],
                      color: 'var(--gp-ink)',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 13.5,
                    }}
                  >
                    <strong>{layer.name}</strong>
                    <span className="is-mono" style={{ fontSize: 13, color: 'var(--gp-muted)' }}>
                      {layer.depthLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="gis-prim-controls">
              {selLayer && (
                <div className="gis-prim-compare-col">
                  <div className="gis-prim-compare-head">
                    <h5 className="gis-prim-compare-title">{selLayer.name}</h5>
                    {selLayer.depthLabel && <span className="gis-prim-tag">{selLayer.depthLabel}</span>}
                  </div>
                  <p className="gis-prim-note" style={{ color: 'var(--gp-ink)' }}>
                    {selLayer.summary}
                  </p>
                </div>
              )}
              <p className="gis-prim-note">点击左侧任意圈层/层位切换检视其深度范围与核心物理特征。</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
