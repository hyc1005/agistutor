import { useMemo, useState } from 'react';
import {
  createOrdinaryKriging,
  DEFAULT_GEOSTAT_SAMPLES,
  empiricalVariogramPairs,
  estimateIDW,
  sphericalSemivariogram,
  type SamplePoint,
  type VariogramParams,
} from './geostat-math';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { INTERACTION_TAGS } from './achievements';
import { recordCourseInteraction } from './progress-store';
import './styles/stage-geostat.css';

type InterpMode = 'idw' | 'kriging' | 'variance';

const GRID_SIZE = 28;

/** Color ramp from dry sand -> studio teal -> deep marine blue (high contrast in both light & dark modes). */
function valueToColor(t: number, mode: InterpMode): string {
  const c = Math.max(0, Math.min(1, t));
  if (mode === 'variance') {
    // Low uncertainty (teal) -> High uncertainty (warm amber)
    const r = Math.round(18 + c * 212);
    const g = Math.round(148 - c * 22);
    const b = Math.round(136 - c * 98);
    return `rgb(${r},${g},${b})`;
  }
  // Moisture / value ramp: 14% (pale stone) -> 28% (mid teal) -> 42% (deep teal-blue)
  if (c < 0.5) {
    const k = c * 2;
    const r = Math.round(226 - k * 142);
    const g = Math.round(232 - k * 42);
    const b = Math.round(228 - k * 46);
    return `rgb(${r},${g},${b})`;
  }
  const k = (c - 0.5) * 2;
  const r = Math.round(84 - k * 69);
  const g = Math.round(190 - k * 72);
  const b = Math.round(182 - k * 54);
  return `rgb(${r},${g},${b})`;
}

export function GeostatStage() {
  const [mode, setMode] = useState<InterpMode>('idw');
  const [power, setPower] = useState(2.0);
  const [nugget, setNugget] = useState(4);
  const [partialSill, setPartialSill] = useState(96);
  const [range, setRange] = useState(48);
  const [samples, setSamples] = useState<SamplePoint[]>(() => [...DEFAULT_GEOSTAT_SAMPLES]);
  const [probe, setProbe] = useState<{ x: number; y: number }>({ x: 38, y: 42 });
  const [nextZ, setNextZ] = useState(30);

  const params: VariogramParams = useMemo(
    () => ({ nugget, partialSill, range }),
    [nugget, partialSill, range],
  );

  const kriging = useMemo(() => createOrdinaryKriging(samples, params), [samples, params]);

  const { cells, minV, maxV } = useMemo(() => {
    const out: { gx: number; gy: number; v: number }[] = [];
    let lo = Infinity;
    let hi = -Infinity;
    const step = 100 / GRID_SIZE;
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      for (let gx = 0; gx < GRID_SIZE; gx++) {
        const cx = (gx + 0.5) * step;
        const cy = (gy + 0.5) * step;
        const v =
          mode === 'idw'
            ? estimateIDW(cx, cy, samples, power).value
            : mode === 'kriging'
              ? kriging.predict(cx, cy).value
              : Math.sqrt(kriging.predict(cx, cy).variance);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        out.push({ gx, gy, v });
      }
    }
    return { cells: out, minV: lo, maxV: hi };
  }, [mode, samples, power, kriging]);

  const probeInfo = useMemo(() => {
    const idwRes = estimateIDW(probe.x, probe.y, samples, power);
    const okRes = kriging.predict(probe.x, probe.y);
    return {
      idw: idwRes.value,
      ok: okRes.value,
      okStd: Math.sqrt(okRes.variance),
      weightSum: okRes.weights.reduce((a, b) => a + b, 0),
    };
  }, [probe, samples, power, kriging]);

  const variogramPairs = useMemo(() => empiricalVariogramPairs(samples), [samples]);

  const variogramPath = useMemo(() => {
    const maxH = 100;
    const maxGamma = Math.max(120, (nugget + partialSill) * 1.25);
    const pts: string[] = [];
    for (let i = 0; i <= 50; i++) {
      const h = (i / 50) * maxH;
      const g = sphericalSemivariogram(h, params);
      const px = 34 + (h / maxH) * 212;
      const py = 122 - (g / maxGamma) * 100;
      pts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
    }
    return { d: pts.join(' '), maxH, maxGamma };
  }, [params, nugget, partialSill]);

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(4, Math.min(96, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.max(4, Math.min(96, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    if (e.shiftKey && samples.length < 14) {
      setSamples((prev) => [
        ...prev,
        { id: `S${prev.length + 1}`, label: `新样点 ${prev.length + 1}`, x, y, z: nextZ },
      ]);
      recordCourseInteraction('analysis', 'analysis:geostat-sample');
    } else {
      setProbe({ x, y });
    }
  };

  const cellPx = 300 / GRID_SIZE;

  return (
    <section className="geostat-section" aria-label="地统计与空间插值实验">
      <div className="geostat-intro">
        <h2>地统计与空间插值</h2>
        <p>
          外业只能在离散点测到土壤含水率，空白处的数值需要用空间插值推算。对比<strong>反距离权重（IDW）</strong>与<strong>普通克里金（Ordinary Kriging）</strong>，观察权重衰减、块金效应与预测不确定性分布。
        </p>
      </div>

      <StageShell
        kicker="空间插值表面 · 土壤含水率 (%)"
        controls={
          <TactileTabs
            value={mode}
            onValueChange={(v) => {
              setMode(v);
              recordCourseInteraction('analysis', `analysis:geostat-${v}`);
              if (v === 'kriging' || v === 'variance') {
                recordCourseInteraction('analysis', INTERACTION_TAGS.GEOSTAT_COMPARE);
              }
            }}
            layoutId="geostat-mode-tabs"
            ariaLabel="切换插值模式"
            items={[
              { value: 'idw', label: 'IDW 反距离权重' },
              { value: 'kriging', label: '普通克里金估值' },
              { value: 'variance', label: '克里金标准差' },
            ]}
          />
        }
        dock={
          <>
            <span className="stage-hint" aria-live="polite">
              探测点 ({probe.x}, {probe.y})：IDW <strong>{probeInfo.idw.toFixed(1)}%</strong> · 克里金{' '}
              <strong>{probeInfo.ok.toFixed(1)}%</strong>（±{probeInfo.okStd.toFixed(1)}%）
            </span>
            <span className="stage-hint">
              单击移动探测点 · Shift+单击新增样点（当前 {samples.length} 点）
            </span>
          </>
        }
      >
        <div className="geostat-grid">
          <div className="geostat-map-col">
            <svg
              viewBox="0 0 300 300"
              className="geostat-svg"
              role="img"
              aria-label="空间插值热力网格与采样点分布"
              onClick={handleMapClick}
            >
              {cells.map((cell) => {
                const span = maxV - minV || 1;
                const norm =
                  mode === 'variance'
                    ? (cell.v - minV) / span
                    : (cell.v - 12) / (44 - 12);
                return (
                  <rect
                    key={`${cell.gx}-${cell.gy}`}
                    x={cell.gx * cellPx}
                    y={cell.gy * cellPx}
                    width={cellPx + 0.6}
                    height={cellPx + 0.6}
                    fill={valueToColor(norm, mode)}
                  />
                );
              })}

              {/* Sample stations */}
              {samples.map((pt) => {
                const cx = pt.x * 3;
                const cy = pt.y * 3;
                return (
                  <g key={pt.id} className="geostat-sample">
                    <circle cx={cx} cy={cy} r="5.5" className="geostat-sample-dot" />
                    <text x={cx} y={cy - 9} textAnchor="middle" className="geostat-sample-val">
                      {pt.z}%
                    </text>
                  </g>
                );
              })}

              {/* Probe crosshair */}
              <g transform={`translate(${probe.x * 3}, ${probe.y * 3})`} className="geostat-probe">
                <circle r="8" fill="none" stroke="currentColor" strokeWidth="1.6" strokeDasharray="3 2" />
                <path d="M-5 0H5M0 -5V5" stroke="currentColor" strokeWidth="1.6" />
              </g>
            </svg>

            <div className="geostat-legend">
              <span>{mode === 'variance' ? `低误差 (${minV.toFixed(1)}%)` : '12% 较干'}</span>
              <span className={`geostat-ramp ${mode === 'variance' ? 'is-variance' : ''}`} aria-hidden="true" />
              <span>{mode === 'variance' ? `高误差 (${maxV.toFixed(1)}%)` : '44% 湿润'}</span>
            </div>
          </div>

          <div className="geostat-side-col">
            {mode === 'idw' ? (
              <div className="geostat-control-group">
                <label className="geostat-slider-label">
                  <span>距离幂次 p</span>
                  <strong>{power.toFixed(1)}</strong>
                </label>
                <input
                  type="range"
                  min={0.5}
                  max={4.0}
                  step={0.1}
                  value={power}
                  onChange={(e) => setPower(Number(e.target.value))}
                />
                <p className="geostat-note">
                  p 越小表面越平滑；p ≥ 3 时近邻权重骤增，样点周围会出现明显的「牛眼」孤岛。
                </p>
              </div>
            ) : (
              <div className="geostat-control-group">
                <label className="geostat-slider-label">
                  <span>块金值 Nugget (c₀)</span>
                  <strong>{nugget}</strong>
                </label>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={2}
                  value={nugget}
                  onChange={(e) => setNugget(Number(e.target.value))}
                />

                <label className="geostat-slider-label">
                  <span>变程 Range (a)</span>
                  <strong>{range} m</strong>
                </label>
                <input
                  type="range"
                  min={18}
                  max={90}
                  step={2}
                  value={range}
                  onChange={(e) => setRange(Number(e.target.value))}
                />

                <label className="geostat-slider-label">
                  <span>偏基台 Partial Sill (c₁)</span>
                  <strong>{partialSill}</strong>
                </label>
                <input
                  type="range"
                  min={20}
                  max={140}
                  step={4}
                  value={partialSill}
                  onChange={(e) => setPartialSill(Number(e.target.value))}
                />
              </div>
            )}

            <div className="geostat-variogram">
              <div className="geostat-variogram-head">
                <span>球状半变异函数 γ(h)</span>
                <code>Σwᵢ = {probeInfo.weightSum.toFixed(2)}</code>
              </div>
              <svg viewBox="0 0 260 144" className="geostat-variogram-svg" role="img" aria-label="半变异函数曲线">
                <line x1="34" y1="22" x2="34" y2="122" className="geostat-axis" />
                <line x1="34" y1="122" x2="246" y2="122" className="geostat-axis" />
                {/* Range marker */}
                <line
                  x1={34 + (range / variogramPath.maxH) * 212}
                  y1="22"
                  x2={34 + (range / variogramPath.maxH) * 212}
                  y2="122"
                  className="geostat-range-line"
                />
                {/* Empirical sample pair cloud */}
                {variogramPairs.map((p, idx) => {
                  const cx = 34 + (Math.min(p.h, variogramPath.maxH) / variogramPath.maxH) * 212;
                  const cy = 122 - (Math.min(p.gamma, variogramPath.maxGamma) / variogramPath.maxGamma) * 100;
                  return <circle key={idx} cx={cx} cy={cy} r="2.2" className="geostat-cloud-dot" />;
                })}
                <path d={variogramPath.d} fill="none" className="geostat-curve" />
                <text x="140" y="139" textAnchor="middle" className="geostat-axis-label">滞后距 h (m)</text>
                <text x="12" y="74" textAnchor="middle" transform="rotate(-90 12 74)" className="geostat-axis-label">γ(h)</text>
              </svg>
            </div>

            <div className="geostat-actions">
              <label className="geostat-newz">
                <span>新样点值</span>
                <input
                  type="range"
                  min={14}
                  max={42}
                  step={2}
                  value={nextZ}
                  onChange={(e) => setNextZ(Number(e.target.value))}
                />
                <strong>{nextZ}%</strong>
              </label>
              <button
                type="button"
                className="button compact"
                disabled={samples.length === DEFAULT_GEOSTAT_SAMPLES.length}
                onClick={() => setSamples([...DEFAULT_GEOSTAT_SAMPLES])}
              >
                重置样点
              </button>
            </div>
          </div>
        </div>
      </StageShell>
    </section>
  );
}

export default GeostatStage;
