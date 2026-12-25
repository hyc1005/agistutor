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
      classIdx: 0,
    }));
    for (const v of result.values) {
      const idx = Math.min(binCount - 1, Math.floor(((v - result.min) / span) * binCount));
      out[idx].count += 1;
    }
    for (const b of out) {
      const mid = (b.lo + b.hi) / 2;
      let cls = result.classes - 1;
      for (let c = 0; c < result.classes; c++) {
        if (mid <= result.breaks[c + 1] + 1e-9) {
          cls = c;
          break;
        }
      }
      b.classIdx = cls;
    }
    return out;
  }, [result]);

  const maxBin = Math.max(1, ...bins.map((b) => b.count));
  const histW = 380;
  const histH = 140;
  const padX = 20;
  const spanVal = Math.max(1e-6, result.max - result.min);
  const xPos = (v: number) => padX + ((v - result.min) / spanVal) * (histW - padX * 2);

  return (
    <div className="gis-prim-body" data-primitive="choropleth_classifier">
      <div className="gis-prim-toolbar">
        <div className="gis-prim-pills" role="tablist" aria-label="分级方法">
          {METHODS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={value.method === m.id}
              className={`gis-prim-pill${value.method === m.id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...value, method: m.id })}
            >
              {m.label}
            </button>
          ))}
        </div>
        {!value.customValues && (
          <div className="gis-prim-pills">
            {(Object.keys(CHOROPLETH_DATASETS) as ChoroplethDatasetId[]).map((did) => (
              <button
                key={did}
                type="button"
                className={`gis-prim-pill${value.dataset === did ? ' is-active' : ''}`}
                onClick={() =>
                  onChange({
                    ...value,
                    dataset: did,
                    unitLabel: CHOROPLETH_DATASETS[did].unit,
                  })
                }
              >
                {CHOROPLETH_DATASETS[did].label.split('：')[0]}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="gis-prim-split">
        <div className="gis-prim-controls">
          <div className="gis-prim-stage">
            <svg className="gis-prim-svg" viewBox={`0 0 ${histW} ${histH}`} role="img" aria-label="数据直方图与分级断点">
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
                    fill={colors[b.classIdx]}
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
                      stroke="var(--gp-terracotta)"
                      strokeWidth={1.8}
                      strokeDasharray="4 3"
                    />
                  </g>
                );
              })}
              <line x1={padX} y1={106} x2={histW - padX} y2={106} stroke="var(--gp-border)" />
              <text x={padX} y={128} fontSize="13" className="is-mono">
                {result.min.toFixed(1)}
              </text>
              <text x={histW - padX} y={128} textAnchor="end" fontSize="13" className="is-mono">
                {result.max.toFixed(1)} {value.unitLabel}
              </text>
            </svg>
          </div>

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
        </div>

        {/* Linked 4×4 Abstract Choropleth Map + Legend */}
        <div className="gis-prim-controls">
          <div className="gis-prim-stage">
            <svg className="gis-prim-svg" viewBox="0 0 264 216" role="img" aria-label="抽象行政区分级设色专题图">
              {result.values.slice(0, 16).map((val, i) => {
                const r = Math.floor(i / 4);
                const c = i % 4;
                const x = 8 + c * 62;
                const y = 8 + r * 50;
                const cls = result.assignments[i];
                const bg = colors[cls];
                const darkCell = cls >= Math.floor(result.classes * 0.6);
                return (
                  <g key={i}>
                    <rect
                      x={x}
                      y={y}
                      width={58}
                      height={46}
                      rx={6}
                      fill={bg}
                      stroke="var(--gp-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={x + 29}
                      y={y + 20}
                      textAnchor="middle"
                      fontSize="13"
                      style={{ fill: darkCell ? '#ffffff' : '#111827' }}
                    >
                      {meta.regionNames[i] ?? `R${i + 1}`}
                    </text>
                    <text
                      x={x + 29}
                      y={y + 38}
                      textAnchor="middle"
                      fontSize="13"
                      fontWeight={700}
                      className="is-mono"
                      style={{ fill: darkCell ? '#ffffff' : '#111827' }}
                    >
                      {val.toFixed(val >= 100 ? 0 : 1)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="gis-prim-table-wrap">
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
          </div>
        </div>
      </div>
    </div>
  );
}
