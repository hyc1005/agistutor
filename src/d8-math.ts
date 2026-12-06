/**
 * Pure D8 hydrological flow direction & flow accumulation engine for a DEM grid (7×7 presets).
 * Standard GIS D8 encoding:
 *   32  64  128
 *   16   0    1
 *    8   4    2
 */

export const RIVER_THRESHOLD = 7;

export type D8Direction = 0 | 1 | 2 | 4 | 8 | 16 | 32 | 64 | 128;

export const D8_OFFSETS: readonly { dr: number; dc: number; code: Exclude<D8Direction, 0>; dist: number }[] = [
  { dr: 0, dc: 1, code: 1, dist: 1 },
  { dr: 1, dc: 1, code: 2, dist: Math.SQRT2 },
  { dr: 1, dc: 0, code: 4, dist: 1 },
  { dr: 1, dc: -1, code: 8, dist: Math.SQRT2 },
  { dr: 0, dc: -1, code: 16, dist: 1 },
  { dr: -1, dc: -1, code: 32, dist: Math.SQRT2 },
  { dr: -1, dc: 0, code: 64, dist: 1 },
  { dr: -1, dc: 1, code: 128, dist: Math.SQRT2 },
];

export type D8Preset = {
  id: 'valley' | 'confluence' | 'flat';
  label: string;
  grid: number[][];
};

export const D8_PRESETS: readonly D8Preset[] = [
  {
    id: 'valley',
    label: '单谷汇流',
    grid: [
      [119, 116, 113, 110, 113, 116, 119],
      [117, 114, 111, 108, 111, 114, 117],
      [115, 112, 109, 106, 109, 112, 115],
      [113, 110, 107, 104, 107, 110, 113],
      [111, 108, 105, 102, 105, 108, 111],
      [109, 106, 103, 100, 103, 106, 109],
      [107, 104, 101,  98, 101, 104, 107],
    ],
  },
  {
    id: 'confluence',
    label: '双沟交汇',
    grid: [
      [121, 115, 120, 125, 120, 115, 121],
      [118, 112, 117, 122, 117, 112, 118],
      [115, 109, 114, 118, 114, 109, 115],
      [113, 106, 109, 111, 109, 106, 113],
      [111, 107, 103, 100, 103, 107, 111],
      [110, 106, 103,  99, 103, 106, 110],
      [109, 105, 102,  97, 102, 105, 109],
    ],
  },
  {
    id: 'flat',
    label: '平地（无流向）',
    grid: Array.from({ length: 7 }, () => Array(7).fill(100)),
  },
];

export type D8Cell = {
  r: number;
  c: number;
  elev: number;
  code: D8Direction;
  target: [number, number] | null;
  slope: number;
  acc: number;
  isSink: boolean;
  isEdgeOutlet: boolean;
};

export type D8Result = {
  rows: number;
  cols: number;
  cells: D8Cell[][];
  maxAcc: number;
  sinks: [number, number][];
  /** Cells in high-to-low flow order (useful for staged raindrop animation). */
  order: [number, number][];
};

export function computeD8(grid: number[][]): D8Result {
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;

  // 1. Flow direction: steepest downhill neighbor (slope = drop / distance).
  const dir: D8Direction[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  const target: ([number, number] | null)[][] = Array.from({ length: rows }, () => Array(cols).fill(null));
  const slopes: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const h = grid[r][c];
      let bestSlope = 0;
      let bestCode: D8Direction = 0;
      let bestTarget: [number, number] | null = null;
      for (const off of D8_OFFSETS) {
        const nr = r + off.dr;
        const nc = c + off.dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const drop = h - grid[nr][nc];
        if (drop <= 0) continue;
        const slope = drop / off.dist;
        if (slope > bestSlope + 1e-9) {
          bestSlope = slope;
          bestCode = off.code;
          bestTarget = [nr, nc];
        }
      }
      dir[r][c] = bestCode;
      target[r][c] = bestTarget;
      slopes[r][c] = bestSlope;
    }
  }

  // 2. Flow accumulation via Kahn topological sort (strictly downhill => DAG).
  const indeg: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = target[r][c];
      if (t) indeg[t[0]][t[1]] += 1;
    }
  }

  const acc: number[][] = Array.from({ length: rows }, () => Array(cols).fill(1));
  const queue: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (indeg[r][c] === 0) queue.push([r, c]);
    }
  }

  const order: [number, number][] = [];
  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    order.push([r, c]);
    const t = target[r][c];
    if (t) {
      acc[t[0]][t[1]] += acc[r][c];
      indeg[t[0]][t[1]] -= 1;
      if (indeg[t[0]][t[1]] === 0) queue.push(t);
    }
  }

  let maxAcc = rows > 0 && cols > 0 ? 1 : 0;
  const sinks: [number, number][] = [];
  const cells: D8Cell[][] = [];
  for (let r = 0; r < rows; r++) {
    const row: D8Cell[] = [];
    for (let c = 0; c < cols; c++) {
      const isEdge = r === 0 || r === rows - 1 || c === 0 || c === cols - 1;
      const hasFlow = target[r][c] !== null;
      const isEdgeOutlet = !hasFlow && isEdge && acc[r][c] > 1;
      // An interior cell with no downhill neighbor (or flat cell) is a sink when it receives water or sits lower than neighbors.
      const isSink = !hasFlow && !isEdge;
      if (isSink) sinks.push([r, c]);
      if (acc[r][c] > maxAcc) maxAcc = acc[r][c];
      row.push({
        r, c,
        elev: grid[r][c],
        code: dir[r][c],
        target: target[r][c],
        slope: slopes[r][c],
        acc: acc[r][c],
        isSink,
        isEdgeOutlet,
      });
    }
    cells.push(row);
  }

  return { rows, cols, cells, maxAcc, sinks, order };
}
