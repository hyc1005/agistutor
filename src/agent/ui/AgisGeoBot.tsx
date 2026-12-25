import { useEffect, useId, useRef, type RefObject } from 'react';
import { computeInputGazeTarget } from './geobot-gaze';
import { useReplyPreferences } from './reply-prefs';

export type GeoBotState = 'idle' | 'thinking' | 'notify';

export interface AgisGeoBotProps {
  size?: number;
  state?: GeoBotState;
  trackPointer?: boolean;
  focusTargetRef?: RefObject<HTMLTextAreaElement | HTMLInputElement | null>;
  showGrid?: boolean;
  showMoon?: boolean;
  idleMoonDelayMs?: number;
  className?: string;
}

/**
 * AGISTutor Atlas Plate Earth Bot
 * - Dual-theme native via CSS variables (Light Studio + Obsidian Dark)
 * - Default state = 'idle'; wide-sweep Moon gaze tracking when idle
 * - Distinct eye choreography for thinking (asymmetric ponder scan) & notify (bright pulse glance)
 * - Free-orbiting Moon (no orbital line) & Cobalt Blue solar-panel satellite in notify
 * - Zero 60fps React re-renders (direct SVG ref updates) + unique SVG IDs via useId()
 */
export function AgisGeoBot({
  size = 88,
  state = 'idle',
  trackPointer = true,
  focusTargetRef,
  showGrid = true,
  showMoon = true,
  idleMoonDelayMs = 3500,
  className = '',
}: AgisGeoBotProps) {
  const uid = useId().replace(/:/g, '');
  const oceanId = `agis-ocean-${uid}`;
  const clipId = `agis-clip-${uid}`;

  const replyPrefs = useReplyPreferences();
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<SVGGElement>(null);
  const landRef = useRef<SVGGElement>(null);
  const moonBackRef = useRef<SVGGElement>(null);
  const moonFrontRef = useRef<SVGGElement>(null);
  const leftEyeRef = useRef<SVGRectElement>(null);
  const rightEyeRef = useRef<SVGRectElement>(null);
  const winkRef = useRef<SVGPathElement>(null);
  const dot0Ref = useRef<SVGCircleElement>(null);
  const dot1Ref = useRef<SVGCircleElement>(null);
  const dot2Ref = useRef<SVGCircleElement>(null);
  const wave0Ref = useRef<SVGPathElement>(null);
  const wave1Ref = useRef<SVGPathElement>(null);
  const wave2Ref = useRef<SVGPathElement>(null);

  const stateRef = useRef<GeoBotState>(state);
  stateRef.current = state;
  const motionPrefRef = useRef<boolean>(replyPrefs.motion);
  motionPrefRef.current = replyPrefs.motion;

  useEffect(() => {
    const host = rootRef.current;
    if (!host) return;

    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointerQuery = window.matchMedia('(pointer: fine)');

    let visible = true;
    let raf = 0;
    let start = performance.now();
    let lastActive = Date.now();
    let ptrX = 0;
    let ptrY = 0;
    let inputFocused = false;
    let inputComposing = false;
    let inputHasText = false;
    let inputX = 0;
    let inputY = 0;
    let sx = 0;
    let sy = 0;
    let winking = false;
    let winkTimer1 = 0;
    let winkTimer2 = 0;

    const isReduced = () => reducedQuery.matches || !motionPrefRef.current;

    const applyFrame = (t: number, staticPose: boolean) => {
      const currentState = stateRef.current;
      const isThinking = currentState === 'thinking';
      const isNotify = currentState === 'notify';

      const a = staticPose ? 2.65 : t * 1.05 + 2.65;
      const rx = Math.cos(a) * 80;
      const ry = Math.sin(a) * 28;
      const mxOffset = rx * Math.cos(-0.34) - ry * Math.sin(-0.34);
      const myOffset = rx * Math.sin(-0.34) + ry * Math.cos(-0.34);
      const mx = 100 + mxOffset;
      const my = 100 + myOffset;
      const moonInFront = Math.sin(a) > 0;

      const typingMode = !staticPose && currentState === 'idle' && inputFocused && (inputHasText || inputComposing);
      const moonMode =
        !staticPose &&
        currentState === 'idle' &&
        !typingMode &&
        showMoon &&
        Date.now() - lastActive > idleMoonDelayMs;

      if (staticPose) {
        sx = 0;
        sy = 0;
      } else {
        let tx = trackPointer ? ptrX : 0;
        let ty = trackPointer ? ptrY : 0;
        if (typingMode) {
          tx = inputX;
          ty = inputY;
        } else if (moonMode) {
          tx = Math.max(-1, Math.min(1, mxOffset / 72));
          ty = Math.max(-1, Math.min(1, myOffset / 34));
        }
        sx += (tx - sx) * 0.14;
        sy += (ty - sy) * 0.14;
      }

      const floatY = staticPose ? 0 : Math.sin(t * 2.0) * 2.3;
      const glanceCycle = staticPose ? 0.5 : (Math.sin(t * 2.2) + 1) * 0.5;
      const ex = isThinking
        ? staticPose
          ? 4.2
          : 4.2 + Math.sin(t * 1.9) * 3.8
        : isNotify
          ? 5.4 * glanceCycle
          : sx * (moonMode ? 11.8 : 7.6);
      const ey = isThinking
        ? staticPose
          ? -4.0
          : -5.2 + Math.cos(t * 1.9) * 1.2
        : isNotify
          ? -4.2 * glanceCycle - (staticPose ? 0 : Math.abs(Math.sin(t * 4.4)) * 1.4)
          : sy * (moonMode ? 8.2 : 5.4);

      if (showMoon) {
        const moonTransform = `translate(${mx.toFixed(1)}, ${my.toFixed(1)})`;
        if (moonBackRef.current) {
          moonBackRef.current.style.display = moonInFront ? 'none' : '';
          moonBackRef.current.setAttribute('transform', moonTransform);
        }
        if (moonFrontRef.current) {
          moonFrontRef.current.style.display = moonInFront ? '' : 'none';
          moonFrontRef.current.setAttribute('transform', moonTransform);
        }
      }

      bodyRef.current?.setAttribute('transform', `translate(0, ${floatY.toFixed(2)})`);
      landRef.current?.setAttribute(
        'transform',
        `translate(${(sx * 4.5).toFixed(2)}, ${(sy * 3.0).toFixed(2)})`,
      );

      if (leftEyeRef.current) {
        leftEyeRef.current.setAttribute('x', (76.5 + ex).toFixed(2));
        leftEyeRef.current.setAttribute(
          'y',
          ((isThinking ? 95 : isNotify ? 89.8 : 91) + ey).toFixed(2),
        );
      }

      const showWink = !staticPose && currentState === 'idle' && winking;
      if (rightEyeRef.current) {
        rightEyeRef.current.style.display = showWink ? 'none' : '';
        rightEyeRef.current.setAttribute('x', (112.5 + ex).toFixed(2));
        rightEyeRef.current.setAttribute('y', ((isNotify ? 89.8 : 91) + ey).toFixed(2));
      }
      if (winkRef.current) {
        winkRef.current.style.display = showWink ? '' : 'none';
        winkRef.current.setAttribute(
          'd',
          `M ${(110.4 + ex).toFixed(2)} ${(101.2 + ey).toFixed(2)} Q ${(118 + ex).toFixed(2)} ${(92.8 + ey).toFixed(2)} ${(125.6 + ex).toFixed(2)} ${(101.2 + ey).toFixed(2)}`,
        );
      }

      if (isThinking) {
        const dots = [dot0Ref.current, dot1Ref.current, dot2Ref.current];
        dots.forEach((dot, i) => {
          if (!dot) return;
          const cy = staticPose ? 0 : Math.sin(t * 5.0 - i * 0.9) * 3.5;
          dot.setAttribute('cy', cy.toFixed(2));
        });
      }

      if (isNotify) {
        const wavePhase = staticPose ? 1.4 : (t * 2.3) % 3;
        const waves: Array<[SVGPathElement | null, number, number, number]> = [
          [wave0Ref.current, 0.3, 0.7, 0.5],
          [wave1Ref.current, 0.25, 0.75, 1.4],
          [wave2Ref.current, 0.2, 0.8, 2.3],
        ];
        for (const [el, base, amp, center] of waves) {
          if (!el) continue;
          const op = staticPose
            ? 0.72
            : base + amp * Math.max(0, 1 - Math.abs(wavePhase - center));
          el.setAttribute('opacity', op.toFixed(3));
        }
      }
    };

    const clearWinkTimers = () => {
      window.clearTimeout(winkTimer1);
      window.clearTimeout(winkTimer2);
      winkTimer1 = 0;
      winkTimer2 = 0;
      winking = false;
    };

    const scheduleWink = () => {
      clearWinkTimers();
      if (isReduced() || stateRef.current !== 'idle' || document.hidden || !visible) return;
      winkTimer1 = window.setTimeout(() => {
        if (stateRef.current !== 'idle' || document.hidden || !visible || isReduced()) return;
        winking = true;
        winkTimer2 = window.setTimeout(() => {
          winking = false;
          scheduleWink();
        }, 650);
      }, 5800 + Math.random() * 4200);
    };

    const loop = (now: number) => {
      raf = 0;
      if (document.hidden || !visible || isReduced()) {
        applyFrame(0, true);
        return;
      }
      applyFrame((now - start) / 1000, false);
      raf = requestAnimationFrame(loop);
    };

    const syncPlayback = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (document.hidden || !visible || isReduced()) {
        clearWinkTimers();
        applyFrame(0, true);
        return;
      }
      start = performance.now();
      scheduleWink();
      raf = requestAnimationFrame(loop);
    };

    const onActive = () => {
      lastActive = Date.now();
    };

    const onPointerMove = (e: PointerEvent) => {
      onActive();
      if (!trackPointer || !finePointerQuery.matches || isReduced() || !visible || document.hidden) return;
      const r = host.getBoundingClientRect();
      if (!r.width || !r.height) return;
      ptrX = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 260));
      ptrY = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 260));
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        visible = Boolean(entry?.isIntersecting);
        syncPlayback();
      },
      { threshold: 0.01 },
    );
    observer.observe(host);

    const syncInputGaze = (target: HTMLTextAreaElement | HTMLInputElement, composingText?: string) => {
      onActive();
      const text = target.value;
      const previewText = composingText ? `${text}${composingText}` : text;
      inputHasText = previewText.length > 0;
      if (!inputFocused || (!inputHasText && !inputComposing) || isReduced() || !visible || document.hidden) return;
      const hostRect = host.getBoundingClientRect();
      const inputRect = target.getBoundingClientRect();
      const sel = composingText ? previewText.length : target.selectionStart;
      const gaze = computeInputGazeTarget(hostRect, inputRect, previewText, sel);
      inputX = gaze.x;
      inputY = gaze.y;
    };

    const controller = new AbortController();
    const opts = { signal: controller.signal, passive: true } as const;
    window.addEventListener('pointermove', onPointerMove, opts);
    window.addEventListener('keydown', onActive, opts);
    document.addEventListener('visibilitychange', syncPlayback, opts);
    reducedQuery.addEventListener('change', syncPlayback, { signal: controller.signal });

    const targetEl = focusTargetRef?.current;
    if (targetEl) {
      inputFocused = document.activeElement === targetEl;
      if (inputFocused) syncInputGaze(targetEl);
      targetEl.addEventListener('focus', () => {
        inputFocused = true;
        syncInputGaze(targetEl);
      }, opts);
      targetEl.addEventListener('blur', () => {
        inputFocused = false;
        inputComposing = false;
        inputHasText = false;
      }, opts);
      targetEl.addEventListener('input', () => syncInputGaze(targetEl), opts);
      targetEl.addEventListener('keyup', () => syncInputGaze(targetEl), opts);
      targetEl.addEventListener('click', () => syncInputGaze(targetEl), opts);
      targetEl.addEventListener('compositionstart', () => {
        inputFocused = true;
        inputComposing = true;
        syncInputGaze(targetEl);
      }, opts);
      targetEl.addEventListener('compositionupdate', (e) => {
        inputFocused = true;
        inputComposing = true;
        syncInputGaze(targetEl, (e as CompositionEvent).data ?? '');
      }, opts);
      targetEl.addEventListener('compositionend', () => {
        inputComposing = false;
        syncInputGaze(targetEl);
      }, opts);
    }

    syncPlayback();

    return () => {
      cancelAnimationFrame(raf);
      clearWinkTimers();
      controller.abort();
      observer.disconnect();
    };
  }, [trackPointer, focusTargetRef, state, showMoon, idleMoonDelayMs, replyPrefs.motion]);

  const isThinking = state === 'thinking';
  const isNotify = state === 'notify';

  const renderMoon = (moonRef: RefObject<SVGGElement | null>, hiddenByDefault: boolean) => (
    <g
      ref={moonRef}
      transform="translate(29.8, 138.4)"
      style={hiddenByDefault ? { display: 'none' } : undefined}
    >
      <circle
        r="10.4"
        fill="var(--bot-moon-mid, #e2e8f0)"
        stroke="var(--ink-border, #1e293b)"
        strokeWidth="1.35"
      />
      <circle cx="-3" cy="-2.2" r="2.3" fill="var(--bot-moon-crater, #94a3b8)" opacity="0.48" />
      <circle cx="3.4" cy="2.6" r="1.7" fill="var(--bot-moon-crater, #94a3b8)" opacity="0.42" />
    </g>
  );

  return (
    <div
      ref={rootRef}
      className={`agis-geo-bot ${className}`.trim()}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={size} height={size} viewBox="0 0 200 200" fill="none">
        <defs>
          <radialGradient id={oceanId} cx="34%" cy="28%" r="74%">
            <stop offset="0%" style={{ stopColor: 'var(--bot-ocean-light, #f8fcfb)' }} />
            <stop offset="60%" style={{ stopColor: 'var(--bot-ocean-mid, #e6f4f1)' }} />
            <stop offset="100%" style={{ stopColor: 'var(--bot-ocean-dark, #cde6e0)' }} />
          </radialGradient>
          <clipPath id={clipId}>
            <circle cx="100" cy="100" r="62" />
          </clipPath>
        </defs>

        {showMoon && renderMoon(moonBackRef, true)}

        <g ref={bodyRef}>
          <circle cx="100" cy="100" r="62" fill={`url(#${oceanId})`} />

          <g clipPath={`url(#${clipId})`} ref={landRef}>
            <path
              d="M 28 66 C 39 50, 58 46, 64 59 C 68 68, 57 79, 54 90 C 51 101, 61 114, 55 127 C 49 138, 35 132, 30 116 C 26 102, 24 80, 28 66 Z"
              fill="var(--accent, #0f766e)"
              fillOpacity="0.34"
            />
            <path
              d="M 134 48 C 150 44, 168 56, 172 76 C 175 91, 162 102, 156 112 C 150 122, 152 133, 143 138 C 135 142, 132 130, 136 119 C 140 108, 145 99, 140 87 C 135 75, 126 52, 134 48 Z"
              fill="var(--accent, #0f766e)"
              fillOpacity="0.34"
            />
            {showGrid && (
              <g stroke="var(--accent, #0f766e)" strokeOpacity="0.22" strokeWidth="0.95" fill="none">
                <ellipse cx="100" cy="100" rx="24" ry="62" />
                <ellipse cx="100" cy="100" rx="48" ry="62" />
                <line x1="36" y1="100" x2="164" y2="100" />
              </g>
            )}
          </g>

          <circle cx="100" cy="100" r="62" stroke="var(--ink-border, #1e293b)" strokeWidth="1.75" fill="none" />

          <rect
            ref={leftEyeRef}
            x="76.5"
            y={isThinking ? 95 : isNotify ? 89.8 : 91}
            width={isNotify ? 11.8 : 11}
            height={isThinking ? 12.4 : isNotify ? 20.4 : 18}
            rx="5.5"
            fill="var(--ink, #111827)"
          />
          <rect
            ref={rightEyeRef}
            x="112.5"
            y={isNotify ? 89.8 : 91}
            width={isNotify ? 11.8 : 11}
            height={isNotify ? 20.4 : 18}
            rx="5.5"
            fill="var(--ink, #111827)"
          />
          <path
            ref={winkRef}
            d="M 110.4 101.2 Q 118 92.8 125.6 101.2"
            stroke="var(--ink, #111827)"
            strokeWidth="3.1"
            strokeLinecap="round"
            fill="none"
            style={{ display: 'none' }}
          />
        </g>

        {showMoon && renderMoon(moonFrontRef, false)}

        {isThinking && (
          <g transform="translate(154, 34)">
            <rect
              x="-26"
              y="-13.5"
              width="52"
              height="26"
              rx="8"
              fill="var(--panel, #ffffff)"
              stroke="var(--ink-border, #1e293b)"
              strokeWidth="1.6"
            />
            <circle ref={dot0Ref} cx="-13.5" cy="0" r="4.1" fill="var(--accent, #0f766e)" />
            <circle ref={dot1Ref} cx="0" cy="0" r="4.1" fill="#14b8a6" />
            <circle ref={dot2Ref} cx="13.5" cy="0" r="4.1" fill="var(--subtle, #64748b)" />
          </g>
        )}

        {isNotify && (
          <g transform="translate(148, 52) rotate(45)">
            <rect
              x="-19"
              y="-4.4"
              width="10.5"
              height="8.8"
              rx="1.8"
              fill="#2563eb"
              stroke="var(--ink-border, #1e293b)"
              strokeWidth="1.3"
            />
            <rect
              x="8.5"
              y="-4.4"
              width="10.5"
              height="8.8"
              rx="1.8"
              fill="#2563eb"
              stroke="var(--ink-border, #1e293b)"
              strokeWidth="1.3"
            />
            <rect
              x="-5.5"
              y="-6.2"
              width="11"
              height="12.4"
              rx="2.5"
              fill="var(--panel, #ffffff)"
              stroke="var(--ink-border, #1e293b)"
              strokeWidth="1.5"
            />
            <line
              x1="0"
              y1="-6.2"
              x2="0"
              y2="-10.8"
              stroke="var(--ink-border, #1e293b)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <circle cx="0" cy="-12" r="1.8" fill="var(--accent, #0f766e)" />
            <g strokeLinecap="round" fill="none">
              <path
                ref={wave0Ref}
                d="M -5.5 -19.2 A 8.5 8.5 0 0 1 5.5 -19.2"
                stroke="var(--accent, #0f766e)"
                strokeWidth="2.6"
                opacity="0.72"
              />
              <path
                ref={wave1Ref}
                d="M -9.8 -24.4 A 14.5 14.5 0 0 1 9.8 -24.4"
                stroke="#14b8a6"
                strokeWidth="2.4"
                opacity="0.72"
              />
              <path
                ref={wave2Ref}
                d="M -14.0 -29.8 A 20.5 20.5 0 0 1 14.0 -29.8"
                stroke="#5eead4"
                strokeWidth="2.2"
                opacity="0.72"
              />
            </g>
          </g>
        )}
      </svg>
    </div>
  );
}
