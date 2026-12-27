import type {
  De9imRelationKind,
  OverlayOpKind,
  SpatialSqlPredicate,
} from '../types.ts';

export type Pt2 = [number, number];
export interface Rect2 {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/* ── 1. Vector Overlay Exact Analytic Geometry ─────────────────────────────── */
// Teaching Layer A (rectangular parcel) and Layer B (overlapping study zone), in local 100×100 m coordinates.
export const OVERLAY_RECT_A: Rect2 = { x0: 14, y0: 20, x1: 62, y1: 76 }; // 48 × 56 = 2688 m²
export const OVERLAY_RECT_B: Rect2 = { x0: 38, y0: 34, x1: 86, y1: 84 }; // 48 × 50 = 2400 m²
export const OVERLAY_LINE_SEG: [Pt2, Pt2] = [
  [10, 56],
  [90, 40],
];

function rectArea(r: Rect2): number {
  return Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
}

function rectIntersection(a: Rect2, b: Rect2): Rect2 | null {
  const x0 = Math.max(a.x0, b.x0);
  const y0 = Math.max(a.y0, b.y0);
  const x1 = Math.min(a.x1, b.x1);
  const y1 = Math.min(a.y1, b.y1);
  if (x1 <= x0 || y1 <= y0) return null;
  return { x0, y0, x1, y1 };
}

/** Exact Liang-Barsky line-segment clipping against an axis-aligned rectangle. */
export function clipSegmentToRect(p0: Pt2, p1: Pt2, r: Rect2): [Pt2, Pt2] | null {
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  let t0 = 0;
  let t1 = 1;
  const checks: Array<[number, number]> = [
    [-dx, p0[0] - r.x0],
    [dx, r.x1 - p0[0]],
    [-dy, p0[1] - r.y0],
    [dy, r.y1 - p0[1]],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return null;
    } else {
      const t = q / p;
      if (p < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  if (t1 < t0) return null;
  return [
    [p0[0] + t0 * dx, p0[1] + t0 * dy],
    [p0[0] + t1 * dx, p0[1] + t1 * dy],
  ];
}

export interface OverlayComputeResult {
  op: OverlayOpKind;
  opLabel: string;
  areaA: number;
  areaB: number;
  resultArea: number;
  clippedLine?: [Pt2, Pt2] | null;
  clippedLength?: number;
  totalLineLength?: number;
  intersectionRect: Rect2 | null;
  bufferRadius: number;
  attributeNote: string;
}

export function computeVectorOverlay(op: OverlayOpKind, bufferRadius: number): OverlayComputeResult {
  const areaA = rectArea(OVERLAY_RECT_A);
  const areaB = rectArea(OVERLAY_RECT_B);
  const inter = rectIntersection(OVERLAY_RECT_A, OVERLAY_RECT_B);
  const interArea = inter ? rectArea(inter) : 0;
  const r = Math.max(5, Math.min(35, bufferRadius));

  if (op === 'intersection') {
    return {
      op,
      opLabel: '相交 (Intersection · A ∩ B)',
      areaA,
      areaB,
      resultArea: interArea,
      intersectionRect: inter,
      bufferRadius: r,
      attributeNote: '仅保留共同重叠区，同时合并图层 A 与图层 B 的属性字段。',
    };
  }
  if (op === 'union') {
    return {
      op,
      opLabel: '合并 (Union · A ∪ B)',
      areaA,
      areaB,
      resultArea: areaA + areaB - interArea,
      intersectionRect: inter,
      bufferRadius: r,
      attributeNote: '保留全部几何并切分为 A 独有、B 独有与 A∩B 三块，保留双表属性。',
    };
  }
  if (op === 'difference') {
    return {
      op,
      opLabel: '擦除 / 差集 (Difference · A \\ B)',
      areaA,
      areaB,
      resultArea: areaA - interArea,
      intersectionRect: inter,
      bufferRadius: r,
      attributeNote: '从图层 A 中剔除落入 B 的部分，仅保留图层 A 的属性表。',
    };
  }
  if (op === 'sym_difference') {
    return {
      op,
      opLabel: '对称差 (SymDifference · A △ B)',
      areaA,
      areaB,
      resultArea: areaA + areaB - 2 * interArea,
      intersectionRect: inter,
      bufferRadius: r,
      attributeNote: '剔除重叠部分，保留仅属于 A 或仅属于 B 的互斥区域。',
    };
  }
  if (op === 'clip') {
    const clipped = clipSegmentToRect(OVERLAY_LINE_SEG[0], OVERLAY_LINE_SEG[1], OVERLAY_RECT_B);
    const totalLen = Math.hypot(
      OVERLAY_LINE_SEG[1][0] - OVERLAY_LINE_SEG[0][0],
      OVERLAY_LINE_SEG[1][1] - OVERLAY_LINE_SEG[0][1],
    );
    const clippedLen = clipped
      ? Math.hypot(clipped[1][0] - clipped[0][0], clipped[1][1] - clipped[0][1])
      : 0;
    return {
      op,
      opLabel: '裁剪 (Clip · 线要素被 B 边界截取)',
      areaA,
      areaB,
      resultArea: interArea,
      clippedLine: clipped,
      clippedLength: clippedLen,
      totalLineLength: totalLen,
      intersectionRect: inter,
      bufferRadius: r,
      attributeNote: '按裁剪框 B 截取输入线要素几何，属性结构与原输入线保持一致（不带入 B 属性）。',
    };
  }
  // buffer around center point (50, 52)
  const bufArea = Math.PI * r * r;
  return {
    op: 'buffer',
    opLabel: `缓冲区 (Buffer · 半径 ${r} m)`,
    areaA,
    areaB,
    resultArea: bufArea,
    intersectionRect: inter,
    bufferRadius: r,
    attributeNote: `按直线距离半径 ${r} m 生成圆形邻近面（面积 πr² = ${bufArea.toFixed(1)} m²），不考虑道路障碍。`,
  };
}

/* ── 2. DE-9IM Topological Relations ─────────────────────────────────────── */
export type De9imCellVal = 'F' | '0' | '1' | '2';

export interface De9imSpec {
  id: De9imRelationKind;
  label: string;
  geometryPair: 'poly-poly' | 'line-poly';
  /** 3×3 matrix rows = [I(A), B(A), E(A)], cols = [I(B), B(B), E(B)] */
  matrix: [
    [De9imCellVal, De9imCellVal, De9imCellVal],
    [De9imCellVal, De9imCellVal, De9imCellVal],
    [De9imCellVal, De9imCellVal, De9imCellVal],
  ];
  predicates: Record<
    'ST_Intersects' | 'ST_Disjoint' | 'ST_Touches' | 'ST_Within' | 'ST_Contains' | 'ST_Overlaps' | 'ST_Crosses' | 'ST_Equals',
    boolean
  >;
  note: string;
}

export const DE9IM_SPECS: Record<De9imRelationKind, De9imSpec> = {
  disjoint: {
    id: 'disjoint',
    label: '相离 (Disjoint)',
    geometryPair: 'poly-poly',
    matrix: [
      ['F', 'F', '2'],
      ['F', 'F', '1'],
      ['2', '1', '2'],
    ],
    predicates: {
      ST_Intersects: false,
      ST_Disjoint: true,
      ST_Touches: false,
      ST_Within: false,
      ST_Contains: false,
      ST_Overlaps: false,
      ST_Crosses: false,
      ST_Equals: false,
    },
    note: 'A 与 B 的内部和边界均无任何交集（左上 2×2 全为 F）。',
  },
  touches: {
    id: 'touches',
    label: '相接 (Touches)',
    geometryPair: 'poly-poly',
    matrix: [
      ['F', 'F', '2'],
      ['F', '1', '1'],
      ['2', '1', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: true,
      ST_Within: false,
      ST_Contains: false,
      ST_Overlaps: false,
      ST_Crosses: false,
      ST_Equals: false,
    },
    note: '内部不相交（I∩I = F），仅边界沿 1 维公共边接触（B∩B = 1）。',
  },
  overlaps: {
    id: 'overlaps',
    label: '部分重叠 (Overlaps)',
    geometryPair: 'poly-poly',
    matrix: [
      ['2', '1', '2'],
      ['1', '0', '1'],
      ['2', '1', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: false,
      ST_Within: false,
      ST_Contains: false,
      ST_Overlaps: true,
      ST_Crosses: false,
      ST_Equals: false,
    },
    note: '同维面要素有二维重叠（I∩I = 2），且各自都有落对方外部的内部区域（I∩E = 2, E∩I = 2）。',
  },
  within: {
    id: 'within',
    label: '被包含 (A Within B)',
    geometryPair: 'poly-poly',
    matrix: [
      ['2', 'F', 'F'],
      ['1', 'F', 'F'],
      ['2', '1', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: false,
      ST_Within: true,
      ST_Contains: false,
      ST_Overlaps: false,
      ST_Crosses: false,
      ST_Equals: false,
    },
    note: 'A 的内部与边界完全位于 B 内部，无任何部分落入 B 外部（I∩E = F 且 B∩E = F）。',
  },
  contains: {
    id: 'contains',
    label: '包含 (A Contains B)',
    geometryPair: 'poly-poly',
    matrix: [
      ['2', '1', '2'],
      ['F', 'F', '1'],
      ['F', 'F', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: false,
      ST_Within: false,
      ST_Contains: true,
      ST_Overlaps: false,
      ST_Crosses: false,
      ST_Equals: false,
    },
    note: 'B 完全落入 A 内部（与 Within 互为转置：E(A)∩I(B) = F 且 E(A)∩B(B) = F）。',
  },
  covers: {
    id: 'covers',
    label: '覆盖 (A Covers B，共享部分边界)',
    geometryPair: 'poly-poly',
    matrix: [
      ['2', '1', '2'],
      ['F', '1', '1'],
      ['F', 'F', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: false,
      ST_Within: false,
      ST_Contains: true,
      ST_Overlaps: false,
      ST_Crosses: false,
      ST_Equals: false,
    },
    note: 'B 无点在 A 外部，但允许 B 的边界与 A 的边界贴合（B∩B = 1）。',
  },
  equals: {
    id: 'equals',
    label: '空间相等 (Equals)',
    geometryPair: 'poly-poly',
    matrix: [
      ['2', 'F', 'F'],
      ['F', '1', 'F'],
      ['F', 'F', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: false,
      ST_Within: true,
      ST_Contains: true,
      ST_Overlaps: false,
      ST_Crosses: false,
      ST_Equals: true,
    },
    note: 'A 与 B 的点集完全一致，呈现标准对角矩阵（I∩I=2, B∩B=1, E∩E=2）。',
  },
  crosses: {
    id: 'crosses',
    label: '穿越 (Line Crosses Polygon)',
    geometryPair: 'line-poly',
    matrix: [
      ['1', '0', '1'],
      ['F', 'F', '0'],
      ['2', '1', '2'],
    ],
    predicates: {
      ST_Intersects: true,
      ST_Disjoint: false,
      ST_Touches: false,
      ST_Within: false,
      ST_Contains: false,
      ST_Overlaps: false,
      ST_Crosses: true,
      ST_Equals: false,
    },
    note: '线要素 A 穿过面要素 B：既有线段落入 B 内部（I∩I = 1），又有线段伸出 B 外部（I∩E = 1）。',
  },
};

/* ── 3. PostGIS Two-Stage Spatial SQL Filter (GiST BBox + Exact Refine) ──── */
export interface SpatialSqlFeature {
  id: string;
  name: string;
  category: string;
  /** Concave/diagonal polygon vertices in [0..100] space so MBR differs visibly from exact shape! */
  polygon: Pt2[];
  bbox: Rect2;
}

function makeBbox(pts: Pt2[]): Rect2 {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of pts) {
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1 };
}

const RAW_SQL_FEATURES: readonly Omit<SpatialSqlFeature, 'bbox'>[] = [
  {
    id: 'F1',
    name: 'L型教学楼',
    category: '建筑',
    // L-shape whose empty corner falls inside default query box -> classic BBox False Positive!
    polygon: [
      [14, 14],
      [62, 14],
      [62, 26],
      [26, 26],
      [26, 62],
      [14, 62],
    ],
  },
  {
    id: 'F2',
    name: '斜向绿带',
    category: '绿地',
    // Narrow diagonal strip from bottom-left to top-right
    polygon: [
      [34, 82],
      [42, 86],
      [86, 40],
      [78, 36],
    ],
  },
  {
    id: 'F3',
    name: '中心广场',
    category: '广场',
    polygon: [
      [44, 42],
      [60, 42],
      [60, 56],
      [44, 56],
    ],
  },
  {
    id: 'F4',
    name: '南侧湖泊',
    category: '水体',
    polygon: [
      [14, 72],
      [34, 72],
      [30, 90],
      [12, 88],
    ],
  },
  {
    id: 'F5',
    name: '东侧实验楼',
    category: '建筑',
    polygon: [
      [72, 14],
      [90, 14],
      [90, 30],
      [72, 30],
    ],
  },
  {
    id: 'F6',
    name: '东南角公园',
    category: '绿地',
    polygon: [
      [68, 72],
      [90, 72],
      [90, 90],
      [68, 90],
    ],
  },
];

export const SQL_TEACHING_FEATURES: readonly SpatialSqlFeature[] = RAW_SQL_FEATURES.map((f) => ({
  ...f,
  bbox: makeBbox(f.polygon),
}));

function rectsIntersect(a: Rect2, b: Rect2, pad = 0): boolean {
  return (
    a.x0 - pad <= b.x1 &&
    a.x1 + pad >= b.x0 &&
    a.y0 - pad <= b.y1 &&
    a.y1 + pad >= b.y0
  );
}

function pointInPolygon(pt: Pt2, poly: Pt2[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersects =
      yi > pt[1] !== yj > pt[1] &&
      pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointInRect(pt: Pt2, r: Rect2): boolean {
  return pt[0] >= r.x0 && pt[0] <= r.x1 && pt[1] >= r.y0 && pt[1] <= r.y1;
}

function distPointToSeg(p: Pt2, a: Pt2, b: Pt2): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function distSegToRect(a: Pt2, b: Pt2, r: Rect2): number {
  if (clipSegmentToRect(a, b, r)) return 0;
  const corners: Pt2[] = [
    [r.x0, r.y0],
    [r.x1, r.y0],
    [r.x1, r.y1],
    [r.x0, r.y1],
  ];
  let best = Infinity;
  for (const c of corners) best = Math.min(best, distPointToSeg(c, a, b));
  const edges: [Pt2, Pt2][] = [
    [corners[0], corners[1]],
    [corners[1], corners[2]],
    [corners[2], corners[3]],
    [corners[3], corners[0]],
  ];
  for (const [e0, e1] of edges) {
    best = Math.min(best, distPointToSeg(a, e0, e1), distPointToSeg(b, e0, e1));
  }
  return best;
}

function polygonIntersectsRect(poly: Pt2[], r: Rect2): boolean {
  for (const v of poly) {
    if (pointInRect(v, r)) return true;
  }
  const corners: Pt2[] = [
    [r.x0, r.y0],
    [r.x1, r.y0],
    [r.x1, r.y1],
    [r.x0, r.y1],
  ];
  for (const c of corners) {
    if (pointInPolygon(c, poly)) return true;
  }
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    if (clipSegmentToRect(a, b, r)) return true;
  }
  return false;
}

function polygonWithinRect(poly: Pt2[], r: Rect2): boolean {
  return poly.every((v) => pointInRect(v, r));
}

function polygonDistanceToRect(poly: Pt2[], r: Rect2): number {
  if (polygonIntersectsRect(poly, r)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    best = Math.min(best, distSegToRect(a, b, r));
  }
  return best;
}

export interface SpatialSqlRowResult {
  feature: SpatialSqlFeature;
  bboxHit: boolean;
  exactHit: boolean;
  falsePositive: boolean;
  distance: number;
}

export interface SpatialSqlEvaluation {
  queryRect: Rect2;
  predicate: SpatialSqlPredicate;
  rows: SpatialSqlRowResult[];
  bboxCandidates: number;
  exactMatches: number;
  falsePositives: number;
  sqlSnippet: string;
}

export function computeSpatialSqlFilter(
  queryX: number,
  queryY: number,
  querySize: number,
  predicate: SpatialSqlPredicate,
  dwithinDist: number,
): SpatialSqlEvaluation {
  const half = querySize / 2;
  const queryRect: Rect2 = {
    x0: Math.max(2, queryX - half),
    y0: Math.max(2, queryY - half),
    x1: Math.min(98, queryX + half),
    y1: Math.min(98, queryY + half),
  };

  const pad = predicate === 'ST_DWithin' ? dwithinDist : 0;
  const rows: SpatialSqlRowResult[] = SQL_TEACHING_FEATURES.map((feature) => {
    const bboxHit = rectsIntersect(feature.bbox, queryRect, pad);
    const distance = polygonDistanceToRect(feature.polygon, queryRect);
    let exactHit = false;
    if (predicate === 'ST_Intersects') {
      exactHit = polygonIntersectsRect(feature.polygon, queryRect);
    } else if (predicate === 'ST_Within') {
      exactHit = polygonWithinRect(feature.polygon, queryRect);
    } else {
      exactHit = distance <= dwithinDist + 1e-6;
    }
    return {
      feature,
      bboxHit,
      exactHit,
      falsePositive: bboxHit && !exactHit,
      distance,
    };
  });

  const bboxCandidates = rows.filter((r) => r.bboxHit).length;
  const exactMatches = rows.filter((r) => r.exactHit).length;
  const falsePositives = rows.filter((r) => r.falsePositive).length;

  const predExpr =
    predicate === 'ST_DWithin'
      ? `ST_DWithin(geom, q.geom, ${dwithinDist})`
      : `${predicate}(geom, q.geom)`;

  const sqlSnippet = `SELECT id, name FROM campus_parcels\nWHERE ${predExpr}; -- GiST 粗筛 ${bboxCandidates} → 精确过滤 ${exactMatches}`;

  return {
    queryRect,
    predicate,
    rows,
    bboxCandidates,
    exactMatches,
    falsePositives,
    sqlSnippet,
  };
}
