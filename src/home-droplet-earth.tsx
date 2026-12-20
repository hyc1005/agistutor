import { useEffect, useMemo, useRef, useState } from 'react';
import { requestAgentAssist } from './agent-context';
import { geoBounds, geoCircle, geoContains, geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import { prefersReducedMotion } from './motion';
import { pickText, useLocale } from './i18n';
import { HeroSdfLiquidRenderer, LakeRippleRenderer } from './home-water-shaders';

export interface OrbNextTarget {
  href: string;
  label: string;
}

interface LandDot {
  lonDeg: number;
  latDeg: number;
  lonRad: number;
  latRad: number;
  cosLat: number;
  sinLat: number;
}

interface Palette {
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

function getPalette(): Palette {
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

function getLandDots(world: FeatureCollection<Geometry> | null): LandDot[] {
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
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeOutQuart = (t: number) => 1 - (1 - t) ** 4;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

/**
 * Canvas 2D fallback for the Hero crystal-clear liquid ceiling + 03 RELEASE meniscus cusp
 * when WebGL is unavailable. Mirrors HeroSdfLiquidRenderer geometry and palette.
 */
function drawHeroPendantPhysics(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  isMobile: boolean,
  detachP: number,
  springStretch: number,
  swayX: number,
  nowSec: number,
  reduced: boolean,
  palette: Palette,
): { dropCenterX: number; dropCenterY: number; bellyR: number } {
  ctx.clearRect(0, 0, width, height);

  const axisX = width * (isMobile ? 0.67 : 0.7) + swayX * (1 - detachP);
  const ceilingY = height * 0.56;
  const recoil = easeInOutCubic(clamp01(detachP));
  const volumeScale = 1 - recoil;

  const stretchFactor = 1 + (reduced ? 0 : springStretch * 0.12);
  const cuspDepth = (isMobile ? 30 : 40) * volumeScale * stretchFactor;
  const shoulderW = isMobile ? 96 : 138;
  const tipW = shoulderW * 0.19;

  const surfaceYAt = (x: number) => {
    const wave =
      Math.sin(x * 0.0038 + nowSec * 0.62) * 2.2 +
      Math.sin(x * 0.0085 - nowSec * 0.38) * 1.0;
    const dx = x - axisX;
    const sag = cuspDepth * 0.38 * Math.exp(-(dx * dx) / (2 * shoulderW * shoulderW));
    const tip = cuspDepth * 0.62 * Math.exp(-(dx * dx) / (2 * tipW * tipW));
    return ceilingY + wave + sag + tip;
  };

  // Fill upper crystal-clear liquid membrane
  const canopyGrad = ctx.createLinearGradient(0, 0, 0, ceilingY + Math.max(44, cuspDepth));
  if (palette.isDark) {
    canopyGrad.addColorStop(0, '#070c11');
    canopyGrad.addColorStop(0.62, '#0a1219');
    canopyGrad.addColorStop(1, '#0f1c26');
  } else {
    canopyGrad.addColorStop(0, '#e3f0f9');
    canopyGrad.addColorStop(0.62, '#ebf5fc');
    canopyGrad.addColorStop(1, '#f4fafe');
  }

  const traceProfile = (yOffset = 0) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    const steps = 64;
    for (let i = steps; i >= 0; i--) {
      const x = (i / steps) * width;
      ctx.lineTo(x, surfaceYAt(x) + yOffset);
    }
    ctx.closePath();
  };

  traceProfile(0);
  ctx.fillStyle = canopyGrad;
  ctx.fill();

  // Inner bright meniscus highlight band
  ctx.save();
  ctx.beginPath();
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const y = surfaceYAt(x) - 3.2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = palette.isDark ? 'rgba(94, 234, 212, 0.24)' : 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // Outer refractive meniscus rim
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * width;
    const y = surfaceYAt(x);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.strokeStyle = palette.isDark ? 'rgba(45, 212, 191, 0.42)' : 'rgba(76, 152, 190, 0.48)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  const heroScale = isMobile ? 0.86 : 1.04;
  const bellyR = 54 * heroScale;
  const gap = (isMobile ? 12 : 16) + (reduced ? 0 : Math.max(0, springStretch) * 6);
  const dropCenterY = ceilingY + cuspDepth + gap + bellyR * 1.94;

  // Soft suspended shadow + caustic beneath the floating teardrop
  if (volumeScale > 0.12) {
    const shadowY = Math.min(height - 16, dropCenterY + bellyR * 1.62);
    const shadowRx = bellyR * 0.92 * volumeScale;
    const shadowGrad = ctx.createRadialGradient(axisX, shadowY, 2, axisX, shadowY, shadowRx);
    shadowGrad.addColorStop(0, palette.isDark ? 'rgba(0,0,0,0.42)' : 'rgba(15, 23, 42, 0.08)');
    shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(axisX, shadowY, shadowRx, shadowRx * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return {
    dropCenterX: axisX,
    dropCenterY,
    bellyR,
  };
}

const ORB_LOGICAL_W = 164;
const ORB_LOGICAL_H = 216;
const ORB_CENTER_X = 82;
const ORB_CENTER_Y = 142;
const ORB_DROP_R = 54;

/**
 * Parametric C1-smooth teardrop silhouette that morphs seamlessly between:
 * - teardropFactor = 0: compact round water bead (Act 2 right-edge Agent dock)
 * - teardropFactor = 1: full 03 RELEASE pinched-apex teardrop (Act 1 Hero & Act 3 plunge)
 */
function traceTeardropPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  teardropFactor: number,
) {
  const t = clamp01(teardropFactor);
  const k = 0.55228475;
  const topY = cy - r * (1 + 0.94 * t);
  const eqY = cy + r * 0.06 * t;
  const botY = cy + r * (1 + 0.03 * t);

  ctx.beginPath();
  ctx.moveTo(cx, topY);
  // Top apex -> right belly equator (capillary inflection waist when t -> 1)
  ctx.bezierCurveTo(
    cx + r * (k * (1 - t) + 0.04 * t),
    topY + r * (0.58 * t),
    cx + r,
    eqY - r * (k * (1 - t) + 0.56 * t),
    cx + r,
    eqY,
  );
  // Right equator -> bottom apex
  ctx.bezierCurveTo(
    cx + r,
    eqY + r * k * (1 - 0.04 * t),
    cx + r * k,
    botY,
    cx,
    botY,
  );
  // Bottom apex -> left equator
  ctx.bezierCurveTo(
    cx - r * k,
    botY,
    cx - r,
    eqY + r * k * (1 - 0.04 * t),
    cx - r,
    eqY,
  );
  // Left equator -> top apex
  ctx.bezierCurveTo(
    cx - r,
    eqY - r * (k * (1 - t) + 0.56 * t),
    cx - r * (k * (1 - t) + 0.04 * t),
    topY + r * (0.58 * t),
    cx,
    topY,
  );
  ctx.closePath();
}

/**
 * Draw the crystal-clear 03 RELEASE teardrop optical shell encapsulating the minimalist
 * dot-matrix Earth (Hero -> Right Agent dock -> Heavy Footer Plunge).
 */
function drawMicroOrb(
  ctx: CanvasRenderingContext2D,
  dots: LandDot[],
  rotLonRad: number,
  tiltLatRad: number,
  plungeIntensity: number,
  teardropFactor: number,
  tiltRad: number,
  palette: Palette,
) {
  const w = ORB_LOGICAL_W;
  const h = ORB_LOGICAL_H;
  const cx = ORB_CENTER_X;
  const cy = ORB_CENTER_Y;
  const dropR = ORB_DROP_R;
  const earthR = dropR * 0.875;
  const td = clamp01(teardropFactor);

  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (Math.abs(tiltRad) > 0.0005) {
    ctx.translate(cx, cy);
    ctx.rotate(tiltRad);
    ctx.translate(-cx, -cy);
  }

  // 0. Subtle ambient optical halo around the water droplet
  const haloR = dropR * (1.2 + plungeIntensity * 0.12);
  const halo = ctx.createRadialGradient(cx, cy, dropR * 0.78, cx, cy, haloR);
  halo.addColorStop(0, palette.isDark ? 'rgba(45, 212, 191, 0.22)' : 'rgba(56, 168, 210, 0.16)');
  halo.addColorStop(1, 'rgba(56, 168, 210, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fill();

  // 1. LAYER 1: Crystal-clear water cavity base (clipped to teardrop silhouette)
  ctx.save();
  traceTeardropPath(ctx, cx, cy, dropR, td);
  ctx.clip();

  const topY = cy - dropR * (1 + 0.94 * td);
  const waterBase = ctx.createLinearGradient(cx, topY, cx, cy + dropR * 1.05);
  if (palette.isDark) {
    waterBase.addColorStop(0, 'rgba(94, 234, 212, 0.28)');
    waterBase.addColorStop(0.35, 'rgba(20, 62, 76, 0.56)');
    waterBase.addColorStop(0.72, 'rgba(13, 30, 44, 0.84)');
    waterBase.addColorStop(1, 'rgba(24, 92, 102, 0.72)');
  } else {
    waterBase.addColorStop(0, 'rgba(232, 246, 254, 0.82)');
    waterBase.addColorStop(0.38, 'rgba(216, 238, 250, 0.74)');
    waterBase.addColorStop(0.75, 'rgba(235, 247, 253, 0.82)');
    waterBase.addColorStop(1, 'rgba(196, 230, 246, 0.88)');
  }
  ctx.fillStyle = waterBase;
  ctx.fillRect(0, 0, w, h);

  // Subtle internal refraction ring shadow near the outer liquid wall
  const wallDepth = ctx.createRadialGradient(cx, cy - dropR * 0.08, dropR * 0.66, cx, cy, dropR * 1.08);
  wallDepth.addColorStop(0, 'rgba(0,0,0,0)');
  wallDepth.addColorStop(0.78, palette.isDark ? 'rgba(4, 14, 22, 0.26)' : 'rgba(22, 92, 132, 0.14)');
  wallDepth.addColorStop(1, palette.isDark ? 'rgba(45, 212, 191, 0.28)' : 'rgba(38, 128, 168, 0.28)');
  ctx.fillStyle = wallDepth;
  ctx.fillRect(0, 0, w, h);

  // 2. LAYER 2: Encapsulated minimalist dot-matrix Earth nestled inside the lower water belly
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
    ctx.globalAlpha = 0.28 + 0.72 * Math.min(1, z1 * 1.15);
    ctx.fillStyle = d.latRad > 0.85 ? palette.dotAccent : palette.dotColor;
    ctx.beginPath();
    ctx.arc(px, py, dotRadius * (0.72 + 0.36 * z1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Aqueous spherical refraction edge blend around the encapsulated Earth
  const earthEdge = ctx.createRadialGradient(cx, cy, earthR * 0.72, cx, cy, earthR);
  earthEdge.addColorStop(0, 'rgba(0,0,0,0)');
  earthEdge.addColorStop(1, palette.isDark ? 'rgba(20, 184, 166, 0.22)' : 'rgba(56, 152, 196, 0.20)');
  ctx.fillStyle = earthEdge;
  ctx.beginPath();
  ctx.arc(cx, cy, earthR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 3. LAYER 3: Foreground crystal water optical shell (drawn OVER the Earth!)

  // 3a. Luminous transmitted core inside the pinched teardrop apex
  if (td > 0.05) {
    const apexCore = ctx.createLinearGradient(cx, topY + 4, cx, cy - earthR * 0.78);
    if (palette.isDark) {
      apexCore.addColorStop(0, `rgba(153, 246, 228, ${0.72 * td})`);
      apexCore.addColorStop(0.55, `rgba(45, 212, 191, ${0.26 * td})`);
      apexCore.addColorStop(1, 'rgba(45, 212, 191, 0)');
    } else {
      apexCore.addColorStop(0, `rgba(255, 255, 255, ${0.95 * td})`);
      apexCore.addColorStop(0.52, `rgba(224, 244, 254, ${0.52 * td})`);
      apexCore.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = apexCore;
    ctx.beginPath();
    ctx.moveTo(cx, topY + 6);
    ctx.bezierCurveTo(
      cx + dropR * 0.14 * td,
      topY + dropR * 0.45 * td,
      cx + dropR * 0.28 * td,
      cy - earthR * 0.92,
      cx,
      cy - earthR * 0.82,
    );
    ctx.bezierCurveTo(
      cx - dropR * 0.28 * td,
      cy - earthR * 0.92,
      cx - dropR * 0.14 * td,
      topY + dropR * 0.45 * td,
      cx,
      topY + 6,
    );
    ctx.closePath();
    ctx.fill();
  }

  // 3b. Soft front water dome sheen over upper-left Earth
  const frontSheen = ctx.createRadialGradient(
    cx - dropR * 0.34,
    cy - dropR * 0.34,
    dropR * 0.03,
    cx - dropR * 0.24,
    cy - dropR * 0.24,
    dropR * 0.62,
  );
  frontSheen.addColorStop(0, palette.isDark ? 'rgba(224, 255, 250, 0.26)' : 'rgba(255, 255, 255, 0.72)');
  frontSheen.addColorStop(0.45, palette.isDark ? 'rgba(94, 234, 212, 0.08)' : 'rgba(255, 255, 255, 0.24)');
  frontSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = frontSheen;
  ctx.beginPath();
  ctx.arc(cx, cy, dropR, 0, Math.PI * 2);
  ctx.fill();

  // 3c. Crisp curved primary studio specular crescent along the left shoulder & belly
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = palette.isDark ? 'rgba(204, 251, 241, 0.56)' : 'rgba(255, 255, 255, 0.94)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, dropR * 0.87, Math.PI * 1.07, Math.PI * 1.36);
  ctx.stroke();

  // Secondary tiny crisp highlight bead near upper-left shoulder
  ctx.fillStyle = palette.isDark ? 'rgba(240, 253, 250, 0.72)' : 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(
    cx - dropR * (0.28 + 0.14 * (1 - td)),
    cy - dropR * (0.72 + 0.22 * td),
    2.4,
    5.4 * (0.65 + 0.35 * td),
    0.34,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Delicate right-side counter-specular streak along the pinched waist
  if (td > 0.12) {
    ctx.strokeStyle = palette.isDark
      ? `rgba(153, 246, 228, ${0.32 * td})`
      : `rgba(255, 255, 255, ${0.78 * td})`;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(cx + dropR * 0.16, topY + dropR * 0.42);
    ctx.quadraticCurveTo(cx + dropR * 0.54, cy - dropR * 0.62, cx + dropR * 0.82, cy - dropR * 0.16);
    ctx.stroke();
  }

  // 3d. Bottom internal-reflection caustic arc (hallmark of a real transparent water droplet)
  const causticGrad = ctx.createRadialGradient(
    cx,
    cy + dropR * 0.76,
    dropR * 0.06,
    cx,
    cy + dropR * 0.72,
    dropR * 0.58,
  );
  causticGrad.addColorStop(0, palette.isDark ? 'rgba(94, 234, 212, 0.42)' : 'rgba(255, 255, 255, 0.88)');
  causticGrad.addColorStop(0.55, palette.isDark ? 'rgba(45, 212, 191, 0.16)' : 'rgba(186, 234, 252, 0.44)');
  causticGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = causticGrad;
  ctx.beginPath();
  ctx.arc(cx, cy + dropR * 0.52, dropR * 0.64, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = palette.isDark ? 'rgba(153, 246, 228, 0.52)' : 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(cx, cy + 1, dropR * 0.89, Math.PI * 0.24, Math.PI * 0.76);
  ctx.stroke();
  ctx.restore();

  // Inner bright Fresnel rim just inside the silhouette
  traceTeardropPath(ctx, cx, cy, dropR - 1.5, td);
  ctx.strokeStyle = palette.isDark ? 'rgba(153, 246, 228, 0.34)' : 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.restore(); // end teardrop clip

  // 4. Outer crisp refractive meniscus border (total internal reflection edge)
  traceTeardropPath(ctx, cx, cy, dropR, td);
  const rimGrad = ctx.createLinearGradient(cx, topY, cx, cy + dropR);
  if (palette.isDark) {
    rimGrad.addColorStop(0, 'rgba(153, 246, 228, 0.72)');
    rimGrad.addColorStop(0.55, 'rgba(45, 212, 191, 0.48)');
    rimGrad.addColorStop(1, 'rgba(94, 234, 212, 0.68)');
  } else {
    rimGrad.addColorStop(0, 'rgba(92, 168, 206, 0.68)');
    rimGrad.addColorStop(0.55, 'rgba(56, 134, 174, 0.54)');
    rimGrad.addColorStop(1, 'rgba(32, 108, 148, 0.62)');
  }
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.35;
  ctx.stroke();

  ctx.restore();
}

const ARCTIC_CIRCLE = geoCircle().center([0, 90]).radius(23.44)();

/**
 * Draw the Act 3 dot-free North Pole top-down Earth as the unified footer background,
 * triggered with a dramatic heavy-droplet lake-impact shockwave, splash crown, and damped rebound surge.
 */
function drawPolarFooterEarth(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  world: FeatureCollection<Geometry> | null,
  unfoldT: number,
  splashAgeSec: number,
  spinDeg: number,
  palette: Palette,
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

  const cx = width * 0.5;
  const fullRadius = Math.max(width * 0.52, height * 1.65);
  const cy = height * 1.0 + fullRadius * 0.62 + (1 - eased) * 95;
  const r = Math.max(44, fullRadius * (0.28 + 0.72 * eased));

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
  const rotLat = -79;
  const projection = geoOrthographic()
    .scale(r)
    .translate([cx, cy])
    .rotate([rotLon, rotLat, 0])
    .clipAngle(90);
  const path = geoPath(projection, ctx);

  // Fine polar graticule
  const graticule = geoGraticule().step([20, 15])();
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

export function HomeDropletHero({
  heroRef,
  heroCanvasRef,
}: {
  heroRef: React.RefObject<HTMLElement | null>;
  heroCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const [locale] = useLocale();
  return (
    <section
      className="hero-stage"
      ref={heroRef}
      aria-label={pickText(locale, 'AGISTutor 首屏', 'AGISTutor Hero')}
    >
      {/* Crystal-clear liquid ceiling meniscus canvas (03 RELEASE aesthetic) */}
      <canvas ref={heroCanvasRef} className="hero-physics-canvas" aria-hidden="true" />

      <div className="hero-stage-inner">
        <div className="hero-copy-col">
          <h1>AGISTutor</h1>
          <p className="hero-audience">{pickText(locale, '面向 GIS 初学者', 'For GIS Beginners')}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * Unified Footer with the dot-free North Pole top-down Earth as its living background.
 */
export function PolarEarthFooter({
  finaleRef,
  canvasRef,
  impactRef,
}: {
  finaleRef: React.RefObject<HTMLElement | null>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  impactRef: React.RefObject<HTMLDivElement | null>;
}) {
  const [locale] = useLocale();
  return (
    <footer className="home-footer polar-footer" ref={finaleRef} aria-label="页尾与北极上空俯视地球">
      <div className="polar-footer-bg" aria-hidden="true">
        <div ref={impactRef} className="polar-impact-anchor" />
        <canvas ref={canvasRef} className="polar-finale-canvas" />
      </div>

      <div className="polar-footer-content">
        <div className="polar-footer-bar">
          <div className="home-footer-brand">
            <strong>AGISTutor</strong>
            <span>{pickText(locale, '交互式 GIS 导学工作台', 'Interactive GIS Learning Workbench')}</span>
          </div>
          <div className="home-footer-meta">
            <span>{pickText(locale, '14 门课程路线 · 浏览器内实时实操', '14-Course Roadmap · Browser-Native GIS Labs')}</span>
            <a href="#/courses">自定义建课</a>
            <a
              href="#top"
              onClick={(event) => {
                event.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            >
              {pickText(locale, '回到顶部 ↑', 'Back to top ↑')}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

/**
 * Orchestrates the single continuous micro-globe across all three acts:
 * Act 1 (Physics pendant-drop hero) -> Act 2 (Right-edge magnetic Agent dock) -> Act 3 (Heavy droplet lake impact -> Polar Footer)
 */
export function HomeEarthOrchestrator({
  world,
  heroRef,
  heroCanvasRef,
  finaleRef,
  finaleCanvasRef,
  finaleImpactRef,
  nextTarget,
}: {
  world: FeatureCollection<Geometry> | null;
  heroRef: React.RefObject<HTMLElement | null>;
  heroCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  finaleRef: React.RefObject<HTMLElement | null>;
  finaleCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  finaleImpactRef: React.RefObject<HTMLDivElement | null>;
  nextTarget: OrbNextTarget;
}) {
  const landDots = useMemo(() => getLandDots(world), [world]);
  const orbWrapRef = useRef<HTMLDivElement>(null);
  const orbCanvasRef = useRef<HTMLCanvasElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const [phase, setPhase] = useState<'hero' | 'dock' | 'drop' | 'unfolded'>('hero');
  const [dockRevealed, setDockRevealed] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);

  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const dockRevealedRef = useRef(dockRevealed);
  dockRevealedRef.current = dockRevealed;
  const popoverOpenRef = useRef(popoverOpen);
  popoverOpenRef.current = popoverOpen;

  useEffect(() => {
    if (!popoverOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (popoverRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setPopoverOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [popoverOpen]);

  useEffect(() => {
    const orbWrap = orbWrapRef.current;
    const orbCanvas = orbCanvasRef.current;
    if (!orbWrap || !orbCanvas) return;

    const reduced = prefersReducedMotion();
    let rafId = 0;
    let rotLon = -108 * (Math.PI / 180);
    let polarSpinDeg = 0;
    let lastTs = performance.now();
    let themeVersion = document.documentElement.dataset.theme ?? 'light';
    let lastHeroW = 0;
    let lastHeroH = 0;
    let lastPolarW = 0;
    let lastPolarH = 0;
    let dockRevealMix = reduced ? 1 : 0;

    // Damped spring-mass physics state for the Hero teardrop & decoupled ceiling meniscus
    let springStretch = 0;
    let springVel = 0;
    let swayX = 0;
    let swayVel = 0;
    let cuspXOffset = 0;
    let cuspVelX = 0;
    let surfaceAgitation = 0;
    let targetSwayX = 0;
    let targetMouseStretch = 0;
    let lastScrollY = window.scrollY;

    // Time-driven 1.35s cinematic footer plunge & <3s lake settle (auto-sleeps WebGL to 0% GPU)
    const FINALE_ANIM_DUR = 1.35; // seconds
    const LAKE_ACTIVE_AFTER_PLUNGE = 2.5; // < 3s after plunge completes, WebGL lake rests at 0% GPU
    let finaleTriggered = reduced;
    let finaleStartSec = -10;
    let hasImpacted = reduced;
    let secondarySplashFired = reduced;
    let lakeSettled = reduced;
    let lakeDrawnSettledTheme = '';

    // Initialize WebGL shaders (with graceful 2D fallback if WebGL is unavailable)
    const heroGl = heroCanvasRef.current ? HeroSdfLiquidRenderer.create(heroCanvasRef.current) : null;
    const lakeGl = finaleCanvasRef.current ? LakeRippleRenderer.create(finaleCanvasRef.current) : null;
    const offscreenEarth = lakeGl ? document.createElement('canvas') : null;
    let lastLakePointerTs = 0;

    const syncOrbCanvasDpr = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pxW = Math.round(ORB_LOGICAL_W * dpr);
      const pxH = Math.round(ORB_LOGICAL_H * dpr);
      if (orbCanvas.width !== pxW || orbCanvas.height !== pxH) {
        orbCanvas.width = pxW;
        orbCanvas.height = pxH;
      }
    };
    syncOrbCanvasDpr();

    const onPointerMove = (e: PointerEvent) => {
      if (reduced || window.innerWidth <= 860) return;
      const heroRect = heroRef.current?.getBoundingClientRect();
      if (heroRect && heroRect.bottom > 0) {
        const axisX = heroRect.width * 0.7;
        const dx = e.clientX - axisX;
        const dy = e.clientY - (heroRect.top + heroRect.height * 0.68);
        targetSwayX = Math.max(-24, Math.min(24, dx * 0.052));
        targetMouseStretch = Math.max(-0.22, Math.min(0.34, dy * 0.0009));
      }

      // Interactive lake ripples only while the <3s post-plunge lake window is active
      if (lakeGl && !lakeSettled && finaleTriggered && finaleRef.current) {
        const fRect = finaleRef.current.getBoundingClientRect();
        if (e.clientY >= fRect.top && e.clientY <= fRect.bottom && e.clientX >= fRect.left && e.clientX <= fRect.right) {
          const nowMs = performance.now();
          if (nowMs - lastLakePointerTs > 45) {
            lastLakePointerTs = nowMs;
            const nx = clamp01((e.clientX - fRect.left) / Math.max(1, fRect.width));
            const ny = clamp01((e.clientY - fRect.top) / Math.max(1, fRect.height));
            const aspect = fRect.width / Math.max(1, fRect.height);
            lakeGl.addDrop(nx, ny, 0.042, -0.24, aspect);
          }
        }
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const nowSec = now / 1000;

      const currentTheme = document.documentElement.dataset.theme ?? 'light';
      const themeChanged = currentTheme !== themeVersion;
      if (themeChanged) themeVersion = currentTheme;
      const palette = getPalette();

      if (!reduced) {
        rotLon += dt * 0.22;
        polarSpinDeg = (polarSpinDeg + dt * 2.0) % 360;
      }

      const vh = window.innerHeight || 900;
      const vw = window.innerWidth || 1440;
      const isMobile = vw <= 860;
      const heroEl = heroRef.current;
      const heroCanvas = heroCanvasRef.current;
      const finaleEl = finaleRef.current;
      const impactEl = finaleImpactRef.current;

      const heroRect = heroEl?.getBoundingClientRect();
      const finaleRect = finaleEl?.getBoundingClientRect();
      const impactRect = impactEl?.getBoundingClientRect();

      const heroVisible = heroRect ? heroRect.bottom > -40 && heroRect.top < vh + 40 : false;
      const finaleVisible = finaleRect ? finaleRect.top < vh + 80 && finaleRect.bottom > -80 : false;

      const heroLeaveP = heroRect
        ? clamp01((-heroRect.top) / Math.max(220, heroRect.height * 0.56))
        : 1;

      // Scroll-velocity impulse into the pendant drop spring (real inertial gravity pull!)
      const scrollDelta = window.scrollY - lastScrollY;
      lastScrollY = window.scrollY;
      if (!reduced && heroVisible) {
        const scrollImpulse = Math.max(-1.6, Math.min(2.2, scrollDelta * 0.025));
        const idleBreath = Math.sin(nowSec * 1.9) * 0.16 + Math.sin(nowSec * 3.8) * 0.04;
        const targetStretch = idleBreath + targetMouseStretch * (1 - heroLeaveP) + clamp01(heroLeaveP / 0.32) * 1.15;
        // Spring-damper integration: F = k*(target - x) - c*v
        const k = 42;
        const c = 6.0;
        springVel += ((targetStretch - springStretch) * k - springVel * c + scrollImpulse * 18) * dt;
        springStretch = Math.max(-0.5, Math.min(1.8, springStretch + springVel * dt));

        // Responsive horizontal sway spring for the suspended teardrop
        swayVel += ((targetSwayX - swayX) * 30 - swayVel * 4.8) * dt;
        swayX += swayVel * dt;

        // Slower, phase-lagged capillary follow-through spring for the upper ceiling meniscus
        const targetCuspX = swayX * 0.44;
        cuspVelX += ((targetCuspX - cuspXOffset) * 11.5 - cuspVelX * 3.6) * dt;
        cuspXOffset += cuspVelX * dt;

        // Inject subtle surface wave energy when the droplet sways or stretches
        const motionEnergy = Math.min(1, Math.abs(swayVel) * 0.0045 + Math.abs(springVel) * 0.16);
        surfaceAgitation = Math.min(1, Math.max(surfaceAgitation * Math.exp(-dt * 2.2), motionEnergy));
      }

      // Render Hero crystal-clear liquid ceiling meniscus (or graceful 2D fallback)
      let heroCenterX = vw * (isMobile ? 0.67 : 0.7);
      let heroCenterY = vh * 0.8;
      let heroCuspX = heroCenterX;
      if (heroCanvas && heroRect && (heroVisible || themeChanged)) {
        const detachP = reduced ? 0 : clamp01(heroLeaveP / 0.34);
        const recoil = easeInOutCubic(detachP);
        const volume = 1 - recoil;

        if (heroGl) {
          const w = heroRect.width;
          const h = heroRect.height;
          const baseAxisX = w * (isMobile ? 0.67 : 0.7);
          const dropX = baseAxisX + (reduced ? 0 : swayX * volume);
          const cuspX = baseAxisX + (reduced ? 0 : cuspXOffset * volume);
          const ceilingY = h * 0.56;
          const heroScale = isMobile ? 0.86 : 1.04;
          const dropR = ORB_DROP_R * heroScale;

          // Decoupled vertical spring + capillary proximity attraction:
          // When the droplet rises closer to the ceiling, the meniscus pulls down to meet it!
          const baseCuspDepth = isMobile ? 30 : 40;
          const baseGap = isMobile ? 13 : 17;
          const baseDropY = ceilingY + baseCuspDepth + baseGap + dropR * 1.94;
          const dropY = baseDropY + (reduced ? 0 : springStretch * (isMobile ? 11 : 15));

          const tipToCeiling = dropY - dropR * 1.94 - ceilingY;
          const proximity = clamp01(1 - (tipToCeiling - (baseCuspDepth + 4)) / 42);
          const cuspDepth = baseCuspDepth * (0.78 + 0.44 * proximity);
          const cuspWidth = isMobile ? 96 : 138;

          heroGl.render({
            width: w,
            height: h,
            ceilingY,
            dropX,
            dropY,
            dropR,
            cuspX,
            cuspDepth,
            cuspWidth,
            agitation: reduced ? 0 : surfaceAgitation,
            volume,
            isDark: palette.isDark,
            time: nowSec,
          });
          heroCenterX = heroRect.left + dropX;
          heroCenterY = heroRect.top + dropY;
          heroCuspX = heroRect.left + cuspX;
        } else {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const hw = Math.max(1, Math.round(heroRect.width * dpr));
          const hh = Math.max(1, Math.round(heroRect.height * dpr));
          if (hw !== lastHeroW || hh !== lastHeroH) {
            heroCanvas.width = hw;
            heroCanvas.height = hh;
            lastHeroW = hw;
            lastHeroH = hh;
          }
          const hCtx = heroCanvas.getContext('2d');
          if (hCtx) {
            hCtx.save();
            hCtx.scale(dpr, dpr);
            const geom = drawHeroPendantPhysics(
              hCtx,
              heroRect.width,
              heroRect.height,
              isMobile,
              detachP,
              reduced ? 0 : springStretch,
              reduced ? 0 : swayX,
              nowSec,
              reduced,
              palette,
            );
            hCtx.restore();
            heroCenterX = heroRect.left + geom.dropCenterX;
            heroCenterY = heroRect.top + geom.dropCenterY;
          }
        }
      }

      // Dock position on browser right edge (damped glide on hover/proximity)
      const dockRadius = isMobile ? 22 : 27;
      const tuckedOffset = isMobile ? 10 : 12;
      const emergedOffset = isMobile ? 20 : 32;
      const revealTarget = dockRevealedRef.current || popoverOpenRef.current || reduced ? 1 : 0;
      dockRevealMix = reduced ? 1 : dockRevealMix + (revealTarget - dockRevealMix) * Math.min(1, dt * 14);
      const restX = vw - (dockRadius - tuckedOffset);
      const emergedX = vw - (dockRadius + emergedOffset);
      const dockX = restX + (emergedX - restX) * dockRevealMix;
      const dockY = isMobile ? vh * 0.62 : vh * 0.52;

      const impactX = impactRect ? impactRect.left + impactRect.width / 2 : vw * 0.5;
      const impactY = impactRect ? impactRect.top + impactRect.height / 2 : vh * 0.78;

      let x = dockX;
      let y = dockY;
      let scale = isMobile ? 0.42 : 0.48;
      let stretchX = 1;
      let stretchY = 1;
      let teardropFactor = 0;
      let tiltRad = 0;
      let orbOpacity = 1;
      let plungeIntensity = 0;
      let nextPhase: 'hero' | 'dock' | 'drop' | 'unfolded' = 'dock';
      let polarUnfold = 0;

      // Trigger / reset hysteresis for the 1.35s cinematic footer plunge animation
      if (!reduced && finaleRect) {
        if (!finaleTriggered && finaleRect.top <= vh * 0.88) {
          finaleTriggered = true;
          finaleStartSec = nowSec;
          hasImpacted = false;
          secondarySplashFired = false;
          lakeSettled = false;
          lakeDrawnSettledTheme = '';
        } else if (finaleTriggered && finaleRect.top > vh * 1.04) {
          finaleTriggered = false;
          hasImpacted = false;
          secondarySplashFired = false;
          lakeSettled = false;
          lakeDrawnSettledTheme = '';
        }
      }

      if (reduced) {
        nextPhase = 'dock';
        x = dockX;
        y = dockY;
        scale = isMobile ? 0.42 : 0.48;
        teardropFactor = 0;
        orbOpacity = 1;
        polarUnfold = 1;
      } else if (finaleTriggered) {
        if (popoverOpenRef.current) setPopoverOpen(false);

        const elapsed = Math.max(0, nowSec - finaleStartSec);
        const animT = clamp01(elapsed / FINALE_ANIM_DUR);
        const baseDockScale = isMobile ? 0.42 : 0.48;
        const giantDropScale = isMobile ? 0.82 : 1.04;

        // Apex right above the center of the footer lake
        const apexX = impactX;
        const apexY = Math.max(88, Math.min(dockY - 36, (finaleRect?.top ?? vh * 0.65) - 24));

        if (animT < 0.28) {
          // Stage 1 (0.00s -> 0.38s): Glide gracefully from right dock to center apex while forming full teardrop
          const u = easeOutCubic(animT / 0.28);
          const ctrlX = dockX - (dockX - apexX) * 0.32;
          const ctrlY = Math.min(dockY, apexY) - 42;
          const inv = 1 - u;
          x = inv * inv * dockX + 2 * inv * u * ctrlX + u * u * apexX;
          y = inv * inv * dockY + 2 * inv * u * ctrlY + u * u * apexY;
          scale = baseDockScale + (giantDropScale * 0.9 - baseDockScale) * u;
          teardropFactor = u * 0.85;
          stretchX = 1 + 0.04 * Math.sin(u * Math.PI);
          stretchY = 1 - 0.04 * Math.sin(u * Math.PI);
          nextPhase = 'drop';
          orbOpacity = 1;
          polarUnfold = 0;
        } else if (animT < 0.53) {
          // Stage 2 (0.38s -> 0.72s): True gravity-accelerated vertical plunge from center into the lake
          const u = (animT - 0.28) / 0.25;
          const grav = u ** 2.35;
          x = apexX;
          y = apexY + (impactY - apexY) * grav;
          scale = giantDropScale * (0.9 + 0.12 * u);
          plungeIntensity = clamp01(u * 1.15);
          teardropFactor = 0.85 + 0.15 * u;
          stretchX = 1 - 0.14 * plungeIntensity;
          stretchY = 1 + 0.22 * plungeIntensity;
          nextPhase = 'drop';
          orbOpacity = u > 0.84 ? clamp01(1 - (u - 0.84) / 0.16) : 1;
          polarUnfold = 0;
        } else {
          // Stage 3 (0.72s -> 1.35s): Heavy impact crater + WebGL 2D lake wave splash + Polar Earth surge
          nextPhase = 'unfolded';
          orbOpacity = 0;
          x = impactX;
          y = impactY;
          if (!hasImpacted) {
            hasImpacted = true;
            if (lakeGl && finaleRect) {
              const aspect = finaleRect.width / Math.max(1, finaleRect.height);
              lakeGl.addDrop(0.5, 0.45, 0.17, -0.98, aspect);
            }
          } else if (!secondarySplashFired && animT >= 0.62) {
            secondarySplashFired = true;
            if (lakeGl && finaleRect) {
              const aspect = finaleRect.width / Math.max(1, finaleRect.height);
              lakeGl.addDrop(0.5, 0.45, 0.09, 0.68, aspect);
            }
          }
          polarUnfold = clamp01((animT - 0.53) / 0.47);
        }
      } else if (heroLeaveP < 0.98) {
        hasImpacted = false;
        const t = easeInOutCubic(heroLeaveP);
        // Full 03 RELEASE crystal teardrop in Hero -> compact water bead on right dock
        const heroScale = isMobile ? 0.86 : 1.04;
        const dockScale = isMobile ? 0.42 : 0.48;

        const midX = Math.max(heroCenterX, dockX) - 18;
        const midY = (heroCenterY + dockY) * 0.5 + 16;
        const inv = 1 - t;
        x = inv * inv * heroCenterX + 2 * inv * t * midX + t * t * dockX;
        y = inv * inv * heroCenterY + 2 * inv * t * midY + t * t * dockY;
        scale = heroScale + (dockScale - heroScale) * t;
        teardropFactor = 1 - easeInOutCubic(clamp01(heroLeaveP / 0.58));

        const pull = Math.sin(clamp01(heroLeaveP / 0.36) * Math.PI) * (1 - t);
        const breathY = Math.sin(nowSec * 1.9) * 0.018 * (1 - t);
        stretchX = 1 - 0.04 * pull - breathY * 0.6;
        stretchY = 1 + 0.07 * pull + breathY;
        // Aim the teardrop apex naturally toward the phase-lagged upper meniscus cusp
        const aimDeltaX = heroCuspX - heroCenterX;
        const aimTilt = Math.atan2(aimDeltaX, ORB_DROP_R * heroScale * 2.15) * 0.72;
        tiltRad = Math.max(-0.22, Math.min(0.22, aimTilt - swayVel * 0.0012)) * (1 - t);

        nextPhase = heroLeaveP < 0.3 ? 'hero' : 'dock';
        orbOpacity = 1;
        polarUnfold = 0;
      } else {
        hasImpacted = false;
        nextPhase = 'dock';
        x = dockX;
        y = dockY;
        scale = isMobile ? 0.42 : 0.48;
        teardropFactor = 0;
        orbOpacity = 1;
        polarUnfold = 0;
      }

      if (phaseRef.current !== nextPhase) {
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
      }

      // Anchor (-50%, -65.74%) aligns (x, y) precisely with the Earth belly center (82, 142) of 164x216 canvas
      orbWrap.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -65.74%) scale(${(scale * stretchX).toFixed(4)}, ${(scale * stretchY).toFixed(4)})`;
      orbWrap.style.opacity = orbOpacity.toFixed(3);
      orbWrap.style.pointerEvents = orbOpacity > 0.2 ? 'auto' : 'none';

      if (orbOpacity > 0.02) {
        const orbCtx = orbCanvas.getContext('2d');
        if (orbCtx) {
          const dpr = orbCanvas.width / ORB_LOGICAL_W;
          orbCtx.save();
          orbCtx.scale(dpr, dpr);
          drawMicroOrb(orbCtx, landDots, rotLon, 0.34, plungeIntensity, teardropFactor, tiltRad, palette);
          orbCtx.restore();
        }
      }

      const polarCanvas = finaleCanvasRef.current;
      if (polarCanvas && (finaleVisible || themeChanged)) {
        const rect = polarCanvas.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const pw = Math.max(1, Math.round(rect.width * dpr));
        const ph = Math.max(1, Math.round(rect.height * dpr));
        const elapsedSinceFinale = finaleTriggered ? Math.max(0, nowSec - finaleStartSec) : 0;
        const shouldSettleNow =
          !reduced &&
          finaleTriggered &&
          elapsedSinceFinale >= FINALE_ANIM_DUR + LAKE_ACTIVE_AFTER_PLUNGE;

        if (shouldSettleNow && !lakeSettled) {
          lakeSettled = true;
        }

        const sizeChanged = pw !== lastPolarW || ph !== lastPolarH;
        if (sizeChanged) {
          lastPolarW = pw;
          lastPolarH = ph;
          lakeDrawnSettledTheme = '';
        }

        // Once settled (<3s after plunge), render one crisp static calm Earth frame and stop WebGL stepping (0% GPU)
        const needStaticRedraw =
          !lakeSettled ||
          sizeChanged ||
          themeChanged ||
          lakeDrawnSettledTheme !== currentTheme;

        if (needStaticRedraw) {
          const splashAgeSec = hasImpacted && !reduced ? elapsedSinceFinale : -1;

          if (lakeGl && offscreenEarth) {
            if (offscreenEarth.width !== pw || offscreenEarth.height !== ph) {
              offscreenEarth.width = pw;
              offscreenEarth.height = ph;
            }
            const oCtx = offscreenEarth.getContext('2d');
            if (oCtx) {
              oCtx.save();
              oCtx.scale(dpr, dpr);
              drawPolarFooterEarth(oCtx, rect.width, rect.height, world, polarUnfold, splashAgeSec, polarSpinDeg, palette);
              oCtx.restore();
            }
            if (!reduced && !lakeSettled) {
              lakeGl.step(0.984);
            } else if (lakeSettled) {
              // Damp remaining heightfield quickly to glass-calm on the final static frame
              for (let s = 0; s < 14; s++) lakeGl.step(0.78);
              lakeDrawnSettledTheme = currentTheme;
            }
            lakeGl.render(offscreenEarth, rect.width, rect.height, palette.isDark);
          } else {
            if (polarCanvas.width !== pw || polarCanvas.height !== ph) {
              polarCanvas.width = pw;
              polarCanvas.height = ph;
            }
            const pCtx = polarCanvas.getContext('2d');
            if (pCtx) {
              pCtx.save();
              pCtx.scale(dpr, dpr);
              drawPolarFooterEarth(pCtx, rect.width, rect.height, world, polarUnfold, splashAgeSec, polarSpinDeg, palette);
              pCtx.restore();
            }
            if (lakeSettled) lakeDrawnSettledTheme = currentTheme;
          }
        }
      }

      if (!reduced) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onResizeOrScroll = () => {
      syncOrbCanvasDpr();
      if (reduced) tick(performance.now());
    };

    const themeObserver = new MutationObserver(() => {
      if (reduced) tick(performance.now());
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    tick(performance.now());
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', onResizeOrScroll, { passive: true });
    if (reduced) {
      window.addEventListener('scroll', onResizeOrScroll, { passive: true });
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      heroGl?.dispose();
      lakeGl?.dispose();
      themeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResizeOrScroll);
      window.removeEventListener('scroll', onResizeOrScroll);
    };
  }, [world, landDots, heroRef, heroCanvasRef, finaleRef, finaleCanvasRef, finaleImpactRef]);

  const isDockInteractive = phase === 'dock' || prefersReducedMotion();

  const handleOrbClick = () => {
    if (phase === 'hero' && !prefersReducedMotion()) {
      const nextSection = document.querySelector('.starter-strip');
      nextSection?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    setPopoverOpen(false);
    setDockRevealed(true);
    requestAgentAssist({ intent: 'general' });
  };

  return (
    <>
      {isDockInteractive && (
        <div
          className="earth-orb-proximity"
          aria-hidden="true"
          onPointerEnter={() => setDockRevealed(true)}
          onPointerLeave={() => {
            if (!popoverOpen) setDockRevealed(false);
          }}
        />
      )}

      <div
        ref={orbWrapRef}
        className={`earth-orb-fixed is-phase-${phase}${dockRevealed || popoverOpen ? ' is-revealed' : ''}`}
      >
        <button
          ref={triggerRef}
          type="button"
          className="earth-orb-trigger"
          aria-label={phase === 'hero' && !prefersReducedMotion() ? '向下浏览 AGISTutor' : '打开 AI 地理助教入口'}
          aria-expanded={isDockInteractive ? popoverOpen : undefined}
          aria-controls={isDockInteractive ? 'agent-orb-popover' : undefined}
          onClick={handleOrbClick}
          onPointerEnter={() => {
            if (isDockInteractive) setDockRevealed(true);
          }}
          onPointerLeave={() => {
            if (isDockInteractive && !popoverOpen) setDockRevealed(false);
          }}
          onFocus={() => {
            if (isDockInteractive) setDockRevealed(true);
          }}
        >
          <canvas ref={orbCanvasRef} className="earth-orb-canvas" />
        </button>
      </div>

      {isDockInteractive && (dockRevealed || popoverOpen) && (
        <div className="earth-orb-dock-ui">
          {!popoverOpen && (
            <div className="earth-orb-hint-pill" aria-hidden="true">
              <span className="earth-orb-dot" />
              <span>AI 助教</span>
            </div>
          )}

          {popoverOpen && (
            <div
              id="agent-orb-popover"
              ref={popoverRef}
              className="earth-orb-popover"
              role="dialog"
              aria-label="AI 地理助教入口"
            >
              <div className="earth-orb-popover-head">
                <div className="earth-orb-popover-title">
                  <span className="earth-orb-dot" />
                  <strong>AI 地理助教</strong>
                </div>
                <span className="earth-orb-status-badge">即将接入</span>
              </div>
              <p className="earth-orb-popover-desc">
                未来将在这里常驻：随时解答地理概念、引导 RustGIS 实操并辅助专题制图。
              </p>
              <div className="earth-orb-popover-actions">
                <a
                  className="earth-orb-action is-primary"
                  href={nextTarget.href}
                  onClick={() => setPopoverOpen(false)}
                >
                  <span>{nextTarget.label.replace(/\s*→\s*$/, '')}</span>
                  <span aria-hidden="true">→</span>
                </a>
                <a
                  className="earth-orb-action"
                  href="#course-route"
                  onClick={(e) => {
                    e.preventDefault();
                    setPopoverOpen(false);
                    document.getElementById('course-route')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <span>浏览 14 门系统路线</span>
                  <span aria-hidden="true">↓</span>
                </a>
                <button
                  type="button"
                  className="earth-orb-action"
                  onClick={() => {
                    setPopoverOpen(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <span>回到页面顶部</span>
                  <span aria-hidden="true">↑</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
