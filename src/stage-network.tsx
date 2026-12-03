import { useEffect, useMemo, useRef, useState } from 'react';
import { useObservationChoice } from './concept-guide';
import { CENTER, loadCampus, type Campus } from './campus';
import { prefersReducedMotion, useMotionScript } from './motion';
import { pickText, useLocale } from './i18n';
import {
  CAMPUS_BARRIER_METRES,
  CAMPUS_DEST,
  CAMPUS_ORIGIN,
  CAMPUS_ROUTE_DETOUR_METRES,
  CAMPUS_ROUTE_DETOUR_POINTS,
  CAMPUS_ROUTE_FAST_METRES,
  CAMPUS_ROUTE_FAST_POINTS,
  CAMPUS_STRAIGHT_METRES,
  raceProgress,
  samplePolylineAtMetres,
  type Point2D,
  type RunnerState,
} from './stage-math';

// Project local campus metres (origin = AED) into our 560x320 SVG viewport.
const SCALE = 1.82;
const ORIGIN_X = 468;
const ORIGIN_Y = 74;
const project = ([mx, my]: Point2D): Point2D => [ORIGIN_X + mx * SCALE, ORIGIN_Y - my * SCALE];

function toSvgPath(points: Point2D[]) {
  if (!points.length) return '';
  return `M${points.map(p => project(p).map(v => v.toFixed(1)).join(',')).join(' L')}`;
}

function colorFor(status: RunnerState['status']) {
  if (status === 'winner') return '#1f7a4c';
  if (status === 'eliminated-slow' || status === 'eliminated-blocked') return '#b3412e';
  return '#2d6a8e';
}

/**
 * Real UC Davis Campus Shortest-Path Concurrent Race & Elimination.
 * Origin: Walker Hall -> Destination: Teaching AED (real OpenStreetMap walkways).
 */
export function NetworkStage({ step }: { step: number }) {
  const [locale] = useLocale();
  const [campus, setCampus] = useState<Campus | null>(null);
  const [closed, setClosed] = useObservationChoice(step, step >= 1);
  const [runId, setRunId] = useState(0);
  const maxMetres = closed ? CAMPUS_ROUTE_DETOUR_METRES : CAMPUS_ROUTE_FAST_METRES;
  const [elapsed, setElapsed] = useState(prefersReducedMotion() ? maxMetres : 0);
  const pulseRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    let active = true;
    loadCampus().then(data => { if (active) setCampus(data); }).catch(() => {});
    return () => { active = false; };
  }, []);

  // Pre-project nearby real campus buildings & paths as crisp cartographic basemap.
  const basemap = useMemo(() => {
    if (!campus) return { buildings: [] as { d: string; isWalker: boolean }[], paths: [] as string[] };
    const xScale = 111195 * Math.cos(CENTER[1] * Math.PI / 180);
    const toM = ([lon, lat]: number[]): Point2D => [(lon - CENTER[0]) * xScale, (lat - CENTER[1]) * 111195];
    const inView = ([mx, my]: Point2D) => mx > -275 && mx < 75 && my > -165 && my < 65;
    const buildings: { d: string; isWalker: boolean }[] = [];
    const paths: string[] = [];

    for (const f of campus.features) {
      if (f.properties.kind === 'building' && f.geometry.type === 'Polygon') {
        const ring = f.geometry.coordinates[0].map(toM);
        if (ring.some(inView)) {
          buildings.push({ d: `${toSvgPath(ring)} Z`, isWalker: f.properties.name === 'Walker Hall' });
        }
      } else if (f.properties.kind === 'path' && f.geometry.type === 'LineString') {
        const pts = f.geometry.coordinates.map(toM);
        if (pts.some(inView)) paths.push(toSvgPath(pts));
      }
    }
    return { buildings, paths };
  }, [campus]);

  useMotionScript(async ({ tween, wait }) => {
    const pulse = pulseRef.current;
    if (pulse) { pulse.setAttribute('r', '0'); pulse.style.opacity = '0'; }
    if (prefersReducedMotion()) {
      setElapsed(maxMetres);
      return;
    }
    setElapsed(0);
    await wait(140);
    // Constant physical speed (~8.2 ms per metre => 287 m in ~2.35s, 350 m in ~2.85s)
    await tween(maxMetres * 8.2, t => setElapsed(t * maxMetres));
    setElapsed(maxMetres);
    if (pulse) {
      await tween(560, t => {
        pulse.setAttribute('r', (10 + t * 28).toFixed(1));
        pulse.style.opacity = String(0.75 * (1 - t));
      });
      pulse.style.opacity = '0';
    }
  }, [closed, runId]);

  const { fast, detour } = raceProgress(elapsed, closed);
  const fastColor = colorFor(fast.status);
  const detourColor = colorFor(detour.status);
  const fastBlocked = fast.status === 'eliminated-blocked';
  const detourSlow = detour.status === 'eliminated-slow';
  const fastWins = fast.status === 'winner';
  const detourWins = detour.status === 'winner';

  const [origX, origY] = project(CAMPUS_ORIGIN);
  const [destX, destY] = project(CAMPUS_DEST);
  const [fastX, fastY] = project([fast.x, fast.y]);
  const [detourX, detourY] = project([detour.x, detour.y]);
  const barrierSample = samplePolylineAtMetres(CAMPUS_ROUTE_FAST_POINTS, CAMPUS_ROUTE_FAST_METRES, CAMPUS_BARRIER_METRES);
  const [barX, barY] = project([barrierSample.x, barrierSample.y]);

  return <section className="study-state">
    <div className="visual-stage">
      <div className="stage-header">
        <span className="stage-kicker">
          {locale === 'en'
            ? `Campus Network · Walker Hall → Training AED (Straight ${CAMPUS_STRAIGHT_METRES} m)`
            : `真实校园路网 · Walker Hall → 教学 AED（直线 ${CAMPUS_STRAIGHT_METRES} m）`}
        </span>
        <button type="button" className="button compact stage-corner-btn" onClick={() => setRunId(n => n + 1)}>
          {pickText(locale, '↻ 重跑竞速', '↻ Replay Race')}
        </button>
      </div>
      <svg className="stage-svg" viewBox="0 0 560 320" role="img"
        aria-label={closed
          ? pickText(locale, '北侧校园步道施工封闭，南侧 Hutchison 绕行路线 350 米胜出', 'North walkway closed; 350 m south Hutchison detour wins')
          : pickText(locale, '两条真实校园步道从 Walker Hall 同时出发，北侧步道 287 米率先到达 AED，南侧绕行慢 63 米淘汰', 'Two campus routes depart Walker Hall; 287 m north walkway reaches the AED first')}>
        <defs>
          <pattern id="net-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0V28" fill="none" stroke="#e5ece3" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="560" height="320" fill="url(#net-grid)" />

        {/* Real UC Davis campus buildings & walkways basemap */}
        <g aria-hidden="true">
          {basemap.buildings.map((b, i) => (
            <path key={i} d={b.d}
              fill={b.isWalker ? '#f0d8bd' : '#e4eae1'}
              stroke={b.isWalker ? '#ba682e' : '#cbd5c8'}
              strokeWidth={b.isWalker ? 1.6 : 0.9} />
          ))}
          {basemap.paths.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="#d1dcd0" strokeWidth="2" strokeLinecap="round" />
          ))}
        </g>

        {/* Straight-line reference across buildings */}
        <line x1={origX} y1={origY} x2={destX} y2={destY} stroke="#8f9e95" strokeWidth="1.5" strokeDasharray="4 6" />
        <text x={(origX + destX) / 2 + 12} y={(origY + destY) / 2 - 4} textAnchor="middle" className="stage-muted-label"
          transform={`rotate(-22 ${(origX + destX) / 2 + 12} ${(origY + destY) / 2 - 4})`}>
          {locale === 'en' ? `Straight ${CAMPUS_STRAIGHT_METRES} m (blocked)` : `直线 ${CAMPUS_STRAIGHT_METRES} m（穿楼不可走）`}
        </text>

        {/* Base candidate routes */}
        <path d={toSvgPath(CAMPUS_ROUTE_DETOUR_POINTS)} fill="none" stroke="#bcc8be" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
        <g className="stage-clickable" onClick={() => setClosed(!closed)} role="button" tabIndex={0}
          aria-label="切换北侧校园步道施工封闭状态"
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setClosed(!closed); } }}>
          <path d={toSvgPath(CAMPUS_ROUTE_FAST_POINTS)} fill="none" stroke="transparent" strokeWidth="22" />
          <path d={toSvgPath(CAMPUS_ROUTE_FAST_POINTS)} fill="none"
            stroke={closed ? '#d48679' : '#bcc8be'} strokeWidth="6" strokeDasharray={closed ? '7 6' : undefined} strokeLinecap="round" strokeLinejoin="round" />
        </g>

        {/* Live raced trails */}
        <path d={toSvgPath(detour.trail)} fill="none" stroke={detourColor} strokeWidth={detourWins ? 6.5 : 4.5}
          strokeDasharray={detourSlow ? '6 5' : undefined} strokeLinecap="round" strokeLinejoin="round" opacity={detourSlow ? 0.8 : 1} />
        <path d={toSvgPath(fast.trail)} fill="none" stroke={fastColor} strokeWidth={fastWins ? 6.5 : 4.5}
          strokeDasharray={fastBlocked ? '6 5' : undefined} strokeLinecap="round" strokeLinejoin="round" opacity={fastBlocked ? 0.8 : 1} />

        {/* Roadblock barrier */}
        {closed && <g transform={`translate(${barX.toFixed(1)} ${barY.toFixed(1)})`}>
          <rect x="-16" y="-8" width="32" height="16" rx="4" fill="#b3412e" />
          <path d="M-9 -4 L-3 4 M1 -4 L7 4" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
        </g>}

        {/* Route labels */}
        <text x="206" y="32" textAnchor="middle" className="stage-dist" style={{ fill: closed ? '#b3412e' : undefined }}>
          {locale === 'en'
            ? `North Path ${CAMPUS_ROUTE_FAST_METRES} m${closed ? ' (Closed)' : ' (Click to close)'}`
            : `北侧步道 ${CAMPUS_ROUTE_FAST_METRES} m${closed ? '（封路）' : '（点此封路）'}`}
        </text>
        <text x="330" y="302" textAnchor="middle" className="stage-dist">
          {locale === 'en'
            ? `South Hutchison Detour ${CAMPUS_ROUTE_DETOUR_METRES} m`
            : `南侧 Hutchison 绕行 ${CAMPUS_ROUTE_DETOUR_METRES} m`}
        </text>

        {/* Arrival pulse at AED */}
        <circle ref={pulseRef} className="motion-ring" cx={destX} cy={destY} r="0" style={{ opacity: 0 }} />

        {/* Origin & Destination landmarks */}
        <circle cx={origX} cy={origY} r="6.5" fill="#ba682e" stroke="#fff" strokeWidth="2" />
        <text x={origX - 6} y={origY - 14} textAnchor="middle" className="stage-node-label" style={{ fill: '#8c491c', fontSize: '12.5px' }}>Walker Hall</text>
        <circle cx={destX} cy={destY} r="6.5" fill="#b3412e" stroke="#fff" strokeWidth="2" />
        <text x={destX + 12} y={destY - 12} textAnchor="middle" className="stage-node-label" style={{ fill: '#8f3020', fontSize: '12.5px' }}>{pickText(locale, '教学 AED', 'Training AED')}</text>

        {/* Runner 1 (Fast north path) */}
        <g transform={`translate(${fastX.toFixed(1)} ${fastY.toFixed(1)})`}>
          <circle r="10" fill={fastColor} opacity="0.2" />
          <circle r="5" fill={fastColor} stroke="#fff" strokeWidth="2" />
          {fast.status === 'running' && fast.metres > 8 && <g transform="translate(0 -15)">
            <rect x="-25" y="-11" width="50" height="17" rx="8.5" fill={fastColor} />
            <text y="1" textAnchor="middle" className="stage-pill-text">{Math.round(fast.metres)} m</text>
          </g>}
        </g>

        {/* Runner 2 (South detour) */}
        <g transform={`translate(${detourX.toFixed(1)} ${detourY.toFixed(1)})`}>
          <circle r="10" fill={detourColor} opacity="0.2" />
          <circle r="5" fill={detourColor} stroke="#fff" strokeWidth="2" />
          {detour.status === 'running' && detour.metres > 8 && <g transform="translate(0 21)">
            <rect x="-25" y="-11" width="50" height="17" rx="8.5" fill={detourColor} />
            <text y="1" textAnchor="middle" className="stage-pill-text">{Math.round(detour.metres)} m</text>
          </g>}
        </g>

        {/* In-canvas causal callouts */}
        {fastWins && <g className="stage-callout is-win" transform={`translate(${(destX - 18).toFixed(1)} ${(destY + 34).toFixed(1)})`}>
          <rect x="-68" y="-13" width="136" height="24" rx="12" />
          <text y="3" textAnchor="middle">{locale === 'en' ? `Fastest · ${CAMPUS_ROUTE_FAST_METRES} m` : `最快到达 · ${CAMPUS_ROUTE_FAST_METRES} m`}</text>
        </g>}
        {detourSlow && <g className="stage-callout is-fail" transform={`translate(${Math.min(460, detourX - 24).toFixed(1)} ${(detourY + 28).toFixed(1)})`}>
          <rect x="-66" y="-13" width="132" height="24" rx="12" />
          <text y="3" textAnchor="middle">{locale === 'en' ? `+${CAMPUS_ROUTE_DETOUR_METRES - CAMPUS_ROUTE_FAST_METRES} m slower` : `慢 ${CAMPUS_ROUTE_DETOUR_METRES - CAMPUS_ROUTE_FAST_METRES} m · 淘汰`}</text>
        </g>}
        {fastBlocked && <g className="stage-callout is-fail" transform={`translate(${(barX + 76).toFixed(1)} ${(barY - 4).toFixed(1)})`}>
          <rect x="-66" y="-13" width="132" height="24" rx="12" />
          <text y="3" textAnchor="middle">{pickText(locale, '施工封路 · 淘汰', 'Blocked · Stopped')}</text>
        </g>}
        {detourWins && <g className="stage-callout is-win" transform={`translate(${(destX - 70).toFixed(1)} ${(destY - 26).toFixed(1)})`}>
          <rect x="-72" y="-13" width="144" height="24" rx="12" />
          <text y="3" textAnchor="middle">{locale === 'en' ? `Detour wins · ${CAMPUS_ROUTE_DETOUR_METRES} m` : `绕行胜出 · ${CAMPUS_ROUTE_DETOUR_METRES} m`}</text>
        </g>}
      </svg>

      <div className="stage-dock">
        <label className="stage-check"><input type="checkbox" checked={closed} onChange={event => setClosed(event.target.checked)} /> {pickText(locale, '施工封闭北侧步道', 'Close north walkway (construction)')}</label>
        <span className="stage-hint">{pickText(locale, '底图 © OpenStreetMap', 'Basemap © OpenStreetMap')}</span>
      </div>
    </div>
  </section>;
}
