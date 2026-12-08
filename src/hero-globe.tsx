import createGlobe, { type Globe } from 'cobe';
import { useEffect, useRef, useState } from 'react';
import { getLocale } from './i18n';
import { prefersReducedMotion } from './motion';

type LatLng = [number, number];
type Vec3 = [number, number, number];

interface CityNode {
  name: string;
  enName: string;
  coordLabel: string;
  location: LatLng;
  isChina?: boolean;
}

const CITIES: readonly CityNode[] = [
  { name: '北京', enName: 'Beijing', coordLabel: '39.9°N 116.4°E', location: [39.9, 116.4], isChina: true },
  { name: '上海', enName: 'Shanghai', coordLabel: '31.2°N 121.5°E', location: [31.2, 121.5], isChina: true },
  { name: '武汉', enName: 'Wuhan', coordLabel: '30.6°N 114.3°E', location: [30.6, 114.3], isChina: true },
  { name: '成都', enName: 'Chengdu', coordLabel: '30.7°N 104.1°E', location: [30.7, 104.1], isChina: true },
  { name: '东京', enName: 'Tokyo', coordLabel: '35.7°N 139.7°E', location: [35.7, 139.7] },
  { name: '新加坡', enName: 'Singapore', coordLabel: '1.4°N 103.8°E', location: [1.35, 103.8] },
  { name: '悉尼', enName: 'Sydney', coordLabel: '33.9°S 151.2°E', location: [-33.9, 151.2] },
  { name: '苏黎世', enName: 'Zurich', coordLabel: '47.4°N 8.5°E', location: [47.4, 8.5] },
  { name: '伦敦', enName: 'London', coordLabel: '51.5°N 0.1°W', location: [51.5, -0.1] },
  { name: '内罗毕', enName: 'Nairobi', coordLabel: '1.3°S 36.8°E', location: [-1.3, 36.8] },
  { name: 'UC Davis', enName: 'UC Davis', coordLabel: '38.5°N 121.7°W', location: [38.5, -121.7] },
  { name: '雷克雅未克', enName: 'Reykjavik', coordLabel: '64.1°N 21.9°W', location: [64.1, -21.9] },
  { name: '圣保罗', enName: 'São Paulo', coordLabel: '23.6°S 46.6°W', location: [-23.55, -46.63] },
  { name: '开普敦', enName: 'Cape Town', coordLabel: '33.9°S 18.4°E', location: [-33.92, 18.42] },
];

// Restrained cartographic palette: primary teal + subtle ice-cyan + warm amber accent
const DARK_HEX = ['#2dd4bf', '#5eead4', '#38bdf8', '#f59e0b'];
const LIGHT_HEX = ['#0f766e', '#0d9488', '#0284c7', '#b45309'];

const COBE_SCALE = 1.06;
const HERO_INITIAL_SCALE = 1.48;
const HERO_FLAT_ACT1_SCALE = 1.0;
const HERO_DOCK_SCALE = 0.68;
const SPHERE_RADIUS = 0.8;

const TRAVEL_DUR = 1.55;
const ARRIVE_DUR = 0.95;
const PAUSE_DUR = 0.45;
const CYCLE_DUR = TRAVEL_DUR + ARRIVE_DUR + PAUSE_DUR;

interface SignalPulse {
  fromIdx: number;
  toIdx: number;
  colorIdx: number;
  elapsed: number;
}

interface ProjectedPt {
  x: number;
  y: number;
  lon: number;
  depth: number;
  visible: boolean;
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Matches COBE 2.1.0 internal K([lat, lng]) exactly */
function latLngToUnitVec3([lat, lng]: LatLng): Vec3 {
  const r = (lat * Math.PI) / 180;
  const a = (lng * Math.PI) / 180 - Math.PI;
  const c = Math.cos(r);
  return [-c * Math.cos(a), Math.sin(r), c * Math.sin(a)];
}

function slerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-4) return b;
  const sinO = Math.sin(omega);
  const s0 = Math.sin((1 - t) * omega) / sinO;
  const s1 = Math.sin(t * omega) / sinO;
  return [
    a[0] * s0 + b[0] * s1,
    a[1] * s0 + b[1] * s1,
    a[2] * s0 + b[2] * s1,
  ];
}

function angularDist(a: LatLng, b: LatLng): number {
  const va = latLngToUnitVec3(a);
  const vb = latLngToUnitVec3(b);
  const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  return Math.acos(dot);
}

/** Exact replica of COBE 2.1.0 projection math supporting flatten in [0, 1] */
function projectCobePoint(
  unitVec: Vec3,
  elevation: number,
  phi: number,
  theta: number,
  flatten: number,
  width: number,
  height: number,
): ProjectedPt {
  const r = SPHERE_RADIUS + elevation;
  const vx = unitVec[0] * r;
  const vy = unitVec[1] * r;
  const vz = unitVec[2] * r;

  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const rx = cosP * vx + sinP * vz;
  const ry = vy;
  const rz = cosP * vz - sinP * vx;

  const c = Math.max(1 - flatten, 0.01);
  const o = SPHERE_RADIUS / c;
  const th = theta * c;
  const cosT = Math.cos(th);
  const sinT = Math.sin(th);

  const s = Math.hypot(rx, ry, rz);
  const lon = Math.atan2(rx, rz);
  const lat = Math.asin(Math.max(-1, Math.min(1, ry / s)));
  const vAng = c * lat;
  const dAng = c * lon;
  const A = o + s - SPHERE_RADIUS;

  const h = Math.cos(vAng) * Math.sin(dAng) * A;
  const m = Math.sin(vAng) * A;
  const g = Math.cos(vAng) * Math.cos(dAng) * A;
  const b = cosT * m - sinT * (g + SPHERE_RADIUS - o);

  const aspect = width / height;
  const aSpan = Math.sin(Math.min(c * Math.PI, Math.PI / 2)) / c;
  const oSpan = Math.sin((c * Math.PI) / 2) / c;
  const E = (COBE_SCALE * Math.min(aspect / aSpan, 1 / oSpan)) / Math.min(aspect, 1);

  const x = ((h / aspect) * E + 1) * 0.5 * width;
  const y = (-b * E + 1) * 0.5 * height;
  const depth = sinT * m + cosT * g;
  const visible =
    (depth >= 0 || Math.hypot(h, b - sinT * (o - SPHERE_RADIUS)) >= o) &&
    (c >= 0.5 || Math.abs(lon) <= Math.PI);

  return { x, y, lon, depth: depth / Math.max(0.001, o), visible };
}

function pickPair(
  phi: number,
  theta: number,
  flatten: number,
  width: number,
  height: number,
  avoidFrom: number,
  avoidTo: number,
): [number, number] {
  const visible = CITIES.map((c, i) => ({ c, i })).filter(({ c }) => {
    const pt = projectCobePoint(latLngToUnitVec3(c.location), 0, phi, theta, flatten, width, height);
    return pt.visible && (flatten > 0.55 || pt.depth > 0.14);
  });
  const pool = visible.length >= 2 ? visible : CITIES.map((c, i) => ({ c, i }));
  const chinaVisible = pool.filter(({ c }) => c.isChina);

  const candidates: [number, number][] = [];
  for (const a of pool) {
    for (const b of pool) {
      if (a.i === b.i) continue;
      if (a.i === avoidFrom && b.i === avoidTo) continue;
      const d = angularDist(a.c.location, b.c.location);
      if (d > 0.32 && d < 2.25) {
        candidates.push([a.i, b.i]);
      }
    }
  }
  if (chinaVisible.length > 0) {
    const chinaPairs = candidates.filter(([fi, ti]) => CITIES[fi].isChina || CITIES[ti].isChina);
    if (chinaPairs.length > 0 && Math.random() < 0.7) {
      return chinaPairs[Math.floor(Math.random() * chinaPairs.length)];
    }
  }
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  return [0, 8];
}

/** Hairline Swiss cartographic graticule + latitude/longitude ticks fading in during 2D unroll */
function drawFlatGraticule(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  phi: number,
  theta: number,
  flatten: number,
  isDark: boolean,
) {
  const gridOpacity = Math.max(0, Math.min(1, (flatten - 0.18) / 0.58));
  if (gridOpacity <= 0.005) return;

  const baseColor = isDark ? 'rgba(148, 163, 184,' : 'rgba(15, 23, 42,';
  const accentColor = isDark ? 'rgba(45, 212, 191,' : 'rgba(15, 118, 110,';

  ctx.save();
  // Parallels: equator (0), tropics (+/-23.5), high-lat (+/-60)
  const parallels: { lat: number; major?: boolean; dashed?: boolean; label?: string }[] = [
    { lat: 60, label: '60°N' },
    { lat: 23.5, dashed: true },
    { lat: 0, major: true, label: '0° EQ' },
    { lat: -23.5, dashed: true },
    { lat: -60, label: '60°S' },
  ];

  for (const par of parallels) {
    ctx.beginPath();
    let started = false;
    let prevLon = 0;
    let rightMostX = -Infinity;
    let rightMostY = 0;

    for (let lng = -180; lng <= 180; lng += 5) {
      const pt = projectCobePoint(latLngToUnitVec3([par.lat, lng]), 0, phi, theta, flatten, width, height);
      if (!pt.visible || (started && Math.abs(pt.lon - prevLon) > Math.PI * 0.9)) {
        started = false;
      }
      if (pt.visible) {
        if (!started) {
          ctx.moveTo(pt.x, pt.y);
          started = true;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
        prevLon = pt.lon;
        if (pt.x > rightMostX && pt.x < width - 54) {
          rightMostX = pt.x;
          rightMostY = pt.y;
        }
      }
    }

    ctx.setLineDash(par.dashed ? [3, 5] : []);
    ctx.strokeStyle = par.major
      ? `${accentColor}${(0.22 * gridOpacity).toFixed(3)})`
      : `${baseColor}${((par.dashed ? 0.075 : 0.11) * gridOpacity).toFixed(3)})`;
    ctx.lineWidth = par.major ? 0.9 : 0.65;
    ctx.stroke();

    if (par.label && rightMostX > 0 && gridOpacity > 0.35) {
      ctx.setLineDash([]);
      ctx.font = '500 10px "IBM Plex Mono", Consolas, monospace';
      ctx.fillStyle = par.major
        ? `${accentColor}${(0.72 * gridOpacity).toFixed(3)})`
        : `${baseColor}${(0.46 * gridOpacity).toFixed(3)})`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(par.label, rightMostX + 8, rightMostY);
    }
  }

  // Meridians: prime meridian (0) + every 60 degrees (clamped to +/-72 deg to avoid polar seam ticks)
  const meridians: { lng: number; label: string; isPrime?: boolean }[] = [
    { lng: -120, label: '120°W' },
    { lng: -60, label: '60°W' },
    { lng: 0, label: '0°', isPrime: true },
    { lng: 60, label: '60°E' },
    { lng: 120, label: '120°E' },
  ];

  ctx.setLineDash([]);
  for (const mer of meridians) {
    ctx.beginPath();
    let started = false;
    let prevLon = 0;
    let bottomPt: ProjectedPt | null = null;

    for (let lat = -70; lat <= 70; lat += 5) {
      const pt = projectCobePoint(latLngToUnitVec3([lat, mer.lng]), 0, phi, theta, flatten, width, height);
      if (!pt.visible || Math.abs(pt.lon) > Math.PI * 0.96 || (started && Math.abs(pt.lon - prevLon) > Math.PI * 0.8)) {
        started = false;
        continue;
      }
      if (!started) {
        ctx.moveTo(pt.x, pt.y);
        started = true;
      } else {
        ctx.lineTo(pt.x, pt.y);
      }
      prevLon = pt.lon;
      if (lat === -70) bottomPt = pt;
    }

    ctx.strokeStyle = mer.isPrime
      ? `${accentColor}${(0.19 * gridOpacity).toFixed(3)})`
      : `${baseColor}${(0.075 * gridOpacity).toFixed(3)})`;
    ctx.lineWidth = mer.isPrime ? 0.85 : 0.6;
    ctx.stroke();

    // Subtle longitude degree tick below each visible meridian
    if (bottomPt && gridOpacity > 0.4 && bottomPt.x > 42 && bottomPt.x < width - 52 && bottomPt.y < height - 18) {
      ctx.font = '500 9.5px "IBM Plex Mono", Consolas, monospace';
      ctx.fillStyle = mer.isPrime
        ? `${accentColor}${(0.72 * gridOpacity).toFixed(3)})`
        : `${baseColor}${(0.44 * gridOpacity).toFixed(3)})`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(mer.label, bottomPt.x, bottomPt.y + 8);
    }
  }

  ctx.restore();
}

function drawSignalOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number,
  phi: number,
  theta: number,
  flatten: number,
  scrollP: number,
  pulses: SignalPulse[],
  hexPalette: string[],
  isDark: boolean,
  reduced: boolean,
  timeSec: number,
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);

  // 1. Hairline Swiss graticule fading in during 2D unroll
  drawFlatGraticule(ctx, width, height, phi, theta, flatten, isDark);

  // 2. Track active departing/arriving cities for boost glow & ephemeral coordinate callout
  const activeCity = new Map<number, { hex: string; boost: number; labelAlpha: number }>();
  if (!reduced) {
    for (const p of pulses) {
      const hex = hexPalette[p.colorIdx % hexPalette.length];
      if (p.elapsed < 1.0) {
        const k = p.elapsed / 1.0;
        const boost = 1 - k;
        const labelAlpha = Math.sin(Math.min(1, k) * Math.PI);
        const prev = activeCity.get(p.fromIdx);
        if (!prev || boost > prev.boost) {
          activeCity.set(p.fromIdx, { hex, boost, labelAlpha });
        }
      }
      const arriveStart = TRAVEL_DUR * 0.82;
      if (p.elapsed >= arriveStart && p.elapsed < TRAVEL_DUR + ARRIVE_DUR) {
        const k = (p.elapsed - arriveStart) / (TRAVEL_DUR + ARRIVE_DUR - arriveStart);
        const boost = Math.sin(Math.min(1, k) * Math.PI);
        const prev = activeCity.get(p.toIdx);
        if (!prev || boost > prev.boost) {
          activeCity.set(p.toIdx, { hex, boost, labelAlpha: boost });
        }
      }
    }
  }

  // 3. Living breathing city nodes locked to COBE's exact sphere/flat projection
  const baseHex = hexPalette[0];
  const act1TitleVisible = scrollP < 0.34;
  const drawnLabelBoxes: { x0: number; y0: number; x1: number; y1: number }[] = [];

  for (let i = 0; i < CITIES.length; i++) {
    const pt = projectCobePoint(latLngToUnitVec3(CITIES[i].location), 0, phi, theta, flatten, width, height);
    if (!pt.visible) continue;

    // Smooth limb fade on sphere; full clarity on flat map
    const sphereLimb = Math.min(1, Math.max(0, (pt.depth - 0.04) / 0.34));
    const limb = sphereLimb * (1 - flatten) + flatten;
    const limbSmooth = limb * limb * (3 - 2 * limb);
    if (limbSmooth <= 0.01) continue;

    const active = activeCity.get(i);
    const hex = active ? active.hex : baseHex;
    const breathe = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 2.1 + i * 1.17);
    const boost = active ? active.boost : 0;

    // Ambient halo
    const haloRadius = (3.1 + 2.2 * breathe + 3.8 * boost) * (0.75 + 0.25 * limbSmooth);
    const haloAlpha = ((isDark ? 0.16 : 0.11) + 0.12 * breathe + 0.28 * boost) * limbSmooth;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, haloRadius, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(hex, haloAlpha);
    ctx.fill();

    // Crisp core dot
    const coreRadius = (1.55 + 0.5 * breathe + 1.05 * boost) * (0.8 + 0.2 * limbSmooth);
    const coreAlpha = ((isDark ? 0.62 : 0.54) + 0.24 * breathe + 0.34 * boost) * limbSmooth;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, coreRadius, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(hex, Math.min(1, coreAlpha));
    ctx.fill();

    // Ephemeral cartographic coordinate callout:
    // - skips center title safe-zone while Act 1 title is visible
    // - flips left when near right edge to prevent viewport clipping
    // - renders subtle frosted pill backdrop for crisp legibility over any terrain/rim
    if (active && active.labelAlpha > 0.08 && pt.y > 32 && pt.y < height - 28 && pt.x > 36 && pt.x < width - 36) {
      const inCenterTitleZone =
        act1TitleVisible &&
        Math.abs(pt.x - width * 0.5) < width * 0.22 &&
        Math.abs(pt.y - height * 0.5) < height * 0.16;
      if (inCenterTitleZone) continue;

      const alpha = active.labelAlpha * limbSmooth * (isDark ? 0.92 : 0.9);
      ctx.save();
      ctx.font = '600 13px "IBM Plex Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
      const cityText = getLocale() === 'en' ? CITIES[i].enName : CITIES[i].name;
      const cityW = ctx.measureText(cityText).width;
      ctx.font = '500 13px "IBM Plex Mono", Consolas, monospace';
      const coordW = ctx.measureText(CITIES[i].coordLabel).width;

      const padX = 8;
      const boxW = padX * 2 + cityW + 8 + coordW;
      const boxH = 24;
      const flipLeft = pt.x + 12 + boxW > width - 16;
      const bx = flipLeft ? pt.x - 10 - boxW : pt.x + 10;
      const by = pt.y - boxH * 0.5 - 9;

      // Avoid overlapping another currently visible label
      const overlaps = drawnLabelBoxes.some(
        b => !(bx + boxW + 6 < b.x0 || bx > b.x1 + 6 || by + boxH + 4 < b.y0 || by > b.y1 + 4),
      );
      if (overlaps) {
        ctx.restore();
        continue;
      }
      drawnLabelBoxes.push({ x0: bx, y0: by, x1: bx + boxW, y1: by + boxH });

      // Subtle frosted pill backdrop + hairline border
      drawRoundedRect(ctx, bx, by, boxW, boxH, 5);
      ctx.fillStyle = isDark
        ? `rgba(12, 17, 22, ${(0.82 * alpha).toFixed(3)})`
        : `rgba(244, 246, 248, ${(0.86 * alpha).toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = isDark
        ? `rgba(148, 163, 184, ${(0.22 * alpha).toFixed(3)})`
        : `rgba(15, 23, 42, ${(0.12 * alpha).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.stroke();

      // Hairline leader tick from node dot to label pill
      ctx.beginPath();
      ctx.moveTo(pt.x + (flipLeft ? -3 : 3), pt.y - 2);
      ctx.lineTo(flipLeft ? bx + boxW : bx, by + boxH * 0.5);
      ctx.strokeStyle = hexToRgba(hex, alpha * 0.55);
      ctx.lineWidth = 0.8;
      ctx.stroke();

      const textY = by + boxH * 0.5 + 0.5;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '600 13px "IBM Plex Sans", "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillStyle = isDark
        ? `rgba(237, 242, 247, ${alpha.toFixed(3)})`
        : `rgba(15, 23, 42, ${alpha.toFixed(3)})`;
      ctx.fillText(cityText, bx + padX, textY);

      ctx.font = '500 13px "IBM Plex Mono", Consolas, monospace';
      ctx.fillStyle = hexToRgba(hex, alpha * 0.92);
      ctx.fillText(CITIES[i].coordLabel, bx + padX + cityW + 8, textY);
      ctx.restore();
    }
  }

  // 4. Static subtle arcs for reduced motion
  if (reduced) {
    const staticPairs: [number, number, number][] = [
      [0, 8, 0],
      [1, 6, 2],
    ];
    for (const [fi, ti, ci] of staticPairs) {
      const va = latLngToUnitVec3(CITIES[fi].location);
      const vb = latLngToUnitVec3(CITIES[ti].location);
      const hex = hexPalette[ci % hexPalette.length];
      ctx.beginPath();
      let started = false;
      let prevLon = 0;
      for (let s = 0; s <= 44; s++) {
        const u = s / 44;
        const elev = 0.08 * Math.sin(Math.PI * u) * (1 - flatten * 0.72);
        const pt = projectCobePoint(slerpVec3(va, vb, u), elev, phi, theta, flatten, width, height);
        if (!pt.visible || (started && Math.abs(pt.lon - prevLon) > Math.PI * 0.85)) {
          started = false;
        }
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
          else ctx.lineTo(pt.x, pt.y);
          prevLon = pt.lon;
        }
      }
      ctx.strokeStyle = hexToRgba(hex, isDark ? 0.34 : 0.28);
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
    return;
  }

  // 5. Dynamic great-circle signal pulses
  for (const p of pulses) {
    const t = p.elapsed;
    if (t >= TRAVEL_DUR + ARRIVE_DUR) continue;

    const va = latLngToUnitVec3(CITIES[p.fromIdx].location);
    const vb = latLngToUnitVec3(CITIES[p.toIdx].location);
    const hex = hexPalette[p.colorIdx % hexPalette.length];
    const dist = angularDist(CITIES[p.fromIdx].location, CITIES[p.toIdx].location);
    const arcElev = (0.065 + Math.min(0.11, dist * 0.05)) * (1 - flatten * 0.76);

    let trackAlpha = isDark ? 0.19 : 0.14;
    if (t < 0.24) trackAlpha *= t / 0.24;
    else if (t > TRAVEL_DUR) trackAlpha *= Math.max(0, 1 - (t - TRAVEL_DUR) / ARRIVE_DUR);

    if (trackAlpha > 0.005) {
      ctx.beginPath();
      let started = false;
      let prevLon = 0;
      const steps = 46;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const elev = arcElev * Math.sin(Math.PI * u);
        const pt = projectCobePoint(slerpVec3(va, vb, u), elev, phi, theta, flatten, width, height);
        if (!pt.visible || (started && Math.abs(pt.lon - prevLon) > Math.PI * 0.85)) {
          started = false;
        }
        if (pt.visible) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
          else ctx.lineTo(pt.x, pt.y);
          prevLon = pt.lon;
        }
      }
      ctx.strokeStyle = hexToRgba(hex, trackAlpha);
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    if (t < 0.52) {
      const k = t / 0.52;
      const dep = projectCobePoint(va, 0, phi, theta, flatten, width, height);
      if (dep.visible) {
        ctx.beginPath();
        ctx.arc(dep.x, dep.y, 3 + 13 * easeOutCubic(k), 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(hex, (1 - k) * (isDark ? 0.72 : 0.58));
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    if (t < TRAVEL_DUR) {
      const head = easeInOutCubic(t / TRAVEL_DUR);
      const windowLen = 0.22;
      const tail = Math.max(0, head - windowLen);
      const segs = 20;

      ctx.save();
      ctx.lineCap = 'round';
      for (let s = 0; s < segs; s++) {
        const u0 = s / segs;
        const u1 = (s + 1) / segs;
        const t0 = tail + (head - tail) * u0;
        const t1 = tail + (head - tail) * u1;
        const p0 = projectCobePoint(slerpVec3(va, vb, t0), arcElev * Math.sin(Math.PI * t0), phi, theta, flatten, width, height);
        const p1 = projectCobePoint(slerpVec3(va, vb, t1), arcElev * Math.sin(Math.PI * t1), phi, theta, flatten, width, height);
        if (!p0.visible || !p1.visible || Math.abs(p1.lon - p0.lon) > Math.PI * 0.85) continue;

        const fade = u1 * u1;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = hexToRgba(hex, fade * (isDark ? 0.94 : 0.86));
        ctx.lineWidth = 0.75 + 1.55 * u1;
        ctx.stroke();
      }

      const headPt = projectCobePoint(slerpVec3(va, vb, head), arcElev * Math.sin(Math.PI * head), phi, theta, flatten, width, height);
      if (headPt.visible) {
        ctx.shadowColor = hex;
        ctx.shadowBlur = isDark ? 12 : 8;
        ctx.beginPath();
        ctx.arc(headPt.x, headPt.y, 2.35, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? '#ffffff' : hex;
        ctx.fill();
      }
      ctx.restore();
    }

    const arriveStart = TRAVEL_DUR * 0.9;
    if (t >= arriveStart && t < arriveStart + 0.76) {
      const k = (t - arriveStart) / 0.76;
      const arr = projectCobePoint(vb, 0, phi, theta, flatten, width, height);
      if (arr.visible) {
        ctx.beginPath();
        ctx.arc(arr.x, arr.y, 3 + 16 * easeOutCubic(k), 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(hex, (1 - k) * (isDark ? 0.82 : 0.66));
        ctx.lineWidth = 1.35;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(arr.x, arr.y, 2.4 * (1 - k * 0.45), 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(hex, (1 - k) * 0.9);
        ctx.fill();
      }
    }
  }
}

export function HeroGlobe() {
  const backdropRef = useRef<HTMLDivElement>(null);
  const scaleLayerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const signalCanvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (document.documentElement.dataset.theme) return document.documentElement.dataset.theme === 'dark';
    try { return localStorage.getItem('agistutor:theme') === 'dark'; }
    catch { return false; }
  });

  const phiRef = useRef<number>(2.85);
  const thetaRef = useRef<number>(0.24);
  const flattenTargetRef = useRef<number>(0);
  const flattenCurrentRef = useRef<number>(0);
  const manualOverrideRef = useRef<boolean>(false);
  const scrollProgressRef = useRef<number>(0);

  const pointerDown = useRef(false);
  const pointerStartX = useRef(0);
  const pointerStartY = useRef(0);
  const pointerMoved = useRef(false);
  const lastX = useRef(0);
  const velocityX = useRef(0);
  const nudgeTransformRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.dataset.theme === 'dark');
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  // Scroll-linked dock transform + automatic 3D -> 2D unroll
  useEffect(() => {
    const layer = scaleLayerRef.current;
    if (!layer) return;
    if (prefersReducedMotion()) {
      layer.style.transform = 'translate3d(0, 0, 0) scale(1)';
      return;
    }

    const computeTarget = () => {
      const track = layer.closest('.hero-scrolly-track') as HTMLElement | null;
      if (window.innerWidth <= 860 || !track) {
        scrollProgressRef.current = 0;
        return { x: 0, y: 0, scale: 1, scrollP: 0 };
      }
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -track.getBoundingClientRect().top / scrollable));
      scrollProgressRef.current = p;

      const u = Math.min(1, p / 0.78);
      const dock = 1 - Math.pow(1 - u, 3.4);
      const act1BaseScale =
        manualOverrideRef.current && flattenTargetRef.current >= 0.5
          ? HERO_FLAT_ACT1_SCALE
          : HERO_INITIAL_SCALE;

      // Keep the docked 2D flat map comfortably inside the right viewport margin (32px breathing room)
      const stageW = layer.offsetWidth || Math.min(1180, window.innerWidth * 0.92);
      const maxSafeShift = Math.max(0, (window.innerWidth - stageW * HERO_DOCK_SCALE) * 0.5 - 32);
      const dockX = Math.min(210, window.innerWidth * 0.17, maxSafeShift);

      return {
        x: dockX * dock,
        y: 6 * dock,
        scale: act1BaseScale - (act1BaseScale - HERO_DOCK_SCALE) * dock,
        scrollP: p,
      };
    };

    const renderTransform = (x: number, y: number, scale: number) => {
      layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    };

    let target = computeTarget();
    let current = { x: target.x, y: target.y, scale: target.scale };
    let lastScrollP = target.scrollP;
    renderTransform(current.x, current.y, current.scale);

    let raf = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const alpha = 1 - Math.exp(-8.2 * dt);
      current.x += (target.x - current.x) * alpha;
      current.y += (target.y - current.y) * alpha;
      current.scale += (target.scale - current.scale) * alpha;

      const done =
        Math.abs(target.x - current.x) < 0.08 &&
        Math.abs(target.y - current.y) < 0.05 &&
        Math.abs(target.scale - current.scale) < 0.0005;

      if (done) {
        current = { x: target.x, y: target.y, scale: target.scale };
        renderTransform(current.x, current.y, current.scale);
        raf = 0;
        return;
      }

      renderTransform(current.x, current.y, current.scale);
      raf = requestAnimationFrame(step);
    };

    const onScrollOrResize = () => {
      target = computeTarget();
      if (Math.abs(target.scrollP - lastScrollP) > 0.04) {
        manualOverrideRef.current = false;
      }
      lastScrollP = target.scrollP;

      if (!manualOverrideRef.current) {
        flattenTargetRef.current = Math.max(0, Math.min(1, (target.scrollP - 0.14) / 0.52));
      }

      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(step);
      }
    };

    nudgeTransformRef.current = () => {
      target = computeTarget();
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(step);
      }
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      nudgeTransformRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [webglFailed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const signalCanvas = signalCanvasRef.current;
    const backdrop = backdropRef.current;
    if (!canvas || !signalCanvas) return;

    let globe: Globe | null = null;
    let raf = 0;
    let inView = true;
    let tabVisible = !document.hidden;

    const measureCanvas = () => {
      const w = Math.max(520, Math.min(1260, Math.floor(canvas.offsetWidth || 1040)));
      const h = Math.max(320, Math.min(780, Math.floor(canvas.offsetHeight || Math.round(w * 0.625))));
      return { w, h };
    };

    let { w: width, h: height } = measureCanvas();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const hexPalette = isDark ? DARK_HEX : LIGHT_HEX;
    const reduced = prefersReducedMotion();

    const syncSignalCanvasSize = (w: number, h: number) => {
      signalCanvas.width = Math.round(w * dpr);
      signalCanvas.height = Math.round(h * dpr);
    };
    syncSignalCanvasSize(width, height);

    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width,
        height,
        phi: phiRef.current,
        theta: thetaRef.current,
        flatten: flattenCurrentRef.current,
        dark: isDark ? 1 : 0,
        diffuse: isDark ? 1.38 : 1.16,
        mapSamples: 24000,
        // Refined cool slate-blue matte dots in light mode; calm teal-blue in dark mode
        mapBrightness: isDark ? 6.2 : 2.35,
        mapBaseBrightness: isDark ? 0.10 : 0.03,
        baseColor: isDark ? [0.13, 0.21, 0.29] : [0.95, 0.97, 0.99],
        markerColor: isDark ? [0.18, 0.84, 0.75] : [0.06, 0.46, 0.43],
        glowColor: isDark ? [0.11, 0.23, 0.30] : [0.94, 0.96, 0.98],
        opacity: isDark ? 0.96 : 0.92,
        scale: COBE_SCALE,
        markerElevation: 0,
        markers: [],
        arcs: [],
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const onResize = () => {
      if (!canvas || !globe) return;
      const next = measureCanvas();
      if (Math.abs(next.w - width) < 8 && Math.abs(next.h - height) < 8) return;
      width = next.w;
      height = next.h;
      globe.update({ width, height });
      syncSignalCanvasSize(width, height);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(canvas);

    const pulses: SignalPulse[] = [
      { fromIdx: 0, toIdx: 8, colorIdx: 0, elapsed: 0.2 },
      { fromIdx: 1, toIdx: 6, colorIdx: 2, elapsed: CYCLE_DUR * 0.36 },
      { fromIdx: 2, toIdx: 7, colorIdx: 3, elapsed: CYCLE_DUR * 0.7 },
    ];

    const sigCtx = signalCanvas.getContext('2d');
    let lastTime = performance.now();

    const animate = (now: number) => {
      if (!inView || !tabVisible) {
        raf = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const fTarget = flattenTargetRef.current;
      if (reduced) {
        flattenCurrentRef.current = fTarget;
      } else {
        const fAlpha = 1 - Math.exp(-6.0 * dt);
        flattenCurrentRef.current += (fTarget - flattenCurrentRef.current) * fAlpha;
        if (Math.abs(fTarget - flattenCurrentRef.current) < 0.0005) {
          flattenCurrentRef.current = fTarget;
        }
      }

      const rotFactor = Math.max(0.16, 1 - flattenCurrentRef.current * 0.84);
      if (!pointerDown.current) {
        if (Math.abs(velocityX.current) > 0.00025) {
          phiRef.current += velocityX.current;
          velocityX.current *= 0.93;
        } else if (!reduced) {
          phiRef.current += 0.0012 * rotFactor;
        }
      }

      if (!reduced) {
        for (let i = 0; i < pulses.length; i++) {
          const p = pulses[i];
          p.elapsed += dt;
          if (p.elapsed >= CYCLE_DUR) {
            p.elapsed -= CYCLE_DUR;
            const other = pulses[(i + 1) % pulses.length];
            const [nf, nt] = pickPair(
              phiRef.current,
              thetaRef.current,
              flattenCurrentRef.current,
              width,
              height,
              other.fromIdx,
              other.toIdx,
            );
            p.fromIdx = nf;
            p.toIdx = nt;
            p.colorIdx = (p.colorIdx + 1) % hexPalette.length;
          }
        }
      }

      globe?.update({
        phi: phiRef.current,
        theta: thetaRef.current,
        flatten: flattenCurrentRef.current,
      });

      if (sigCtx) {
        drawSignalOverlay(
          sigCtx,
          width,
          height,
          dpr,
          phiRef.current,
          thetaRef.current,
          flattenCurrentRef.current,
          scrollProgressRef.current,
          pulses,
          hexPalette,
          isDark,
          reduced,
          now / 1000,
        );
      }

      raf = requestAnimationFrame(animate);
    };

    const ensureLoop = () => {
      if (inView && tabVisible && !raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(animate);
      }
    };

    // Pause WebGL & 2D overlay completely when scrolled past hero or tab hidden (0 idle GPU/CPU cost)
    const io =
      typeof IntersectionObserver !== 'undefined' && backdrop
        ? new IntersectionObserver(
            entries => {
              inView = entries[0]?.isIntersecting ?? true;
              if (inView) ensureLoop();
            },
            { threshold: 0.01 },
          )
        : null;
    if (backdrop) io?.observe(backdrop);

    const onVisibility = () => {
      tabVisible = !document.hidden;
      if (tabVisible) ensureLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    ensureLoop();

    return () => {
      if (raf) cancelAnimationFrame(raf);
      io?.disconnect();
      ro?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      globe?.destroy();
    };
  }, [isDark]);

  if (webglFailed) {
    return (
      <div className="hero-globe-backdrop" aria-hidden="true">
        <div ref={scaleLayerRef} className="hero-globe-scale-layer">
          <svg className="hero-globe-fallback-bg" viewBox="0 0 960 600">
            <circle cx="480" cy="300" r="240" fill="#ffffff" stroke="#dbe3ed" strokeWidth="1.5" />
            <ellipse cx="480" cy="300" rx="240" ry="92" fill="none" stroke="#e2e8f0" strokeWidth="1" />
            <ellipse cx="480" cy="300" rx="115" ry="240" fill="none" stroke="#e2e8f0" strokeWidth="1" />
            <circle cx="510" cy="215" r="4.5" fill="#0f766e" />
            <circle cx="395" cy="182" r="4" fill="#0f766e" />
            <path d="M510 215 Q460 165 395 182" fill="none" stroke="#0f766e" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.65" />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={backdropRef}
      className="hero-globe-backdrop"
      aria-hidden="true"
      onPointerDown={e => {
        pointerDown.current = true;
        pointerMoved.current = false;
        pointerStartX.current = e.clientX;
        pointerStartY.current = e.clientY;
        lastX.current = e.clientX;
        velocityX.current = 0;
        if (e.pointerType !== 'touch') {
          e.currentTarget.setPointerCapture?.(e.pointerId);
        }
      }}
      onPointerMove={e => {
        if (!pointerDown.current) return;
        const totalMove = Math.hypot(e.clientX - pointerStartX.current, e.clientY - pointerStartY.current);
        if (totalMove > 6) pointerMoved.current = true;
        const dx = e.clientX - lastX.current;
        lastX.current = e.clientX;
        phiRef.current += dx * 0.0055;
        velocityX.current = dx * 0.0028;
      }}
      onPointerUp={e => {
        const wasClick = pointerDown.current && !pointerMoved.current;
        pointerDown.current = false;
        if (wasClick && scrollProgressRef.current < 0.25) {
          const rect = scaleLayerRef.current?.getBoundingClientRect();
          const isOutsideMap = !rect || (() => {
            const cx = rect.left + rect.width * 0.5;
            const cy = rect.top + rect.height * 0.5;
            const f = flattenCurrentRef.current;
            const rx = rect.width * (0.28 + 0.17 * f);
            const ry = rect.height * (0.43 - 0.04 * f);
            const nx = (e.clientX - cx) / Math.max(1, rx);
            const ny = (e.clientY - cy) / Math.max(1, ry);
            return f < 0.5 ? (nx * nx + ny * ny > 1.0) : (Math.abs(nx) > 1.0 || Math.abs(ny) > 1.0);
          })();

          if (isOutsideMap) {
            manualOverrideRef.current = true;
            flattenTargetRef.current = flattenTargetRef.current < 0.5 ? 1 : 0;
            nudgeTransformRef.current?.();
          }
        }
      }}
      onPointerCancel={() => { pointerDown.current = false; }}
    >
      <div ref={scaleLayerRef} className="hero-globe-scale-layer">
        <div className="hero-globe-stage">
          <canvas ref={canvasRef} className="hero-globe-bg-canvas" />
          <canvas ref={signalCanvasRef} className="hero-signal-overlay" />
        </div>
      </div>
    </div>
  );
}
