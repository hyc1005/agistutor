import { PlotChoice } from './PlotChoice';
import { PlotSvg, usePlotWidth } from './PlotSvg';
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

  const { ref, width: W } = usePlotWidth(340);
  const H = 222;
  const padL = 51;
  const padR = 13;
  const padT = 39;
  const padB = 32;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const minZ = Math.min(...los.elevations) - 20;
  const maxZ = Math.max(...los.elevations, los.observerTopElev) + 25;
  const zSpan = Math.max(10, maxZ - minZ);
  const n = los.elevations.length;
  const xOf = (i: number) => padL + (i / Math.max(1, n - 1)) * plotW;
  const yOf = (z: number) => padT + (1 - (z - minZ) / zSpan) * plotH;

  const obstruction = los.blockingIdx;
  const terrainLine = los.elevations
    .map((z, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(z).toFixed(1)}`)
    .join(' ');
  const terrainArea = `${terrainLine} L ${xOf(n - 1).toFixed(1)} ${(H - padB).toFixed(1)} L ${xOf(0).toFixed(1)} ${(H - padB).toFixed(1)} Z`;

  return (
    <div ref={ref} className="gis-prim-body" data-primitive="profile_cross_section">
      <div className="gis-prim-toolbar">
        <PlotChoice<ProfileMode> label="剖面图解模式" value={value.mode}
          options={[
            { id: 'terrain_profile', label: '地形通视' },
            { id: 'stratified_layers', label: '垂直圈层' },
          ]}
          onChange={(mode) => onChange({ ...value, mode })} />
        <span className="gis-prim-note">
          {value.mode === 'terrain_profile' ? '虚线表示通视线' : '选择层位查看特征'}
        </span>
      </div>

      {value.mode === 'terrain_profile' ? (
        <>
          <div className="gis-prim-stage">
            <PlotSvg className="gis-prim-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="地形纵断面与通视线分析图">
              <text x={0} y={17} className="gis-axis">高程 m</text>
              {[maxZ, Math.round((maxZ + minZ) / 2), minZ].map((z) => (
                <g key={z}>
                  <line x1={padL} y1={yOf(z)} x2={W - padR} y2={yOf(z)}
                    stroke="var(--gp-border)" strokeDasharray={z === minZ ? undefined : '3 4'} />
                  <text x={padL - 10} y={yOf(z) + 5} textAnchor="end" className="gis-axis is-mono">{z}</text>
                </g>
              ))}
              {/* Preserve the exact samples: no smoothing between elevations. */}
              <path d={terrainArea} fill="var(--gp-ochre-soft)" />
              <path d={terrainLine} fill="none" stroke="var(--gp-terrain)" strokeWidth={1.9} strokeLinejoin="round" />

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
                strokeWidth={2.1}
                strokeDasharray="5 4"
              />

              <circle cx={xOf(los.observerIdx)} cy={yOf(los.observerTopElev)} r={4}
                fill="var(--gp-cobalt)" stroke="var(--gp-card-bg)" strokeWidth={1.5} />
              {obstruction === null ? (
                <text x={W - padR} y={17} textAnchor="end" style={{ fill: 'var(--gp-teal)' }}>视线通畅</text>
              ) : (
                <g>
                  <line x1={xOf(obstruction)} x2={xOf(obstruction)} y1={25}
                    y2={yOf(los.elevations[obstruction]) - 8}
                    stroke="var(--gp-terracotta)" strokeOpacity={0.65} strokeDasharray="2 3" />
                  <text x={Math.max(115, Math.min(W - 63, xOf(obstruction)))} y={17}
                    textAnchor="middle" style={{ fill: 'var(--gp-terracotta)' }}>
                    {obstruction * los.stepDistM} m 处遮挡
                  </text>
                </g>
              )}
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
                      r={isBlk || isTgt ? 5 : isObs ? 2.8 : 2}
                      fill={
                        isBlk
                          ? 'var(--gp-terracotta)'
                          : isObs
                            ? 'var(--gp-cobalt)'
                            : isTgt
                              ? 'var(--gp-teal)'
                              : 'var(--gp-terrain)'
                      }
                    />
                    {(i === 0 || i === Math.floor((n - 1) / 2) || i === n - 1) && (
                      <text x={xOf(i)} y={H - 7} textAnchor={i === n - 1 ? 'end' : 'middle'} className="gis-axis is-mono">
                        {i * los.stepDistM}{i === n - 1 ? ' m' : ''}
                      </text>
                    )}
                  </g>
                );
              })}
            </PlotSvg>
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
              label="目标位置"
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
              <p className="gis-prim-note">选择圈层，查看深度与物理特征。</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
