import { useMemo, useState } from 'react';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { recordCourseInteraction } from './progress-store';
import './styles/stage-cartography.css';

type ClassMethod = 'equal' | 'quantile' | 'jenks';

type Zone = {
  id: string;
  name: string;
  /** Population density (people / ha) — deliberately right-skewed with two dense hubs */
  value: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

const ZONES: readonly Zone[] = [
  { id: 'Z01', name: '北林区', value: 14, x: 12, y: 12, w: 72, h: 60 },
  { id: 'Z02', name: '实验田', value: 18, x: 88, y: 12, w: 74, h: 60 },
  { id: 'Z03', name: '湿地公园', value: 26, x: 166, y: 12, w: 68, h: 60 },
  { id: 'Z04', name: '东北仓库', value: 34, x: 238, y: 12, w: 70, h: 60 },
  { id: 'Z05', name: '西门绿地', value: 42, x: 12, y: 76, w: 72, h: 62 },
  { id: 'Z06', name: '理科楼群', value: 95, x: 88, y: 76, w: 74, h: 62 },
  { id: 'Z07', name: '中心图书馆', value: 120, x: 166, y: 76, w: 68, h: 62 },
  { id: 'Z08', name: '东区操场', value: 58, x: 238, y: 76, w: 70, h: 62 },
  { id: 'Z09', name: '老宿舍片', value: 180, x: 12, y: 142, w: 72, h: 64 },
  { id: 'Z10', name: '食堂广场', value: 410, x: 88, y: 142, w: 74, h: 64 },
  { id: 'Z11', name: '主教学区', value: 520, x: 166, y: 142, w: 68, h: 64 },
  { id: 'Z12', name: '南门商业街', value: 890, x: 238, y: 142, w: 70, h: 64 },
];

const RAMP = ['#e2edea', '#9ad4cb', '#3ea69b', '#0f766e'] as const;

/** Compute 4-class upper-bound thresholds for each classification method. */
function getThresholds(method: ClassMethod): [number, number, number] {
  if (method === 'equal') {
    // Range [14, 890], step = 219
    return [233, 452, 671];
  }
  if (method === 'quantile') {
    // 12 zones -> 3 zones per class (sorted: 14,18,26 | 34,42,58 | 95,120,180 | 410,520,890)
    return [30, 76, 295];
  }
  // Natural Breaks (Jenks 4-class optimal partition on these 12 values: [14..58], [95..180], [410..520], [890])
  return [75, 295, 700];
}

function classify(val: number, breaks: [number, number, number]): number {
  if (val <= breaks[0]) return 0;
  if (val <= breaks[1]) return 1;
  if (val <= breaks[2]) return 2;
  return 3;
}

const METHOD_NOTES: Record<ClassMethod, { title: string; note: string }> = {
  equal: {
    title: '等间距（Equal Interval）',
    note: '每档宽度固定为 219。因为存在 890 的高值区，前 9 个片区全挤在最浅一档，低密度区内部差异几乎看不出来。',
  },
  quantile: {
    title: '分位数（Quantile）',
    note: '强行让 4 档各分 3 个片区，画面冷暖最均匀；但 58 与 95 跨档、410 与 890 却同档，容易把数值差距掩盖掉。',
  },
  jenks: {
    title: '自然断点（Natural Breaks / Jenks）',
    note: '按数据天然聚簇切分（组内方差最小、组间差异最大），把「低密绿地」「教学办公」「核心高密」「极值商圈」清楚拉开。',
  },
};

export function CartographyClassificationLab() {
  const [method, setMethod] = useState<ClassMethod>('equal');
  const [selected, setSelected] = useState<Zone>(ZONES[11]);

  const breaks = useMemo(() => getThresholds(method), [method]);
  const counts = useMemo(() => {
    const c = [0, 0, 0, 0];
    for (const z of ZONES) c[classify(z.value, breaks)]++;
    return c;
  }, [breaks]);

  const labels = useMemo(
    () => [
      `14 – ${breaks[0]}`,
      `${breaks[0] + 1} – ${breaks[1]}`,
      `${breaks[1] + 1} – ${breaks[2]}`,
      `${breaks[2] + 1} – 890`,
    ],
    [breaks],
  );

  return (
    <section className="carto-lab-section" aria-label="专题地图分级设色实验">
      <div className="carto-lab-intro">
        <h2>同一组数据，三种分级设色</h2>
        <p>
          下面 12 个校园及周边片区的人口密度完全不变，仅切换分级方法，观察地图主次与冷暖分布如何变化。
        </p>
      </div>

      <StageShell
        kicker="分级设色 · 人口密度（人 / 公顷）"
        controls={
          <TactileTabs
            value={method}
            onValueChange={(v) => {
              setMethod(v);
              recordCourseInteraction('cartography', `cartography:${v}`);
            }}
            layoutId="cartography-class-tabs"
            ariaLabel="选择分级方法"
            items={[
              { value: 'equal', label: '等间距' },
              { value: 'quantile', label: '分位数' },
              { value: 'jenks', label: '自然断点' },
            ]}
          />
        }
        dock={
          <>
            <span className="stage-hint" aria-live="polite">
              <strong>{METHOD_NOTES[method].title}</strong>：{METHOD_NOTES[method].note}
            </span>
            <span className="stage-hint">
              当前查看：{selected.name}（{selected.value} 人/公顷，第 {classify(selected.value, breaks) + 1} 档）
            </span>
          </>
        }
      >
        <div className="carto-grid">
          <div className="carto-map-col">
            <svg viewBox="0 0 320 218" className="carto-svg" role="img" aria-label="12 片区分级设色专题图">
              {ZONES.map((z) => {
                const cls = classify(z.value, breaks);
                const isDarkFill = cls >= 2;
                const isSel = selected.id === z.id;
                return (
                  <g
                    key={z.id}
                    className={`carto-zone ${isSel ? 'is-selected' : ''}`}
                    onClick={() => setSelected(z)}
                  >
                    <rect
                      x={z.x}
                      y={z.y}
                      width={z.w}
                      height={z.h}
                      rx={4}
                      fill={RAMP[cls]}
                      className="carto-zone-rect"
                    />
                    <text
                      x={z.x + z.w / 2}
                      y={z.y + z.h / 2 - 4}
                      textAnchor="middle"
                      className={`carto-zone-name ${isDarkFill ? 'is-light' : ''}`}
                    >
                      {z.name}
                    </text>
                    <text
                      x={z.x + z.w / 2}
                      y={z.y + z.h / 2 + 12}
                      textAnchor="middle"
                      className={`carto-zone-val ${isDarkFill ? 'is-light' : ''}`}
                    >
                      {z.value}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="carto-side-col">
            <div className="carto-strip-wrap">
              <span className="carto-strip-title">数值分布与分级断点（0 – 900）</span>
              <svg viewBox="0 0 260 64" className="carto-strip-svg" role="img" aria-label="数值分布与断点标尺">
                <line x1="12" y1="36" x2="248" y2="36" className="carto-axis" />
                {breaks.map((b, i) => {
                  const x = 12 + (b / 900) * 236;
                  return (
                    <g key={i}>
                      <line x1={x} y1="12" x2={x} y2="48" className="carto-break-line" />
                      <text x={x} y="10" textAnchor="middle" className="carto-break-val">{b}</text>
                    </g>
                  );
                })}
                {ZONES.map((z) => {
                  const x = 12 + (z.value / 900) * 236;
                  const cls = classify(z.value, breaks);
                  return (
                    <circle
                      key={z.id}
                      cx={x}
                      cy="36"
                      r={selected.id === z.id ? 5 : 3.6}
                      fill={RAMP[cls]}
                      className="carto-dot"
                    />
                  );
                })}
                <text x="12" y="58" className="carto-axis-lbl">0</text>
                <text x="248" y="58" textAnchor="end" className="carto-axis-lbl">900</text>
              </svg>
            </div>

            <table className="study-table carto-legend-table">
              <thead>
                <tr>
                  <th scope="col">色阶</th>
                  <th scope="col">数值区间</th>
                  <th scope="col">片区数</th>
                </tr>
              </thead>
              <tbody>
                {RAMP.map((color, idx) => (
                  <tr key={color}>
                    <td><span className="carto-swatch" style={{ background: color }} /> 第 {idx + 1} 档</td>
                    <td><code>{labels[idx]}</code></td>
                    <td><strong>{counts[idx]}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </StageShell>
    </section>
  );
}

export default CartographyClassificationLab;
