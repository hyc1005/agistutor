import { useMemo, useState } from 'react';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { recordCourseInteraction } from './progress-store';
import './styles/stage-postgis.css';

type QueryId = 'intersects' | 'dwithin' | 'contains' | 'combo';
type ExecPhase = 'mbr' | 'exact';

type DbFeature = {
  id: string;
  name: string;
  kind: '建筑' | '道路' | '设施';
  priority: '高' | '中' | '低';
  /** SVG polyline or polygon points in 0..320 x 0..220 */
  geomType: 'polygon' | 'line' | 'point';
  coords: [number, number][];
  /** Precomputed axis-aligned MBR [minX, minY, maxX, maxY] */
  mbr: [number, number, number, number];
};

function computeMbr(coords: [number, number][], pad = 0): [number, number, number, number] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of coords) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX - pad, minY - pad, maxX + pad, maxY + pad];
}

const FEATURES: readonly DbFeature[] = [
  {
    id: 'F01', name: '北门主楼', kind: '建筑', priority: '高', geomType: 'polygon',
    coords: [[26, 26], [84, 26], [84, 62], [26, 62]],
    mbr: computeMbr([[26, 26], [84, 26], [84, 62], [26, 62]]),
  },
  {
    id: 'F02', name: '斜向连廊', kind: '道路', priority: '高', geomType: 'line',
    // Diagonal line whose MBR overlaps the central query box [110,70,210,150] while the line stays strictly north-west!
    coords: [[64, 108], [148, 30]],
    mbr: computeMbr([[64, 108], [148, 30]]),
  },
  {
    id: 'F03', name: '中心图书馆', kind: '建筑', priority: '高', geomType: 'polygon',
    coords: [[132, 86], [192, 86], [192, 134], [132, 134]],
    mbr: computeMbr([[132, 86], [192, 86], [192, 134], [132, 134]]),
  },
  {
    id: 'F04', name: '东侧实验楼', kind: '建筑', priority: '中', geomType: 'polygon',
    coords: [[196, 118], [264, 118], [264, 162], [196, 162]],
    mbr: computeMbr([[196, 118], [264, 118], [264, 162], [196, 162]]),
  },
  {
    id: 'F05', name: 'L形体育馆', kind: '建筑', priority: '低', geomType: 'polygon',
    // Concave L-shape wrapping around south-west corner of the query box without touching it
    coords: [[74, 132], [96, 132], [96, 178], [148, 178], [148, 198], [74, 198]],
    mbr: computeMbr([[74, 132], [96, 132], [96, 178], [148, 178], [148, 198], [74, 198]]),
  },
  {
    id: 'F06', name: '急救点 #1', kind: '设施', priority: '高', geomType: 'point',
    coords: [[164, 108]],
    mbr: computeMbr([[164, 108]], 5),
  },
  {
    id: 'F07', name: '消防栓 #2', kind: '设施', priority: '中', geomType: 'point',
    // Inside the square MBR of the 72px circle centered at (160,110), but outside the Euclidean circle!
    coords: [[224, 52]],
    mbr: computeMbr([[224, 52]], 5),
  },
  {
    id: 'F08', name: '南门步道', kind: '道路', priority: '中', geomType: 'line',
    coords: [[154, 136], [176, 186], [238, 194]],
    mbr: computeMbr([[154, 136], [176, 186], [238, 194]]),
  },
  {
    id: 'F09', name: '西区车棚', kind: '建筑', priority: '低', geomType: 'polygon',
    coords: [[20, 142], [56, 142], [56, 184], [20, 184]],
    mbr: computeMbr([[20, 142], [56, 142], [56, 184], [20, 184]]),
  },
  {
    id: 'F10', name: '东北变电站', kind: '设施', priority: '高', geomType: 'point',
    coords: [[286, 44]],
    mbr: computeMbr([[286, 44]], 5),
  },
];

type QuerySpec = {
  id: QueryId;
  label: string;
  sql: string;
  summary: string;
  /** MBR candidate IDs (Stage 1 R-Tree) */
  mbrIds: readonly string[];
  /** Exact predicate IDs (Stage 2 Exact Geometry) */
  exactIds: readonly string[];
};

const QUERY_SPECS: readonly QuerySpec[] = [
  {
    id: 'intersects',
    label: 'ST_Intersects',
    sql: `SELECT id, name, kind\nFROM campus_features\nWHERE ST_Intersects(geom, ST_MakeEnvelope(110, 70, 210, 150));`,
    summary: '斜向连廊与 L 形体育馆的外接矩形与施工区重叠，但本体并未真正相交——它们在精确阶段被剔除。',
    mbrIds: ['F02', 'F03', 'F04', 'F05', 'F06', 'F08'],
    exactIds: ['F03', 'F04', 'F06', 'F08'],
  },
  {
    id: 'dwithin',
    label: 'ST_DWithin',
    sql: `SELECT id, name, priority\nFROM campus_features\nWHERE ST_DWithin(geom, ST_Point(160, 110), 72);`,
    summary: 'R-Tree 先用半径 72 m 的外接正方形粗筛，右上角消防栓 #2 落在方框角里、圆外（距离 86 m），精确阶段被剔除。',
    mbrIds: ['F02', 'F03', 'F04', 'F06', 'F07', 'F08'],
    exactIds: ['F03', 'F04', 'F06', 'F08'],
  },
  {
    id: 'contains',
    label: 'ST_Contains',
    sql: `SELECT id, name, kind\nFROM campus_features\nWHERE ST_Contains(ST_MakeEnvelope(110, 70, 210, 150), geom);`,
    summary: '东侧实验楼与南门步道有一部分伸出片区边界，只有完全落入片区内部的中心图书馆与急救点 #1 通过。',
    mbrIds: ['F02', 'F03', 'F04', 'F05', 'F06', 'F08'],
    exactIds: ['F03', 'F06'],
  },
  {
    id: 'combo',
    label: '空间 + 属性 AND',
    sql: `SELECT id, name, priority\nFROM campus_features\nWHERE ST_DWithin(geom, ST_Point(160, 110), 72)\n  AND priority = '高';`,
    summary: '空间索引筛出半径内 4 个要素后，再用属性条件 priority = 高 进一步收紧，只剩 2 条高优先级记录。',
    mbrIds: ['F02', 'F03', 'F04', 'F06', 'F07', 'F08'],
    exactIds: ['F03', 'F06'],
  },
];

const POSTGIS_QUIZ = [
  {
    q: '为什么 PostGIS 执行 ST_Intersects 时要先查 R-Tree 外接矩形（MBR），而不直接逐条算精确几何相交？',
    options: [
      '外接矩形只需比较 4 个边界数，能瞬间排除 80%+ 明显不相交的要素，大幅降低几何运算量',
      '因为 PostGIS 无法直接计算多边形相交，只能靠外接矩形近似',
      '因为外接矩形面积一定小于原始多边形面积',
    ],
    answer: 0,
    explain: 'R-Tree 索引把复杂多边形包成轴对齐矩形（MBR），粗筛阶段用廉价的区间重叠排除绝大多数无关行，再对少量候选行做精确几何复核。',
  },
  {
    q: '一条斜穿校园的对角步道，它的 MBR 与查询框重叠，但线段本体并未进入查询框。这种情况叫什么？',
    options: ['漏检（False Negative）', '粗筛假阳性（False Positive），会在精确阶段被安全剔除', '坐标系错误'],
    answer: 1,
    explain: 'MBR 是原几何的超集，因此粗筛阶段绝不会漏掉真阳性，只可能多带入少量假阳性，由第二阶段精确几何谓词剔除。',
  },
  {
    q: '要找出“完全落在某学区边界内、不能跨出界线”的学校建筑，应该用哪个空间谓词？',
    options: ['ST_Intersects', 'ST_Contains(学区, 建筑)', 'ST_Touches'],
    answer: 1,
    explain: 'ST_Intersects 会把只擦边或跨界的建筑也算进来；ST_Contains(A, B) 要求 B 完全位于 A 内部。',
  },
];

export function PostgisStage() {
  const [queryId, setQueryId] = useState<QueryId>('intersects');
  const [phase, setPhase] = useState<ExecPhase>('exact');
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const spec = useMemo(() => QUERY_SPECS.find((q) => q.id === queryId) ?? QUERY_SPECS[0], [queryId]);
  const mbrSet = useMemo(() => new Set(spec.mbrIds), [spec]);
  const exactSet = useMemo(() => new Set(spec.exactIds), [spec]);

  const activeRows = useMemo(
    () => FEATURES.filter((f) => (phase === 'mbr' ? mbrSet.has(f.id) : exactSet.has(f.id))),
    [phase, mbrSet, exactSet],
  );

  const falsePositiveCount = spec.mbrIds.length - spec.exactIds.length;
  const isCircleQuery = queryId === 'dwithin' || queryId === 'combo';

  return (
    <section className="postgis-section" aria-label="PostGIS 两阶段空间查询沙盒">
      <div className="postgis-intro">
        <h2>PostGIS 两阶段空间查询</h2>
        <p>
          空间数据库不会傻傻地把整张表逐行做几何求交：先由 <strong>R-Tree 空间索引</strong> 按外接矩形（MBR）快速粗筛，再对候选集做精确几何谓词复核。切换阶段观察「假阳性」如何被过滤掉。
        </p>
      </div>

      <StageShell
        kicker="PostgreSQL / PostGIS · R-Tree + 空间谓词"
        controls={
          <div className="postgis-toolbar">
            <TactileTabs
              value={queryId}
              onValueChange={(v) => {
                setQueryId(v);
                recordCourseInteraction('database', `postgis:${v}`);
              }}
              layoutId="postgis-query-tabs"
              ariaLabel="选择 PostGIS 查询"
              items={QUERY_SPECS.map((q) => ({ value: q.id, label: q.label }))}
            />
            <div className="postgis-phase-switch" role="group" aria-label="切换执行阶段">
              <button
                type="button"
                className="button compact"
                aria-pressed={phase === 'mbr'}
                onClick={() => setPhase('mbr')}
              >
                ① R-Tree 粗筛 ({spec.mbrIds.length})
              </button>
              <button
                type="button"
                className="button compact"
                aria-pressed={phase === 'exact'}
                onClick={() => setPhase('exact')}
              >
                ② 精确复核 ({spec.exactIds.length})
              </button>
            </div>
          </div>
        }
        dock={
          <>
            <span className="stage-hint" aria-live="polite">
              全表 <strong>{FEATURES.length}</strong> 行 → R-Tree 候选 <strong>{spec.mbrIds.length}</strong> 行 → 精确命中{' '}
              <strong>{spec.exactIds.length}</strong> 行（剔除 {falsePositiveCount} 条假阳性）
            </span>
            <span className="stage-hint">{spec.summary}</span>
          </>
        }
      >
        <div className="postgis-grid">
          <div className="postgis-map-col">
            <svg viewBox="0 0 320 220" className="postgis-svg" role="img" aria-label="PostGIS R-Tree 粗筛与精确匹配示意">
              {/* Query geometry */}
              {isCircleQuery ? (
                <>
                  {phase === 'mbr' && (
                    <rect x={160 - 72} y={110 - 72} width={144} height={144} className="postgis-query-mbr" />
                  )}
                  <circle cx={160} cy={110} r={72} className="postgis-query-shape" />
                  <circle cx={160} cy={110} r={3.5} className="postgis-query-center" />
                </>
              ) : (
                <rect x={110} y={70} width={100} height={80} className="postgis-query-shape" />
              )}

              {/* Feature MBR boxes & geometries */}
              {FEATURES.map((f) => {
                const inMbr = mbrSet.has(f.id);
                const inExact = exactSet.has(f.id);
                const isFalsePos = inMbr && !inExact;
                const stateClass =
                  phase === 'mbr'
                    ? inMbr
                      ? isFalsePos
                        ? 'is-false-pos'
                        : 'is-hit'
                      : 'is-pruned'
                    : inExact
                      ? 'is-hit'
                      : 'is-pruned';

                const [x0, y0, x1, y1] = f.mbr;
                const pts = f.coords.map(([x, y]) => `${x},${y}`).join(' ');
                const labelX = (x0 + x1) / 2;
                const labelY = Math.max(12, y0 - 4);

                return (
                  <g key={f.id} className={`postgis-feat ${stateClass}`}>
                    {(phase === 'mbr' || isFalsePos) && (
                      <rect
                        x={x0}
                        y={y0}
                        width={Math.max(8, x1 - x0)}
                        height={Math.max(8, y1 - y0)}
                        className="postgis-feat-mbr"
                      />
                    )}
                    {f.geomType === 'polygon' && <polygon points={pts} className="postgis-feat-geom" />}
                    {f.geomType === 'line' && <polyline points={pts} fill="none" className="postgis-feat-line" />}
                    {f.geomType === 'point' && (
                      <circle cx={f.coords[0][0]} cy={f.coords[0][1]} r={4.5} className="postgis-feat-geom" />
                    )}
                    <text x={labelX} y={labelY} textAnchor="middle" className="postgis-feat-label">
                      {f.id} {f.name}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="postgis-legend">
              <span><i className="pg-dot is-hit" /> 精确命中</span>
              <span><i className="pg-dot is-fp" /> R-Tree 假阳性（MBR 重叠但几何未命中）</span>
              <span><i className="pg-dot is-pruned" /> 索引剪枝跳过</span>
            </div>
          </div>

          <div className="postgis-side-col">
            <pre className="postgis-sql"><code>{spec.sql}</code></pre>

            <table className="study-table postgis-table">
              <caption>{phase === 'mbr' ? '阶段 1：R-Tree 候选集' : '阶段 2：精确返回结果'}</caption>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">名称</th>
                  <th scope="col">类型</th>
                  <th scope="col">优先级</th>
                  <th scope="col">状态</th>
                </tr>
              </thead>
              <tbody>
                {activeRows.map((row) => {
                  const exact = exactSet.has(row.id);
                  return (
                    <tr key={row.id}>
                      <td><code>{row.id}</code></td>
                      <td>{row.name}</td>
                      <td>{row.kind}</td>
                      <td>{row.priority}</td>
                      <td className={exact ? 'pg-status-hit' : 'pg-status-fp'}>
                        {exact ? '命中' : '假阳性'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </StageShell>

      <div className="postgis-quiz">
        <h3>空间索引与谓词自测</h3>
        <div className="postgis-quiz-list">
          {POSTGIS_QUIZ.map((item, idx) => {
            const picked = answers[idx];
            const isCorrect = picked === item.answer;
            return (
              <div key={item.q} className="postgis-quiz-item">
                <p className="postgis-quiz-q">{idx + 1}. {item.q}</p>
                <div className="postgis-quiz-opts">
                  {item.options.map((opt, optIdx) => (
                    <button
                      key={opt}
                      type="button"
                      className="button compact"
                      aria-pressed={picked === optIdx}
                      onClick={() => setAnswers((prev) => ({ ...prev, [idx]: optIdx }))}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {picked !== undefined && (
                  <p className={`postgis-quiz-fb ${isCorrect ? 'is-ok' : 'is-err'}`} role="status">
                    {isCorrect ? '正确：' : '再想一下：'}{item.explain}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default PostgisStage;
