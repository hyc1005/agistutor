import { useRef, useState } from 'react';
import { useObservationChoice } from './concept-guide';
import { prefersReducedMotion, useMotionScript } from './motion';
import { NETWORK_NODES, raceProgress, type Point2D, type RunnerState } from './stage-math';

function toPath(points: Point2D[]) {
  if (!points.length) return '';
  return `M${points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}`;
}

function colorFor(status: RunnerState['status']) {
  if (status === 'winner') return '#1f7a4c';
  if (status === 'eliminated-slow' || status === 'eliminated-blocked') return '#b3412e';
  return '#2d6a8e';
}

function NumericPractice({ closed }: { closed: boolean }) {
  const [value, setValue] = useState('');
  const [checked, setChecked] = useState(false);
  const target = closed ? 90 : 70;
  return <div className="study-answer">
    <label>当前最短步行距离（米） <input type="number" step="any" value={value}
      onChange={event => { setValue(event.target.value); setChecked(false); }} /></label>
    <button className="button compact" disabled={!value.trim()} onClick={() => setChecked(true)}>核对计算</button>
    {checked && <ul aria-live="polite">
      <li>当前最短步行距离（米） · {Math.abs(Number(value) - target) < 0.0005 ? '正确' : '只使用开放道路，把每一段的长度相加。'}</li>
    </ul>}
  </div>;
}

/**
 * Flagship Stage 1: Concurrent Shortest-Path Race & Elimination.
 * Both candidate routes depart A simultaneously at identical speed:
 * - Open: A→B→D arrives first at 70 m (green winner); A→C→D lags 20 m behind and turns red (eliminated).
 * - Closed B→D: A→B→D hits the roadblock at 55 m and turns red (eliminated); A→C→D wins at 90 m.
 */
export function NetworkStage({ step }: { step: number }) {
  const [closed, setClosed] = useObservationChoice(step, step >= 1);
  const [runId, setRunId] = useState(0);
  // Step 1 stops right after the roadblock elimination so the student sees why B→D fails.
  const stopAtClosure = step === 1 && closed;
  const maxMetres = !closed ? 70 : stopAtClosure ? 58 : 90;
  const [elapsed, setElapsed] = useState(prefersReducedMotion() ? maxMetres : 0);
  const pulseRef = useRef<SVGCircleElement>(null);

  useMotionScript(async ({ tween, wait }) => {
    const pulse = pulseRef.current;
    if (pulse) { pulse.setAttribute('r', '0'); pulse.style.opacity = '0'; }
    if (prefersReducedMotion()) {
      setElapsed(maxMetres);
      return;
    }
    setElapsed(0);
    await wait(160);
    // Constant physical speed: ~32 ms per metre so distance difference is felt directly in time.
    await tween(maxMetres * 32, t => {
      setElapsed(t * maxMetres);
    });
    setElapsed(maxMetres);
    if (!stopAtClosure && pulse) {
      await tween(560, t => {
        pulse.setAttribute('r', (10 + t * 28).toFixed(1));
        pulse.style.opacity = String(0.75 * (1 - t));
      });
      pulse.style.opacity = '0';
    }
  }, [closed, stopAtClosure, runId]);

  const { abd, acd } = raceProgress(elapsed, closed);
  const abdColor = colorFor(abd.status);
  const acdColor = colorFor(acd.status);
  const abdEliminated = abd.status === 'eliminated-blocked';
  const acdEliminated = acd.status === 'eliminated-slow';
  const winnerIsAbd = abd.status === 'winner';
  const winnerIsAcd = acd.status === 'winner';

  return <section className="study-state">
    <div className="visual-stage">
      <div className="stage-header">
        <span className="stage-kicker">并发竞速 · 两条路线从 A 同时等速出发</span>
        <button type="button" className="button compact stage-corner-btn" onClick={() => setRunId(n => n + 1)}>↻ 重跑竞速</button>
      </div>
      <svg className="stage-svg" viewBox="0 0 560 320" role="img"
        aria-label={closed ? 'B 到 D 已关闭，A 经 B 到 D 撞障淘汰，A 经 C 到 D 胜出（90 米）' : '两条路线同时从 A 出发，A 经 B 到 D 率先到达（70 米），A 经 C 到 D 较慢淘汰'}>
        <defs>
          <pattern id="net-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0V28" fill="none" stroke="#e4ebe2" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="560" height="320" fill="url(#net-grid)" />

        {/* Straight-line reference (not walkable) */}
        <line x1="110" y1="245" x2="420" y2="95" stroke="#99a89f" strokeWidth="1.5" strokeDasharray="4 6" />
        <text x="272" y="182" textAnchor="middle" className="stage-muted-label" transform="rotate(-25.8 272 182)">直线 50 m（不可直接穿越）</text>

        {/* Base road network */}
        <path d="M110,245 H420 M110,245 V95 L195,58 L305,48 L420,95" fill="none" stroke="#c3cfc6" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />

        {/* Clickable B→D road segment */}
        <g className="stage-clickable" onClick={() => setClosed(!closed)} role="button" tabIndex={0}
          aria-label="切换 B–D 路段通断"
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setClosed(!closed); } }}>
          <line x1="420" y1="245" x2="420" y2="95" stroke="transparent" strokeWidth="26" />
          <line x1="420" y1="245" x2="420" y2="95"
            stroke={closed ? '#cf7d6f' : '#c3cfc6'} strokeWidth="7" strokeDasharray={closed ? '8 7' : undefined} strokeLinecap="round" />
        </g>

        {/* Live raced trails */}
        <path d={toPath(acd.trail)} fill="none" stroke={acdColor} strokeWidth={winnerIsAcd ? 7 : 5}
          strokeDasharray={acdEliminated ? '7 5' : undefined} strokeLinecap="round" strokeLinejoin="round" opacity={acdEliminated ? 0.78 : 1} />
        <path d={toPath(abd.trail)} fill="none" stroke={abdColor} strokeWidth={winnerIsAbd ? 7 : 5}
          strokeDasharray={abdEliminated ? '7 5' : undefined} strokeLinecap="round" strokeLinejoin="round" opacity={abdEliminated ? 0.78 : 1} />

        {/* Roadblock barrier on B→D midpoint */}
        {closed && <g transform="translate(420 170)">
          <rect x="-18" y="-8" width="36" height="16" rx="4" fill="#b3412e" />
          <path d="M-11 -4 L-5 4 M-1 -4 L5 4 M9 -4 L13 2" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        </g>}

        {/* Road distance badges */}
        <text x="265" y="268" textAnchor="middle" className="stage-dist">40 m</text>
        <text x="84" y="175" textAnchor="end" className="stage-dist">30 m</text>
        <text x="255" y="36" textAnchor="middle" className="stage-dist">60 m（弯折路）</text>
        <text x="444" y="174" className="stage-dist" style={{ fill: closed ? '#b3412e' : undefined }}>
          {closed ? '关闭（点击恢复）' : '30 m（点击关闭）'}
        </text>

        {/* Arrival pulse at D */}
        <circle ref={pulseRef} className="motion-ring" cx={NETWORK_NODES.D[0]} cy={NETWORK_NODES.D[1]} r="0" style={{ opacity: 0 }} />

        {/* Intersection nodes */}
        {([['A', NETWORK_NODES.A, -22, 22], ['B', NETWORK_NODES.B, 22, 22], ['C', NETWORK_NODES.C, -22, -14], ['D', NETWORK_NODES.D, 22, -14]] as const).map(([name, [x, y], ox, oy]) => (
          <g key={name}>
            <circle cx={x} cy={y} r="7" fill="#fff" stroke="#2d4437" strokeWidth="2.5" />
            <text x={x + ox} y={y + oy} textAnchor="middle" className="stage-node-label">{name}</text>
          </g>
        ))}

        {/* Runner 1 (A→B→D) + moving pill */}
        <g transform={`translate(${abd.x.toFixed(1)} ${abd.y.toFixed(1)})`}>
          <circle r="11" fill={abdColor} opacity="0.2" />
          <circle r="5.5" fill={abdColor} stroke="#fff" strokeWidth="2" />
          {abd.status === 'running' && abd.metres > 2 && <g transform="translate(0 -16)">
            <rect x="-24" y="-11" width="48" height="18" rx="9" fill={abdColor} />
            <text y="2" textAnchor="middle" className="stage-pill-text">{Math.round(abd.metres)} m</text>
          </g>}
        </g>

        {/* Runner 2 (A→C→D) + moving pill */}
        <g transform={`translate(${acd.x.toFixed(1)} ${acd.y.toFixed(1)})`}>
          <circle r="11" fill={acdColor} opacity="0.2" />
          <circle r="5.5" fill={acdColor} stroke="#fff" strokeWidth="2" />
          {acd.status === 'running' && acd.metres > 2 && <g transform="translate(0 -16)">
            <rect x="-24" y="-11" width="48" height="18" rx="9" fill={acdColor} />
            <text y="2" textAnchor="middle" className="stage-pill-text">{Math.round(acd.metres)} m</text>
          </g>}
        </g>

        {/* In-canvas causal callouts */}
        {winnerIsAbd && <g className="stage-callout is-win" transform="translate(420 58)">
          <rect x="-66" y="-16" width="132" height="26" rx="13" />
          <text y="1" textAnchor="middle">最快到达 · 70 m</text>
        </g>}
        {acdEliminated && <g className="stage-callout is-fail" transform={`translate(${Math.min(285, acd.x).toFixed(1)} ${(acd.y + 30).toFixed(1)})`}>
          <rect x="-68" y="-16" width="136" height="26" rx="13" />
          <text y="1" textAnchor="middle">慢 20 m · 淘汰</text>
        </g>}
        {abdEliminated && <g className="stage-callout is-fail" transform="translate(342 170)">
          <rect x="-68" y="-13" width="136" height="26" rx="13" />
          <text y="4" textAnchor="middle">路段关闭 · 淘汰</text>
        </g>}
        {winnerIsAcd && <g className="stage-callout is-win" transform="translate(420 58)">
          <rect x="-74" y="-16" width="148" height="26" rx="13" />
          <text y="1" textAnchor="middle">替代最短路 · 90 m</text>
        </g>}
      </svg>

      <div className="stage-dock">
        <label className="stage-check"><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> 关闭 B 到 D</label>
        <span className="stage-hint">也可直接点击图上 B–D 路段切换通断</span>
      </div>
    </div>

    <details key={closed ? 'route-closed' : 'route-open'}><summary>查看可走路线</summary>
      <p>{closed ? 'A → C → D（30 + 60 米）' : 'A → B → D（40 + 30 米），或 A → C → D（30 + 60 米）'}</p>
    </details>
    <details className="course-unit-details"><summary>独立练习 · 计算最短距离</summary>
      <NumericPractice key={String(closed)} closed={closed} />
    </details>
  </section>;
}
