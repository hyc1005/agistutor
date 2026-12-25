export interface StructureStepView {
  stepIndex: number;
  title: string;
  detail: string;
}

/* ── 1. Quadtree Recursive Spatial Subdivision ───────────────────────────── */
export interface QuadPoint {
  id: string;
  x: number;
  y: number;
}

export interface QuadBox {
  id: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  depth: number;
  pointIds: string[];
  parentId: string | null;
}

export interface QuadtreeStep extends StructureStepView {
  insertedCount: number;
  activePointId: string | null;
  boxes: QuadBox[];
  activeBoxId: string;
}

const QUAD_POINTS: readonly QuadPoint[] = [
  { id: 'P1', x: 22, y: 26 },
  { id: 'P2', x: 74, y: 24 },
  { id: 'P3', x: 28, y: 74 },
  { id: 'P4', x: 18, y: 34 },
  { id: 'P5', x: 35, y: 20 },
  { id: 'P6', x: 68, y: 72 },
  { id: 'P7', x: 38, y: 36 },
];

function buildQuadBoxes(points: readonly QuadPoint[], capacity: number): QuadBox[] {
  const out: QuadBox[] = [];
  function split(
    id: string,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    depth: number,
    parentId: string | null,
    pts: readonly QuadPoint[],
  ) {
    out.push({
      id,
      x0,
      y0,
      x1,
      y1,
      depth,
      pointIds: pts.map((p) => p.id),
      parentId,
    });
    if (pts.length <= capacity || depth >= 3) return;
    const mx = (x0 + x1) / 2;
    const my = (y0 + y1) / 2;
    const quads: Array<[string, number, number, number, number]> = [
      [`${id}.NW`, x0, y0, mx, my],
      [`${id}.NE`, mx, y0, x1, my],
      [`${id}.SW`, x0, my, mx, y1],
      [`${id}.SE`, mx, my, x1, y1],
    ];
    for (const [qid, qx0, qy0, qx1, qy1] of quads) {
      const sub = pts.filter(
        (p) =>
          p.x >= qx0 &&
          (qx1 === x1 ? p.x <= qx1 : p.x < qx1) &&
          p.y >= qy0 &&
          (qy1 === y1 ? p.y <= qy1 : p.y < qy1),
      );
      if (sub.length > 0) {
        split(qid, qx0, qy0, qx1, qy1, depth + 1, id, sub);
      } else {
        out.push({
          id: qid,
          x0: qx0,
          y0: qy0,
          x1: qx1,
          y1: qy1,
          depth: depth + 1,
          pointIds: [],
          parentId: id,
        });
      }
    }
  }
  split('Root', 0, 0, 100, 100, 0, null, points);
  return out;
}

export function generateQuadtreeSteps(capacity: number): {
  points: readonly QuadPoint[];
  steps: QuadtreeStep[];
} {
  const cap = Math.max(1, Math.min(3, Math.round(capacity)));
  const steps: QuadtreeStep[] = [];
  for (let i = 0; i <= QUAD_POINTS.length; i++) {
    const subset = QUAD_POINTS.slice(0, i);
    const boxes = buildQuadBoxes(subset, cap);
    const pt = i > 0 ? QUAD_POINTS[i - 1] : null;
    const deepestContaining =
      pt
        ? [...boxes]
            .filter((b) => b.pointIds.includes(pt.id))
            .sort((a, b) => b.depth - a.depth)[0]?.id ?? 'Root'
        : 'Root';
    const maxDepth = Math.max(...boxes.map((b) => b.depth));
    steps.push({
      stepIndex: i,
      title: pt ? `插入 ${pt.id} (${pt.x}, ${pt.y})` : '初始化根节点 [0..100]²',
      detail: pt
        ? `容量阈值=${cap}，当前共 ${boxes.length} 个网格节点（最大深度 ${maxDepth}），${pt.id} 落入 ${deepestContaining}。`
        : `根节点覆盖全域空间，节点容量阈值设为 ${cap}，超容即四等分。`,
      insertedCount: i,
      activePointId: pt?.id ?? null,
      boxes,
      activeBoxId: deepestContaining,
    });
  }
  return { points: QUAD_POINTS, steps };
}

/* ── 2. R-Tree MBR Hierarchy & Range Query Pruning ───────────────────────── */
export interface RTreeNode {
  id: string;
  label: string;
  level: 0 | 1 | 2; // 2=root, 1=branch MBR, 0=leaf feature
  parentId: string | null;
  bbox: [number, number, number, number];
}

export const RTREE_NODES: readonly RTreeNode[] = [
  { id: 'R', label: 'Root', level: 2, parentId: null, bbox: [8, 10, 92, 90] },
  { id: 'N1', label: 'MBR-左北', level: 1, parentId: 'R', bbox: [8, 10, 52, 56] },
  { id: 'N2', label: 'MBR-右南', level: 1, parentId: 'R', bbox: [48, 44, 92, 90] },
  { id: 'F1', label: 'F1 教学楼', level: 0, parentId: 'N1', bbox: [12, 14, 34, 34] },
  { id: 'F2', label: 'F2 图书馆', level: 0, parentId: 'N1', bbox: [30, 32, 50, 52] },
  { id: 'F3', label: 'F3 操场', level: 0, parentId: 'N2', bbox: [52, 48, 76, 70] },
  { id: 'F4', label: 'F4 湖畔', level: 0, parentId: 'N2', bbox: [70, 68, 90, 88] },
];

export const RTREE_QUERY_BOX: [number, number, number, number] = [24, 24, 46, 46];

export interface RTreeStep extends StructureStepView {
  visited: string[];
  pruned: string[];
  matched: string[];
  activeNode: string;
}

export function generateRtreeSteps(): RTreeStep[] {
  return [
    {
      stepIndex: 0,
      title: 'Step 0 · 接收范围查询窗口 Q',
      detail: '查询窗口 Q=[24,24,46,46]，准备从 R-Tree 根节点开始自顶向下检查外包矩形重叠。',
      visited: ['R'],
      pruned: [],
      matched: [],
      activeNode: 'R',
    },
    {
      stepIndex: 1,
      title: 'Step 1 · 检查分支 MBR（N1 命中，N2 整枝剪枝）',
      detail: 'N1=[8,10,52,56] 与 Q 重叠，继续下钻；N2=[48,44,92,90] 与 Q 不重叠，直接剪枝跳过 F3/F4！',
      visited: ['R', 'N1'],
      pruned: ['N2', 'F3', 'F4'],
      matched: [],
      activeNode: 'N1',
    },
    {
      stepIndex: 2,
      title: 'Step 2 · 下钻检查 N1 下叶节点 F1',
      detail: '检查 F1=[12,14,34,34]，与 Q 在 [24..34,24..34] 重叠，加入候选集。',
      visited: ['R', 'N1', 'F1'],
      pruned: ['N2', 'F3', 'F4'],
      matched: ['F1'],
      activeNode: 'F1',
    },
    {
      stepIndex: 3,
      title: 'Step 3 · 检查叶节点 F2 并输出最终候选',
      detail: 'F2=[30,32,50,52] 与 Q 重叠，命中候选 {F1, F2}。全过程跳过一半子树，显著减少 I/O。',
      visited: ['R', 'N1', 'F1', 'F2'],
      pruned: ['N2', 'F3', 'F4'],
      matched: ['F1', 'F2'],
      activeNode: 'F2',
    },
  ];
}

/* ── 3. Dijkstra Shortest Path on Weighted Road Graph ────────────────────── */
export interface GraphNode {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface GraphEdge {
  from: string;
  to: string;
  weight: number;
  fastBypass?: boolean;
}

export const ROAD_GRAPH_NODES: readonly GraphNode[] = [
  { id: 'S', label: '起点 S', x: 14, y: 52 },
  { id: 'A', label: '路口 A', x: 40, y: 22 },
  { id: 'B', label: '路口 B', x: 42, y: 80 },
  { id: 'C', label: '枢纽 C', x: 66, y: 42 },
  { id: 'D', label: '节点 D', x: 68, y: 82 },
  { id: 'T', label: '目标 T', x: 88, y: 50 },
];

export const ROAD_GRAPH_EDGES: readonly GraphEdge[] = [
  { from: 'S', to: 'A', weight: 120 },
  { from: 'S', to: 'B', weight: 160 },
  { from: 'A', to: 'C', weight: 110, fastBypass: true },
  { from: 'B', to: 'C', weight: 90 },
  { from: 'B', to: 'D', weight: 110 },
  { from: 'C', to: 'T', weight: 95 },
  { from: 'D', to: 'T', weight: 105 },
];

export interface DijkstraStep extends StructureStepView {
  current: string | null;
  settled: string[];
  dist: Record<string, number>;
  prev: Record<string, string | null>;
  relaxedEdges: Array<[string, string]>;
  shortestPath: string[];
  shortestCost: number;
  straightDist: number;
}

export function generateDijkstraSteps(blockFastEdge: boolean): DijkstraStep[] {
  const edges = ROAD_GRAPH_EDGES.filter((e) => !(blockFastEdge && e.fastBypass));
  const adj = new Map<string, Array<{ to: string; w: number }>>();
  for (const n of ROAD_GRAPH_NODES) adj.set(n.id, []);
  for (const e of edges) {
    adj.get(e.from)!.push({ to: e.to, w: e.weight });
    adj.get(e.to)!.push({ to: e.from, w: e.weight });
  }

  const dist: Record<string, number> = {};
  const prev: Record<string, string | null> = {};
  for (const n of ROAD_GRAPH_NODES) {
    dist[n.id] = n.id === 'S' ? 0 : Infinity;
    prev[n.id] = null;
  }

  const sNode = ROAD_GRAPH_NODES[0];
  const tNode = ROAD_GRAPH_NODES[ROAD_GRAPH_NODES.length - 1];
  // Scale coordinate distance (~74 units) to teaching metres (~260 m Euclidean)
  const straightDist = Math.round(Math.hypot(tNode.x - sNode.x, tNode.y - sNode.y) * 3.5);

  const settled: string[] = [];
  const steps: DijkstraStep[] = [
    {
      stepIndex: 0,
      title: '初始化：dist[S] = 0，其余为 ∞',
      detail: blockFastEdge
        ? '已封闭主干边 A–C，开始从起点 S 按最小堆贪心松弛路网。'
        : '所有道路畅通，开始从起点 S 按最小堆贪心松弛路网。',
      current: 'S',
      settled: [],
      dist: { ...dist },
      prev: { ...prev },
      relaxedEdges: [],
      shortestPath: [],
      shortestCost: Infinity,
      straightDist,
    },
  ];

  const unvisited = new Set(ROAD_GRAPH_NODES.map((n) => n.id));
  while (unvisited.size > 0) {
    let u: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      if (dist[id] < best) {
        best = dist[id];
        u = id;
      }
    }
    if (u === null || !Number.isFinite(best)) break;
    unvisited.delete(u);
    settled.push(u);

    const relaxed: Array<[string, string]> = [];
    for (const { to, w } of adj.get(u) ?? []) {
      if (!unvisited.has(to)) continue;
      const cand = dist[u] + w;
      if (cand < dist[to]) {
        dist[to] = cand;
        prev[to] = u;
        relaxed.push([u, to]);
      }
    }

    const path: string[] = [];
    if (Number.isFinite(dist.T)) {
      let cur: string | null = 'T';
      while (cur) {
        path.unshift(cur);
        cur = prev[cur];
      }
    }

    steps.push({
      stepIndex: steps.length,
      title: `弹出最小距离节点 ${u}（dist=${dist[u]}m）`,
      detail:
        relaxed.length > 0
          ? `松弛邻接边 ${relaxed.map(([a, b]) => `${a}→${b}(${dist[b]}m)`).join('、')}。`
          : `${u} 无更优松弛边，已确定最短距离。`,
      current: u,
      settled: [...settled],
      dist: { ...dist },
      prev: { ...prev },
      relaxedEdges: relaxed,
      shortestPath: u === 'T' || settled.includes('T') ? path : [],
      shortestCost: dist.T,
      straightDist,
    });

    if (u === 'T') break;
  }

  return steps;
}

/* ── 4. BFS / DFS Graph Traversal ────────────────────────────────────────── */
export interface TraversalStep extends StructureStepView {
  current: string;
  visited: string[];
  frontier: string[];
}

export function generateTraversalSteps(kind: 'bfs' | 'dfs'): TraversalStep[] {
  const adj = new Map<string, string[]>();
  for (const n of ROAD_GRAPH_NODES) adj.set(n.id, []);
  for (const e of ROAD_GRAPH_EDGES) {
    adj.get(e.from)!.push(e.to);
    adj.get(e.to)!.push(e.from);
  }

  const visited = new Set<string>();
  const order: string[] = [];
  const frontier: string[] = ['S'];
  const steps: TraversalStep[] = [];

  while (frontier.length > 0) {
    const u = kind === 'bfs' ? frontier.shift()! : frontier.pop()!;
    if (visited.has(u)) continue;
    visited.add(u);
    order.push(u);
    const neighbors = (adj.get(u) ?? []).filter((v) => !visited.has(v));
    if (kind === 'bfs') {
      for (const v of neighbors) {
        if (!frontier.includes(v)) frontier.push(v);
      }
    } else {
      for (const v of [...neighbors].reverse()) {
        frontier.push(v);
      }
    }
    steps.push({
      stepIndex: steps.length,
      title: `${kind === 'bfs' ? 'BFS 队首出队' : 'DFS 栈顶弹出'}：${u}`,
      detail: `已访问序列：${order.join(' → ')}；当前${kind === 'bfs' ? '队列' : '栈'}：[${frontier.join(', ') || '空'}]。`,
      current: u,
      visited: [...order],
      frontier: [...frontier],
    });
  }
  return steps;
}

/* ── 5. Linear & Min-Heap Trace (Stack / Queue / Min-Heap) ──────────────── */
export interface LinearHeapStep extends StructureStepView {
  operation: string;
  elements: number[];
  highlightIdx: number;
  popped?: number;
}

export function generateLinearHeapSteps(kind: 'stack' | 'queue' | 'min_heap'): LinearHeapStep[] {
  if (kind === 'stack') {
    return [
      { stepIndex: 0, title: 'push(18)', operation: '入栈 18', elements: [18], highlightIdx: 0, detail: '栈遵循后进先出（LIFO），18 成为栈顶。' },
      { stepIndex: 1, title: 'push(7)', operation: '入栈 7', elements: [18, 7], highlightIdx: 1, detail: '7 压入栈顶，DFS 递归调用栈即此行为。' },
      { stepIndex: 2, title: 'push(25)', operation: '入栈 25', elements: [18, 7, 25], highlightIdx: 2, detail: '25 压入栈顶，时间复杂度 O(1)。' },
      { stepIndex: 3, title: 'pop() → 25', operation: '出栈 25', elements: [18, 7], highlightIdx: 1, popped: 25, detail: '弹出最新入栈的 25，新栈顶回退为 7。' },
    ];
  }
  if (kind === 'queue') {
    return [
      { stepIndex: 0, title: 'enqueue(18)', operation: '入队 18', elements: [18], highlightIdx: 0, detail: '队列遵循先进先出（FIFO），18 位于队首。' },
      { stepIndex: 1, title: 'enqueue(7)', operation: '入队 7', elements: [18, 7], highlightIdx: 1, detail: '7 从队尾加入，BFS 按层扩展依赖队列。' },
      { stepIndex: 2, title: 'enqueue(25)', operation: '入队 25', elements: [18, 7, 25], highlightIdx: 2, detail: '25 从队尾加入，入队与出队均为 O(1)。' },
      { stepIndex: 3, title: 'dequeue() → 18', operation: '出队 18', elements: [7, 25], highlightIdx: 0, popped: 18, detail: '最早进入的 18 率先出队，新队首为 7。' },
    ];
  }
  return [
    { stepIndex: 0, title: 'insert(18)', operation: '插入 18', elements: [18], highlightIdx: 0, detail: '最小堆堆顶始终为当前最小值，用于 Dijkstra 优先队列。' },
    { stepIndex: 1, title: 'insert(7) → 上浮', operation: '插入 7 并上浮', elements: [7, 18], highlightIdx: 0, detail: '7 < 18，与父节点交换上浮至堆顶（O(log n)）。' },
    { stepIndex: 2, title: 'insert(12)', operation: '插入 12', elements: [7, 18, 12], highlightIdx: 2, detail: '12 > 7 满足堆序性，无需交换。' },
    { stepIndex: 3, title: 'extractMin() → 7', operation: '弹出最小值 7', elements: [12, 18], highlightIdx: 0, popped: 7, detail: '弹出堆顶 7 后，末元素 12 补位并下沉恢复堆序。' },
  ];
}
