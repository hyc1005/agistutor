export type Point2D = [number, number];

export type ClipResult = {
  segments: Point2D[][];
  cuts: Point2D[];
  clippedLength: number;
  totalLength: number;
};

/**
 * Exact analytic clipping of a polyline (in local metres, centered at AED = [0, 0])
 * against a circle of radius `r` metres. Runs at 60fps when dragging the radius slider.
 */
export function clipPolylineToCircle(points: Point2D[], radius: number): ClipResult {
  const segments: Point2D[][] = [];
  const cuts: Point2D[] = [];
  let totalLength = 0;
  let clippedLength = 0;
  let current: Point2D[] = [];

  const flush = () => {
    if (current.length >= 2) segments.push(current);
    current = [];
  };

  const hasPositiveRadius = Number.isFinite(radius) && radius > 0;

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const segLen = Math.hypot(dx, dy);
    totalLength += segLen;
    if (!hasPositiveRadius || segLen < 1e-9) {
      flush();
      continue;
    }

    const a = dx * dx + dy * dy;
    const b = 2 * (x0 * dx + y0 * dy);
    const c = x0 * x0 + y0 * y0 - radius * radius;
    const disc = b * b - 4 * a * c;
    if (disc <= 0) {
      flush();
      continue;
    }

    const sqrtDisc = Math.sqrt(disc);
    const t1 = (-b - sqrtDisc) / (2 * a);
    const t2 = (-b + sqrtDisc) / (2 * a);
    const s0 = Math.max(0, t1);
    const s1 = Math.min(1, t2);
    if (s1 <= s0 + 1e-9) {
      flush();
      continue;
    }

    const start: Point2D = [x0 + dx * s0, y0 + dy * s0];
    const end: Point2D = [x0 + dx * s1, y0 + dy * s1];
    if (s0 > 1e-6 && s0 < 1 - 1e-6) cuts.push(start);
    if (s1 > 1e-6 && s1 < 1 - 1e-6) cuts.push(end);

    clippedLength += segLen * (s1 - s0);
    if (current.length === 0) {
      current.push(start, end);
    } else {
      const prev = current[current.length - 1];
      if (Math.hypot(prev[0] - start[0], prev[1] - start[1]) < 1e-4) {
        current.push(end);
      } else {
        flush();
        current.push(start, end);
      }
    }
    if (s1 < 1 - 1e-6) flush();
  }
  flush();

  return { segments, cuts, clippedLength, totalLength };
}

export type RunnerStatus = 'running' | 'winner' | 'eliminated-slow' | 'eliminated-blocked';
export type RunnerState = {
  metres: number;
  total: number;
  remaining: number;
  x: number;
  y: number;
  trail: Point2D[];
  status: RunnerStatus;
};

/**
 * Real UC Davis campus routes (in local metres centered on Teaching AED = [0, 0]),
 * extracted via Dijkstra on public/data/uc-davis.geojson from Walker Hall to AED.
 */
export const CAMPUS_ORIGIN: Point2D = [-206, -78];
export const CAMPUS_DEST: Point2D = [-8, 2];
export const CAMPUS_STRAIGHT_METRES = 214;

export const CAMPUS_ROUTE_FAST_POINTS: Point2D[] = [
  [-206, -78], [-205, -90], [-189, -87], [-173, -83], [-144, -76], [-135, -74],
  [-141, -54], [-140, -44], [-134, -36], [-135, -24], [-137, -13], [-131, -5],
  [-88, 5], [-65, 14], [-39, 16], [-12, 22], [-8, 2],
];
export const CAMPUS_ROUTE_FAST_METRES = 287;
export const CAMPUS_BARRIER_METRES = 165; // Midpoint along north central walkway

export const CAMPUS_ROUTE_DETOUR_POINTS: Point2D[] = [
  [-206, -78], [-205, -90], [-189, -87], [-174, -120], [-145, -120], [-113, -120],
  [-98, -120], [-82, -117], [4, -97], [11, -93], [9, -85], [4, -60],
  [0, -44], [-2, -28], [-4, -14], [-8, 2],
];
export const CAMPUS_ROUTE_DETOUR_METRES = 350;

/** Sample a real-metre polyline at `metres` walked. */
export function samplePolylineAtMetres(points: Point2D[], totalMetres: number, walkedMetres: number): { x: number; y: number; trail: Point2D[] } {
  if (points.length === 0) return { x: 0, y: 0, trail: [] };
  const segs = points.slice(1).map((p, i) => Math.hypot(p[0] - points[i][0], p[1] - points[i][1]));
  const geomLen = segs.reduce((a, b) => a + b, 0);
  const frac = Math.max(0, Math.min(1, totalMetres > 0 ? walkedMetres / totalMetres : 0));
  let left = frac * geomLen;
  const trail: Point2D[] = [points[0]];
  let last = points[0];

  for (let i = 0; i < segs.length; i++) {
    if (left <= 0) break;
    const len = segs[i];
    if (left >= len - 1e-6) {
      trail.push(points[i + 1]);
      last = points[i + 1];
      left -= len;
    } else {
      const k = len > 0 ? left / len : 0;
      const p: Point2D = [
        points[i][0] + (points[i + 1][0] - points[i][0]) * k,
        points[i][1] + (points[i + 1][1] - points[i][1]) * k,
      ];
      trail.push(p);
      last = p;
      left = 0;
      break;
    }
  }
  return { x: last[0], y: last[1], trail };
}

/**
 * Concurrent shortest-path race on the real UC Davis campus network:
 * - Open: Fast north path (287 m) arrives first (winner); South Hutchison detour (350 m) is eliminated 63 m short.
 * - Closed: Fast north path hits the roadblock at 165 m (eliminated-blocked); South detour wins at 350 m.
 */
export function raceProgress(elapsedMetres: number, closed: boolean): { fast: RunnerState; detour: RunnerState } {
  const d = Math.max(0, elapsedMetres);
  if (!closed) {
    const fM = Math.min(d, CAMPUS_ROUTE_FAST_METRES);
    const dM = Math.min(d, CAMPUS_ROUTE_FAST_METRES);
    const fS = samplePolylineAtMetres(CAMPUS_ROUTE_FAST_POINTS, CAMPUS_ROUTE_FAST_METRES, fM);
    const dS = samplePolylineAtMetres(CAMPUS_ROUTE_DETOUR_POINTS, CAMPUS_ROUTE_DETOUR_METRES, dM);
    const done = d >= CAMPUS_ROUTE_FAST_METRES;
    return {
      fast: { metres: fM, total: CAMPUS_ROUTE_FAST_METRES, remaining: Math.max(0, CAMPUS_ROUTE_FAST_METRES - fM), ...fS, status: done ? 'winner' : 'running' },
      detour: { metres: dM, total: CAMPUS_ROUTE_DETOUR_METRES, remaining: Math.max(0, CAMPUS_ROUTE_DETOUR_METRES - dM), ...dS, status: done ? 'eliminated-slow' : 'running' },
    };
  }

  const fM = Math.min(d, CAMPUS_BARRIER_METRES);
  const dM = Math.min(d, CAMPUS_ROUTE_DETOUR_METRES);
  const fS = samplePolylineAtMetres(CAMPUS_ROUTE_FAST_POINTS, CAMPUS_ROUTE_FAST_METRES, fM);
  const dS = samplePolylineAtMetres(CAMPUS_ROUTE_DETOUR_POINTS, CAMPUS_ROUTE_DETOUR_METRES, dM);
  return {
    fast: { metres: fM, total: CAMPUS_ROUTE_FAST_METRES, remaining: Math.max(0, CAMPUS_ROUTE_FAST_METRES - fM), ...fS, status: d >= CAMPUS_BARRIER_METRES ? 'eliminated-blocked' : 'running' },
    detour: { metres: dM, total: CAMPUS_ROUTE_DETOUR_METRES, remaining: Math.max(0, CAMPUS_ROUTE_DETOUR_METRES - dM), ...dS, status: d >= CAMPUS_ROUTE_DETOUR_METRES ? 'winner' : 'running' },
  };
}
