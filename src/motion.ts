import { createContext, createElement, useContext, useLayoutEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';

/**
 * Small animation layer for concept visuals, modelled on Protocol Explorer:
 * rAF-driven tweens with scoped clocks (speed / pause / replay), async scripts
 * that cancel cleanly when a step changes, and a reduced-motion path that jumps
 * straight to each end state.
 */

export const ease = {
  /** Fast start, long soft landing — cubic-bezier(0.16, 1, 0.3, 1). */
  out: (t: number) => 1 - (1 - t) ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  /** Slight overshoot, for things that "pop" into place. */
  back: (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
  linear: (t: number) => t,
};
export const EASE_OUT_CSS = 'cubic-bezier(0.23, 1, 0.32, 1)';

const MAX_FRAME_DELTA_MS = 100;

const reducedQuery = typeof window !== 'undefined' && window.matchMedia
  ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
export const prefersReducedMotion = () => !!reducedQuery?.matches;

export type ClockSnapshot = { speed: number; paused: boolean; replayId: number };

export type MotionClock = {
  readonly speed: number;
  readonly paused: boolean;
  readonly replayId: number;
  setSpeed(value: number): void;
  pause(): void;
  resume(): void;
  replay(): void;
  track(a: Animation): Animation;
  subscribe(listener: () => void): () => void;
  getSnapshot(): ClockSnapshot;
  /** Internal: register a wake callback invoked when the clock resumes. */
  onResume(listener: () => void): () => void;
};

export function createMotionClock(): MotionClock {
  let speed = 1;
  let paused = false;
  let replayId = 0;
  let snapshot: ClockSnapshot = { speed, paused, replayId };
  const animations = new Set<Animation>();
  const listeners = new Set<() => void>();
  const resumeListeners = new Set<() => void>();

  const sync = (a: Animation) => {
    a.playbackRate = speed;
    if (paused && a.playState === 'running') a.pause();
    if (!paused && a.playState === 'paused') a.play();
  };

  const emit = () => {
    snapshot = { speed, paused, replayId };
    listeners.forEach(fn => fn());
  };

  return {
    get speed() { return speed; },
    get paused() { return paused; },
    get replayId() { return replayId; },
    setSpeed(value: number) {
      if (value <= 0 || value === speed) return;
      speed = value;
      animations.forEach(sync);
      emit();
    },
    pause() {
      if (paused) return;
      paused = true;
      animations.forEach(sync);
      emit();
    },
    resume() {
      if (!paused) return;
      paused = false;
      animations.forEach(sync);
      resumeListeners.forEach(fn => fn());
      emit();
    },
    replay() {
      if (paused) {
        paused = false;
        animations.forEach(sync);
        resumeListeners.forEach(fn => fn());
      }
      replayId += 1;
      emit();
    },
    track(a: Animation) {
      animations.add(a);
      sync(a);
      const drop = () => animations.delete(a);
      a.addEventListener('finish', drop);
      a.addEventListener('cancel', drop);
      return a;
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot() {
      return snapshot;
    },
    onResume(listener: () => void) {
      resumeListeners.add(listener);
      return () => { resumeListeners.delete(listener); };
    },
  };
}

/** Fallback shared clock for components mounted outside a MotionClockProvider. */
export const motionClock = createMotionClock();

const ClockContext = createContext<MotionClock>(motionClock);

export function MotionClockProvider({ clock, children }: { clock: MotionClock; children: ReactNode }) {
  return createElement(ClockContext.Provider, { value: clock }, children);
}

export function useMotionClock(): MotionClock {
  return useContext(ClockContext);
}

export function useMotionClockState(clock?: MotionClock): ClockSnapshot {
  const target = clock ?? useContext(ClockContext);
  return useSyncExternalStore(target.subscribe, target.getSnapshot, target.getSnapshot);
}

export type Token = { cancelled: boolean };

/**
 * Advance `onFrame(progress)` from 0 to 1 over `duration` ms of clock time.
 * Clamps frame deltas to avoid tab-switch teleports and stops rAF while paused.
 */
export function tween(
  duration: number,
  token: Token,
  onFrame: (t: number) => void = () => {},
  clock: MotionClock = motionClock,
): Promise<void> {
  if (prefersReducedMotion() || duration <= 0) {
    if (!token.cancelled) onFrame(1);
    return Promise.resolve();
  }
  return new Promise(resolve => {
    let last: number | null = null;
    let elapsed = 0;
    let rafId: number | null = null;
    let unsubResume: (() => void) | null = null;

    const cleanup = () => {
      if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
      if (unsubResume) { unsubResume(); unsubResume = null; }
    };

    const schedule = () => {
      if (rafId !== null || token.cancelled) return;
      last = null;
      rafId = requestAnimationFrame(frame);
    };

    const frame = (now: number) => {
      rafId = null;
      if (token.cancelled) { cleanup(); return resolve(); }
      if (clock.paused) {
        // Stop spinning rAF while paused; resume listener will restart us.
        last = null;
        return;
      }
      if (last !== null) {
        const dt = Math.min(Math.max(0, now - last), MAX_FRAME_DELTA_MS);
        elapsed += dt * clock.speed;
      }
      last = now;
      const t = Math.min(1, elapsed / duration);
      onFrame(t);
      if (t < 1) {
        rafId = requestAnimationFrame(frame);
      } else {
        cleanup();
        resolve();
      }
    };

    unsubResume = clock.onResume(() => {
      if (!token.cancelled) schedule();
    });

    if (!clock.paused) schedule();
  });
}

export const wait = (ms: number, token: Token, clock: MotionClock = motionClock) =>
  tween(ms, token, undefined, clock);

export type Script = (run: {
  tween: (ms: number, f?: (t: number) => void) => Promise<void>;
  wait: (ms: number) => Promise<void>;
  token: Token;
  clock: MotionClock;
}) => Promise<void> | void;

/**
 * Run an async animation script whenever `deps` or the enclosing clock's
 * `replayId` changes. Cancels the previous run first to avoid stale frames.
 */
export function useMotionScript(script: Script, deps: unknown[]) {
  const clock = useMotionClock();
  const { replayId } = useMotionClockState(clock);
  const latest = useRef(script);
  latest.current = script;
  // Layout effect: the script can set its start state before the first paint, so nothing flashes.
  useLayoutEffect(() => {
    const token: Token = { cancelled: false };
    void latest.current({
      tween: (ms, f) => tween(ms, token, f, clock),
      wait: ms => wait(ms, token, clock),
      token,
      clock,
    });
    return () => { token.cancelled = true; };
  }, [...deps, clock, replayId]);
}

/** Smoothly interpolate an SVG's `viewBox` between two `[x, y, w, h]` tuples. */
export type ViewBox = [number, number, number, number];

export function tweenViewBox(
  svg: SVGSVGElement,
  from: ViewBox,
  to: ViewBox,
  duration: number,
  token: Token,
  clock: MotionClock = motionClock,
) {
  return tween(duration, token, t => {
    const k = ease.inOut(t);
    const box = from.map((v, i) => (v + (to[i] - v) * k).toFixed(2)).join(' ');
    svg.setAttribute('viewBox', box);
  }, clock);
}

/** Point at `fraction` (0..1) along an SVG path, falling back to origin if unsupported. */
export function pointAt(path: SVGGeometryElement, fraction: number) {
  const total = path.getTotalLength?.() ?? 0;
  const p = path.getPointAtLength?.(total * Math.max(0, Math.min(1, fraction)));
  return p ? { x: p.x, y: p.y } : { x: 0, y: 0 };
}
