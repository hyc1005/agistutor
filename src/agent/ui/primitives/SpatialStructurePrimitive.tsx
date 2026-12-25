import { useMemo } from 'react';
import { TactileSlider } from '../../../ui/TactileSlider';
import {
  generateDijkstraSteps,
  generateLinearHeapSteps,
  generateQuadtreeSteps,
  generateRtreeSteps,
  generateTraversalSteps,
  ROAD_GRAPH_EDGES,
  ROAD_GRAPH_NODES,
  RTREE_NODES,
  RTREE_QUERY_BOX,
} from '../../gis-primitives/math/structures';
import type {
  SpatialStructureStepperProps,
  StructureStepperMode,
} from '../../gis-primitives/types';

interface Props {
  value: SpatialStructureStepperProps;
  onChange: (next: SpatialStructureStepperProps) => void;
}

const MODE_TABS: Array<{ id: StructureStepperMode; label: string }> = [
  { id: 'dijkstra', label: 'Dijkstra 最短路' },
  { id: 'quadtree', label: '四叉树剖分' },
  { id: 'rtree', label: 'R-Tree 剪枝' },
  { id: 'bfs_dfs', label: 'BFS / DFS' },
  { id: 'linear_heap', label: '栈 / 队列 / 堆' },
];

export function SpatialStructurePrimitive({ value, onChange }: Props) {
  const quad = useMemo(() => generateQuadtreeSteps(value.quadCapacity), [value.quadCapacity]);
  const rtree = useMemo(() => generateRtreeSteps(), []);
  const dijkstra = useMemo(
    () => generateDijkstraSteps(value.blockFastEdge),
    [value.blockFastEdge],
  );
  const traversal = useMemo(
    () => generateTraversalSteps(value.traversalKind),
    [value.traversalKind],
  );
  const linear = useMemo(
    () => generateLinearHeapSteps(value.linearKind),
    [value.linearKind],
  );

  const totalSteps =
    value.mode === 'quadtree'
      ? quad.steps.length
      : value.mode === 'rtree'
        ? rtree.length
        : value.mode === 'dijkstra'
          ? dijkstra.length
          : value.mode === 'bfs_dfs'
            ? traversal.length
            : linear.length;

  const safeStep = Math.max(0, Math.min(totalSteps - 1, value.step));

  const currentMeta =
    value.mode === 'quadtree'
      ? quad.steps[safeStep]
      : value.mode === 'rtree'
        ? rtree[safeStep]
        : value.mode === 'dijkstra'
          ? dijkstra[safeStep]
          : value.mode === 'bfs_dfs'
            ? traversal[safeStep]
            : linear[safeStep];

  const S = 3.0; // 100 -> 300px

  return (
    <div className="gis-prim-body" data-primitive="spatial_structure_stepper">
      <div className="gis-prim-toolbar">
        <div className="gis-prim-pills" role="tablist" aria-label="空间索引与算法步进模式">
          {MODE_TABS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={value.mode === m.id}
              className={`gis-prim-pill${value.mode === m.id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...value, mode: m.id, step: 0 })}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="gis-prim-pills">
          <button
            type="button"
            className="gis-prim-pill"
            disabled={safeStep <= 0}
            onClick={() => onChange({ ...value, step: Math.max(0, safeStep - 1) })}
          >
            上一步
          </button>
          <span className="gis-prim-tag">
            步 {safeStep + 1} / {totalSteps}
          </span>
          <button
            type="button"
            className="gis-prim-pill"
            disabled={safeStep >= totalSteps - 1}
            onClick={() => onChange({ ...value, step: Math.min(totalSteps - 1, safeStep + 1) })}
          >
            下一步
          </button>
        </div>
      </div>

      {/* Mode-specific controls */}
      {value.mode === 'quadtree' && (
        <TactileSlider
          label="叶节点最大容量"
          value={value.quadCapacity}
          min={1}
          max={3}
          step={1}
          valueText={`${value.quadCapacity} 个点`}
          onChange={(quadCapacity) => onChange({ ...value, quadCapacity, step: 0 })}
        />
      )}

      {value.mode === 'dijkstra' && (
        <div className="gis-prim-pills">
          <button
            type="button"
            className={`gis-prim-pill${!value.blockFastEdge ? ' is-active' : ''}`}
            onClick={() => onChange({ ...value, blockFastEdge: false })}
          >
            主干 A–C 畅通
          </button>
          <button
            type="button"
            className={`gis-prim-pill${value.blockFastEdge ? ' is-active' : ''}`}
            onClick={() => onChange({ ...value, blockFastEdge: true })}
          >
            封闭 A–C（强制绕行）
          </button>
        </div>
      )}

      {value.mode === 'bfs_dfs' && (
        <div className="gis-prim-pills">
          <button
            type="button"
            className={`gis-prim-pill${value.traversalKind === 'bfs' ? ' is-active' : ''}`}
            onClick={() => onChange({ ...value, traversalKind: 'bfs', step: 0 })}
          >
            广度优先 BFS（队列）
          </button>
          <button
            type="button"
            className={`gis-prim-pill${value.traversalKind === 'dfs' ? ' is-active' : ''}`}
            onClick={() => onChange({ ...value, traversalKind: 'dfs', step: 0 })}
          >
            深度优先 DFS（栈）
          </button>
        </div>
      )}

      {value.mode === 'linear_heap' && (
        <div className="gis-prim-pills">
          {(
            [
              ['stack', '栈 Stack (LIFO)'],
              ['queue', '队列 Queue (FIFO)'],
              ['min_heap', '最小堆 Min-Heap'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`gis-prim-pill${value.linearKind === id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...value, linearKind: id, step: 0 })}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {/* Main visual stage */}
      {value.mode === 'quadtree' && (() => {
        const cur = quad.steps[safeStep];
        return (
          <div className="gis-prim-split">
            <div className="gis-prim-stage">
              <svg className="gis-prim-svg" viewBox="0 0 300 300" role="img" aria-label="四叉树 2D 网格剖分">
                {cur.boxes.map((b) => {
                  const isActive = b.id === cur.activeBoxId;
                  return (
                    <rect
                      key={b.id}
                      x={b.x0 * S}
                      y={b.y0 * S}
                      width={(b.x1 - b.x0) * S}
                      height={(b.y1 - b.y0) * S}
                      fill={isActive ? 'var(--gp-teal-soft)' : 'none'}
                      stroke={isActive ? 'var(--gp-teal)' : 'var(--gp-border)'}
                      strokeWidth={isActive ? 2.2 : 1.1}
                    />
                  );
                })}
                {quad.points.slice(0, cur.insertedCount).map((pt) => {
                  const isAct = pt.id === cur.activePointId;
                  return (
                    <g key={pt.id}>
                      <circle
                        cx={pt.x * S}
                        cy={pt.y * S}
                        r={isAct ? 7 : 5}
                        fill={isAct ? 'var(--gp-ochre)' : 'var(--gp-cobalt)'}
                      />
                      <text x={pt.x * S + 9} y={pt.y * S + 4} fontSize="13" fontWeight={600}>
                        {pt.id}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="gis-prim-controls">
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">已插入点数</span>
                  <span className="gis-prim-metric-value">
                    {cur.insertedCount} / {quad.points.length}
                  </span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">当前四叉树节点</span>
                  <span className="gis-prim-metric-value">{cur.boxes.length}</span>
                </div>
              </div>
              <p className="gis-prim-note">
                <strong>{cur.title}</strong>：{cur.detail}
              </p>
            </div>
          </div>
        );
      })()}

      {value.mode === 'rtree' && (() => {
        const cur = rtree[safeStep];
        const [qx0, qy0, qx1, qy1] = RTREE_QUERY_BOX;
        return (
          <div className="gis-prim-split">
            <div className="gis-prim-stage">
              <svg className="gis-prim-svg" viewBox="0 0 300 300" role="img" aria-label="R-Tree 外包矩形与剪枝">
                {RTREE_NODES.filter((n) => n.level <= 1).map((n) => {
                  const [x0, y0, x1, y1] = n.bbox;
                  const isPruned = cur.pruned.includes(n.id);
                  const isMatched = cur.matched.includes(n.id);
                  const isActive = cur.activeNode === n.id;
                  return (
                    <g key={n.id} opacity={isPruned ? 0.35 : 1}>
                      <rect
                        x={x0 * S}
                        y={y0 * S}
                        width={(x1 - x0) * S}
                        height={(y1 - y0) * S}
                        rx={4}
                        fill={
                          isMatched
                            ? 'var(--gp-teal-soft)'
                            : isActive
                              ? 'var(--gp-ochre-soft)'
                              : 'none'
                        }
                        stroke={
                          isMatched
                            ? 'var(--gp-teal)'
                            : isPruned
                              ? 'var(--gp-terracotta)'
                              : n.level === 1
                                ? 'var(--gp-ochre)'
                                : 'var(--gp-slate)'
                        }
                        strokeWidth={isActive || isMatched ? 2.4 : 1.4}
                        strokeDasharray={n.level === 1 ? '6 3' : undefined}
                      />
                      <text x={x0 * S + 6} y={y0 * S + 16} fontSize="13" fontWeight={650}>
                        {n.id}
                      </text>
                    </g>
                  );
                })}
                <rect
                  x={qx0 * S}
                  y={qy0 * S}
                  width={(qx1 - qx0) * S}
                  height={(qy1 - qy0) * S}
                  fill="var(--gp-cobalt-soft)"
                  stroke="var(--gp-cobalt)"
                  strokeWidth={2.2}
                />
                <text x={((qx0 + qx1) / 2) * S} y={((qy0 + qy1) / 2) * S + 5} textAnchor="middle" fontSize="14" fontWeight={700}>
                  Q
                </text>
              </svg>
            </div>
            <div className="gis-prim-controls">
              <div className="gis-prim-metrics">
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">已访问</span>
                  <span className="gis-prim-metric-value">{cur.visited.join(', ')}</span>
                </div>
                <div className="gis-prim-metric">
                  <span className="gis-prim-metric-label">剪枝跳过</span>
                  <span className="gis-prim-metric-value">{cur.pruned.join(', ') || '无'}</span>
                </div>
              </div>
              <p className="gis-prim-note">
                <strong>{cur.title}</strong>：{cur.detail}
              </p>
            </div>
          </div>
        );
      })()}

      {(value.mode === 'dijkstra' || value.mode === 'bfs_dfs') && (() => {
        const dCur = value.mode === 'dijkstra' ? dijkstra[safeStep] : null;
        const tCur = value.mode === 'bfs_dfs' ? traversal[safeStep] : null;
        const nodeMap = new Map(ROAD_GRAPH_NODES.map((n) => [n.id, n]));
        const settled = dCur ? dCur.settled : tCur?.visited ?? [];
        const current = dCur ? dCur.current : tCur?.current ?? null;

        return (
          <div className="gis-prim-split">
            <div className="gis-prim-stage">
              <svg className="gis-prim-svg" viewBox="0 0 320 220" role="img" aria-label="拓扑路网图算法步进">
                {ROAD_GRAPH_EDGES.map((e, i) => {
                  const a = nodeMap.get(e.from)!;
                  const b = nodeMap.get(e.to)!;
                  const blocked = value.mode === 'dijkstra' && value.blockFastEdge && e.fastBypass;
                  const onShortest =
                    dCur &&
                    dCur.shortestPath.some(
                      (nid, idx) =>
                        idx < dCur.shortestPath.length - 1 &&
                        ((nid === e.from && dCur.shortestPath[idx + 1] === e.to) ||
                          (nid === e.to && dCur.shortestPath[idx + 1] === e.from)),
                    );
                  const mx = ((a.x + b.x) / 2) * 3.1;
                  const my = ((a.y + b.y) / 2) * 2.1;
                  return (
                    <g key={i}>
                      <line
                        x1={a.x * 3.1}
                        y1={a.y * 2.1}
                        x2={b.x * 3.1}
                        y2={b.y * 2.1}
                        stroke={
                          blocked
                            ? 'var(--gp-terracotta)'
                            : onShortest
                              ? 'var(--gp-teal)'
                              : 'var(--gp-border)'
                        }
                        strokeWidth={onShortest ? 3.8 : 2}
                        strokeDasharray={blocked ? '4 4' : undefined}
                      />
                      <text x={mx} y={my - 5} textAnchor="middle" fontSize="13" className="is-mono">
                        {blocked ? '封闭' : `${e.weight}m`}
                      </text>
                    </g>
                  );
                })}
                {ROAD_GRAPH_NODES.map((n) => {
                  const isCurr = n.id === current;
                  const isSet = settled.includes(n.id);
                  return (
                    <g key={n.id}>
                      <circle
                        cx={n.x * 3.1}
                        cy={n.y * 2.1}
                        r={16}
                        fill={
                          isCurr
                            ? 'var(--gp-ochre)'
                            : isSet
                              ? 'var(--gp-teal)'
                              : 'var(--gp-card-bg)'
                        }
                        stroke={isCurr || isSet ? 'none' : 'var(--gp-slate)'}
                        strokeWidth={2}
                      />
                      <text
                        x={n.x * 3.1}
                        y={n.y * 2.1 + 5}
                        textAnchor="middle"
                        fontSize="14"
                        fontWeight={700}
                        style={{ fill: isCurr || isSet ? '#ffffff' : 'var(--gp-ink)' }}
                      >
                        {n.id}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="gis-prim-controls">
              {dCur && (
                <div className="gis-prim-table-wrap">
                  <table className="gis-prim-table">
                    <thead>
                      <tr>
                        <th>节点</th>
                        <th>dist[v]</th>
                        <th>前驱</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ROAD_GRAPH_NODES.map((n) => (
                        <tr key={n.id}>
                          <td>
                            <strong>{n.id}</strong>
                          </td>
                          <td>{Number.isFinite(dCur.dist[n.id]) ? `${dCur.dist[n.id]} m` : '∞'}</td>
                          <td>{dCur.prev[n.id] ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="gis-prim-note">
                <strong>{currentMeta.title}</strong>：{currentMeta.detail}
              </p>
            </div>
          </div>
        );
      })()}

      {value.mode === 'linear_heap' && (() => {
        const cur = linear[safeStep];
        return (
          <div className="gis-prim-stage">
            <div className="gis-prim-pills" style={{ marginBottom: 10 }}>
              {cur.elements.map((el, i) => (
                <span
                  key={`${el}_${i}`}
                  className={`gis-prim-tag${i === cur.highlightIdx ? ' is-ochre' : ''}`}
                >
                  [{i}] = {el}
                </span>
              ))}
              {cur.popped !== undefined && (
                <span className="gis-prim-tag is-warn">弹出：{cur.popped}</span>
              )}
            </div>
            <p className="gis-prim-note">
              <strong>{cur.title}</strong>：{cur.detail}
            </p>
          </div>
        );
      })()}
    </div>
  );
}
