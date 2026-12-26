import { GnssLesson } from './GnssLesson';
import { isGnssFocus } from '../../gis-primitives/gnss-lesson';
import { PlotChoice } from './PlotChoice';
import { PlotSvg } from './PlotSvg';
import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  computeGnssDop, UNIFORM_FOUR,
  computeLevelingTraverse,
  computePrecisionAccuracy,
} from '../../gis-primitives/math/survey-gnss';
import type {
  SurveyGnssGeometryProps,
  SurveyGnssMode,
} from '../../gis-primitives/types';

interface Props {
  value: SurveyGnssGeometryProps;
  onChange: (next: SurveyGnssGeometryProps) => void;
}

const MODE_TABS: Array<{ id: SurveyGnssMode; label: string }> = [
  { id: 'gnss_trilateration_dop', label: 'GNSS 交会与 GDOP' },
  { id: 'leveling_traverse', label: '水准路线平差' },
  { id: 'precision_accuracy_target', label: '精密度 vs 准确度' },
];

const CONSTELLATION_PRESETS: Array<{ label: string; angles: number[] }> = [
  { label: '均匀四星', angles: [...UNIFORM_FOUR] },
  { label: '半空分布', angles: [15, 70, 125, 175] },
  { label: '窄角聚簇', angles: [30, 52, 74, 96] },
];

export function SurveyGnssPrimitive({ value, onChange }: Props) {
  const dop = useMemo(
    () => computeGnssDop(value.satAngles, value.rangeSigmaM),
    [value.satAngles, value.rangeSigmaM],
  );
  const leveling = useMemo(
    () =>
      computeLevelingTraverse(
        value.startElev,
        value.targetEndElev,
        value.closedLoop,
        value.stations,
      ),
    [value.startElev, value.targetEndElev, value.closedLoop, value.stations],
  );
  const targetStats = useMemo(
    () => computePrecisionAccuracy(value.biasX, value.biasY, value.spreadSigma),
    [value.biasX, value.biasY, value.spreadSigma],
  );

  if(value.mode==='gnss_trilateration_dop' && isGnssFocus(value.focus)){
    return <GnssLesson value={value} focus={value.focus} onChange={onChange}/>;
  }

  // Keep the reference scale across presets. When necessary scale both axes together.
  const baseline = computeGnssDop(CONSTELLATION_PRESETS[0].angles, value.rangeSigmaM);
  const clustered = computeGnssDop(CONSTELLATION_PRESETS[2].angles, value.rangeSigmaM);
  const ellipseScale = Math.min(6, 90 / Math.max(clustered.semiMajorM,dop.semiMajorM));

  const scaleMetres = 5 * 2 ** Math.max(0, Math.ceil(Math.log2(16 / (5 * ellipseScale))));

  // Satellite 1 angle slider adjusts constellation spread live
  const sat0Angle = value.satAngles[0] ?? 25;

  return (
    <div className="gis-prim-body" data-primitive="survey_gnss_geometry">
      <div className="gis-prim-toolbar">
        <PlotChoice<SurveyGnssMode> label="测绘实验模式" value={value.mode} options={MODE_TABS}
          onChange={(mode) => onChange({ ...value, mode })} />
      </div>

      {value.mode === 'gnss_trilateration_dop' && (
        <div className="gis-prim-split">
          <div className="gis-prim-stage">
            <PlotSvg className="gis-prim-svg" viewBox="0 0 320 300" role="img" aria-label="GNSS 卫星交会与误差椭圆图">
              {/* Skyplot rings */}
              <circle cx={160} cy={150} r={116} fill="none" stroke="var(--gp-border)" strokeDasharray="4 4" />
              <circle cx={160} cy={150} r={64} fill="none" stroke="var(--gp-border)" strokeDasharray="3 4" />
              <line x1={40} y1={150} x2={280} y2={150} stroke="var(--gp-border)" />
              <line x1={160} y1={30} x2={160} y2={270} stroke="var(--gp-border)" />

              {/* Pseudorange arcs + clock bias offset */}
              {dop.satAngles.map((deg, idx) => {
                if (dop.satAngles.indexOf(deg) !== idx) return null;
                const sameDirection = dop.satAngles.filter(angle=>angle===deg).length;
                const rad = (deg * Math.PI) / 180;
                const sx = 160 + Math.cos(rad) * 116;
                const sy = 150 - Math.sin(rad) * 116;
                const pseudoR = Math.max(20, 116 + value.clockBiasM * 1.1);
                return (
                  <g key={`${deg}_${idx}`}>
                    <line
                      x1={sx}
                      y1={sy}
                      x2={160}
                      y2={150}
                      stroke="var(--gp-cobalt)"
                      strokeWidth={1.3}
                      strokeDasharray="4 3"
                    />
                    <path
                      transform={`translate(${sx} ${sy}) rotate(${-deg})`}
                      d={`M ${-pseudoR * Math.cos(0.5)} ${-pseudoR * Math.sin(0.5)}
                        A ${pseudoR} ${pseudoR} 0 0 0 ${-pseudoR * Math.cos(0.5)} ${pseudoR * Math.sin(0.5)}`}
                      fill="none" stroke="var(--gp-teal)" strokeOpacity={0.48} strokeWidth={1.15}
                    />
                    <circle cx={sx} cy={sy} r={13} fill="var(--gp-cobalt)" />
                    <text x={sx} y={sy + 4.5} textAnchor="middle" fontWeight={580} style={{ fill: 'var(--gp-on-color)' }}>
                      {sameDirection > 1 ? '×'+sameDirection : 'S'+(idx+1)}
                    </text>
                  </g>
                );
              })}

              {!dop.illConditioned && <>
              <ellipse cx={160} cy={150}
                rx={baseline.semiMajorM*ellipseScale} ry={baseline.semiMinorM*ellipseScale}
                transform={`rotate(${-baseline.ellipseAngleDeg} 160 150)`}
                fill="none" stroke="var(--gp-ink)" strokeDasharray="3 2"/>

              <ellipse
                cx={160}
                cy={150}
                rx={dop.semiMajorM * ellipseScale}
                ry={dop.semiMinorM * ellipseScale}
                transform={`rotate(${-dop.ellipseAngleDeg} 160 150)`}
                fill="var(--gp-ochre-soft)"
                stroke="var(--gp-ochre)"
                strokeWidth={2.2}
              />
              <circle cx={160} cy={150} r={2.8} fill="var(--gp-ink)" />
              <line x1={12} x2={12 + scaleMetres * ellipseScale} y1={287} y2={287}
                stroke="var(--gp-ochre)" strokeWidth={2} />
              <text x={19 + scaleMetres * ellipseScale} y={291} className="gis-axis">椭圆比例尺 {scaleMetres} m</text>
              </>}
            </PlotSvg>
          </div>

          <div className="gis-prim-controls">
            <div className="gis-prim-pills">
              {CONSTELLATION_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className="gis-prim-pill"
                  aria-pressed={p.angles.length === value.satAngles.length && p.angles.every((angle, i) => angle === value.satAngles[i])}
                  onClick={() => onChange({ ...value, satAngles: [...p.angles] })}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="gis-prim-note">
              {dop.illConditioned ? '交会几何退化或接近退化，无法可靠估计精度。请分散卫星方位。' : <>
              预计平面均方根误差 <strong>{dop.positionSigmaM.toFixed(2)} m</strong> · 均匀四星的 {(dop.positionSigmaM/baseline.positionSigmaM).toFixed(1)} 倍
              <br/>伪距误差独立且等精度。橙色椭圆的半轴表示两个主方向的标准差，虚线为均匀四星参考。</>}
            </div>
            <div className="gis-prim-note">青色弧线示意含钟差的伪距，卫星与弧线不按椭圆比例绘制。</div>
            <details className="gis-prim-more"><summary>调整测距误差与方位 · 查看 DOP</summary>
            <TactileSlider
              label="S1 方向角（从右逆时针）"
              value={sat0Angle}
              min={0}
              max={359}
              step={1}
              valueText={`${sat0Angle}°`}
              onChange={(ang) => {
                const next = [...value.satAngles];
                next[0] = ang;
                onChange({ ...value, satAngles: next });
              }}
            />
            <TactileSlider
              label="伪距测距误差 σ"
              value={value.rangeSigmaM}
              min={0.5}
              max={10}
              step={0.5}
              valueText={`${value.rangeSigmaM.toFixed(1)} m`}
              onChange={(rangeSigmaM) => onChange({ ...value, rangeSigmaM })}
            />
            <TactileSlider
              label="接收机钟差偏置 c·δt"
              value={value.clockBiasM}
              min={-20}
              max={20}
              step={1}
              valueText={`${value.clockBiasM >= 0 ? '+' : ''}${value.clockBiasM.toFixed(0)} m`}
              onChange={(clockBiasM) => onChange({ ...value, clockBiasM })}
            />

            {!dop.illConditioned && <div className="gis-prim-metrics">
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">GDOP / HDOP</span>
                <span className="gis-prim-metric-value">
                  {dop.gdop.toFixed(2)} / {dop.hdop.toFixed(2)}
                </span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">平面均方根误差</span>
                <span className="gis-prim-metric-value">{dop.positionSigmaM.toFixed(2)} m</span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">几何评价</span>
                <span className="gis-prim-prose-value">{dop.geometryGrade}</span>
              </div>
            </div>}
            <p className="gis-prim-note">这里的 GDOP 只含二维位置和钟差，未包含高程。共同钟差改变所有伪距，不改变卫星方向和 DOP。</p>
            </details>
          </div>
        </div>
      )}

      {value.mode === 'leveling_traverse' && (
        <>
          <div className="gis-prim-toolbar">
            <div className="gis-prim-pills">
              <button
                type="button"
                className={`gis-prim-pill${!value.closedLoop ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, closedLoop: false })}
              >
                附合水准路线
              </button>
              <button
                type="button"
                className={`gis-prim-pill${value.closedLoop ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, closedLoop: true })}
              >
                闭合水准路线
              </button>
            </div>
            <span className={`gis-prim-tag${leveling.withinTolerance ? '' : ' is-warn'}`}>
              {leveling.withinTolerance ? '闭合差合格' : '闭合差超限'}
            </span>
          </div>

          <TactileSlider
            label="首站后视读数 b₁"
            value={value.stations[0]?.backsight ?? 1.542}
            min={1.45}
            max={1.65}
            step={0.002}
            valueText={`${(value.stations[0]?.backsight ?? 1.542).toFixed(3)} m`}
            onChange={(bs) => {
              const nextStations = value.stations.map((s, idx) =>
                idx === 0 ? { ...s, backsight: bs } : s,
              );
              onChange({ ...value, stations: nextStations });
            }}
          />

          <div className="gis-prim-metrics">
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">实测总高差 Σh</span>
              <span className="gis-prim-metric-value">{leveling.sumDeltaH.toFixed(3)} m</span>
            </div>
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">高差闭合差 f_h</span>
              <span className="gis-prim-metric-value">
                {leveling.closureMm >= 0 ? '+' : ''}
                {leveling.closureMm.toFixed(1)} mm
              </span>
            </div>
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">容许限差 ±40√L</span>
              <span className="gis-prim-metric-value">±{leveling.allowableMm.toFixed(1)} mm</span>
            </div>
          </div>

          <div className="gis-prim-table-wrap">
            <table className="gis-prim-table">
              <thead>
                <tr>
                  <th>测段</th>
                  <th>距离 km</th>
                  <th>后视 / 前视</th>
                  <th>观测高差</th>
                  <th>改正数 mm</th>
                  <th>平差高程 m</th>
                </tr>
              </thead>
              <tbody>
                {leveling.rows.map((r, i) => (
                  <tr key={i}>
                    <td>
                      {r.from}→{r.to}
                    </td>
                    <td>{r.distKm.toFixed(1)}</td>
                    <td>
                      {r.backsight.toFixed(3)} / {r.foresight.toFixed(3)}
                    </td>
                    <td>{r.deltaH.toFixed(3)}</td>
                    <td>
                      {r.correctionMm >= 0 ? '+' : ''}
                      {r.correctionMm.toFixed(1)}
                    </td>
                    <td>
                      <strong>{r.adjustedEndElev.toFixed(3)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {value.mode === 'precision_accuracy_target' && (
        <div className="gis-prim-split">
          <div className="gis-prim-stage">
            <PlotSvg className="gis-prim-svg" viewBox="0 0 260 260" role="img" aria-label="精密度与准确度靶心图">
              {[100, 68, 36].map((r) => (
                <circle key={r} cx={130} cy={130} r={r} fill="none" stroke="var(--gp-border)" strokeWidth={1.3} />
              ))}
              <line x1={24} y1={130} x2={236} y2={130} stroke="var(--gp-border)" />
              <line x1={130} y1={24} x2={130} y2={236} stroke="var(--gp-border)" />
              {/* Mean bias vector */}
              <line
                x1={130}
                y1={130}
                x2={130 + targetStats.meanX * 2.2}
                y2={130 - targetStats.meanY * 2.2}
                stroke="var(--gp-terracotta)"
                strokeWidth={2}
                strokeDasharray="4 3"
              />
              {targetStats.shots.map((s, idx) => (
                <circle
                  key={idx}
                  cx={Math.max(12, Math.min(248, 130 + s.x * 2.2))}
                  cy={Math.max(12, Math.min(248, 130 - s.y * 2.2))}
                  r={5}
                  fill="var(--gp-teal)"
                  fillOpacity={0.85}
                />
              ))}
              <circle cx={130} cy={130} r={4} fill="var(--gp-ochre)" />
            </PlotSvg>
          </div>
          <div className="gis-prim-controls">
            <TactileSlider
              label="系统偏移 X（影响准确度）"
              value={value.biasX}
              min={-28}
              max={28}
              step={1}
              valueText={`${value.biasX}`}
              onChange={(biasX) => onChange({ ...value, biasX })}
            />
            <TactileSlider
              label="随机离散 σ（影响精密度）"
              value={value.spreadSigma}
              min={2}
              max={22}
              step={1}
              valueText={`${value.spreadSigma}`}
              onChange={(spreadSigma) => onChange({ ...value, spreadSigma })}
            />
            <div className="gis-prim-metrics">
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">系统偏差</span>
                <span className="gis-prim-metric-value">{targetStats.meanBias.toFixed(1)}</span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">标准差 σ</span>
                <span className="gis-prim-metric-value">{targetStats.stdDev.toFixed(1)}</span>
              </div>
              <div className="gis-prim-metric">
                <span className="gis-prim-metric-label">均方根 RMSE</span>
                <span className="gis-prim-metric-value">{targetStats.rmse.toFixed(1)}</span>
              </div>
            </div>
            <p className="gis-prim-note">{targetStats.verdict}</p>
          </div>
        </div>
      )}
    </div>
  );
}
