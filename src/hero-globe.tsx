import createGlobe, { type Globe } from 'cobe';
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './motion';

type LatLng = [number, number];
type RGB = [number, number, number];
type Vec3 = [number, number, number];

interface CityNode {
  name: string;
  location: LatLng;
  isChina?: boolean;
}

const CITIES: CityNode[] = [
  { name: '北京', location: [39.9, 116.4], isChina: true },
  { name: '上海', location: [31.2, 121.5], isChina: true },
  { name: '武汉', location: [30.6, 114.3], isChina: true },
  { name: '成都', location: [30.7, 104.1], isChina: true },
  { name: '东京', location: [35.7, 139.7] },
  { name: '新加坡', location: [1.35, 103.8] },
  { name: '悉尼', location: [-33.9, 151.2] },
  { name: '苏黎世', location: [47.4, 8.5] },
  { name: '伦敦', location: [51.5, -0.1] },
  { name: '内罗毕', location: [-1.3, 36.8] },
  { name: 'UC Davis', location: [38.5, -121.7] },
  { name: '雷克雅未克', location: [64.1, -21.9] },
];

const DARK_PALETTE: RGB[] = [
  [0.24, 0.94, 0.86],
  [0.98, 0.68, 0.36],
  [0.44, 0.80, 0.99],
  [0.76, 0.64, 0.96],
];

const LIGHT_PALETTE: RGB[] = [
  [0.06, 0.48, 0.44],
  [0.76, 0.42, 0.18],
  [0.14, 0.46, 0.68],
  [0.44, 0.35, 0.62],
];

const DARK_HEX = ['#2dd4bf', '#fb923c', '#38bdf8', '#a78bfa'];
const LIGHT_HEX = ['#0f766e', '#c26a2d', '#1d6fa5', '#6b549a'];

const COBE_SCALE = 1.14;
const HERO_INITIAL_SCALE = 1.36;

function latLngToVec3([lat, lng]: LatLng): Vec3 {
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

function rotateToView([x, y, z]: Vec3, phi: number, theta: number): Vec3 {
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  return [
    cosP * x + sinP * z,
    sinP * sinT * x + cosT * y - cosP * sinT * z,
    -sinP * cosT * x + sinT * y + cosP * cosT * z,
  ];
}

function isFrontFacing(loc: LatLng, phi: number, theta: number): boolean {
  const [, , vz] = rotateToView(latLngToVec3(loc), phi, theta);
  return vz > 0.14;
}

function angularDist(a: LatLng, b: LatLng): number {
  const va = latLngToVec3(a);
  const vb = latLngToVec3(b);
  const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  return Math.acos(dot);
}

interface SignalPulse {
  fromIdx: number;
  toIdx: number;
  colorIdx: number;
  elapsed: number;
}

const TRAVEL_DUR = 1.35;
const ARRIVE_DUR = 0.85;
const PAUSE_DUR = 0.40;
const CYCLE_DUR = TRAVEL_DUR + ARRIVE_DUR + PAUSE_DUR;

function pickPair(phi: number, theta: number, avoidFrom: number, avoidTo: number): [number, number] {
  const visible = CITIES.map((c, i) => ({ c, i })).filter(({ c }) => isFrontFacing(c.location, phi, theta));
  const pool = visible.length >= 2 ? visible : CITIES.map((c, i) => ({ c, i }));
  const chinaVisible = pool.filter(({ c }) => c.isChina);

  const candidates: [number, number][] = [];
  for (const a of pool) {
    for (const b of pool) {
      if (a.i === b.i) continue;
      if (a.i === avoidFrom && b.i === avoidTo) continue;
      const d = angularDist(a.c.location, b.c.location);
      if (d > 0.32 && d < 2.15) {
        candidates.push([a.i, b.i]);
      }
    }
  }
  if (chinaVisible.length > 0) {
    const chinaPairs = candidates.filter(([fi, ti]) => CITIES[fi].isChina || CITIES[ti].isChina);
    if (chinaPairs.length > 0 && Math.random() < 0.72) {
      return chinaPairs[Math.floor(Math.random() * chinaPairs.length)];
    }
  }
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  return [0, 7];
}

const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);

function hexToRgba(hex: string, alpha: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function projectArcPoint(
  va: Vec3,
  vb: Vec3,
  t: number,
  arcElev: number,
  phi: number,
  theta: number,
  half: number,
  radius: number,
) {
  const v = slerpVec3(va, vb, t);
  const [vx, vy, vz] = rotateToView(v, phi, theta);
  const h = 1 + arcElev * Math.sin(Math.PI * t);
  return {
    x: half + vx * radius * h,
    y: half - vy * radius * h,
    vz,
  };
}

function drawSignalOverlay(
  ctx: CanvasRenderingContext2D,
  size: number,
  dpr: number,
  phi: number,
  theta: number,
  pulses: SignalPulse[],
  hexPalette: string[],
  isDark: boolean,
  reduced: boolean,
  timeSec: number,
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const half = size * 0.5;
  const radius = 0.4 * size * COBE_SCALE;

  // Compute which cities currently have an active departing/arriving pulse
  const activeCityColor = new Map<number, { hex: string; boost: number }>();
  if (!reduced) {
    for (const p of pulses) {
      const hex = hexPalette[p.colorIdx % hexPalette.length];
      if (p.elapsed < 0.7) {
        const boost = 1 - p.elapsed / 0.7;
        activeCityColor.set(p.fromIdx, { hex, boost });
      }
      const arriveStart = TRAVEL_DUR * 0.85;
      if (p.elapsed >= arriveStart && p.elapsed < TRAVEL_DUR + ARRIVE_DUR) {
        const k = (p.elapsed - arriveStart) / (TRAVEL_DUR + ARRIVE_DUR - arriveStart);
        const boost = Math.sin(Math.min(1, k) * Math.PI);
        activeCityColor.set(p.toIdx, { hex, boost });
      }
    }
  }

  // Draw living, surface-locked city nodes with smooth limb fade & staggered breathing
  const baseHex = hexPalette[0];
  for (let i = 0; i < CITIES.length; i++) {
    const v = latLngToVec3(CITIES[i].location);
    const [vx, vy, vz] = rotateToView(v, phi, theta);
    if (vz <= 0.04) continue;

    // Smooth limb attenuation so nodes never pop abruptly at the horizon
    const limb = Math.min(1, Math.max(0, (vz - 0.04) / 0.36));
    const limbSmooth = limb * limb * (3 - 2 * limb);
    const x = half + vx * radius;
    const y = half - vy * radius;
    const active = activeCityColor.get(i);
    const hex = active ? active.hex : baseHex;
    const breathe = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(timeSec * 2.1 + i * 1.15);
    const boost = active ? active.boost : 0;

    // Soft ambient halo
    const haloRadius = (3.2 + 2.2 * breathe + 3.4 * boost) * (0.72 + 0.28 * limbSmooth);
    const haloAlpha = ((isDark ? 0.16 : 0.11) + 0.12 * breathe + 0.28 * boost) * limbSmooth;
    ctx.beginPath();
    ctx.arc(x, y, haloRadius, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(hex, haloAlpha);
    ctx.fill();

    // Crisp core dot locked to the exact sphere surface
    const coreRadius = (1.55 + 0.55 * breathe + 1.0 * boost) * (0.78 + 0.22 * limbSmooth);
    const coreAlpha = ((isDark ? 0.62 : 0.52) + 0.24 * breathe + 0.32 * boost) * limbSmooth;
    ctx.beginPath();
    ctx.arc(x, y, coreRadius, 0, Math.PI * 2);
    ctx.fillStyle = hexToRgba(hex, Math.min(1, coreAlpha));
    ctx.fill();
  }

  if (reduced) {
    const staticPairs: [number, number, number][] = [
      [0, 7, 0],
      [0, 5, 1],
    ];
    for (const [fi, ti, ci] of staticPairs) {
      const va = latLngToVec3(CITIES[fi].location);
      const vb = latLngToVec3(CITIES[ti].location);
      const hex = hexPalette[ci % hexPalette.length];
      ctx.beginPath();
      let started = false;
      for (let s = 0; s <= 40; s++) {
        const pt = projectArcPoint(va, vb, s / 40, 0.12, phi, theta, half, radius);
        if (pt.vz > -0.02) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
          else ctx.lineTo(pt.x, pt.y);
        } else {
          started = false;
        }
      }
      ctx.strokeStyle = hexToRgba(hex, isDark ? 0.35 : 0.28);
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    return;
  }

  for (const p of pulses) {
    const t = p.elapsed;
    if (t >= TRAVEL_DUR + ARRIVE_DUR) continue;

    const va = latLngToVec3(CITIES[p.fromIdx].location);
    const vb = latLngToVec3(CITIES[p.toIdx].location);
    const hex = hexPalette[p.colorIdx % hexPalette.length];
    const dist = angularDist(CITIES[p.fromIdx].location, CITIES[p.toIdx].location);
    const arcElev = 0.08 + Math.min(0.11, dist * 0.055);

    // 1. Subtle ghost track (fades in at launch, fades out after arrival)
    let trackAlpha = isDark ? 0.18 : 0.13;
    if (t < 0.24) trackAlpha *= t / 0.24;
    else if (t > TRAVEL_DUR) trackAlpha *= Math.max(0, 1 - (t - TRAVEL_DUR) / ARRIVE_DUR);

    if (trackAlpha > 0.005) {
      ctx.beginPath();
      let started = false;
      const steps = 42;
      for (let s = 0; s <= steps; s++) {
        const pt = projectArcPoint(va, vb, s / steps, arcElev, phi, theta, half, radius);
        if (pt.vz > -0.02) {
          if (!started) { ctx.moveTo(pt.x, pt.y); started = true; }
          else ctx.lineTo(pt.x, pt.y);
        } else {
          started = false;
        }
      }
      ctx.strokeStyle = hexToRgba(hex, trackAlpha);
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // 2. Departure beacon ping
    if (t < 0.48) {
      const k = t / 0.48;
      const dep = projectArcPoint(va, vb, 0, 0, phi, theta, half, radius);
      if (dep.vz > 0) {
        ctx.beginPath();
        ctx.arc(dep.x, dep.y, 3 + 12 * easeOutCubic(k), 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(hex, (1 - k) * (isDark ? 0.72 : 0.58));
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }

    // 3. Sliding gradient signal packet
    if (t < TRAVEL_DUR) {
      const head = easeInOutCubic(t / TRAVEL_DUR);
      const windowLen = 0.22;
      const tail = Math.max(0, head - windowLen);
      const segs = 18;

      ctx.save();
      ctx.lineCap = 'round';
      for (let s = 0; s < segs; s++) {
        const u0 = s / segs;
        const u1 = (s + 1) / segs;
        const t0 = tail + (head - tail) * u0;
        const t1 = tail + (head - tail) * u1;
        const p0 = projectArcPoint(va, vb, t0, arcElev, phi, theta, half, radius);
        const p1 = projectArcPoint(va, vb, t1, arcElev, phi, theta, half, radius);
        if (p0.vz <= -0.02 || p1.vz <= -0.02) continue;

        const fade = u1 * u1;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = hexToRgba(hex, fade * (isDark ? 0.94 : 0.86));
        ctx.lineWidth = 0.7 + 1.5 * u1;
        ctx.stroke();
      }

      // Luminous packet head
      const headPt = projectArcPoint(va, vb, head, arcElev, phi, theta, half, radius);
      if (headPt.vz > -0.02) {
        ctx.shadowColor = hex;
        ctx.shadowBlur = isDark ? 12 : 8;
        ctx.beginPath();
        ctx.arc(headPt.x, headPt.y, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? '#ffffff' : hex;
        ctx.fill();
      }
      ctx.restore();
    }

    // 4. Arrival handshake ping
    const arriveStart = TRAVEL_DUR * 0.92;
    if (t >= arriveStart && t < arriveStart + 0.72) {
      const k = (t - arriveStart) / 0.72;
      const arr = projectArcPoint(va, vb, 1, 0, phi, theta, half, radius);
      if (arr.vz > 0) {
        ctx.beginPath();
        ctx.arc(arr.x, arr.y, 3 + 15 * easeOutCubic(k), 0, Math.PI * 2);
        ctx.strokeStyle = hexToRgba(hex, (1 - k) * (isDark ? 0.8 : 0.65));
        ctx.lineWidth = 1.4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(arr.x, arr.y, 2.5 * (1 - k * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = hexToRgba(hex, (1 - k) * 0.9);
        ctx.fill();
      }
    }
  }
}

export function HeroGlobe() {
  const scaleLayerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const signalCanvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isDark, setIsDark] = useState(() => {
    if (document.documentElement.dataset.theme) return document.documentElement.dataset.theme === 'dark';
    try { return localStorage.getItem('agistutor:theme') === 'dark'; }
    catch { return false; }
  });

  const phiRef = useRef<number>(2.82);
  const thetaRef = useRef<number>(0.28);
  const pointerDown = useRef(false);
  const lastX = useRef(0);
  const velocityX = useRef(0);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.dataset.theme === 'dark');
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  // Scroll-linked scale transition with damped spring-like follow (smooth deceleration on wheel & trackpad)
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
        return { x: 0, y: 0, scale: 1 };
      }
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -track.getBoundingClientRect().top / scrollable));
      // Smooth ease-out quintic curve so scaling decelerates gently as the globe docks
      const u = Math.min(1, p / 0.78);
      const dock = 1 - Math.pow(1 - u, 3.6);
      return {
        x: Math.min(250, window.innerWidth * 0.21) * dock,
        y: 8 * dock,
        scale: HERO_INITIAL_SCALE - (HERO_INITIAL_SCALE - 0.64) * dock,
      };
    };

    const renderTransform = (x: number, y: number, scale: number) => {
      layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
    };

    let target = computeTarget();
    let current = { ...target };
    renderTransform(current.x, current.y, current.scale);

    let raf = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      // Frame-rate-independent exponential damping (Emil/Apple-style fluid follow)
      const alpha = 1 - Math.exp(-8.5 * dt);
      current.x += (target.x - current.x) * alpha;
      current.y += (target.y - current.y) * alpha;
      current.scale += (target.scale - current.scale) * alpha;

      const done =
        Math.abs(target.x - current.x) < 0.08 &&
        Math.abs(target.y - current.y) < 0.05 &&
        Math.abs(target.scale - current.scale) < 0.0005;

      if (done) {
        current = { ...target };
        renderTransform(current.x, current.y, current.scale);
        raf = 0;
        return;
      }

      renderTransform(current.x, current.y, current.scale);
      raf = requestAnimationFrame(step);
    };

    const onScrollOrResize = () => {
      target = computeTarget();
      if (!raf) {
        lastTime = performance.now();
        raf = requestAnimationFrame(step);
      }
    };

    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [webglFailed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const signalCanvas = signalCanvasRef.current;
    if (!canvas || !signalCanvas) return;

    let globe: Globe | null = null;
    let raf = 0;
    const measureSize = () => Math.max(520, Math.min(1160, Math.floor(canvas.offsetWidth || 960)));
    let size = measureSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const hexPalette = isDark ? DARK_HEX : LIGHT_HEX;
    const reduced = prefersReducedMotion();

    const syncSignalCanvasSize = (nextSize: number) => {
      signalCanvas.width = Math.round(nextSize * dpr);
      signalCanvas.height = Math.round(nextSize * dpr);
    };
    syncSignalCanvasSize(size);

    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: size,
        height: size,
        phi: phiRef.current,
        theta: thetaRef.current,
        dark: isDark ? 1 : 0,
        diffuse: isDark ? 1.55 : 1.32,
        mapSamples: 24000,
        mapBrightness: isDark ? 8.8 : 4.9,
        mapBaseBrightness: isDark ? 0.14 : 0.04,
        baseColor: isDark ? [0.16, 0.25, 0.34] : [0.97, 0.99, 1.0],
        markerColor: palette[0],
        glowColor: isDark ? [0.14, 0.28, 0.35] : [0.93, 0.96, 0.98],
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
      const nextSize = measureSize();
      if (Math.abs(nextSize - size) < 8) return;
      size = nextSize;
      globe.update({ width: size, height: size });
      syncSignalCanvasSize(size);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(canvas);

    // Three staggered signal transmission channels
    const pulses: SignalPulse[] = [
      { fromIdx: 0, toIdx: 7, colorIdx: 0, elapsed: 0.2 },
      { fromIdx: 1, toIdx: 5, colorIdx: 2, elapsed: CYCLE_DUR * 0.36 },
      { fromIdx: 2, toIdx: 9, colorIdx: 1, elapsed: CYCLE_DUR * 0.70 },
    ];

    const sigCtx = signalCanvas.getContext('2d');
    let lastTime = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!pointerDown.current) {
        if (Math.abs(velocityX.current) > 0.0003) {
          phiRef.current += velocityX.current;
          velocityX.current *= 0.94;
        } else if (!reduced) {
          phiRef.current += 0.0014;
        }
      }

      if (!reduced) {
        for (let i = 0; i < pulses.length; i++) {
          const p = pulses[i];
          p.elapsed += dt;
          if (p.elapsed >= CYCLE_DUR) {
            p.elapsed -= CYCLE_DUR;
            const other = pulses[(i + 1) % pulses.length];
            const [nf, nt] = pickPair(phiRef.current, thetaRef.current, other.fromIdx, other.toIdx);
            p.fromIdx = nf;
            p.toIdx = nt;
            p.colorIdx = (p.colorIdx + 1) % hexPalette.length;
          }
        }
      }

      globe?.update({ phi: phiRef.current, theta: thetaRef.current });
      if (sigCtx) {
        drawSignalOverlay(sigCtx, size, dpr, phiRef.current, thetaRef.current, pulses, hexPalette, isDark, reduced, now / 1000);
      }

      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      globe?.destroy();
    };
  }, [isDark]);

  if (webglFailed) {
    return (
      <div className="hero-globe-backdrop" aria-hidden="true">
        <div ref={scaleLayerRef} className="hero-globe-scale-layer">
          <svg className="hero-globe-fallback-bg" viewBox="0 0 600 600">
            <circle cx="300" cy="300" r="260" fill="#ffffff" stroke="#dbe3ed" strokeWidth="1.5" />
            <ellipse cx="300" cy="300" rx="260" ry="100" fill="none" stroke="#e2e8f0" strokeWidth="1" />
            <ellipse cx="300" cy="300" rx="125" ry="260" fill="none" stroke="#e2e8f0" strokeWidth="1" />
            <circle cx="330" cy="215" r="5" fill="#0f766e" />
            <circle cx="215" cy="180" r="4" fill="#71599c" />
            <path d="M330 215 Q280 165 215 180" fill="none" stroke="#0f766e" strokeWidth="1.4" strokeDasharray="5 4" opacity="0.6" />
          </svg>
        </div>
      </div>
    );
  }

  return (
    <div
      className="hero-globe-backdrop"
      aria-hidden="true"
      onPointerDown={e => {
        pointerDown.current = true;
        lastX.current = e.clientX;
        velocityX.current = 0;
        e.currentTarget.setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={e => {
        if (!pointerDown.current) return;
        const dx = e.clientX - lastX.current;
        lastX.current = e.clientX;
        phiRef.current += dx * 0.006;
        velocityX.current = dx * 0.003;
      }}
      onPointerUp={() => { pointerDown.current = false; }}
      onPointerCancel={() => { pointerDown.current = false; }}
    >
      <div ref={scaleLayerRef} className="hero-globe-scale-layer">
        <canvas ref={canvasRef} className="hero-globe-bg-canvas" />
        <canvas ref={signalCanvasRef} className="hero-signal-overlay" />
      </div>
    </div>
  );
}
