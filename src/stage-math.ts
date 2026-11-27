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

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const dx = x1 - x0;
    const dy = y1 - y0;
    const segLen = Math.hypot(dx, dy);
    totalLength += segLen;
    if (segLen < 1e-9) continue;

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

export type RaceLeg = { points: Point2D[]; metres: number };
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

// Coordinates in the 560x320 network race stage.
export const NETWORK_NODES = {
  A: [110, 245] as Point2D,
  B: [420, 245] as Point2D,
  C: [110, 95] as Point2D,
  D: [420, 95] as Point2D,
};

export const ROUTE_ABD: RaceLeg[] = [
  { points: [NETWORK_NODES.A, NETWORK_NODES.B], metres: 40 },
  { points: [NETWORK_NODES.B, NETWORK_NODES.D], metres: 30 },
];

export const ROUTE_ACD: RaceLeg[] = [
  { points: [NETWORK_NODES.A, NETWORK_NODES.C], metres: 30 },
  { points: [NETWORK_NODES.C, [195, 58], [305, 48], NETWORK_NODES.D], metres: 60 },
];

export const BARRIER_METRES = 55; // Midpoint of B→D (40 m + 15 m)

/** Sample position and partial trail along a multi-leg route at `metres` walked. */
export function sampleRouteAtMetres(legs: RaceLeg[], metres: number): { x: number; y: number; trail: Point2D[] } {
  let left = Math.max(0, metres);
  const trail: Point2D[] = [legs[0].points[0]];
  let lastPoint = legs[0].points[0];

  for (const leg of legs) {
    if (left <= 0) break;
    const frac = Math.min(1, left / leg.metres);
    const pts = leg.points;
    const segLengths = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    const legPx = segLengths.reduce((a, b) => a + b, 0);
    let pxLeft = frac * legPx;

    for (let i = 0; i < segLengths.length; i++) {
      const segPx = segLengths[i];
      if (pxLeft >= segPx - 1e-6) {
        trail.push(pts[i + 1]);
        lastPoint = pts[i + 1];
        pxLeft -= segPx;
      } else {
        const k = segPx > 0 ? pxLeft / segPx : 0;
        const p: Point2D = [
          pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k,
          pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k,
        ];
        trail.push(p);
        lastPoint = p;
        pxLeft = 0;
        break;
      }
    }
    left -= leg.metres;
  }

  return { x: lastPoint[0], y: lastPoint[1], trail };
}

/**
 * Compute concurrent race state for both routes at `elapsedMetres` (both depart A at
 * identical speed: 1 metre per tick).
 */
export function raceProgress(elapsedMetres: number, closed: boolean): { abd: RunnerState; acd: RunnerState } {
  const d = Math.max(0, elapsedMetres);
  if (!closed) {
    const abdMetres = Math.min(d, 70);
    const acdMetres = Math.min(d, 70);
    const abdSample = sampleRouteAtMetres(ROUTE_ABD, abdMetres);
    const acdSample = sampleRouteAtMetres(ROUTE_ACD, acdMetres);
    const finished = d >= 70;
    return {
      abd: {
        metres: abdMetres, total: 70, remaining: Math.max(0, 70 - abdMetres),
        ...abdSample,
        status: finished ? 'winner' : 'running',
      },
      acd: {
        metres: acdMetres, total: 90, remaining: Math.max(0, 90 - acdMetres),
        ...acdSample,
        status: finished ? 'eliminated-slow' : 'running',
      },
    };
  }

  const abdMetres = Math.min(d, BARRIER_METRES);
  const acdMetres = Math.min(d, 90);
  const abdSample = sampleRouteAtMetres(ROUTE_ABD, abdMetres);
  const acdSample = sampleRouteAtMetres(ROUTE_ACD, acdMetres);
  return {
    abd: {
      metres: abdMetres, total: 70, remaining: Math.max(0, 70 - abdMetres),
      ...abdSample,
      status: d >= BARRIER_METRES ? 'eliminated-blocked' : 'running',
    },
    acd: {
      metres: acdMetres, total: 90, remaining: Math.max(0, 90 - acdMetres),
      ...acdSample,
      status: d >= 90 ? 'winner' : 'running',
    },
  };
}
