import { useLocale } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import type { PauseReport } from '../studio-policy';
import { paths } from './keyline-paths';
import { useReplyPreferences } from './reply-prefs';

export type AgentStatusPhase = 'thinking' | 'working' | 'waiting' | 'done' | 'error';
export type AgentCurveStyle = 'precession' | 'rose';

const N = 240;

// Sample any closed parametric curve by arc length so the head moves at steady speed.
function sampleArcLength(pointAt: (u: number) => [number, number], steps = 1440): [number, number][] {
  const samples = Array.from({ length: steps + 1 }, (_, i) => {
    const [x, y] = pointAt(i / steps);
    return { x, y, distance: 0 };
  });
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    b.distance = a.distance + Math.hypot(a.x - b.x, a.y - b.y);
  }
  const total = samples[steps].distance || 1;
  let j = 1;
  return Array.from({ length: N }, (_, i) => {
    const d = (total * i) / N;
    while (j < steps && samples[j].distance < d) j++;
    const a = samples[j - 1], b = samples[j];
    const span = b.distance - a.distance || 1;
    const u = (d - a.distance) / span;
    return [a.x + u * (b.x - a.x), a.y + u * (b.y - a.y)];
  });
}

function rose(k: number) {
  return sampleArcLength((u) => {
    const a = u * Math.PI * (k % 2 ? 1 : 2);
    const r = 11.6 * Math.cos(k * a);
    return [16 + r * Math.cos(a), 16 + r * Math.sin(a)];
  });
}

// Orbital precession candidate: apsidal ellipse precessing cleanly around center.
function precession(lobes: number, ecc: number) {
  return sampleArcLength((u) => {
    const a = u * Math.PI * 2;
    const rx = 11.8;
    const ry = 11.8 * (1 - ecc);
    const px = rx * Math.cos(a);
    const py = ry * Math.sin(a);
    const tilt = (a / lobes) + Math.PI / 6;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    return [16 + px * c - py * s, 16 + px * s + py * c];
  });
}

const CURVES: Record<AgentCurveStyle, Record<'thinking' | 'working' | 'waiting', [number, number][]>> = {
  precession: {
    thinking: precession(2, 0.42),
    working: precession(3, 0.52),
    waiting: precession(1, 0.18),
  },
  rose: {
    thinking: rose(3),
    working: rose(5),
    waiting: rose(2),
  },
};

export function AgentStatus({
  phase,
  label,
  startedAt,
  delayMs,
  curve = 'precession',
  compact = false,
}: {
  phase: AgentStatusPhase;
  label: string;
  startedAt?: number;
  delayMs?: number;
  curve?: AgentCurveStyle;
  compact?: boolean;
}) {
  const en = useLocale()[0] === 'en';
  const replyPrefs = useReplyPreferences();
  const ref = useRef<HTMLCanvasElement>(null);
  const shapes = CURVES[curve];
  const points = useRef<[number, number][]>(shapes.thinking);
  const motion = useRef({ head: 0, rotation: 0 });
  const originRef = useRef<number>(startedAt ?? Date.now());
  if (startedAt !== undefined && startedAt !== originRef.current) {
    originRef.current = startedAt;
  }

  const effectiveDelay = delayMs ?? (phase === 'thinking' ? 300 : 0);
  const [visible, setVisible] = useState(() => effectiveDelay <= 0 || Date.now() - originRef.current >= effectiveDelay);
  const [seconds, setSeconds] = useState(() => Math.max(0, Math.floor((Date.now() - originRef.current) / 1000)));
  const settled = phase === 'done' || phase === 'error';

  useEffect(() => {
    if (effectiveDelay <= 0) {
      setVisible(true);
      return;
    }
    const elapsed = Date.now() - originRef.current;
    if (elapsed >= effectiveDelay) {
      setVisible(true);
      return;
    }
    setVisible(false);
    const id = window.setTimeout(() => setVisible(true), effectiveDelay - elapsed);
    return () => window.clearTimeout(id);
  }, [effectiveDelay, startedAt]);

  useEffect(() => {
    if (settled || phase === 'waiting') return;
    const sync = () => setSeconds(Math.max(0, Math.floor((Date.now() - originRef.current) / 1000)));
    sync();
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [phase, settled, startedAt]);

  useEffect(() => {
    if (!visible) return;
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx || !canvas || phase === 'done' || phase === 'error') return;
    const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
    const isReduced = () => reducedQuery.matches || !replyPrefs.motion;
    const from = points.current;
    const target = shapes[phase];
    const start = performance.now();
    let last = start;
    let id = 0;

    const draw = (now: number) => {
      id = 0;
      const dt = Math.min(0.06, Math.max(0, (now - last) / 1000));
      last = now;
      const reduced = isReduced();
      const t = reduced ? 1 : 1 - (1 - Math.min(1, (now - start) / 480)) ** 3;
      const path: [number, number][] = (points.current =
        t === 1
          ? target
          : target.map(([x, y], i) => [from[i][0] * (1 - t) + x * t, from[i][1] * (1 - t) + y * t]));
      const m = motion.current;
      if (!reduced) {
        m.head = (m.head + dt * (phase === 'working' ? 140 : phase === 'waiting' ? 28 : 84)) % N;
        if (phase === 'working') m.rotation += dt * 0.85;
        else if (curve === 'precession' && phase === 'thinking') m.rotation += dt * 0.24;
      }
      ctx.setTransform(3, 0, 0, 3, 0, 0);
      ctx.clearRect(0, 0, 32, 32);
      ctx.translate(16, 16);
      ctx.rotate(m.rotation);
      ctx.translate(-16, -16);
      ctx.strokeStyle = getComputedStyle(canvas).color;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [x, y] of path) ctx.lineTo(x, y);
      ctx.closePath();
      ctx.globalAlpha = phase === 'waiting' ? 0.2 : 0.28;
      ctx.lineWidth = 1.45;
      ctx.stroke();
      for (let i = 0; i < 56; i++) {
        const j = (Math.floor(m.head) + N - 56 + i) % N;
        ctx.beginPath();
        ctx.moveTo(path[j][0], path[j][1]);
        ctx.lineTo(path[(j + 1) % N][0], path[(j + 1) % N][1]);
        ctx.globalAlpha = (i / 56) ** 1.6;
        ctx.lineWidth = 1.35 + (1.35 * i) / 56;
        ctx.stroke();
      }
      if (!reduced && !document.hidden) {
        id = requestAnimationFrame(draw);
      }
    };

    const restart = () => {
      cancelAnimationFrame(id);
      id = 0;
      if (document.hidden) return;
      last = performance.now();
      draw(last);
    };

    restart();
    reducedQuery.addEventListener('change', restart);
    document.addEventListener('visibilitychange', restart);
    return () => {
      cancelAnimationFrame(id);
      reducedQuery.removeEventListener('change', restart);
      document.removeEventListener('visibilitychange', restart);
    };
  }, [phase, visible, curve, shapes, replyPrefs.motion]);

  if (!visible) return null;

  const waitHint =
    !settled && phase !== 'waiting' && !compact
      ? seconds >= 30
        ? en
          ? 'Taking longer than usual — you can stop anytime'
          : '等待较久，可随时点击停止'
        : seconds >= 10
          ? phase === 'working'
            ? en
              ? 'Still running tool step…'
              : '工具仍在执行中…'
            : en
              ? 'Waiting for model response…'
              : '正在等待模型响应…'
          : ''
      : '';

  return (
    <div
      className={`agent-thinking-bar studio-progress${compact ? ' is-compact' : ''}`}
      data-phase={phase}
      data-curve={curve}
      role="status"
      aria-live="polite"
    >
      <span className="studio-rose" aria-hidden="true">
        <canvas ref={ref} width="96" height="96" />
        {settled && (
          <svg viewBox="0 0 24 24">
            <path pathLength="1" d={phase === 'done' ? paths.check : paths.x} />
          </svg>
        )}
      </span>
      <span className="studio-progress-label">{label}</span>
      {!settled && phase !== 'waiting' && seconds >= 3 && (
        <small aria-hidden="true">{seconds}s</small>
      )}
      {waitHint && <span className="studio-progress-hint">{waitHint}</span>}
    </div>
  );
}

export function PauseCard({
  report,
  onContinue,
  onEdit,
  onEnd,
}: {
  report: PauseReport;
  onContinue: () => void;
  onEdit: () => void;
  onEnd: () => void;
}) {
  const en = useLocale()[0] === 'en';
  if (en)
    return (
      <section className="studio-pause" aria-label="Task paused">
        <AgentStatus phase="waiting" label="Paused for your input" delayMs={0} />
        <strong>{report.reason}</strong>
        <p>Completed · {report.completed.join(', ') || 'None confirmed'}</p>
        <p>Check · {report.pending.join(', ') || 'Current canvas'}</p>
        <p>
          {(report.elapsed / 1000).toFixed(1)} s · {report.commands} commands
        </p>
        <div>
          <button type="button" onClick={onContinue}>Continue</button>
          <button type="button" onClick={onEdit}>Adjust</button>
          <button type="button" onClick={onEnd}>End task</button>
        </div>
      </section>
    );
  return (
    <section className="studio-pause" aria-label="任务暂停报告">
      <AgentStatus phase="waiting" label="已暂停，等待你的选择" delayMs={0} />
      <strong>{report.reason}</strong>
      <p>已完成 · {report.completed.join('、') || '暂无已确认的步骤'}</p>
      <p>待核对 · {report.pending.join('、') || '当前画布'}</p>
      <p>
        本轮已用 {(report.elapsed / 1000).toFixed(1)} 秒 · {report.commands} 条命令 · {report.estimate}
      </p>
      <div>
        <button type="button" onClick={onContinue}>继续执行</button>
        <button type="button" onClick={onEdit}>调整任务</button>
        <button type="button" onClick={onEnd}>结束任务</button>
      </div>
    </section>
  );
}
