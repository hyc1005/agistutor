import { useLayoutEffect, useRef } from 'react';
import { useWorldMap } from '../../world-map';
import { drawDotEarth, drawPolarFooterEarth, dotEarthRadius, getLandDots, getPalette, polarRadius } from '../../globe-renderer';
import { pickText, useLocale } from '../../i18n';

type Props = { open: boolean; selection: boolean; lab: boolean; activate: () => void };

export function TeachingGlobe({open, selection, lab, activate}: Props) {
  const [locale] = useLocale();
  const { world } = useWorldMap();
  const foot = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const angle = useRef(0);
  const label = selection ? pickText(locale,'引用到助教','Ask about selection') : pickText(locale,'问助教','Ask tutor');

  useLayoutEffect(() => {
    const spacer = foot.current!;
    const surface = canvas.current!;
    const target = button.current!;
    const context = surface.getContext('2d');
    if (!context) return;
    const dots = getLandDots(world);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    let frame = 0;
    let last = 0;
    let progress = 0;
    let latitude = 0;
    let radius = 0;
    let cx = 0;
    let cy = 0;
    let w = 0;
    let h = 0;
    let palette = getPalette();

    function draw() {
      if (open || document.hidden) return;
      const ctx = context!;
      const spin = angle.current;
      ctx.clearRect(0, 0, w, h);
      if (progress > 0) {
        drawPolarFooterEarth(ctx, w, h, world, 1, 0, spin, palette, {cx, cy, r:radius, latitude});
      }
      // Match the polar renderer's longitude so the continents keep their orientation.
      if (progress < 0.55) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(radius / dotEarthRadius, radius / dotEarthRadius);
        ctx.globalAlpha = 1 - progress / 0.55;
        drawDotEarth(ctx, dots, (spin - 108) * Math.PI / 180, latitude * Math.PI / 180,
          palette, 0, 0, dotEarthRadius);
        ctx.restore();
      }
    }

    // Track visible controls near the dock, including dynamically loaded chapters.
    const controls = new Set<Element>();
    const nearEdge = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) controls.add(entry.target);
        else controls.delete(entry.target);
      }
      layout();
    });
    const trackControls = () => {
      nearEdge.disconnect();
      controls.clear();
      document.querySelectorAll('main [role="slider"],main input[type="range"],.studio-pager button,.remote-guide,.task-overlay')
        .forEach(el => nearEdge.observe(el));
    };

    function layout() {
      const width = spacer.clientWidth; // Exclude the stable scrollbar gutter.
      const small = width <= 600 ? 20 : 24;
      const long = !lab && root.scrollHeight - spacer.offsetHeight > root.clientHeight + 1;
      spacer.toggleAttribute('data-long', long);
      const height = long ? spacer.clientHeight : 0;
      const remaining = root.scrollHeight - root.clientHeight - window.scrollY;
      const t = height ? Math.max(0, Math.min(1, 1 - remaining / height)) : 0;
      // Slide along the right edge before opening out into the footer.
      const slide = Math.min(1, t / 0.46);
      const unfold = Math.max(0, (t - 0.38) / 0.62);
      progress = reduced.matches ? Number(t >= 0.999) : unfold * unfold * (3 - 2 * unfold);
      const travel = reduced.matches ? progress : slide * slide * (3 - 2 * slide);
      const full = polarRadius(width, height);
      radius = small + (full - small) * progress;
      latitude = 19.5 + 59.5 * progress;
      const middle = root.clientHeight / 2;
      const obstacles = Array.from(controls, el => el.getBoundingClientRect())
        .filter(box => box.width && box.right > width - small * 2 - 20);
      const dock = [middle, ...obstacles.flatMap(box => [box.top - small - 12, box.bottom + small + 12])]
        .filter(y => y >= small + 12 && y <= root.clientHeight - small - 12 &&
          obstacles.every(box => y + small <= box.top || y - small >= box.bottom))
        .sort((a,b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle;
      // Keep the full compact globe unclipped 16px inside the right edge when docked,
      // then glide smoothly to the horizontal center as it unfolds into the footer.
      const dockCenterX = width - small - 16;
      const x = dockCenterX + (width * 0.5 - dockCenterX) * progress;
      const y = dock + (root.clientHeight - dock) * travel + 0.62 * full * progress;
      const padding = radius * (1 + 0.14 * progress) + 4;
      const left = Math.max(0, Math.floor(x - padding));
      const top = Math.max(0, progress === 1 ? root.clientHeight - height : 0, Math.floor(y - padding));
      w = Math.min(width, Math.ceil(x + padding)) - left;
      h = Math.min(root.clientHeight, Math.ceil(y + padding)) - top;
      cx = x - left;
      cy = y - top;
      const layer = surface.parentElement!;
      layer.style.bottom = (root.clientHeight - top - h) + 'px';
      layer.toggleAttribute('data-docked', progress === 0);
      layer.style.left = left + 'px';
      layer.style.width = w + 'px';
      layer.style.height = h + 'px';
      layer.style.setProperty('--globe-x', cx + 'px');
      layer.style.setProperty('--globe-top', Math.max(0, cy - radius) + 'px');
      target.style.clipPath = 'circle(' + radius + 'px at ' + cx + 'px ' + cy + 'px)';
      if (open) return;
      const dpr = Math.min(devicePixelRatio, 2);
      const pw = Math.round(w*dpr), ph = Math.round(h*dpr);
      if (surface.width !== pw) surface.width = pw;
      if (surface.height !== ph) surface.height = ph;
      context!.setTransform(dpr,0,0,dpr,0,0);
      draw();
    }

    function tick(time: number) {
      if (time - last >= 1000 / 24) {
        if (last) angle.current = (angle.current + Math.min(100, time-last) * (10 - 8*progress) / 1000) % 360;
        last = time;
        draw();
      }
      frame = requestAnimationFrame(tick);
    }
    function playback() {
      cancelAnimationFrame(frame);
      last = 0;
      if (!open && !document.hidden && !reduced.matches && !target.matches(':hover,:focus-visible')) {
        frame = requestAnimationFrame(tick);
      }
    }
    function refresh() {
      palette = getPalette();
      layout();
      playback();
    }

    const resize = new ResizeObserver(() => {
      trackControls();
      layout();
    });
    resize.observe(document.body);
    const observer = new MutationObserver(refresh);
    observer.observe(root, {attributes:true, attributeFilter:['data-theme']});
    if (lab) {
      for (const card of document.querySelectorAll('.task-overlay,.remote-guide')) {
        resize.observe(card);
        observer.observe(card, {attributes:true, attributeFilter:['style','class']});
      }
    }
    const controller = new AbortController();
    const options = {signal:controller.signal, passive:true};
    window.addEventListener('scroll', layout, options);
    window.addEventListener('resize', refresh, options);
    document.addEventListener('visibilitychange', refresh, options);
    reduced.addEventListener('change', refresh, options);
    for (const event of ['pointerenter','pointerleave','focus','blur']) target.addEventListener(event,playback,options);
    trackControls();
    refresh();
    return () => {
      cancelAnimationFrame(frame);
      controller.abort();
      observer.disconnect();
      resize.disconnect();
      nearEdge.disconnect();
    };
  }, [world, lab, open]);

  return <>
    <div ref={foot} className="teaching-foot" aria-hidden="true" />
    <div className="teaching-globe" hidden={open}>
      <canvas ref={canvas} aria-hidden="true" />
      <button ref={button} type="button" className="teaching-launch" aria-label={label}
        onMouseDown={event => event.preventDefault()} onClick={activate} />
      <span aria-hidden="true" className="teaching-hint" data-selected={selection}>{label}</span>
    </div>
  </>;
}
