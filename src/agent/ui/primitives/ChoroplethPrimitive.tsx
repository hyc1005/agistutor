import { PlotChoice } from './PlotChoice';
import { PlotSvg } from './PlotSvg';
import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  CHOROPLETH_DATASETS,
  classifyValues,
  sampleRampColors,
} from '../../gis-primitives/math/choropleth';
import type {
  ChoroplethClassifierProps,
  ChoroplethDatasetId,
  ChoroplethRampId,
  ClassificationMethod,
} from '../../gis-primitives/types';

interface Props {
  value: ChoroplethClassifierProps;
  onChange: (next: ChoroplethClassifierProps) => void;
}

const METHODS: Array<{ id: ClassificationMethod; label: string }> = [
  { id: 'equal_interval', label: '等间距' },
  { id: 'quantile', label: '分位数' },
  { id: 'jenks', label: '自然断点 Jenks' },
  { id: 'std_dev', label: '标准差' },
];

const RAMPS: Array<{ id: ChoroplethRampId; label: string }> = [
  { id: 'teal', label: '青绿序' },
  { id: 'ochre', label: '赭石序' },
  { id: 'cobalt', label: '钴蓝序' },
  { id: 'diverging', label: '蓝橙发散' },
];

// Diverging ramps may have dark swatches at either end. Pick the higher contrast ink.
function swatchInk(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > Math.sqrt(1.05 * 0.05) - 0.05 ? '#000' : '#fff';
}

export function ChoroplethPrimitive({ value, onChange }: Props) {
  const meta = CHOROPLETH_DATASETS[value.dataset];
  const rawVals = value.customValues ?? meta.values;
  const result = useMemo(
    () => classifyValues(rawVals, value.method, value.classes),
    [rawVals, value.method, value.classes],
  );
  const colors = useMemo(
    () => sampleRampColors(value.ramp, result.classes),
    [value.ramp, result.classes],
  );

  // Build 10-bin histogram for visualization
  const bins = useMemo(() => {
    const binCount = 10;
    const span = Math.max(1e-6, result.max - result.min);
    const out = Array.from({ length: binCount }, (_, i) => ({
      lo: result.min + (i * span) / binCount,
      hi: result.min + ((i + 1) * span) / binCount,
      count: 0,
    }));
    for (const v of result.values) {
      const idx = Math.min(binCount - 1, Math.floor(((v - result.min) / span) * binCount));
      out[idx].count += 1;
    }
    return out;
  }, [result]);

  const maxBin = Math.max(1, ...bins.map((b) => b.count));
  const histW = 380;
  const histH = 151;
  const padX = 10;
  const spanVal = Math.max(1e-6, result.max - result.min);
  const xPos = (v: number) => padX + ((v - result.min) / spanVal) * (histW - padX * 2);

  return (
    <div className="gis-prim-body" data-primitive="choropleth_classifier">
      <div className="gis-prim-toolbar">
        <PlotChoice label="分级方法" options={METHODS} value={value.method}
          onChange={(method) => onChange({ ...value, method })} />
        {!value.customValues && (
          <PlotChoice label="数据分布" value={value.dataset}
            options={(Object.keys(CHOROPLETH_DATASETS) as ChoroplethDatasetId[]).map((id) => ({
              id, label: CHOROPLETH_DATASETS[id].label.split('：')[0],
            }))}
            onChange={(dataset) => onChange({ ...value, dataset, unitLabel: CHOROPLETH_DATASETS[dataset].unit })} />
        )}
      </div>

      <div className="gis-prim-split">
        <div className="gis-prim-controls">
          <div className="gis-prim-stage">
            <PlotSvg className="gis-prim-svg" viewBox={`0 0 ${histW} ${histH}`} role="img" aria-label="数据直方图与分级断点">
              {bins.map((b, i) => {
                const bx = xPos(b.lo);
                const bw = Math.max(8, xPos(b.hi) - bx - 2);
                const bh = (b.count / maxBin) * 84;
                return (
                  <rect
                    key={i}
                    x={bx + 1}
                    y={104 - bh}
                    width={bw}
                    height={bh}
                    rx={3}
                    fill="var(--gp-slate)" fillOpacity={0.68}
                    stroke="var(--gp-border)"
                    strokeWidth={0.8}
                  />
                );
              })}
              {/* Break lines */}
              {result.breaks.slice(1, -1).map((brk, i) => {
                const x = xPos(brk);
                return (
                  <g key={i}>
                    <line
                      x1={x}
                      y1={14}
                      x2={x}
                      y2={108}
                      stroke="var(--gp-muted)"
                      strokeWidth={1.2}
                      strokeDasharray="4 3"
                    />
                  </g>
                );
              })}
              {colors.map((fill, i) => (
                <rect key={i} x={xPos(result.breaks[i])} y={110}
                  width={Math.max(0, xPos(result.breaks[i + 1]) - xPos(result.breaks[i]))}
                  height={9} fill={fill} stroke="var(--gp-border)" strokeWidth={0.6} />
              ))}
              <text x={padX} y={142} className="is-mono">
                {result.min.toFixed(1)}
              </text>
              <text x={histW - padX} y={142} textAnchor="end" className="is-mono">
                {result.max.toFixed(1)} {value.unitLabel}
              </text>
            </PlotSvg>
          </div>

          <div className="gis-prim-stage">
            <PlotSvg className="gis-prim-svg" viewBox="0 0 264 216" role="img" aria-label="抽象行政区分级设色专题图">
              {result.values.slice(0, 16).map((val, i) => {
                const r = Math.floor(i / 4);
                const c = i % 4;
                const x = 8 + c * 62;
                const y = 8 + r * 50;
                const cls = result.assignments[i];
                const bg = colors[cls];
                const ink = swatchInk(bg);
                return (
                  <g key={i}>
                    <rect
                      x={x}
                      y={y}
                      width={58}
                      height={46}
                      rx={2}
                      fill={bg}
                      stroke="var(--gp-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={x + 29}
                      y={y + 20}
                      textAnchor="middle"
                      style={{ fill: ink }}
                    >
                      {meta.regionNames[i] ?? `R${i + 1}`}
                    </text>
                    <text
                      x={x + 29}
                      y={y + 38}
                      textAnchor="middle"
                      fontWeight={580}
                      className="is-mono"
                      style={{ fill: ink }}
                    >
                      {val.toFixed(val >= 100 ? 0 : 1)}
                    </text>
                  </g>
                );
              })}
            </PlotSvg>
          </div>
        </div>

        <div className="gis-prim-controls">
          <TactileSlider
            label="分级数 k"
            value={value.classes}
            min={3}
            max={7}
            step={1}
            valueText={`${value.classes} 级`}
            onChange={(classes) => onChange({ ...value, classes })}
          />

          <div className="gis-prim-pills">
            {RAMPS.map((r) => (
              <button
                key={r.id}
                type="button"
                className={`gis-prim-pill${value.ramp === r.id ? ' is-active' : ''}`}
                onClick={() => onChange({ ...value, ramp: r.id })}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="gis-prim-metrics">
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">方差拟合优度 GVF</span>
              <span className="gis-prim-metric-value">{(result.gvf * 100).toFixed(1)}%</span>
            </div>
            <div className="gis-prim-metric">
              <span className="gis-prim-metric-label">均值 ± 标准差</span>
              <span className="gis-prim-metric-value">
                {result.mean.toFixed(1)} ± {result.stdDev.toFixed(1)}
              </span>
            </div>
          </div>

          <details className="gis-prim-more gis-prim-table-wrap">
            <summary>分级区间与区域数</summary>
            <table className="gis-prim-table">
              <thead>
                <tr>
                  <th>色阶</th>
                  <th>区间（{value.unitLabel}）</th>
                  <th>区域数</th>
                </tr>
              </thead>
              <tbody>
                {colors.map((hex, c) => (
                  <tr key={c}>
                    <td>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 22,
                          height: 14,
                          borderRadius: 4,
                          background: hex,
                          border: '1px solid var(--gp-border)',
                        }}
                      />
                    </td>
                    <td>
                      {result.breaks[c].toFixed(1)} – {result.breaks[c + 1].toFixed(1)}
                    </td>
                    <td>{result.counts[c]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </div>
      </div>
    </div>
  );
}
