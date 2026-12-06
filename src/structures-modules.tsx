import { useMemo, useState } from 'react';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { recordCourseInteraction } from './progress-store';
import './styles/stage-structures.css';

// ---------------------------------------------------------------------------
// 1. Quadtree spatial index
// ---------------------------------------------------------------------------
type Pt = { id: number; x: number; y: number };
type Rect = { x: number; y: number; w: number; h: number };
type QuadNode = {
  bounds: Rect;
  points: Pt[];
  children: QuadNode[] | null;
};

const INITIAL_PTS: Pt[] = [
  { id: 1, x: 46, y: 42 },
  { id: 2, x: 74, y: 66 },
  { id: 3, x: 92, y: 48 },
  { id: 4, x: 215, y: 54 },
  { id: 5, x: 248, y: 82 },
  { id: 6, x: 68, y: 178 },
  { id: 7, x: 184, y: 152 },
  { id: 8, x: 204, y: 174 },
  { id: 9, x: 222, y: 162 },
  { id: 10, x: 266, y: 188 },
];

const CAPACITY = 2;
const MAX_DEPTH = 4;

function buildQuadtree(pts: Pt[], bounds: Rect, depth = 0): QuadNode {
  if (pts.length <= CAPACITY || depth >= MAX_DEPTH) {
    return { bounds, points: pts, children: null };
  }
  const hw = bounds.w / 2;
  const hh = bounds.h / 2;
  const subBounds: Rect[] = [
    { x: bounds.x, y: bounds.y, w: hw, h: hh },
    { x: bounds.x + hw, y: bounds.y, w: hw, h: hh },
    { x: bounds.x, y: bounds.y + hh, w: hw, h: hh },
    { x: bounds.x + hw, y: bounds.y + hh, w: hw, h: hh },
  ];
  const buckets: Pt[][] = [[], [], [], []];
  for (const p of pts) {
    const right = p.x >= bounds.x + hw ? 1 : 0;
    const bottom = p.y >= bounds.y + hh ? 2 : 0;
    buckets[right + bottom].push(p);
  }
  return {
    bounds,
    points: [],
    children: subBounds.map((b, i) => buildQuadtree(buckets[i], b, depth + 1)),
  };
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
}

function collectNodes(node: QuadNode, query: Rect): {
  rects: { bounds: Rect; visited: boolean }[];
  visitedPoints: number;
  hits: Set<number>;
} {
  const rects: { bounds: Rect; visited: boolean }[] = [];
  let visitedPoints = 0;
  const hits = new Set<number>();

  function walk(n: QuadNode) {
    const overlap = rectsOverlap(n.bounds, query);
    rects.push({ bounds: n.bounds, visited: overlap });
    if (!overlap) return;
    if (n.children) {
      for (const ch of n.children) walk(ch);
    } else {
      for (const p of n.points) {
        visitedPoints++;
        if (
          p.x >= query.x &&
          p.x <= query.x + query.w &&
          p.y >= query.y &&
          p.y <= query.y + query.h
        ) {
          hits.add(p.id);
        }
      }
    }
  }
  walk(node);
  return { rects, visitedPoints, hits };
}

// ---------------------------------------------------------------------------
// 2. Dijkstra step-by-step trace
// ---------------------------------------------------------------------------
type NodeId = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
type GraphNode = { id: NodeId; label: string; x: number; y: number };
type GraphEdge = { from: NodeId; to: NodeId; w: number };

const GRAPH_NODES: readonly GraphNode[] = [
  { id: 'A', label: 'A 教学楼', x: 42, y: 112 },
  { id: 'B', label: 'B 图书馆', x: 126, y: 46 },
  { id: 'C', label: 'C 操场', x: 126, y: 176 },
  { id: 'D', label: 'D 食堂', x: 216, y: 46 },
  { id: 'E', label: 'E 校医院', x: 216, y: 176 },
  { id: 'F', label: 'F 宿舍', x: 286, y: 112 },
];

const GRAPH_EDGES: readonly GraphEdge[] = [
  { from: 'A', to: 'B', w: 4 },
  { from: 'A', to: 'C', w: 2 },
  { from: 'C', to: 'B', w: 1 },
  { from: 'B', to: 'D', w: 5 },
  { from: 'C', to: 'E', w: 8 },
  { from: 'B', to: 'E', w: 6 },
  { from: 'D', to: 'F', w: 2 },
  { from: 'E', to: 'F', w: 3 },
  { from: 'D', to: 'E', w: 1 },
];

type DijkstraSnap = {
  popped: NodeId | null;
  settled: NodeId[];
  dist: Record<NodeId, number>;
  prev: Record<NodeId, NodeId | null>;
  heap: { id: NodeId; d: number }[];
  note: string;
};

function computeDijkstraSteps(): DijkstraSnap[] {
  const ids: NodeId[] = ['A', 'B', 'C', 'D', 'E', 'F'];
  const dist: Record<NodeId, number> = { A: 0, B: Infinity, C: Infinity, D: Infinity, E: Infinity, F: Infinity };
  const prev: Record<NodeId, NodeId | null> = { A: null, B: null, C: null, D: null, E: null, F: null };
  const settled = new Set<NodeId>();

  const adj: Record<NodeId, { to: NodeId; w: number }[]> = { A: [], B: [], C: [], D: [], E: [], F: [] };
  for (const e of GRAPH_EDGES) {
    adj[e.from].push({ to: e.to, w: e.w });
    adj[e.to].push({ to: e.from, w: e.w });
  }

  const heapSnapshot = () =>
    ids
      .filter((id) => !settled.has(id) && Number.isFinite(dist[id]))
      .map((id) => ({ id, d: dist[id] }))
      .sort((a, b) => a.d - b.d);

  const snaps: DijkstraSnap[] = [
    {
      popped: null,
      settled: [],
      dist: { ...dist },
      prev: { ...prev },
      heap: heapSnapshot(),
      note: '初始化：起点 A 距离为 0，其余节点为 ∞，将 (A, 0) 放入最小堆。',
    },
  ];

  while (settled.size < ids.length) {
    const candidates = heapSnapshot();
    if (!candidates.length) break;
    const u = candidates[0].id;
    settled.add(u);
    const relaxed: string[] = [];
    for (const { to, w } of adj[u]) {
      if (settled.has(to)) continue;
      if (dist[u] + w < dist[to]) {
        dist[to] = dist[u] + w;
        prev[to] = u;
        relaxed.push(`${to} 更新为 ${dist[to]}`);
      }
    }
    snaps.push({
      popped: u,
      settled: [...settled],
      dist: { ...dist },
      prev: { ...prev },
      heap: heapSnapshot(),
      note:
        relaxed.length > 0
          ? `弹出堆顶 ${u}（dist=${dist[u]}），松弛邻边：${relaxed.join('，')}。`
          : `弹出堆顶 ${u}（dist=${dist[u]}），无更短邻边可更新，正式锁定。`,
    });
  }
  return snaps;
}

const STRUCTURES_QUIZ = [
  {
    q: '在百万级兴趣点（POI）地图里查当前屏幕范围内的点，四叉树比数组顺序遍历快在哪？',
    options: [
      '把与屏幕框不相交的整片象限子树直接剪枝跳过，不必逐个检查里面的点',
      '四叉树把二维坐标压成一维字符串，不需要比较坐标大小',
      '四叉树会自动删除屏幕外的点',
    ],
    answer: 0,
    explain: '四叉树按空间区域递归划分，只要某个象限矩形与查询框无交集，整棵子树立即剪枝。',
  },
  {
    q: 'Dijkstra 算法每一步都用最小堆弹出当前 dist 最小的节点。这隐含了什么前提条件？',
    options: ['所有边的权重必须是非负数（w ≥ 0）', '图必须是树结构、不能有环', '所有边的权重必须相等'],
    answer: 0,
    explain: '非负边权保证“绕道其他未确定节点”不可能让已弹出节点的距离变得更短，因此堆顶弹出后即可永久锁定。',
  },
  {
    q: '上图从 A 到 B 的直连边权是 4，但 A→C(2)→B(1) 总权只有 3。Dijkstra 怎么保证不会错选 4？',
    options: [
      '先弹出距离更小的 C(2)，通过边 C→B 将 B 的候选距离从 4 松弛改写为 3，再弹出 B(3)',
      '按字母顺序先锁定 A，再强行重算所有路径',
      '最小堆会把权重大的边先删掉',
    ],
    answer: 0,
    explain: '最小堆先弹出 C(2) 而非 B(4)，对 C 的邻边做松弛时发现 2+1 < 4，从而及时更新 B 的最短距离。',
  },
];

export function StructuresWorkbench() {
  const [tab, setTab] = useState<'quadtree' | 'dijkstra'>('quadtree');
  const [points, setPoints] = useState<Pt[]>(INITIAL_PTS);
  const [queryBox, setQueryBox] = useState<Rect>({ x: 164, y: 128, w: 96, h: 72 });
  const [dStep, setDStep] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const tree = useMemo(() => buildQuadtree(points, { x: 0, y: 0, w: 320, h: 220 }), [points]);
  const queryRes = useMemo(() => collectNodes(tree, queryBox), [tree, queryBox]);
  const dijkstraSteps = useMemo(() => computeDijkstraSteps(), []);
  const snap = dijkstraSteps[Math.min(dStep, dijkstraSteps.length - 1)];

  const handleQuadClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 320);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 220);
    if (e.shiftKey) {
      setQueryBox({
        x: Math.max(0, Math.min(320 - queryBox.w, Math.round(x - queryBox.w / 2))),
        y: Math.max(0, Math.min(220 - queryBox.h, Math.round(y - queryBox.h / 2))),
        w: queryBox.w,
        h: queryBox.h,
      });
    } else if (points.length < 28) {
      setPoints((prev) => [...prev, { id: prev.length + 1, x, y }]);
      recordCourseInteraction('structures', 'structures:quadtree-insert');
    }
  };

  // Highlight shortest path tree edges from `snap.prev`
  const treeEdgeSet = useMemo(() => {
    const set = new Set<string>();
    for (const [node, p] of Object.entries(snap.prev)) {
      if (p) {
        set.add(`${p}-${node}`);
        set.add(`${node}-${p}`);
      }
    }
    return set;
  }, [snap]);

  return (
    <section className="structures-section" aria-label="数据结构与空间算法实验">
      <StageShell
        kicker="空间数据结构与最短路"
        controls={
          <TactileTabs
            value={tab}
            onValueChange={(v) => {
              setTab(v);
              recordCourseInteraction('structures', `structures:${v}`);
            }}
            layoutId="structures-mode-tabs"
            ariaLabel="切换数据结构实验"
            items={[
              { value: 'quadtree', label: '四叉树空间索引' },
              { value: 'dijkstra', label: 'Dijkstra 最小堆步进' },
            ]}
          />
        }
        dock={
          tab === 'quadtree' ? (
            <>
              <span className="stage-hint" aria-live="polite">
                总点数 <strong>{points.length}</strong> · 剪枝后仅检查 <strong>{queryRes.visitedPoints}</strong> 点 · 命中{' '}
                <strong>{queryRes.hits.size}</strong> 点
              </span>
              <span className="stage-hint">单击画布插入新点（单格超 2 点自动分裂） · Shift+单击移动查询框</span>
            </>
          ) : (
            <>
              <span className="stage-hint" aria-live="polite">{snap.note}</span>
              <span className="stage-hint">步骤 {dStep + 1} / {dijkstraSteps.length}</span>
            </>
          )
        }
      >
        {tab === 'quadtree' ? (
          <div className="structures-grid">
            <div className="structures-canvas-col">
              <svg
                viewBox="0 0 320 220"
                className="structures-svg is-clickable"
                role="img"
                aria-label="四叉树空间划分与范围查询"
                onClick={handleQuadClick}
              >
                {queryRes.rects.map((r, i) => (
                  <rect
                    key={i}
                    x={r.bounds.x}
                    y={r.bounds.y}
                    width={r.bounds.w}
                    height={r.bounds.h}
                    className={`qt-cell ${r.visited ? 'is-visited' : 'is-pruned'}`}
                  />
                ))}
                <rect
                  x={queryBox.x}
                  y={queryBox.y}
                  width={queryBox.w}
                  height={queryBox.h}
                  className="qt-query-box"
                />
                {points.map((p) => (
                  <circle
                    key={p.id}
                    cx={p.x}
                    cy={p.y}
                    r={queryRes.hits.has(p.id) ? 5 : 3.6}
                    className={`qt-pt ${queryRes.hits.has(p.id) ? 'is-hit' : ''}`}
                  />
                ))}
              </svg>
            </div>
            <div className="structures-side-col">
              <p className="structures-desc">
                每个象限最多存 <strong>{CAPACITY}</strong> 个点；超出后自动切成西北、东北、西南、东南 4 个子象限。查询青绿框范围时，灰色象限整块跳过，不再逐点比较。
              </p>
              <div className="structures-metrics">
                <div><span>总点数</span><strong>{points.length}</strong></div>
                <div><span>实际检查</span><strong>{queryRes.visitedPoints}</strong></div>
                <div><span>范围命中</span><strong>{queryRes.hits.size}</strong></div>
              </div>
              <div className="structures-btn-row">
                <button
                  type="button"
                  className="button compact"
                  onClick={() => setQueryBox({ x: 24, y: 20, w: 96, h: 72 })}
                >
                  查左上角
                </button>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => setQueryBox({ x: 164, y: 128, w: 96, h: 72 })}
                >
                  查右下角
                </button>
                <button
                  type="button"
                  className="button compact"
                  disabled={points.length === INITIAL_PTS.length}
                  onClick={() => setPoints(INITIAL_PTS)}
                >
                  重置点集
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="structures-grid">
            <div className="structures-canvas-col">
              <svg viewBox="0 0 320 220" className="structures-svg" role="img" aria-label="Dijkstra 最短路径路网图">
                {GRAPH_EDGES.map((e) => {
                  const a = GRAPH_NODES.find((n) => n.id === e.from)!;
                  const b = GRAPH_NODES.find((n) => n.id === e.to)!;
                  const inTree = treeEdgeSet.has(`${e.from}-${e.to}`);
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2;
                  return (
                    <g key={`${e.from}-${e.to}`}>
                      <line
                        x1={a.x}
                        y1={a.y}
                        x2={b.x}
                        y2={b.y}
                        className={`dj-edge ${inTree ? 'is-tree' : ''}`}
                      />
                      <circle cx={mx} cy={my} r="9" className="dj-weight-bg" />
                      <text x={mx} y={my + 3.5} textAnchor="middle" className="dj-weight-text">
                        {e.w}
                      </text>
                    </g>
                  );
                })}
                {GRAPH_NODES.map((n) => {
                  const isPopped = snap.popped === n.id;
                  const isSettled = snap.settled.includes(n.id);
                  const d = snap.dist[n.id];
                  return (
                    <g
                      key={n.id}
                      className={`dj-node ${isPopped ? 'is-active' : isSettled ? 'is-settled' : ''}`}
                    >
                      <circle cx={n.x} cy={n.y} r="15" />
                      <text x={n.x} y={n.y + 4} textAnchor="middle" className="dj-node-id">
                        {n.id}
                      </text>
                      <text x={n.x} y={n.y + 27} textAnchor="middle" className="dj-node-dist">
                        {Number.isFinite(d) ? d : '∞'}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="structures-side-col">
              <div className="structures-btn-row">
                <button
                  type="button"
                  className="button compact"
                  disabled={dStep === 0}
                  onClick={() => setDStep((s) => Math.max(0, s - 1))}
                >
                  上一步
                </button>
                <button
                  type="button"
                  className="button primary compact"
                  disabled={dStep >= dijkstraSteps.length - 1}
                  onClick={() => setDStep((s) => Math.min(dijkstraSteps.length - 1, s + 1))}
                >
                  下一步松弛
                </button>
                <button
                  type="button"
                  className="button compact"
                  disabled={dStep === 0}
                  onClick={() => setDStep(0)}
                >
                  重置
                </button>
              </div>
              <div className="dj-heap-box">
                <span className="dj-heap-label">最小堆待选队列：</span>
                <code>
                  {snap.heap.length > 0
                    ? snap.heap.map((item) => `(${item.id}, ${item.d})`).join(' → ')
                    : '空（全部锁定）'}
                </code>
              </div>
              <table className="study-table dj-table">
                <thead>
                  <tr>
                    <th scope="col">节点</th>
                    <th scope="col">最短距离</th>
                    <th scope="col">前驱</th>
                    <th scope="col">状态</th>
                  </tr>
                </thead>
                <tbody>
                  {GRAPH_NODES.map((n) => (
                    <tr key={n.id} className={snap.popped === n.id ? 'study-active' : ''}>
                      <td>{n.label}</td>
                      <td><code>{Number.isFinite(snap.dist[n.id]) ? snap.dist[n.id] : '∞'}</code></td>
                      <td><code>{snap.prev[n.id] ?? '—'}</code></td>
                      <td>{snap.settled.includes(n.id) ? '已锁定' : '待定'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </StageShell>

      <div className="structures-quiz">
        <h3>数据结构与路径自测</h3>
        <div className="structures-quiz-list">
          {STRUCTURES_QUIZ.map((item, idx) => {
            const picked = answers[idx];
            const ok = picked === item.answer;
            return (
              <div key={item.q} className="structures-quiz-item">
                <p className="structures-quiz-q">{idx + 1}. {item.q}</p>
                <div className="structures-quiz-opts">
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
                  <p className={`structures-quiz-fb ${ok ? 'is-ok' : 'is-err'}`} role="status">
                    {ok ? '正确：' : '再想一下：'}{item.explain}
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

export default StructuresWorkbench;
