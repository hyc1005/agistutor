import createGlobe, { type Globe } from 'cobe';
import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './motion';

export function HeroGlobe() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isDark, setIsDark] = useState(() => document.documentElement.dataset.theme === 'dark');

  const phiRef = useRef<number>(4.95);
  const thetaRef = useRef<number>(0.36);
  const pointerDown = useRef(false);
  const lastX = useRef(0);
  const velocityX = useRef(0);

  useEffect(() => {
    const sync = () => setIsDark(document.documentElement.dataset.theme === 'dark');
    const obs = new MutationObserver(sync);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let globe: Globe | null = null;
    let raf = 0;
    const measureSize = () => Math.max(420, Math.min(760, Math.floor(canvas.offsetWidth || 680)));
    let size = measureSize();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    try {
      globe = createGlobe(canvas, {
        devicePixelRatio: dpr,
        width: size * dpr,
        height: size * dpr,
        phi: phiRef.current,
        theta: thetaRef.current,
        dark: isDark ? 1 : 0,
        diffuse: isDark ? 1.4 : 1.25,
        mapSamples: 18000,
        mapBrightness: isDark ? 5.8 : 5.2,
        mapBaseBrightness: isDark ? 0.08 : 0.04,
        baseColor: isDark ? [0.12, 0.18, 0.24] : [0.96, 0.98, 0.99],
        markerColor: isDark ? [0.18, 0.83, 0.75] : [0.06, 0.46, 0.43],
        glowColor: isDark ? [0.09, 0.16, 0.21] : [0.93, 0.96, 0.97],
        arcColor: isDark ? [0.18, 0.83, 0.75] : [0.06, 0.46, 0.43],
        arcWidth: 0.7,
        arcHeight: 0.26,
        markerElevation: 0.022,
        scale: 1.06,
        markers: [
          { location: [72, -42], size: 0.065, color: isDark ? [0.68, 0.56, 0.88] : [0.443, 0.349, 0.612] },
          { location: [6, 20], size: 0.08, color: isDark ? [0.95, 0.62, 0.34] : [0.729, 0.408, 0.18] },
        ],
        arcs: [
          { from: [72, -42], to: [6, 20], color: isDark ? [0.18, 0.83, 0.75] : [0.06, 0.46, 0.43] },
        ],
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

    const reduced = prefersReducedMotion();
    const animate = () => {
      if (!pointerDown.current) {
        if (Math.abs(velocityX.current) > 0.0003) {
          phiRef.current += velocityX.current;
          velocityX.current *= 0.94;
        } else if (!reduced) {
          phiRef.current += 0.0018;
        }
      }
      globe?.update({ phi: phiRef.current, theta: thetaRef.current });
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
          <circle cx="245" cy="145" r="8" fill="#71599c" />
          <circle cx="360" cy="295" r="10" fill="#ba682e" />
          <path d="M245 145 Q335 190 360 295" fill="none" stroke="#0f766e" strokeWidth="2.5" strokeDasharray="6 4" />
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
