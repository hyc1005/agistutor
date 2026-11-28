import createGlobe, { type Arc, type Globe, type Marker } from 'cobe';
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

function latLngToVec3([lat, lng]: LatLng): Vec3 {
  const r = (lat * Math.PI) / 180;
  const a = (lng * Math.PI) / 180 - Math.PI;
  const c = Math.cos(r);
  return [-c * Math.cos(a), Math.sin(r), c * Math.sin(a)];
}

function vec3ToLatLng([x, y, z]: Vec3): LatLng {
  const lat = (Math.asin(Math.max(-1, Math.min(1, y))) * 180) / Math.PI;
  const a = Math.atan2(z, -x);
  const lng = ((a + Math.PI) * 180) / Math.PI;
  const normLng = ((lng + 540) % 360) - 180;
  return [lat, normLng];
}

function slerpLatLng(from: LatLng, to: LatLng, t: number): LatLng {
  if (t <= 0) return from;
  if (t >= 1) return to;
  const a = latLngToVec3(from);
  const b = latLngToVec3(to);
  const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]));
  const omega = Math.acos(dot);
  if (omega < 1e-4) return to;
  const sinO = Math.sin(omega);
  const s0 = Math.sin((1 - t) * omega) / sinO;
  const s1 = Math.sin(t * omega) / sinO;
  return vec3ToLatLng([
    a[0] * s0 + b[0] * s1,
    a[1] * s0 + b[1] * s1,
    a[2] * s0 + b[2] * s1,
  ]);
}

function isFrontFacing(loc: LatLng, phi: number, theta: number): boolean {
  const [x, y, z] = latLngToVec3(loc);
  const cosP = Math.cos(phi);
  const sinP = Math.sin(phi);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);
  const viewZ = -sinP * cosT * x + sinT * y + cosP * cosT * z;
  return viewZ > 0.12;
}

function angularDist(a: LatLng, b: LatLng): number {
  const va = latLngToVec3(a);
  const vb = latLngToVec3(b);
  const dot = Math.max(-1, Math.min(1, va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2]));
  return Math.acos(dot);
}

interface ArcPulse {
  fromIdx: number;
  toIdx: number;
  colorIdx: number;
  elapsed: number;
}

const DRAW_DUR = 1.05;
const HOLD_DUR = 1.45;
const RETRACT_DUR = 0.80;
const PAUSE_DUR = 0.30;
const CYCLE_DUR = DRAW_DUR + HOLD_DUR + RETRACT_DUR + PAUSE_DUR;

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
      if (d > 0.32 && d < 2.2) {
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

export function HeroGlobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let globe: Globe | null = null;
    let raf = 0;
    const measureSize = () => Math.max(520, Math.min(1160, Math.floor(canvas.offsetWidth || 960)));
    let size = measureSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const palette = isDark ? DARK_PALETTE : LIGHT_PALETTE;
    const reduced = prefersReducedMotion();

    const staticMarkers: Marker[] = [
      { location: CITIES[0].location, size: 0.026, color: palette[0] },
      { location: CITIES[7].location, size: 0.02, color: palette[3] },
      { location: CITIES[9].location, size: 0.02, color: palette[1] },
    ];
    const staticArcs: Arc[] = [
      { from: CITIES[0].location, to: CITIES[7].location, color: palette[0] },
      { from: CITIES[0].location, to: CITIES[9].location, color: palette[1] },
    ];

    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: size * dpr,
        height: size * dpr,
        phi: phiRef.current,
        theta: thetaRef.current,
        dark: isDark ? 1 : 0,
        diffuse: isDark ? 1.55 : 1.32,
        mapSamples: 24000,
        mapBrightness: isDark ? 8.8 : 6.2,
        mapBaseBrightness: isDark ? 0.14 : 0.05,
        baseColor: isDark ? [0.16, 0.25, 0.34] : [0.97, 0.99, 1.0],
        markerColor: palette[0],
        glowColor: isDark ? [0.14, 0.28, 0.35] : [0.93, 0.96, 0.98],
        arcColor: palette[0],
        arcWidth: 0.42,
        arcHeight: 0.24,
        markerElevation: 0.032,
        scale: 1.14,
        markers: staticMarkers,
        arcs: reduced ? staticArcs : [],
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
      globe.update({ width: size * dpr, height: size * dpr });
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(canvas);

    // Two staggered live geodesic pulse channels
    const pulses: ArcPulse[] = [
      { fromIdx: 0, toIdx: 7, colorIdx: 0, elapsed: 0.35 },
      { fromIdx: 2, toIdx: 9, colorIdx: 1, elapsed: CYCLE_DUR * 0.52 },
    ];

    let lastTime = performance.now();
    const animate = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (!pointerDown.current) {
        if (Math.abs(velocityX.current) > 0.0003) {
          phiRef.current += velocityX.current;
          velocityX.current *= 0.94;
        } else if (!reduced) {
          phiRef.current += 0.0016;
        }
      }

      if (reduced) {
        globe?.update({ phi: phiRef.current, theta: thetaRef.current });
      } else {
        const liveArcs: Arc[] = [];
        const liveMarkers: Marker[] = [
          // Subtle persistent China anchor beacon
          { location: CITIES[0].location, size: 0.018, color: palette[0] },
        ];

        for (let i = 0; i < pulses.length; i++) {
          const p = pulses[i];
          p.elapsed += dt;
          if (p.elapsed >= CYCLE_DUR) {
            p.elapsed -= CYCLE_DUR;
            const other = pulses[(i + 1) % pulses.length];
            const [nf, nt] = pickPair(phiRef.current, thetaRef.current, other.fromIdx, other.toIdx);
            p.fromIdx = nf;
            p.toIdx = nt;
            p.colorIdx = (p.colorIdx + 1) % palette.length;
          }

          const from = CITIES[p.fromIdx].location;
          const to = CITIES[p.toIdx].location;
          const color = palette[p.colorIdx];
          const t = p.elapsed;

          if (t < DRAW_DUR) {
            const k = easeOutCubic(t / DRAW_DUR);
            const head = slerpLatLng(from, to, Math.max(0.03, k));
            liveArcs.push({ from, to: head, color });
            liveMarkers.push({ location: from, size: 0.02 + 0.01 * Math.sin(k * Math.PI), color });
          } else if (t < DRAW_DUR + HOLD_DUR) {
            const k = (t - DRAW_DUR) / HOLD_DUR;
            liveArcs.push({ from, to, color });
            liveMarkers.push({ location: from, size: 0.02, color });
            liveMarkers.push({ location: to, size: 0.022 + 0.01 * Math.sin(k * Math.PI), color });
          } else if (t < DRAW_DUR + HOLD_DUR + RETRACT_DUR) {
            const k = easeInOutCubic((t - DRAW_DUR - HOLD_DUR) / RETRACT_DUR);
            if (k < 0.96) {
              const tail = slerpLatLng(from, to, k);
              liveArcs.push({ from: tail, to, color });
            }
            liveMarkers.push({ location: to, size: 0.022 * (1 - k * 0.45), color });
          }
        }

        globe?.update({
          phi: phiRef.current,
          theta: thetaRef.current,
          arcs: liveArcs,
          markers: liveMarkers,
        });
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
        <svg className="hero-globe-fallback-bg" viewBox="0 0 600 600">
          <circle cx="300" cy="300" r="260" fill="#ffffff" stroke="#dbe3ed" strokeWidth="1.5" />
          <ellipse cx="300" cy="300" rx="260" ry="100" fill="none" stroke="#e2e8f0" strokeWidth="1" />
          <ellipse cx="300" cy="300" rx="125" ry="260" fill="none" stroke="#e2e8f0" strokeWidth="1" />
          <circle cx="330" cy="215" r="6" fill="#0f766e" />
          <circle cx="215" cy="180" r="5" fill="#71599c" />
          <path d="M330 215 Q280 165 215 180" fill="none" stroke="#0f766e" strokeWidth="2" strokeDasharray="6 4" />
        </svg>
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
      <canvas ref={canvasRef} className="hero-globe-bg-canvas" />
    </div>
  );
}
