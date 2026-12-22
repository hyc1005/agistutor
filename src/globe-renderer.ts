import { geoBounds, geoCircle, geoContains, geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
export interface LandDot {
  lonDeg: number;
  latDeg: number;
  lonRad: number;
  latRad: number;
  cosLat: number;
  sinLat: number;
}

export interface Palette {
  isDark: boolean;
  canopyTop: string;
  canopyMid: string;
  canopyBottom: string;
  canopyRim: string;
  dropHighlight: string;
  dropCaustic: string;
  dripFill: string;
  dripRim: string;
  sphereBg: string;
  sphereEdge: string;
  sphereRim: string;
  graticule: string;
  arcticCircle: string;
  landFill: string;
  landStroke: string;
  dotColor: string;
  dotAccent: string;
  accent: string;
  accentSoft: string;
  haloInner: string;
  haloOuter: string;
  poleRing: string;
  horizonHighlight: string;
  splashCrest: string;
}

export function getPalette(): Palette {
  const isDark = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark';
  if (isDark) {
    return {
      isDark: true,
      canopyTop: '#070b0f',
      canopyMid: '#090e14',
      canopyBottom: '#0d151e',
      canopyRim: 'rgba(45, 212, 191, 0.34)',
      dropHighlight: 'rgba(94, 234, 212, 0.22)',
      dropCaustic: 'rgba(45, 212, 191, 0.28)',
      dripFill: 'rgba(20, 184, 166, 0.42)',
      dripRim: 'rgba(94, 234, 212, 0.62)',
      sphereBg: '#111b26',
      sphereEdge: '#090f16',
      sphereRim: 'rgba(45, 212, 191, 0.38)',
      graticule: 'rgba(148, 163, 184, 0.13)',
      arcticCircle: 'rgba(45, 212, 191, 0.32)',
      landFill: 'rgba(45, 212, 191, 0.11)',
      landStroke: 'rgba(94, 234, 212, 0.28)',
      dotColor: 'rgba(226, 232, 240, 0.82)',
      dotAccent: '#2dd4bf',
      accent: '#14b8a6',
      accentSoft: 'rgba(20, 184, 166, 0.22)',
      haloInner: 'rgba(20, 184, 166, 0.24)',
      haloOuter: 'rgba(20, 184, 166, 0)',
      poleRing: 'rgba(94, 234, 212, 0.6)',
      horizonHighlight: 'rgba(94, 234, 212, 0.3)',
      splashCrest: 'rgba(94, 234, 212, 0.65)',
    };
  }
  return {
    isDark: false,
    canopyTop: '#dae3ec',
    canopyMid: '#e2ebf2',
    canopyBottom: '#e8f0f6',
    canopyRim: 'rgba(15, 118, 110, 0.28)',
    dropHighlight: 'rgba(255, 255, 255, 0.86)',
    dropCaustic: 'rgba(15, 118, 110, 0.16)',
    dripFill: 'rgba(182, 206, 220, 0.88)',
    dripRim: 'rgba(15, 118, 110, 0.42)',
    sphereBg: '#ffffff',
    sphereEdge: '#eaf0f5',
    sphereRim: 'rgba(15, 118, 110, 0.26)',
    graticule: 'rgba(15, 23, 42, 0.068)',
    arcticCircle: 'rgba(15, 118, 110, 0.26)',
    landFill: 'rgba(15, 118, 110, 0.08)',
    landStroke: 'rgba(15, 118, 110, 0.24)',
    dotColor: 'rgba(17, 24, 39, 0.72)',
    dotAccent: '#0f766e',
    accent: '#0f766e',
    accentSoft: 'rgba(15, 118, 110, 0.15)',
    haloInner: 'rgba(15, 118, 110, 0.14)',
    haloOuter: 'rgba(15, 118, 110, 0)',
    poleRing: 'rgba(15, 118, 110, 0.45)',
    horizonHighlight: 'rgba(255, 255, 255, 0.92)',
    splashCrest: 'rgba(15, 118, 110, 0.48)',
  };
}

let cachedWorldRef: FeatureCollection<Geometry> | null = null;
let cachedLandDots: LandDot[] | null = null;

export function getLandDots(world: FeatureCollection<Geometry> | null): LandDot[] {
  if (!world) return [];
  if (cachedWorldRef === world && cachedLandDots) return cachedLandDots;

  const indexed: { feature: Feature<Geometry>; minLon: number; maxLon: number; minLat: number; maxLat: number }[] = [];
  for (const feat of world.features) {
    const [[minLon, minLat], [maxLon, maxLat]] = geoBounds(feat);
    indexed.push({ feature: feat, minLon, maxLon, minLat, maxLat });
  }

  const N = 2000;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const dots: LandDot[] = [];

  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 2;
    const latRad = Math.asin(Math.max(-1, Math.min(1, y)));
    const lat = (latRad * 180) / Math.PI;
    const lonRadRaw = (goldenAngle * i) % (Math.PI * 2);
    const lon = ((lonRadRaw * 180) / Math.PI + 540) % 360 - 180;
    const lonRad = (lon * Math.PI) / 180;

    let hit = false;
    for (let j = 0; j < indexed.length; j++) {
      const item = indexed[j];
      if (lat < item.minLat - 0.5 || lat > item.maxLat + 0.5) continue;
      const crossesDateLine = item.minLon > item.maxLon;
      if (!crossesDateLine && (lon < item.minLon - 0.5 || lon > item.maxLon + 0.5)) continue;
      if (geoContains(item.feature, [lon, lat])) {
        hit = true;
        break;
      }
    }
    if (hit) {
      dots.push({
        lonDeg: lon,
        latDeg: lat,
        lonRad,
        latRad,
        cosLat: Math.cos(latRad),
        sinLat: Math.sin(latRad),
      });
    }
  }

  cachedWorldRef = world;
  cachedLandDots = dots;
  return dots;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;

export const dotEarthRadius = 54 * 0.875;

export function drawDotEarth(ctx: CanvasRenderingContext2D, dots: LandDot[], rotLonRad: number,
  tiltLatRad: number, palette: Palette, cx: number, cy: number, earthR: number) {
  const body = ctx.createRadialGradient(cx - earthR * 0.28, cy - earthR * 0.3, earthR * 0.08, cx, cy, earthR);
  body.addColorStop(0, palette.sphereBg);
  body.addColorStop(1, palette.sphereEdge);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = palette.graticule;
  ctx.lineWidth = 0.9;
  const cosT = Math.cos(tiltLatRad);
  const sinT = Math.sin(tiltLatRad);

  for (const latDeg of [-30, 0, 30, 60]) {
    const phi = (latDeg * Math.PI) / 180;
    const cosP = Math.cos(phi);
    const sinP = Math.sin(phi);
    ctx.beginPath();
    let started = false;
    for (let s = 0; s <= 48; s++) {
      const lam = (s / 48) * Math.PI * 2;
      const x0 = cosP * Math.sin(lam);
      const y0 = sinP;
      const z0 = cosP * Math.cos(lam);
      const y1 = y0 * cosT - z0 * sinT;
      const z1 = y0 * sinT + z0 * cosT;
      if (z1 >= 0) {
        const px = cx + x0 * earthR;
        const py = cy - y1 * earthR;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      } else {
        started = false;
      }
    }
    ctx.stroke();
  }

  for (let m = 0; m < 8; m++) {
    const lam = (m * Math.PI) / 4 + rotLonRad;
    const sinL = Math.sin(lam);
    const cosL = Math.cos(lam);
    ctx.beginPath();
    let started = false;
    for (let s = 0; s <= 32; s++) {
      const phi = -Math.PI / 2 + (s / 32) * Math.PI;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);
      const x0 = cosP * sinL;
      const y0 = sinP;
      const z0 = cosP * cosL;
      const y1 = y0 * cosT - z0 * sinT;
      const z1 = y0 * sinT + z0 * cosT;
      if (z1 >= 0) {
        const px = cx + x0 * earthR;
        const py = cy - y1 * earthR;
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      } else {
        started = false;
      }
    }
    ctx.stroke();
  }

  const opacity = ctx.globalAlpha;
  const dotRadius = 1.45;
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    const lam = d.lonRad + rotLonRad;
    const x0 = d.cosLat * Math.sin(lam);
    const y0 = d.sinLat;
    const z0 = d.cosLat * Math.cos(lam);
    const y1 = y0 * cosT - z0 * sinT;
    const z1 = y0 * sinT + z0 * cosT;
    if (z1 <= 0.04) continue;

    const px = cx + x0 * earthR;
    const py = cy - y1 * earthR;
    ctx.globalAlpha = opacity * (0.28 + 0.72 * Math.min(1, z1 * 1.15));
    ctx.fillStyle = d.latRad > 0.85 ? palette.dotAccent : palette.dotColor;
    ctx.beginPath();
    ctx.arc(px, py, dotRadius * (0.72 + 0.36 * z1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = opacity;

  // Aqueous spherical refraction edge blend around the encapsulated Earth
  const earthEdge = ctx.createRadialGradient(cx, cy, earthR * 0.72, cx, cy, earthR);
  earthEdge.addColorStop(0, 'rgba(0,0,0,0)');
  earthEdge.addColorStop(1, palette.isDark ? 'rgba(20, 184, 166, 0.22)' : 'rgba(56, 152, 196, 0.20)');
  ctx.fillStyle = earthEdge;
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

}

export interface GlobeFrame { cx: number; cy: number; r: number; latitude: number }

export function polarRadius(width: number, height: number) {
  return Math.max(width * 0.52, height * 1.65);
}

const polarGraticule = geoGraticule().step([20, 15])();
const ARCTIC_CIRCLE = geoCircle().center([0, 90]).radius(23.44)();

/**
 * Draw the Act 3 dot-free North Pole top-down Earth as the unified footer background,
 * triggered with a dramatic heavy-droplet lake-impact shockwave, splash crown, and damped rebound surge.
 */
export function drawPolarFooterEarth(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  world: FeatureCollection<Geometry> | null,
  unfoldT: number,
  splashAgeSec: number,
  spinDeg: number,
  palette: Palette,
  frame?: GlobeFrame,
) {
  ctx.clearRect(0, 0, width, height);
  if (unfoldT <= 0.004 && splashAgeSec > 2.2) return;

  const clampedT = clamp01(unfoldT);
  // Damped water-rebound easing: surges smoothly out of the impact crater with gentle settle
  const surgeBase = easeOutQuart(clampedT);
  const reboundWave = clampedT > 0.05 && clampedT < 0.98
    ? Math.sin(clampedT * Math.PI * 1.65) * Math.exp(-clampedT * 3.1) * 0.06
    : 0;
  const eased = clamp01(surgeBase + reboundWave);

  const cx = frame?.cx ?? width * 0.5;
  const fullRadius = polarRadius(width, height);
  const cy = frame?.cy ?? height * 1.0 + fullRadius * 0.62 + (1 - eased) * 95;
  const r = frame?.r ?? Math.max(44, fullRadius * (0.28 + 0.72 * eased));

  // --- 1. ORBITAL ATMOSPHERIC LIMB HALO ---
  if (clampedT <= 0.005) return;
  void splashAgeSec;
  const outerHalo = ctx.createRadialGradient(cx, cy, r * 0.93, cx, cy, r * 1.13);
  outerHalo.addColorStop(0, palette.haloInner);
  outerHalo.addColorStop(0.5, palette.accentSoft);
  outerHalo.addColorStop(1, palette.haloOuter);
  ctx.save();
  ctx.globalAlpha = eased;
  ctx.fillStyle = outerHalo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- 3. SCULPTED DOT-FREE NORTH POLE PLANETARY DOME ---
  ctx.save();
  ctx.globalAlpha = Math.min(1, eased * 1.2);
  const domeBg = ctx.createRadialGradient(cx - r * 0.18, cy - r * 0.88, r * 0.05, cx, cy, r);
  domeBg.addColorStop(0, palette.sphereBg);
  domeBg.addColorStop(0.68, palette.sphereEdge);
  domeBg.addColorStop(1, palette.isDark ? '#070c12' : '#dfe8ef');
  ctx.fillStyle = domeBg;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  const rotLon = -108 + spinDeg;
  const rotLat = -(frame?.latitude ?? 79);
  const projection = geoOrthographic()
    .scale(r)
    .translate([cx, cy])
    .rotate([rotLon, rotLat, 0])
    .clipAngle(90);
  const path = geoPath(projection, ctx);

  // Fine polar graticule
  const graticule = polarGraticule;
  ctx.strokeStyle = palette.graticule;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  path(graticule);
  ctx.stroke();

  // Dashed Arctic Circle (66.5°N)
  ctx.save();
  ctx.strokeStyle = palette.arcticCircle;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  path(ARCTIC_CIRCLE);
  ctx.stroke();
  ctx.restore();

  // Sculpted vector continents (zero dot matrix)
  if (world) {
    const landGrad = ctx.createLinearGradient(cx, cy - r, cx, height);
    if (palette.isDark) {
      landGrad.addColorStop(0, 'rgba(45, 212, 191, 0.16)');
      landGrad.addColorStop(0.6, 'rgba(20, 184, 166, 0.09)');
      landGrad.addColorStop(1, 'rgba(15, 118, 110, 0.04)');
    } else {
      landGrad.addColorStop(0, 'rgba(15, 118, 110, 0.11)');
      landGrad.addColorStop(0.65, 'rgba(15, 118, 110, 0.065)');
      landGrad.addColorStop(1, 'rgba(15, 118, 110, 0.03)');
    }
    ctx.fillStyle = landGrad;
    ctx.strokeStyle = palette.landStroke;
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    path(world);
    ctx.fill();
    ctx.stroke();
  }

  // Inner Fresnel rim light
  const innerRim = ctx.createRadialGradient(cx, cy, r * 0.92, cx, cy, r);
  innerRim.addColorStop(0, 'rgba(0,0,0,0)');
  innerRim.addColorStop(1, palette.horizonHighlight);
  ctx.fillStyle = innerRim;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // Refined 90°N crosshair reticle
  const polePt = projection([0, 90]);
  if (polePt && polePt[1] < height - 16) {
    ctx.strokeStyle = palette.poleRing;
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.arc(polePt[0], polePt[1], 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(polePt[0] - 16, polePt[1]);
    ctx.lineTo(polePt[0] - 5, polePt[1]);
    ctx.moveTo(polePt[0] + 5, polePt[1]);
    ctx.lineTo(polePt[0] + 16, polePt[1]);
    ctx.moveTo(polePt[0], polePt[1] - 16);
    ctx.lineTo(polePt[0], polePt[1] - 5);
    ctx.moveTo(polePt[0], polePt[1] + 5);
    ctx.lineTo(polePt[0], polePt[1] + 16);
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.beginPath();
    ctx.arc(polePt[0], polePt[1], 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Horizon arc stroke
  ctx.save();
  ctx.globalAlpha = eased;
  ctx.strokeStyle = palette.sphereRim;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
