/**
 * Pure geostatistics & spatial interpolation engine for AGISTutor (Phase 2).
 * Supports Inverse Distance Weighting (IDW) and Ordinary Kriging (OK) with a
 * spherical semivariogram model, producing both estimates and Kriging variance.
 */

export type SamplePoint = {
  id: string;
  label: string;
  /** Normalized x in [0, 100] (metres or grid units) */
  x: number;
  /** Normalized y in [0, 100] */
  y: number;
  /** Observed value (e.g., soil moisture % or elevation m) */
  z: number;
};

export type VariogramParams = {
  /** Nugget (c0 >= 0): micro-scale variance / measurement noise at h -> 0+ */
  nugget: number;
  /** Partial sill (c1 > 0): spatially structured variance; total sill = c0 + c1 */
  partialSill: number;
  /** Range (a > 0): distance beyond which spatial correlation vanishes */
  range: number;
};

export const DEFAULT_GEOSTAT_SAMPLES: readonly SamplePoint[] = [
  { id: 'S1', label: '北林坡', x: 18, y: 20, z: 34 },
  { id: 'S2', label: '中心草坪', x: 52, y: 24, z: 22 },
  { id: 'S3', label: '东侧农田', x: 82, y: 28, z: 16 },
  { id: 'S4', label: '西溪湿地', x: 22, y: 64, z: 42 },
  { id: 'S5', label: '教学区南', x: 54, y: 58, z: 27 },
  { id: 'S6', label: '东南操场', x: 80, y: 74, z: 14 },
  { id: 'S7', label: '南河口', x: 36, y: 84, z: 38 },
];

/**
 * Spherical semivariogram γ(h):
 *   γ(0) = 0
 *   γ(h) = c0 + c1 * (1.5*(h/a) - 0.5*(h/a)^3)   for 0 < h < a
 *   γ(h) = c0 + c1                               for h >= a
 */
export function sphericalSemivariogram(h: number, params: VariogramParams): number {
  const c0 = Math.max(0, params.nugget);
  const c1 = Math.max(1e-6, params.partialSill);
  const a = Math.max(1e-6, params.range);
  if (h <= 0) return 0;
  if (h >= a) return c0 + c1;
  const r = h / a;
  return c0 + c1 * (1.5 * r - 0.5 * r * r * r);
}

/** Covariance C(h) = (c0 + c1) - γ(h) for second-order stationary spherical model. */
export function sphericalCovariance(h: number, params: VariogramParams): number {
  const sill = Math.max(0, params.nugget) + Math.max(1e-6, params.partialSill);
  return sill - sphericalSemivariogram(h, params);
}

/**
 * Inverse Distance Weighting (IDW) estimate at (x, y).
 * Exact interpolator: returns z_i directly if distance to sample i < 1e-6.
 */
export function estimateIDW(
  x: number,
  y: number,
  samples: readonly SamplePoint[],
  power = 2,
): { value: number; weights: number[] } {
  const n = samples.length;
  if (n === 0) return { value: 0, weights: [] };
  const p = Math.max(0.1, power);

  const rawWeights = new Array<number>(n);
  let sumW = 0;
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(x - samples[i].x, y - samples[i].y);
    if (d < 1e-6) {
      const exactWeights = new Array<number>(n).fill(0);
      exactWeights[i] = 1;
      return { value: samples[i].z, weights: exactWeights };
    }
    const w = 1 / Math.pow(d, p);
    rawWeights[i] = w;
    sumW += w;
  }

  let value = 0;
  const weights = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const wn = rawWeights[i] / sumW;
    weights[i] = wn;
    value += wn * samples[i].z;
  }
  return { value, weights };
}

/** Solve A * x = b via Gaussian elimination with partial pivoting. Returns null if singular. */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(M[r][col]);
      if (v > maxAbs) {
        maxAbs = v;
        pivotRow = r;
      }
    }
    if (maxAbs < 1e-12) return null;
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }
    const pivot = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / pivot;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= M[r][c] * x[c];
    }
    x[r] = sum / M[r][r];
  }
  return x;
}

export type KrigingModel = {
  samples: readonly SamplePoint[];
  params: VariogramParams;
  /** Predict value, non-negative Kriging variance, and weights at (x, y). */
  predict: (x: number, y: number) => { value: number; variance: number; weights: number[] };
};

/**
 * Build an Ordinary Kriging predictor using the covariance formulation:
 *   [ C(h_ij)   1 ] [ w ]   [ C(h_i0) ]
 *   [   1^T     0 ] [ μ ] = [    1    ]
 * Estimation variance: σ²_OK(x0) = C(0) - Σ w_i C(h_i0) - μ >= 0.
 */
export function createOrdinaryKriging(
  samples: readonly SamplePoint[],
  params: VariogramParams,
): KrigingModel {
  const n = samples.length;
  const sill = Math.max(0, params.nugget) + Math.max(1e-6, params.partialSill);

  // Precompute (n+1) x (n+1) system matrix
  const K: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const h = i === j ? 0 : Math.hypot(samples[i].x - samples[j].x, samples[i].y - samples[j].y);
      K[i][j] = sphericalCovariance(h, params) + (i === j ? 1e-8 : 0);
    }
    K[i][n] = 1;
    K[n][i] = 1;
  }
  K[n][n] = 0;

  const predict = (x: number, y: number) => {
    if (n === 0) return { value: 0, variance: 0, weights: [] };
    if (n === 1) return { value: samples[0].z, variance: 0, weights: [1] };

    // Exact match at sample point
    for (let i = 0; i < n; i++) {
      if (Math.hypot(x - samples[i].x, y - samples[i].y) < 1e-6) {
        const w = new Array<number>(n).fill(0);
        w[i] = 1;
        return { value: samples[i].z, variance: 0, weights: w };
      }
    }

    const rhs = new Array<number>(n + 1);
    for (let i = 0; i < n; i++) {
      const h = Math.hypot(x - samples[i].x, y - samples[i].y);
      rhs[i] = sphericalCovariance(h, params);
    }
    rhs[n] = 1;

    const sol = solveLinearSystem(K, rhs);
    if (!sol) {
      const fallback = estimateIDW(x, y, samples, 2);
      return { value: fallback.value, variance: sill, weights: fallback.weights };
    }

    const weights = sol.slice(0, n);
    const mu = sol[n];
    let value = 0;
    let covSum = 0;
    for (let i = 0; i < n; i++) {
      value += weights[i] * samples[i].z;
      covSum += weights[i] * rhs[i];
    }
    const variance = Math.max(0, sill - covSum - mu);
    return { value, variance, weights };
  };

  return { samples, params, predict };
}

/** Empirical semivariogram pairs (distance, 0.5*(z_i - z_j)^2) for plotting the cloud / binned curve. */
export function empiricalVariogramPairs(samples: readonly SamplePoint[]): { h: number; gamma: number }[] {
  const pairs: { h: number; gamma: number }[] = [];
  for (let i = 0; i < samples.length; i++) {
    for (let j = i + 1; j < samples.length; j++) {
      const h = Math.hypot(samples[i].x - samples[j].x, samples[i].y - samples[j].y);
      const dz = samples[i].z - samples[j].z;
      pairs.push({ h, gamma: 0.5 * dz * dz });
    }
  }
  return pairs;
}
