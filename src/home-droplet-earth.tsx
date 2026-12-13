import { useEffect, useMemo, useRef, useState } from 'react';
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
 * Draw the 7:3 Hero liquid ceiling + real Young-Laplace / Bond-number-inspired pendant drop
 * + Plateau-Rayleigh bottom dripping physics on a single crisp Canvas 2D (NO frosted glass).
 * Returns the exact screen-local center (cx, cy) of the pendant drop belly so the micro-globe
 * tracks the physically oscillating droplet with zero drift.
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
  const ceilingY = height * 0.655; // ~66-68% upper darker field -> 7:3 visual split

  // Damped spring recoil when the globe detaches on scroll
  const recoil = easeInOutCubic(clamp01(detachP));
  const volumeScale = 1 - recoil;

  // Base pendant drop geometry (Bond-number pear profile: narrow inflection waist, fuller gravity-weighted belly)
  const baseBellyR = isMobile ? 54 : 68;
  // Volume conservation: vertical stretch slightly narrows waist & elongates belly
  const stretchFactor = 1 + springStretch * 0.14;
  const invSqrtStretch = 1 / Math.sqrt(Math.max(0.75, stretchFactor));

  const bellyR = baseBellyR * Math.max(0.05, volumeScale) * invSqrtStretch;
  const neckLen = (isMobile ? 42 : 56) * Math.max(0, 1 - recoil * 1.1) * stretchFactor;
  const bellyCy = ceilingY + neckLen + bellyR * 0.84 * stretchFactor;
  const bellyBottomY = bellyCy + bellyR * 1.04 * stretchFactor;
  const waistY = ceilingY + neckLen * 0.56;
  const waistHalf = Math.max(2, bellyR * (0.44 - springStretch * 0.05));
  const shoulderSpan = (isMobile ? 145 : 225) * (1 - recoil * 0.35);

  // Build ONE continuous path for the 70% liquid ceiling + seamless pendant drop!
  const traceLiquidProfile = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width, 0);
    ctx.lineTo(width, ceilingY - 6);

    if (volumeScale > 0.04) {
      // Right ceiling edge curving smoothly into the right shoulder & catenoid waist
      const xR0 = Math.min(width, axisX + shoulderSpan);
      const xL0 = Math.max(0, axisX - shoulderSpan);

      ctx.bezierCurveTo(
        xR0 + (width - xR0) * 0.45, ceilingY - 4,
        xR0 + (width - xR0) * 0.15, ceilingY - 1,
        xR0, ceilingY,
      );
      // Right meniscus shoulder -> inflection waist
      ctx.bezierCurveTo(
        axisX + shoulderSpan * 0.46, ceilingY + 3,
        axisX + waistHalf * 1.35, waistY - neckLen * 0.32,
        axisX + waistHalf, waistY,
      );
      // Right waist -> gravity-weighted bulbous pear belly -> bottom apex
      ctx.bezierCurveTo(
        axisX + waistHalf * 0.82, waistY + neckLen * 0.36,
        axisX + bellyR * 1.08, bellyCy - bellyR * 0.46,
        axisX + bellyR * 1.02, bellyCy + bellyR * 0.08,
      );
      ctx.bezierCurveTo(
        axisX + bellyR * 0.96, bellyCy + bellyR * 0.68,
        axisX + bellyR * 0.48, bellyBottomY,
        axisX, bellyBottomY,
      );
      // Bottom apex -> left bulbous belly -> left waist
      ctx.bezierCurveTo(
        axisX - bellyR * 0.48, bellyBottomY,
        axisX - bellyR * 0.96, bellyCy + bellyR * 0.68,
        axisX - bellyR * 1.02, bellyCy + bellyR * 0.08,
      );
      ctx.bezierCurveTo(
        axisX - bellyR * 1.08, bellyCy - bellyR * 0.46,
        axisX - waistHalf * 0.82, waistY + neckLen * 0.36,
        axisX - waistHalf, waistY,
      );
      // Left waist -> left meniscus shoulder -> left edge
      ctx.bezierCurveTo(
        axisX - waistHalf * 1.35, waistY - neckLen * 0.32,
        axisX - shoulderSpan * 0.46, ceilingY + 3,
        xL0, ceilingY,
      );
      ctx.bezierCurveTo(
        xL0 * 0.72, ceilingY - 2,
        xL0 * 0.35, ceilingY - 6,
        0, ceilingY - 8,
      );
    } else {
      // Recoiled calm liquid horizon with gentle damped surface wave
      const wave = Math.sin(nowSec * 3.2) * 3 * (1 - clamp01((detachP - 0.8) / 0.2));
      ctx.bezierCurveTo(
        width * 0.75, ceilingY - 4 + wave,
        width * 0.35, ceilingY - 6 - wave,
        0, ceilingY - 8,
      );
    }
    ctx.closePath();
  };

  // Fill upper 70% liquid field + fused pendant drop
  const canopyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(ceilingY + 180, bellyBottomY));
  canopyGrad.addColorStop(0, palette.canopyTop);
  canopyGrad.addColorStop(0.58, palette.canopyMid);
  canopyGrad.addColorStop(1, palette.canopyBottom);

  traceLiquidProfile();
  ctx.fillStyle = canopyGrad;
  ctx.fill();

  // Soft contact gravity shadow beneath the pendant drop in the bright lower 30%
  if (volumeScale > 0.15) {
    const shadowY = Math.min(height - 14, bellyBottomY + (isMobile ? 48 : 58));
    const shadowRx = bellyR * 0.82 * volumeScale;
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

  // Optical internal liquid shading (clipped cleanly inside the continuous liquid contour — NO frosted glass!)
  if (volumeScale > 0.12) {
    ctx.save();
    traceLiquidProfile();
    ctx.clip();

    // Subtle internal water depth & bottom caustic bounce inside the pear belly
    const bellyGrad = ctx.createRadialGradient(
      axisX - bellyR * 0.26,
      bellyCy - bellyR * 0.32,
      bellyR * 0.06,
      axisX,
      bellyCy,
      bellyR * 1.15,
    );
    bellyGrad.addColorStop(0, palette.isDark ? 'rgba(45, 212, 191, 0.12)' : 'rgba(255, 255, 255, 0.65)');
    bellyGrad.addColorStop(0.65, 'rgba(255, 255, 255, 0)');
    bellyGrad.addColorStop(1, palette.dropCaustic);
    ctx.fillStyle = bellyGrad;
    ctx.beginPath();
    ctx.arc(axisX, bellyCy, bellyR * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Crisp curved optical specular highlight on the upper-left neck/shoulder of the drop
    ctx.strokeStyle = palette.dropHighlight;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(axisX, bellyCy, bellyR * 0.84, Math.PI * 1.12, Math.PI * 1.38);
    ctx.stroke();

    // Subtle lower rim internal caustic arc
    ctx.strokeStyle = palette.dropHighlight;
    ctx.globalAlpha = palette.isDark ? 0.35 : 0.72;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(axisX, bellyCy + 2, bellyR * 0.86, Math.PI * 0.24, Math.PI * 0.76);
    ctx.stroke();

    ctx.restore();
  }

  // Crisp surface-tension meniscus rim stroke along the entire 7:3 boundary + pendant drop
  ctx.save();
  traceLiquidProfile();
  const rimGrad = ctx.createLinearGradient(0, ceilingY, width, ceilingY);
  rimGrad.addColorStop(0, 'rgba(15, 118, 110, 0.05)');
  rimGrad.addColorStop(0.54, 'rgba(15, 118, 110, 0.15)');
  rimGrad.addColorStop(isMobile ? 0.67 : 0.7, palette.canopyRim);
  rimGrad.addColorStop(0.84, 'rgba(15, 118, 110, 0.12)');
  rimGrad.addColorStop(1, 'rgba(15, 118, 110, 0.04)');
  ctx.strokeStyle = rimGrad;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // --- REAL PLATEAU-RAYLEIGH DRIPPING AT THE BOTTOM APEX OF THE PENDANT DROP ---
  if (volumeScale > 0.45 && !reduced) {
    const cycleDur = 3.2; // seconds per drop
    const t = (nowSec % cycleDur) / cycleDur;
    const apexX = axisX;
    const apexY = bellyBottomY - 1.5;
    const fallDist = Math.max(46, Math.min(height - apexY - 14, isMobile ? 96 : 112));
    const dropAlpha = clamp01((volumeScale - 0.45) / 0.35);

    ctx.save();
    ctx.globalAlpha = dropAlpha;

    if (t < 0.52) {
      // Phase 1 & 2: Pendant micro-drop swells from apex and thins its liquid filament (r_neck ~ (1-u)^(2/3))
      const u = t / 0.52;
      const swell = easeOutCubic(Math.min(1, u / 0.68));
      const pinch = clamp01((u - 0.55) / 0.45);
      const rBead = (2.6 + 3.4 * swell) * (1 - 0.08 * pinch);
      const neckH = 4 + 22 * (u ** 1.45);
      const beadCy = apexY + neckH + rBead * 0.4;
      // Inviscid pinch-off scaling law: filament waist thins rapidly to 0
      const filamentHalf = Math.max(0.45, rBead * 0.62 * ((1 - pinch) ** 0.68));
      const baseHalf = rBead * 1.45 * (1 - 0.35 * pinch);

      ctx.beginPath();
      ctx.moveTo(apexX - baseHalf, apexY);
      ctx.bezierCurveTo(
        apexX - baseHalf * 0.5, apexY + neckH * 0.25,
        apexX - filamentHalf, apexY + neckH * 0.62,
        apexX - filamentHalf, apexY + neckH * 0.78,
      );
      ctx.bezierCurveTo(
        apexX - rBead * 1.05, beadCy - rBead * 0.35,
        apexX - rBead * 1.02, beadCy + rBead * 0.75,
        apexX, beadCy + rBead * 1.05,
      );
      ctx.bezierCurveTo(
        apexX + rBead * 1.02, beadCy + rBead * 0.75,
        apexX + rBead * 1.05, beadCy - rBead * 0.35,
        apexX + filamentHalf, apexY + neckH * 0.78,
      );
      ctx.bezierCurveTo(
        apexX + filamentHalf, apexY + neckH * 0.62,
        apexX + baseHalf * 0.5, apexY + neckH * 0.25,
        apexX + baseHalf, apexY,
      );
      ctx.closePath();

      ctx.fillStyle = palette.dripFill;
      ctx.fill();
      ctx.strokeStyle = palette.dripRim;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Tiny crisp specular dot inside the swelling bead
      ctx.fillStyle = palette.dropHighlight;
      ctx.beginPath();
      ctx.arc(apexX - rBead * 0.3, beadCy - rBead * 0.15, Math.max(0.9, rBead * 0.24), 0, Math.PI * 2);
      ctx.fill();
    } else if (t < 0.8) {
      // Phase 3: Detached drop in real gravity free-fall (y = y0 + v0*u + 0.5*g*u^2) + damped capillary oscillation
      const u = (t - 0.52) / 0.28;
      const startY = apexY + 26;
      const y = startY + (fallDist - 26) * (0.18 * u + 0.82 * u * u);
      const rBase = 5.4;
      // Prolate/oblate capillary oscillation after pinch-off
      const osc = Math.exp(-u * 3.2) * Math.cos(u * Math.PI * 3.5) * 0.22;
      const rx = rBase * (1 - osc * 0.75);
      const ry = rBase * (1 + osc + 0.14 * u);

      // Tiny recoiling meniscus nib at apex right after snap
      if (u < 0.26) {
        const rec = 1 - u / 0.26;
        ctx.beginPath();
        ctx.moveTo(apexX - 7 * rec, apexY);
        ctx.quadraticCurveTo(apexX, apexY + 8 * rec * Math.cos(u * 14), apexX + 7 * rec, apexY);
        ctx.fillStyle = palette.dripFill;
        ctx.fill();
      }

      // Sleek falling teardrop
      ctx.beginPath();
      ctx.moveTo(apexX, y - ry * 1.28);
      ctx.bezierCurveTo(
        apexX + rx * 0.78, y - ry * 0.42,
        apexX + rx * 1.06, y + ry * 0.48,
        apexX, y + ry,
      );
      ctx.bezierCurveTo(
        apexX - rx * 1.06, y + ry * 0.48,
        apexX - rx * 0.78, y - ry * 0.42,
        apexX, y - ry * 1.28,
      );
      ctx.closePath();
      ctx.fillStyle = palette.dripFill;
      ctx.fill();
      ctx.strokeStyle = palette.dripRim;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Optical glint
      ctx.fillStyle = palette.dropHighlight;
      ctx.beginPath();
      ctx.arc(apexX - rx * 0.28, y + ry * 0.1, 1.35, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Phase 4: Delicate expanding capillary impact ripple at bottom
      const u = (t - 0.8) / 0.2;
      const hitY = apexY + fallDist;
      for (let k = 0; k < 2; k++) {
        const rk = clamp01((u - k * 0.18) / 0.82);
        if (rk <= 0) continue;
        const rx = 5 + easeOutCubic(rk) * (24 + k * 10);
        const ry = rx * 0.24;
        ctx.strokeStyle = palette.dripRim;
        ctx.globalAlpha = dropAlpha * (1 - rk) * (k === 0 ? 0.65 : 0.35);
        ctx.lineWidth = 1.15 - rk * 0.5;
        ctx.beginPath();
        ctx.ellipse(apexX, hitY, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  return {
    dropCenterX: axisX,
    dropCenterY: bellyCy,
    bellyR,
  };
}

/** Draw the micro-globe orb (Hero -> Right Agent dock -> Heavy Footer Plunge) */
function drawMicroOrb(
  ctx: CanvasRenderingContext2D,
  size: number,
  dots: LandDot[],
  rotLonRad: number,
  tiltLatRad: number,
  plungeIntensity: number,
  palette: Palette,
) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;

  ctx.clearRect(0, 0, size, size);

  // Soft studio outer halo (intensifies slightly during heavy lake plunge)
  const haloR = r * (1.14 + plungeIntensity * 0.1);
  const halo = ctx.createRadialGradient(cx, cy, r * 0.82, cx, cy, haloR);
  halo.addColorStop(0, palette.haloInner);
  halo.addColorStop(1, palette.haloOuter);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloR, 0, Math.PI * 2);
  ctx.fill();

  const body = ctx.createRadialGradient(cx - r * 0.28, cy - r * 0.3, r * 0.08, cx, cy, r);
  body.addColorStop(0, palette.sphereBg);
  body.addColorStop(1, palette.sphereEdge);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.strokeStyle = palette.graticule;
  ctx.lineWidth = Math.max(0.75, size * 0.008);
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
        const px = cx + x0 * r;
        const py = cy - y1 * r;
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
        const px = cx + x0 * r;
        const py = cy - y1 * r;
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

  const dotRadius = Math.max(0.85, size * 0.0125);
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    const lam = d.lonRad + rotLonRad;
    const x0 = d.cosLat * Math.sin(lam);
    const y0 = d.sinLat;
    const z0 = d.cosLat * Math.cos(lam);
    const y1 = y0 * cosT - z0 * sinT;
    const z1 = y0 * sinT + z0 * cosT;
    if (z1 <= 0.04) continue;

    const px = cx + x0 * r;
    const py = cy - y1 * r;
    ctx.globalAlpha = 0.26 + 0.74 * Math.min(1, z1 * 1.15);
    ctx.fillStyle = d.latRad > 0.85 ? palette.dotAccent : palette.dotColor;
    ctx.beginPath();
    ctx.arc(px, py, dotRadius * (0.72 + 0.36 * z1), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const spec = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.34, r * 0.02, cx - r * 0.28, cy - r * 0.28, r * 0.56);
  spec.addColorStop(0, palette.isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.82)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  ctx.strokeStyle = palette.sphereRim;
  ctx.lineWidth = Math.max(1.1, size * 0.013);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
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
  return (
    <section className="hero-stage" ref={heroRef} aria-label="AGISTutor 首屏">
      {/* Single physics-driven 7:3 liquid ceiling + pendant drop + Plateau-Rayleigh drip canvas */}
      <canvas ref={heroCanvasRef} className="hero-physics-canvas" aria-hidden="true" />

      <div className="hero-stage-inner">
        <div className="hero-copy-col">
          <h1>AGISTutor</h1>
          <p className="hero-audience">面向高校地理、测绘与 GIS 学习者</p>
          <p className="hero-subtitle">在浏览器里建立空间直觉，也把每一次空间分析亲手做出来。</p>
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

    // Damped spring-mass physics state for the Hero pendant drop
    let springStretch = 0;
    let springVel = 0;
    let swayX = 0;
    let swayVel = 0;
    let targetSwayX = 0;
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

    const ORB_LOGICAL = 148;
    const syncOrbCanvasDpr = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const px = Math.round(ORB_LOGICAL * dpr);
      if (orbCanvas.width !== px || orbCanvas.height !== px) {
        orbCanvas.width = px;
        orbCanvas.height = px;
      }
    };
    syncOrbCanvasDpr();

    const onPointerMove = (e: PointerEvent) => {
      if (reduced || window.innerWidth <= 860) return;
      const heroRect = heroRef.current?.getBoundingClientRect();
      if (heroRect && heroRect.bottom > 0) {
        const axisX = heroRect.width * 0.7;
        const dx = e.clientX - axisX;
        targetSwayX = Math.max(-14, Math.min(14, dx * 0.032));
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
        const idleBreath = Math.sin(nowSec * 1.9) * 0.18 + Math.sin(nowSec * 3.8) * 0.05;
        const targetStretch = idleBreath + clamp01(heroLeaveP / 0.32) * 1.15;
        // Spring-damper integration: F = k*(target - x) - c*v
        const k = 42;
        const c = 6.2;
        springVel += ((targetStretch - springStretch) * k - springVel * c + scrollImpulse * 18) * dt;
        springStretch = Math.max(-0.5, Math.min(1.8, springStretch + springVel * dt));

        // Gentle horizontal sway spring
        swayVel += ((targetSwayX - swayX) * 26 - swayVel * 5.4) * dt;
        swayX += swayVel * dt;
      }

      // Render Hero unified WebGL SDF pendant drop & drip (or graceful 2D fallback)
      let heroCenterX = vw * (isMobile ? 0.67 : 0.7);
      let heroCenterY = vh * 0.8;
      if (heroCanvas && heroRect && (heroVisible || themeChanged)) {
        const detachP = reduced ? 0 : clamp01(heroLeaveP / 0.34);
        const recoil = easeInOutCubic(detachP);
        const volume = 1 - recoil;

        if (heroGl) {
          const w = heroRect.width;
          const h = heroRect.height;
          const axisX = w * (isMobile ? 0.67 : 0.7) + (reduced ? 0 : swayX * volume);
          const ceilingY = h * 0.665;
          const stretchFactor = 1 + (reduced ? 0 : springStretch * 0.14);
          const dropR = (isMobile ? 54 : 68) * Math.max(0.01, volume) / Math.sqrt(Math.max(0.75, stretchFactor));
          // Deeply fused into the 7:3 liquid boundary ("垂垂欲滴"), stretching out as scroll begins
          const pullExtra = (1 - volume) * (isMobile ? 28 : 38);
          const neckLen = ((isMobile ? 10 : 14) + pullExtra) * volume * stretchFactor;
          const dropY = ceilingY + neckLen + dropR * 0.54 * stretchFactor;
          const neckK = (isMobile ? 61 : 81) * (volume ** 0.85);

          // Unified SDF drip cycle: emerges organically from the main drop belly via smin!
          let dripY = dropY + dropR * 0.4;
          let dripR = 0;
          let dripK = 0;
          let rippleT = 0;
          const rippleY = Math.min(h - 14, dropY + dropR * 1.92);

          if (!reduced && volume > 0.48) {
            const cycleDur = 3.2;
            const ct = (nowSec % cycleDur) / cycleDur;
            const alphaScale = clamp01((volume - 0.48) / 0.35);
            if (ct < 0.5) {
              const u = ct / 0.5;
              const pinch = clamp01((u - 0.68) / 0.32);
              dripY = dropY + dropR * (0.72 + 0.68 * (u ** 1.35));
              dripR = (3.5 + 4.8 * easeOutCubic(Math.min(1, u * 1.4))) * alphaScale;
              dripK = (26 * (1 - 0.78 * pinch)) * alphaScale;
            } else if (ct < 0.8) {
              const u = (ct - 0.5) / 0.3;
              const startY = dropY + dropR * 1.4;
              dripY = startY + (rippleY - startY) * (0.18 * u + 0.82 * u * u);
              dripR = 6.8 * alphaScale * (1 - 0.18 * u);
              dripK = Math.max(0, 5 * (1 - u * 4.5));
            } else {
              rippleT = (ct - 0.8) / 0.2;
              dripR = 0;
              dripK = 0;
            }
          }

          heroGl.render({
            width: w,
            height: h,
            ceilingY,
            dropX: axisX,
            dropY,
            dropR,
            neckK,
            dripX: axisX,
            dripY,
            dripR,
            dripK,
            rippleY,
            rippleT,
            volume,
            isDark: palette.isDark,
            time: nowSec,
          });
          heroCenterX = heroRect.left + axisX;
          heroCenterY = heroRect.top + dropY;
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
      let scale = isMobile ? 0.32 : 0.37;
      let stretchX = 1;
      let stretchY = 1;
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
        scale = isMobile ? 0.32 : 0.37;
        orbOpacity = 1;
        polarUnfold = 1;
      } else if (finaleTriggered) {
        if (popoverOpenRef.current) setPopoverOpen(false);

        const elapsed = Math.max(0, nowSec - finaleStartSec);
        const animT = clamp01(elapsed / FINALE_ANIM_DUR);
        const baseDockScale = isMobile ? 0.32 : 0.37;
        const giantDropScale = isMobile ? 0.76 : 0.96;

        // Apex right above the center of the footer lake
        const apexX = impactX;
        const apexY = Math.max(88, Math.min(dockY - 36, (finaleRect?.top ?? vh * 0.65) - 24));

        if (animT < 0.28) {
          // Stage 1 (0.00s -> 0.38s): Glide gracefully from right dock to center apex while enlarging
          const u = easeOutCubic(animT / 0.28);
          const ctrlX = dockX - (dockX - apexX) * 0.32;
          const ctrlY = Math.min(dockY, apexY) - 42;
          const inv = 1 - u;
          x = inv * inv * dockX + 2 * inv * u * ctrlX + u * u * apexX;
          y = inv * inv * dockY + 2 * inv * u * ctrlY + u * u * apexY;
          scale = baseDockScale + (giantDropScale * 0.9 - baseDockScale) * u;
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
          stretchX = 1 - 0.18 * plungeIntensity;
          stretchY = 1 + 0.36 * plungeIntensity;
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
        // Compact micro-globe nestled right inside the pendant drop belly
        const heroScale = isMobile ? 0.42 : 0.52;
        const dockScale = isMobile ? 0.32 : 0.37;

        const midX = Math.max(heroCenterX, dockX) - 18;
        const midY = (heroCenterY + dockY) * 0.5 + 16;
        const inv = 1 - t;
        x = inv * inv * heroCenterX + 2 * inv * t * midX + t * t * dockX;
        y = inv * inv * heroCenterY + 2 * inv * t * midY + t * t * dockY;
        scale = heroScale + (dockScale - heroScale) * t;

        const pull = Math.sin(clamp01(heroLeaveP / 0.36) * Math.PI) * (1 - t);
        stretchX = 1 - 0.05 * pull;
        stretchY = 1 + 0.09 * pull;

        nextPhase = heroLeaveP < 0.3 ? 'hero' : 'dock';
        orbOpacity = 1;
        polarUnfold = 0;
      } else {
        hasImpacted = false;
        nextPhase = 'dock';
        x = dockX;
        y = dockY;
        scale = isMobile ? 0.32 : 0.37;
        orbOpacity = 1;
        polarUnfold = 0;
      }

      if (phaseRef.current !== nextPhase) {
        phaseRef.current = nextPhase;
        setPhase(nextPhase);
      }

      orbWrap.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${(scale * stretchX).toFixed(4)}, ${(scale * stretchY).toFixed(4)})`;
      orbWrap.style.opacity = orbOpacity.toFixed(3);
      orbWrap.style.pointerEvents = orbOpacity > 0.2 ? 'auto' : 'none';

      if (orbOpacity > 0.02) {
        const orbCtx = orbCanvas.getContext('2d');
        if (orbCtx) {
          const dpr = orbCanvas.width / ORB_LOGICAL;
          orbCtx.save();
          orbCtx.scale(dpr, dpr);
          drawMicroOrb(orbCtx, ORB_LOGICAL, landDots, rotLon, 0.34, plungeIntensity, palette);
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
    setPopoverOpen((v) => !v);
    setDockRevealed(true);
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
