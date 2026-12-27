import { PlotChoice } from './PlotChoice';
import { PlotSvg } from './PlotSvg';
import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  computeD8Preset,
  computeFocalKernel,
  computeHornSlopeAspect,
  computeMapAlgebra,
  FOCAL_KERNELS,
  RASTER_DEM_PRESETS,
} from '../../gis-primitives/math/raster';
import type {
  FocalKernelKind,
  MapAlgebraOp,
  RasterGridInspectorProps,
  RasterInspectorMode,
  RasterPresetId,
} from '../../gis-primitives/types';

interface Props {
  value: RasterGridInspectorProps;
  onChange: (next: RasterGridInspectorProps) => void;
}

// Codes double every 45° clockwise from east. Zero is a sink, never a vector.
function FlowArrow({ code, x, y }: { code: number; x: number; y: number }) {
  return code === 0 ? (
    <circle cx={x} cy={y} r={2.5} fill="currentColor" />
  ) : (
    <path transform={`translate(${x} ${y}) rotate(${Math.log2(code) * 45})`}
      d="M-6 0H6 M1 -5L6 0 1 5" stroke="currentColor" fill="none"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
  );
}

const MODE_OPTIONS: Array<{ id: RasterInspectorMode; label: string }> = [
  { id: 'd8_hydrology', label: 'D8 流向与汇流' },
  { id: 'terrain_slope_aspect', label: '坡度与坡向' },
  { id: 'focal_kernel', label: '3×3 卷积滤波' },
  { id: 'map_algebra', label: '地图代数' },
];

export function RasterGridPrimitive({ value, onChange }: Props) {
  const { grid, d8 } = useMemo(() => computeD8Preset(value.preset), [value.preset]);
  const slopeGrid = useMemo(
    () => computeHornSlopeAspect(grid, value.cellSize),
    [grid, value.cellSize],
  );
  const focalRes = useMemo(
    () => computeFocalKernel(grid, value.kernel, value.focusRow, value.focusCol),
    [grid, value.kernel, value.focusRow, value.focusCol],
  );
  const algebraRes = useMemo(
    () => computeMapAlgebra(grid, value.algebraOp, value.weightA, value.reclassThreshold),
    [grid, value.algebraOp, value.weightA, value.reclassThreshold],
  );

  const cellPx = 46;
  const pad = 4;
  const gridPx = 7 * cellPx;
  const svgSize = gridPx + pad * 2;

  const focusD8 = d8.cells[value.focusRow][value.focusCol];
  const focusSlope = slopeGrid[value.focusRow][value.focusCol];
  const focusAlg = algebraRes.output[value.focusRow][value.focusCol];

  let minElev = Infinity;
  let maxElev = -Infinity;
  for (const row of grid) {
    for (const v of row) {
      if (v < minElev) minElev = v;
      if (v > maxElev) maxElev = v;
    }
  }
  const elevSpan = Math.max(1, maxElev - minElev);

  function cellFill(r: number, c: number): string {
    if (value.mode === 'd8_hydrology') {
      const cell = d8.cells[r][c];
      if (cell.acc >= value.riverThreshold) return 'var(--gp-cobalt-soft)';
      if (cell.isSink) return 'var(--gp-terracotta-soft)';
      const t = (cell.elev - minElev) / elevSpan;
      return `color-mix(in srgb, var(--gp-ochre) ${Math.round(5 + t * 16)}%, var(--gp-card-bg))`;
    }
    if (value.mode === 'terrain_slope_aspect') {
      const s = slopeGrid[r][c].slopeDeg;
      const pct = Math.min(45, Math.round(s * 2.5));
      return `color-mix(in srgb, var(--gp-terracotta) ${pct}%, var(--gp-card-bg))`;
    }
    if (value.mode === 'focal_kernel') {
      const inWin = Math.abs(r - value.focusRow) <= 1 && Math.abs(c - value.focusCol) <= 1;
      if (inWin) return 'var(--gp-teal-soft)';
      return 'var(--gp-card-bg)';
    }
    const out = algebraRes.output[r][c];
    const span = Math.max(1e-6, algebraRes.maxOut - algebraRes.minOut);
    const t = (out - algebraRes.minOut) / span;
    return `color-mix(in srgb, var(--gp-moss) ${Math.round(8 + t * 38)}%, var(--gp-card-bg))`;
  }

  return (
    <div className="gis-prim-body" data-primitive="raster_grid_inspector">
      <div className="gis-prim-toolbar">
        <PlotChoice<RasterInspectorMode> label="栅格算子" value={value.mode} options={MODE_OPTIONS}
          onChange={(mode) => onChange({ ...value, mode })} />
        <PlotChoice label="地形预设" value={value.preset}
          options={(Object.keys(RASTER_DEM_PRESETS) as RasterPresetId[]).map((id) => ({
            id, label: RASTER_DEM_PRESETS[id].label.replace(' DEM', ''),
          }))}
          onChange={(preset) => onChange({ ...value, preset })} />
      </div>

      <div className="gis-prim-split">
        <div className="gis-prim-stage">
          <PlotSvg
            className="gis-prim-svg"
            viewBox={`0 0 ${svgSize} ${svgSize}`}
            role="img"
            aria-label="7乘7栅格像元交互网格"
          >
            {grid.map((row, r) =>
              row.map((elev, c) => {
                const x = pad + c * cellPx;
                const y = pad + r * cellPx;
                const isFocus = r === value.focusRow && c === value.focusCol;
                const d8Cell = d8.cells[r][c];
                const hydro = value.mode === 'd8_hydrology';
                const channel = hydro && d8Cell.acc >= value.riverThreshold;
                const labelVal =
                  value.mode === 'd8_hydrology'
                    ? String(d8Cell.acc)
                    : value.mode === 'terrain_slope_aspect'
                      ? `${slopeGrid[r][c].slopeDeg.toFixed(0)}°`
                      : value.mode === 'focal_kernel'
                        ? String(elev)
                        : algebraRes.output[r][c].toFixed(value.algebraOp === 'reclassify' || value.algebraOp === 'difference' ? 0 : 2);
                return (
                  <g
                    key={`${r}_${c}`}
                    style={{ cursor: 'pointer', color: channel ? 'var(--gp-cobalt)' : 'var(--gp-muted)' }}
                    onClick={() => onChange({ ...value, focusRow: r, focusCol: c })}
                  >
                    <rect
                      x={x + 0.5}
                      y={y + 0.5}
                      width={cellPx - 1}
                      height={cellPx - 1}
                      rx={1.5}
                      fill={cellFill(r, c)}
                      stroke={isFocus ? 'var(--gp-teal)' : 'none'}
                      strokeWidth={2}
                    />
                    {hydro && <FlowArrow code={d8Cell.code} x={x + 11} y={y + cellPx / 2} />}
                    <text
                      x={x + (hydro ? 31 : cellPx / 2)}
                      y={y + cellPx / 2 + 5}
                      style={{ fill: channel ? 'var(--gp-cobalt)' : 'var(--gp-ink)' }}
                      textAnchor="middle"
                      fontWeight={isFocus || channel ? 580 : 400}
                      className="is-mono"
                    >
                      {labelVal}
                    </text>
                  </g>
                );
              }),
            )}
          </PlotSvg>
        </div>

        <div className="gis-prim-controls">
          {value.mode === 'd8_hydrology' && (
            <>
              <TactileSlider
                label="河道提取阈值 (累积像元)"
                value={value.riverThreshold}
                min={2}
                max={20}
                step={1}
                valueText={`≥ ${value.riverThreshold}`}
                onChange={(riverThreshold) => onChange({ ...value, riverThreshold })}
              />
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">焦点 ({value.focusRow},{value.focusCol})</span>
                  <span className="gis-prim-metric-value">
                    {focusD8.elev}m · 码 {focusD8.code}
                  </span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">汇流累积 / 最大</span>
                  <span className="gis-prim-metric-value">
                    {focusD8.acc} / {d8.maxAcc}
                  </span>
                </div>
              </div>
              <p className="gis-prim-note">
                点击像元查流向码。蓝色为汇流量 ≥ {value.riverThreshold} 的河道。
              </p>
            </>
          )}

          {value.mode === 'terrain_slope_aspect' && (
            <>
              <TactileSlider
                label="DEM 空间分辨率"
                value={value.cellSize}
                min={5}
                max={100}
                step={5}
                valueText={`${value.cellSize} m`}
                onChange={(cellSize) => onChange({ ...value, cellSize })}
              />
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">Horn 坡度</span>
                  <span className="gis-prim-metric-value">
                    {focusSlope.slopeDeg.toFixed(2)}° ({focusSlope.slopePct.toFixed(1)}%)
                  </span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">坡向方位</span>
                  <span className="gis-prim-metric-value">
                    {focusSlope.aspectDeg < 0
                      ? '平地'
                      : `${focusSlope.aspectDeg.toFixed(0)}° ${focusSlope.aspectLabel}`}
                  </span>
                </div>
              </div>
              <p className="gis-prim-note">
                像元尺寸增大时水平分母变大，相同高差下计算出的坡度会平滑降低。
              </p>
            </>
          )}

          {value.mode === 'focal_kernel' && (
            <>
              <div className="gis-prim-pills">
                {(Object.keys(FOCAL_KERNELS) as FocalKernelKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    className={`gis-prim-pill${value.kernel === k ? ' is-active' : ''}`}
                    onClick={() => onChange({ ...value, kernel: k })}
                  >
                    {FOCAL_KERNELS[k].label}
                  </button>
                ))}
              </div>
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">中心原值</span>
                  <span className="gis-prim-metric-value">{grid[value.focusRow][value.focusCol]}</span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">卷积输出</span>
                  <span className="gis-prim-metric-value">{focalRes.focusOutput.toFixed(2)}</span>
                </div>
              </div>
              <div className="gis-prim-table-wrap">
                <table className="gis-prim-table">
                  <thead>
                    <tr>
                      <th colSpan={3}>3×3 卷积核权重（÷ {focalRes.spec.divisor}）</th>
                    </tr>
                  </thead>
                  <tbody>
                    {focalRes.spec.weights.map((wRow, ri) => (
                      <tr key={ri}>
                        {wRow.map((w, ci) => (
                          <td key={ci}>{w}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {value.mode === 'map_algebra' && (
            <>
              <div className="gis-prim-pills">
                {(
                  [
                    ['weighted_sum', '加权叠加'],
                    ['difference', '高程差 ΔZ'],
                    ['reclassify', '阈值重分类'],
                    ['ndvi_grid', 'NDVI 波段'],
                  ] as Array<[MapAlgebraOp, string]>
                ).map(([opId, opLabel]) => (
                  <button
                    key={opId}
                    type="button"
                    className={`gis-prim-pill${value.algebraOp === opId ? ' is-active' : ''}`}
                    onClick={() => onChange({ ...value, algebraOp: opId })}
                  >
                    {opLabel}
                  </button>
                ))}
              </div>
              {value.algebraOp === 'weighted_sum' && (
                <TactileSlider
                  label="因子 A 权重"
                  value={value.weightA}
                  min={0}
                  max={1}
                  step={0.05}
                  valueText={`${value.weightA.toFixed(2)} / B=${(1 - value.weightA).toFixed(2)}`}
                  onChange={(weightA) => onChange({ ...value, weightA })}
                />
              )}
              {value.algebraOp === 'reclassify' && (
                <TactileSlider
                  label="重分类高程阈值"
                  value={value.reclassThreshold}
                  min={98}
                  max={132}
                  step={1}
                  valueText={`${value.reclassThreshold} m`}
                  onChange={(reclassThreshold) => onChange({ ...value, reclassThreshold })}
                />
              )}
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">焦点像元输出</span>
                  <span className="gis-prim-metric-value">{focusAlg.toFixed(2)}</span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">满足条件像元</span>
                  <span className="gis-prim-metric-value">{algebraRes.passCount} / 49</span>
                </div>
              </div>
              <pre className="gis-prim-code">{algebraRes.formulaLabel}</pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
