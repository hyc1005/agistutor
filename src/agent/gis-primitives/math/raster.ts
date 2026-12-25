import { computeD8, D8_PRESETS, type D8Result } from '../../../d8-math.ts';
import type { FocalKernelKind, MapAlgebraOp, RasterPresetId } from '../types.ts';

export const RASTER_DEM_PRESETS: Record<RasterPresetId, { label: string; grid: number[][] }> = {
  valley: { label: '单谷汇流 DEM', grid: D8_PRESETS[0].grid },
  confluence: { label: '双沟交汇 DEM', grid: D8_PRESETS[1].grid },
  ridge: {
    label: '山脊分水 DEM',
    grid: [
      [104, 108, 114, 122, 114, 108, 104],
      [106, 112, 120, 128, 120, 112, 106],
      [108, 115, 124, 134, 124, 115, 108],
      [110, 118, 127, 138, 127, 118, 110],
      [108, 115, 123, 132, 123, 115, 108],
      [105, 111, 118, 125, 118, 111, 105],
      [102, 107, 113, 119, 113, 107, 102],
    ],
  },
  flat: { label: '平地（无流向）', grid: D8_PRESETS[2].grid },
};

/** Companion 7×7 grid used by map_algebra (e.g., NIR reflectance or suitability factor B). */
export const SECONDARY_RASTER_GRID: number[][] = [
  [0.18, 0.22, 0.35, 0.58, 0.62, 0.48, 0.25],
  [0.16, 0.28, 0.44, 0.66, 0.70, 0.52, 0.30],
  [0.12, 0.24, 0.52, 0.72, 0.76, 0.58, 0.34],
  [0.10, 0.20, 0.48, 0.78, 0.80, 0.62, 0.38],
  [0.14, 0.26, 0.42, 0.64, 0.68, 0.55, 0.32],
  [0.18, 0.30, 0.38, 0.54, 0.60, 0.46, 0.28],
  [0.20, 0.25, 0.34, 0.45, 0.50, 0.40, 0.24],
];

export const PRIMARY_RED_GRID: number[][] = [
  [0.26, 0.24, 0.20, 0.10, 0.08, 0.14, 0.22],
  [0.28, 0.22, 0.16, 0.08, 0.07, 0.12, 0.20],
  [0.30, 0.24, 0.14, 0.07, 0.06, 0.10, 0.18],
  [0.32, 0.25, 0.15, 0.06, 0.06, 0.09, 0.16],
  [0.28, 0.22, 0.18, 0.09, 0.08, 0.12, 0.19],
  [0.25, 0.20, 0.19, 0.12, 0.10, 0.15, 0.22],
  [0.24, 0.22, 0.20, 0.14, 0.12, 0.17, 0.24],
];

export interface HornSlopeAspectCell {
  r: number;
  c: number;
  dzdx: number;
  dzdy: number;
  slopeDeg: number;
  slopePct: number;
  aspectDeg: number; // -1 for flat
  aspectLabel: string;
}

export function aspectAzimuthLabel(aspectDeg: number): string {
  if (aspectDeg < 0) return '平地（无坡向）';
  const dirs = ['北 (N)', '东北 (NE)', '东 (E)', '东南 (SE)', '南 (S)', '西南 (SW)', '西 (W)', '西北 (NW)'];
  const idx = Math.round(((aspectDeg % 360) / 45)) % 8;
  return dirs[idx];
}

function sampleClamped(grid: number[][], r: number, c: number): number {
  const rr = Math.max(0, Math.min(grid.length - 1, r));
  const cc = Math.max(0, Math.min((grid[0]?.length ?? 1) - 1, c));
  return grid[rr][cc];
}

/**
 * Exact 3×3 Horn finite-difference gradient for terrain slope & aspect.
 */
export function computeHornSlopeAspect(
  grid: number[][],
  cellSize: number,
): HornSlopeAspectCell[][] {
  const cs = Math.max(1, Number.isFinite(cellSize) ? cellSize : 30);
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const out: HornSlopeAspectCell[][] = [];

  for (let r = 0; r < rows; r++) {
    const row: HornSlopeAspectCell[] = [];
    for (let c = 0; c < cols; c++) {
      const a = sampleClamped(grid, r - 1, c - 1);
      const b = sampleClamped(grid, r - 1, c);
      const cc = sampleClamped(grid, r - 1, c + 1);
      const d = sampleClamped(grid, r, c - 1);
      const f = sampleClamped(grid, r, c + 1);
      const g = sampleClamped(grid, r + 1, c - 1);
      const h = sampleClamped(grid, r + 1, c);
      const i = sampleClamped(grid, r + 1, c + 1);

      const dzdx = ((cc + 2 * f + i) - (a + 2 * d + g)) / (8 * cs);
      const dzdy = ((g + 2 * h + i) - (a + 2 * b + cc)) / (8 * cs);
      const rise = Math.hypot(dzdx, dzdy);
      const slopeDeg = (Math.atan(rise) * 180) / Math.PI;
      const slopePct = rise * 100;

      let aspectDeg = -1;
      if (rise > 1e-9) {
        // GIS compass azimuth (0° = North, clockwise): downhill vector is (-dzdx, -dzdy) where +y is south.
        // East component = -dzdx, North component = +dzdy.
        const raw = (Math.atan2(-dzdx, dzdy) * 180) / Math.PI;
        aspectDeg = (raw + 360) % 360;
      }

      row.push({
        r,
        c,
        dzdx,
        dzdy,
        slopeDeg,
        slopePct,
        aspectDeg,
        aspectLabel: aspectAzimuthLabel(aspectDeg),
      });
    }
    out.push(row);
  }
  return out;
}

export interface KernelSpec {
  id: FocalKernelKind;
  label: string;
  weights: number[][];
  divisor: number;
  isMedian?: boolean;
}

export const FOCAL_KERNELS: Record<FocalKernelKind, KernelSpec> = {
  mean: {
    id: 'mean',
    label: '3×3 均值平滑',
    weights: [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
    divisor: 9,
  },
  gaussian: {
    id: 'gaussian',
    label: '3×3 高斯平滑',
    weights: [
      [1, 2, 1],
      [2, 4, 2],
      [1, 2, 1],
    ],
    divisor: 16,
  },
  sobel_x: {
    id: 'sobel_x',
    label: 'Sobel 水平边缘',
    weights: [
      [-1, 0, 1],
      [-2, 0, 2],
      [-1, 0, 1],
    ],
    divisor: 1,
  },
  laplacian: {
    id: 'laplacian',
    label: '拉普拉斯锐化',
    weights: [
      [0, -1, 0],
      [-1, 4, -1],
      [0, -1, 0],
    ],
    divisor: 1,
  },
  median: {
    id: 'median',
    label: '3×3 中值滤波',
    weights: [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ],
    divisor: 1,
    isMedian: true,
  },
};

export interface FocalKernelResult {
  spec: KernelSpec;
  output: number[][];
  focusWindow: Array<{ dr: number; dc: number; val: number; weight: number; prod: number }>;
  focusOutput: number;
}

export function computeFocalKernel(
  grid: number[][],
  kernelKind: FocalKernelKind,
  focusRow: number,
  focusCol: number,
): FocalKernelResult {
  const spec = FOCAL_KERNELS[kernelKind];
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  const output: number[][] = [];

  for (let r = 0; r < rows; r++) {
    const row: number[] = [];
    for (let c = 0; c < cols; c++) {
      if (spec.isMedian) {
        const vals: number[] = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            vals.push(sampleClamped(grid, r + dr, c + dc));
          }
        }
        vals.sort((a, b) => a - b);
        row.push(vals[4]);
      } else {
        let sum = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            sum += sampleClamped(grid, r + dr, c + dc) * spec.weights[dr + 1][dc + 1];
          }
        }
        row.push(sum / spec.divisor);
      }
    }
    output.push(row);
  }

  const fr = Math.max(0, Math.min(rows - 1, focusRow));
  const fc = Math.max(0, Math.min(cols - 1, focusCol));
  const focusWindow: FocalKernelResult['focusWindow'] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      const val = sampleClamped(grid, fr + dr, fc + dc);
      const weight = spec.weights[dr + 1][dc + 1];
      focusWindow.push({ dr, dc, val, weight, prod: val * weight });
    }
  }

  return {
    spec,
    output,
    focusWindow,
    focusOutput: output[fr]?.[fc] ?? 0,
  };
}

export interface MapAlgebraResult {
  labelA: string;
  labelB: string;
  formulaLabel: string;
  gridA: number[][];
  gridB: number[][];
  output: number[][];
  minOut: number;
  maxOut: number;
  meanOut: number;
  passCount: number;
}

export function computeMapAlgebra(
  demGrid: number[][],
  op: MapAlgebraOp,
  weightA: number,
  reclassThreshold: number,
): MapAlgebraResult {
  const rows = demGrid.length;
  const cols = demGrid[0]?.length ?? 0;
  const wA = Math.max(0, Math.min(1, weightA));
  const wB = 1 - wA;

  let gridA = demGrid;
  let gridB = SECONDARY_RASTER_GRID;
  let labelA = '栅格 A（高程 m）';
  let labelB = '栅格 B（植被指数）';
  let formulaLabel = '';

  const output: number[][] = [];
  let minOut = Infinity;
  let maxOut = -Infinity;
  let sumOut = 0;
  let passCount = 0;

  if (op === 'ndvi_grid') {
    gridA = SECONDARY_RASTER_GRID;
    gridB = PRIMARY_RED_GRID;
    labelA = 'NIR 近红外反射率';
    labelB = 'Red 红光反射率';
    formulaLabel = 'NDVI = (NIR - Red) / (NIR + Red)';
  } else if (op === 'weighted_sum') {
    labelA = '标准化因子 A';
    labelB = '标准化因子 B';
    formulaLabel = `S = ${wA.toFixed(2)}×A + ${wB.toFixed(2)}×B`;
  } else if (op === 'difference') {
    labelA = '现状高程 DEM₁';
    labelB = '基准高程 DEM₀（110m）';
    gridB = Array.from({ length: rows }, () => Array(cols).fill(110));
    formulaLabel = 'ΔZ = DEM₁ - 110';
  } else {
    labelA = '高程 DEM（m）';
    labelB = `阈值 ${reclassThreshold} m`;
    gridB = Array.from({ length: rows }, () => Array(cols).fill(reclassThreshold));
    formulaLabel = `Out = (DEM ≥ ${reclassThreshold}) ? 1 : 0`;
  }

  let flatMinA = Infinity;
  let flatMaxA = -Infinity;
  for (const row of demGrid) {
    for (const v of row) {
      if (v < flatMinA) flatMinA = v;
      if (v > flatMaxA) flatMaxA = v;
    }
  }
  const spanA = Math.max(1e-6, flatMaxA - flatMinA);

  for (let r = 0; r < rows; r++) {
    const outRow: number[] = [];
    for (let c = 0; c < cols; c++) {
      let v = 0;
      if (op === 'ndvi_grid') {
        const nir = gridA[r][c];
        const red = gridB[r][c];
        v = nir + red > 1e-6 ? (nir - red) / (nir + red) : 0;
        if (v >= 0.3) passCount += 1;
      } else if (op === 'weighted_sum') {
        const normA = (demGrid[r][c] - flatMinA) / spanA;
        const normB = SECONDARY_RASTER_GRID[r][c];
        v = wA * normA + wB * normB;
        if (v >= 0.5) passCount += 1;
      } else if (op === 'difference') {
        v = demGrid[r][c] - 110;
        if (v > 0) passCount += 1;
      } else {
        v = demGrid[r][c] >= reclassThreshold ? 1 : 0;
        if (v === 1) passCount += 1;
      }
      if (v < minOut) minOut = v;
      if (v > maxOut) maxOut = v;
      sumOut += v;
      outRow.push(v);
    }
    output.push(outRow);
  }

  const total = Math.max(1, rows * cols);
  return {
    labelA,
    labelB,
    formulaLabel,
    gridA:
      op === 'weighted_sum'
        ? demGrid.map((row) => row.map((v) => (v - flatMinA) / spanA))
        : gridA,
    gridB,
    output,
    minOut,
    maxOut,
    meanOut: sumOut / total,
    passCount,
  };
}

export function computeD8Preset(preset: RasterPresetId): { label: string; grid: number[][]; d8: D8Result } {
  const p = RASTER_DEM_PRESETS[preset];
  return { label: p.label, grid: p.grid, d8: computeD8(p.grid) };
}
