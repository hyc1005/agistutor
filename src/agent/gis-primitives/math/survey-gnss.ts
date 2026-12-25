import type { LevelingStationInput } from '../types.ts';

/* ── 1. Leveling Traverse & Closure Error Adjustment ─────────────────────── */
export const DEFAULT_LEVELING_STATIONS: readonly LevelingStationInput[] = [
  { from: 'BM_A', to: 'TP_1', backsight: 1.542, foresight: 0.818, distKm: 0.4 },
  { from: 'TP_1', to: 'TP_2', backsight: 1.326, foresight: 1.912, distKm: 0.5 },
  { from: 'TP_2', to: 'BM_B', backsight: 1.685, foresight: 1.199, distKm: 0.6 },
];

export interface LevelingStationRow extends LevelingStationInput {
  deltaH: number;
  correctionMm: number;
  adjustedDeltaH: number;
  adjustedEndElev: number;
}

export interface LevelingResult {
  startElev: number;
  targetEndElev: number;
  closedLoop: boolean;
  totalDistKm: number;
  sumDeltaH: number;
  theoreticalDeltaH: number;
  closureMm: number;
  allowableMm: number;
  withinTolerance: boolean;
  rows: LevelingStationRow[];
}

export function computeLevelingTraverse(
  startElev: number,
  targetEndElev: number,
  closedLoop: boolean,
  stations: readonly LevelingStationInput[],
): LevelingResult {
  const safeStations = stations.length >= 2 ? stations : DEFAULT_LEVELING_STATIONS;
  const totalDistKm = safeStations.reduce((acc, s) => acc + Math.max(0.05, s.distKm), 0);
  const rawDeltas = safeStations.map((s) => s.backsight - s.foresight);
  const sumDeltaH = rawDeltas.reduce((a, b) => a + b, 0);
  const endRef = closedLoop ? startElev : targetEndElev;
  const theoreticalDeltaH = endRef - startElev;
  const closureM = sumDeltaH - theoreticalDeltaH;
  const closureMm = Math.round(closureM * 10000) / 10; // 0.1 mm precision
  const allowableMm = 40 * Math.sqrt(Math.max(0.1, totalDistKm));

  // Distribute exact -closureMm proportionally by distance; last station absorbs rounding remainder so sum(v) === -closureMm.
  const correctionsMm: number[] = [];
  let runningCorr = 0;
  for (let i = 0; i < safeStations.length; i++) {
    if (i === safeStations.length - 1) {
      correctionsMm.push(Math.round((-closureMm - runningCorr) * 10) / 10);
    } else {
      const share = Math.max(0.05, safeStations[i].distKm) / totalDistKm;
      const c = Math.round(-closureMm * share * 10) / 10;
      correctionsMm.push(c);
      runningCorr += c;
    }
  }

  let curElev = startElev;
  const rows: LevelingStationRow[] = safeStations.map((s, idx) => {
    const deltaH = rawDeltas[idx];
    const correctionMm = correctionsMm[idx];
    const adjustedDeltaH = deltaH + correctionMm / 1000;
    curElev += adjustedDeltaH;
    return {
      ...s,
      deltaH,
      correctionMm,
      adjustedDeltaH,
      adjustedEndElev: curElev,
    };
  });

  return {
    startElev,
    targetEndElev: endRef,
    closedLoop,
    totalDistKm,
    sumDeltaH,
    theoreticalDeltaH,
    closureMm,
    allowableMm,
    withinTolerance: Math.abs(closureMm) <= allowableMm + 1e-6,
    rows,
  };
}

/* ── 2. GNSS 2D Trilateration + Clock Bias + GDOP/HDOP ───────────────────── */
export interface GnssDopResult {
  satAngles: number[];
  hdop: number;
  tdop: number;
  gdop: number;
  positionSigmaM: number;
  /** Error ellipse semi-major / semi-minor axes (m) and rotation angle (deg) */
  semiMajorM: number;
  semiMinorM: number;
  ellipseAngleDeg: number;
  geometryGrade: '优良' | '中等' | '较差（共线/聚簇）';
  illConditioned: boolean;
}

function invert3x3(m: number[][]): number[][] | null {
  const [[a, b, c], [d, e, f], [g, h, i]] = m;
  const A = e * i - f * h;
  const B = -(d * i - f * g);
  const C = d * h - e * g;
  const D = -(b * i - c * h);
  const E = a * i - c * g;
  const F = -(a * h - b * g);
  const G = b * f - c * e;
  const H = -(a * f - c * d);
  const I = a * e - b * d;
  const det = a * A + b * B + c * C;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-6) return null;
  const invDet = 1 / det;
  return [
    [A * invDet, D * invDet, G * invDet],
    [B * invDet, E * invDet, H * invDet],
    [C * invDet, F * invDet, I * invDet],
  ];
}

/**
 * Linearized 2D + receiver clock design matrix H:
 *   row_i = [cos(theta_i), sin(theta_i), 1]
 *   Q = (H^T H)^-1 -> HDOP = sqrt(Q00 + Q11), TDOP = sqrt(Q22), GDOP = sqrt(Q00 + Q11 + Q22).
 */
export function computeGnssDop(
  satAngles: readonly number[],
  rangeSigmaM: number,
): GnssDopResult {
  const angles = satAngles.length >= 3 ? [...satAngles] : [25, 115, 215, 305];
  const sigma = Math.max(0.5, Math.min(10, rangeSigmaM));

  // Build N = H^T H (3×3 symmetric)
  const N = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const deg of angles) {
    const rad = (deg * Math.PI) / 180;
    const u = [Math.cos(rad), Math.sin(rad), 1];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        N[r][c] += u[r] * u[c];
      }
    }
  }

  const Q = invert3x3(N);
  if (!Q || Q[0][0] < 0 || Q[1][1] < 0 || Q[2][2] < 0) {
    return {
      satAngles: angles,
      hdop: 15,
      tdop: 15,
      gdop: 21.2,
      positionSigmaM: 15 * sigma,
      semiMajorM: 15 * sigma,
      semiMinorM: 2 * sigma,
      ellipseAngleDeg: 0,
      geometryGrade: '较差（共线/聚簇）',
      illConditioned: true,
    };
  }

  const qxx = Math.min(225, Q[0][0]);
  const qyy = Math.min(225, Q[1][1]);
  const qxy = Math.max(-225, Math.min(225, Q[0][1]));
  const qtt = Math.min(225, Q[2][2]);

  const hdop = Math.sqrt(qxx + qyy);
  const tdop = Math.sqrt(qtt);
  const gdop = Math.sqrt(qxx + qyy + qtt);

  // Eigenvalues of 2×2 position covariance submatrix [[qxx, qxy], [qxy, qyy]]
  const trace = qxx + qyy;
  const diff = qxx - qyy;
  const rad = Math.hypot(diff, 2 * qxy);
  const lam1 = Math.max(1e-4, (trace + rad) / 2);
  const lam2 = Math.max(1e-4, (trace - rad) / 2);
  const ellipseAngleDeg = (0.5 * Math.atan2(2 * qxy, diff) * 180) / Math.PI;

  const geometryGrade =
    gdop <= 2.8 ? '优良' : gdop <= 5.5 ? '中等' : '较差（共线/聚簇）';

  return {
    satAngles: angles,
    hdop,
    tdop,
    gdop,
    positionSigmaM: hdop * sigma,
    semiMajorM: Math.sqrt(lam1) * sigma,
    semiMinorM: Math.sqrt(lam2) * sigma,
    ellipseAngleDeg,
    geometryGrade,
    illConditioned: gdop > 12,
  };
}

/* ── 3. Precision vs Accuracy Target ─────────────────────────────────────── */
// Fixed zero-mean unit-variance 12-point deterministic constellation so shots never jitter unpredictably.
const UNIT_SHOTS: readonly [number, number][] = [
  [0.95, 0.31],
  [-0.82, 0.58],
  [0.24, -1.12],
  [-0.45, -0.88],
  [1.26, -0.44],
  [-1.18, -0.18],
  [0.12, 1.24],
  [-0.18, 0.42],
  [0.64, 0.86],
  [-0.78, -0.72],
  [0.48, -0.26],
  [-0.28, 0.19],
];

export interface PrecisionAccuracyResult {
  shots: Array<{ x: number; y: number; err: number }>;
  meanX: number;
  meanY: number;
  meanBias: number;
  stdDev: number;
  rmse: number;
  verdict: string;
}

export function computePrecisionAccuracy(
  biasX: number,
  biasY: number,
  spreadSigma: number,
): PrecisionAccuracyResult {
  const bx = Math.max(-30, Math.min(30, biasX));
  const by = Math.max(-30, Math.min(30, biasY));
  const sig = Math.max(2, Math.min(22, spreadSigma));

  const shots = UNIT_SHOTS.map(([ux, uy]) => {
    const x = bx + ux * sig;
    const y = by + uy * sig;
    return { x, y, err: Math.hypot(x, y) };
  });

  const n = shots.length;
  const meanX = shots.reduce((a, s) => a + s.x, 0) / n;
  const meanY = shots.reduce((a, s) => a + s.y, 0) / n;
  const meanBias = Math.hypot(meanX, meanY);
  const variance =
    shots.reduce((a, s) => a + (s.x - meanX) ** 2 + (s.y - meanY) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);
  const rmse = Math.sqrt(shots.reduce((a, s) => a + s.err * s.err, 0) / n);

  const highAcc = meanBias <= 8;
  const highPrec = stdDev <= 10;
  const verdict =
    highAcc && highPrec
      ? '高准确度 · 高精密度（系统误差与随机误差均小）'
      : highPrec && !highAcc
        ? '低准确度 · 高精密度（存在明显系统误差偏移，需检校）'
        : highAcc && !highPrec
          ? '高准确度 · 低精密度（随机离散大，需增加观测次数求均值）'
          : '低准确度 · 低精密度（同时存在系统偏移与较大随机误差）';

  return { shots, meanX, meanY, meanBias, stdDev, rmse, verdict };
}
