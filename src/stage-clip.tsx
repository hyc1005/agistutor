import { useEffect, useRef, useState } from 'react';
import { useObservationChoice } from './concept-guide';
import { CENTER, loadCampus } from './campus';
import { pathsInBuffer } from './lesson-scenes';
import { ease, prefersReducedMotion, tweenViewBox, useMotionScript, type ViewBox } from './motion';
import { clipPolylineToCircle, type Point2D } from './stage-math';
import { pickText, useLocale } from './i18n';

const FULL_W = 560;
const FULL_H = 340;
const CX = FULL_W / 2;
const CY = FULL_H / 2;
const FULL_BOX: ViewBox = [0, 0, FULL_W, FULL_H];

/**
 * Flagship Stage 2: Buffer & Clip Interactive Cartographic Lab.
 * - Step 1: AED + original campus trail.
 * - Step 2: 300 m measuring ruler sweeps out to inflate the buffer boundary.
 * - Step 3: Smooth SVG viewBox camera zoom straight into the exact cut point.
 * - Step 4: Live radius slider (100–450 m) with 60fps real-time geometric clipping.
 */
export function ClipStage({ step }: { step: number }) {
  const [locale] = useLocale();
  const [sample, setSample] = useState<ReturnType<typeof pathsInBuffer>['features'][number] | null>(null);
  const [failed, setFailed] = useState(false);
  const [showResult, setShowResult] = useObservationChoice(step, step >= 2);
  const [zoom, setZoom] = useObservationChoice(step, step === 2);
  const [showBuffer, setShowBuffer] = useObservationChoice(step, step >= 1);
  const [radius, setRadius] = useObservationChoice(step, 300);

  const svgRef = useRef<SVGSVGElement>(null);
  const bufferCircleRef = useRef<SVGCircleElement>(null);
  const radiusLineRef = useRef<SVGLineElement>(null);
  const clippedRef = useRef<SVGPolylineElement>(null);
  const cutRingRef = useRef<SVGCircleElement>(null);
  const currentBox = useRef<ViewBox>(FULL_BOX);

  useEffect(() => {
    let active = true;
    loadCampus().then(campus => {
      const segment = pathsInBuffer(campus).features.find(item => {
        const [start, end] = item.geometry.coordinates;
        const [a, b] = item.properties.original;
        return Math.hypot(start[0] - a[0], start[1] - a[1]) > 1e-8 || Math.hypot(end[0] - b[0], end[1] - b[1]) > 1e-8;
      });
      if (!active) return;
      if (segment) setSample(segment);
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);

  const xScale = 111195 * Math.cos(CENTER[1] * Math.PI / 180);
  const toMetres = ([x, y]: number[]): Point2D => [(x - CENTER[0]) * xScale, (y - CENTER[1]) * 111195];
  const originalMetres: Point2D[] = sample ? sample.properties.original.map(toMetres) : [];
  const pxPerMetre = sample
    ? Math.min(0.32, 460 / Math.max(1, ...originalMetres.map(([x]) => Math.abs(x))) / 2, 270 / Math.max(1, ...originalMetres.map(([, y]) => Math.abs(y))) / 2)
    : 0.3;
  const project = ([x, y]: Point2D): Point2D => [CX + x * pxPerMetre, CY - y * pxPerMetre];
  const polyline = (pts: Point2D[]) => pts.map(p => project(p).map(v => v.toFixed(2)).join(',')).join(' ');

  const liveClip = sample ? clipPolylineToCircle(originalMetres, radius) : { segments: [], cuts: [], clippedLength: 0, totalLength: 0 };
  const primaryCut = liveClip.cuts[0] ?? (sample ? toMetres(sample.geometry.coordinates[0]) : [0, 0] as Point2D);
  const [cutX, cutY] = project(primaryCut);
  const cutBox: ViewBox = [cutX - 24, cutY - 14.57, 48, 29.14];
  const targetRadiusPx = radius * pxPerMetre;

  // Step 2: Inflate buffer circle with a sweeping radius ruler when buffer first appears.
  useMotionScript(async ({ tween }) => {
    if (!sample || !showBuffer || radius !== 300 || zoom) return;
    const circle = bufferCircleRef.current, ruler = radiusLineRef.current;
    if (!circle || !ruler || prefersReducedMotion()) return;
    if (step !== 1) return;
    circle.setAttribute('r', '0');
    ruler.setAttribute('x2', String(CX));
    await tween(680, t => {
      const r = targetRadiusPx * ease.out(t);
      circle.setAttribute('r', r.toFixed(2));
      ruler.setAttribute('x2', (CX + r).toFixed(2));
    });
    circle.setAttribute('r', targetRadiusPx.toFixed(2));
    ruler.setAttribute('x2', (CX + targetRadiusPx).toFixed(2));
  }, [Boolean(sample), showBuffer, step]);

  // Smooth SVG viewBox camera zoom onto the cut point.
  useMotionScript(async ({ token, clock }) => {
    const svg = svgRef.current;
    if (!sample || !svg) return;
    const target = zoom ? cutBox : FULL_BOX;
    const parsed = (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number);
    const from: ViewBox = parsed.length === 4 && parsed.every(Number.isFinite) ? parsed as ViewBox : currentBox.current;
    if (from.every((v, i) => Math.abs(v - target[i]) < 0.01)) {
      svg.setAttribute('viewBox', target.map(v => v.toFixed(2)).join(' '));
      currentBox.current = target;
      return;
    }
    await tweenViewBox(svg, from, target, 720, token, clock);
    if (!token.cancelled) currentBox.current = target;
  }, [Boolean(sample), zoom, cutX, cutY]);

  // Draw clipped green line and pulse the cut point when clipping turns on (skip while scrubbing slider).
  useMotionScript(async ({ tween }) => {
    if (!sample || !showResult || radius !== 300) return;
    const line = clippedRef.current, ring = cutRingRef.current;
    if (line) {
      const len = (line.getTotalLength?.() || 1) * (zoom ? 10 : 1);
      line.style.strokeDasharray = String(len);
      line.style.strokeDashoffset = String(len);
      await tween(580, t => { line.style.strokeDashoffset = String(len * (1 - ease.out(t))); });
      line.style.strokeDasharray = '';
      line.style.strokeDashoffset = '';
    }
    if (ring) {
      const baseR = zoom ? 1.2 : 5;
      const spread = zoom ? 4.5 : 18;
      await tween(500, t => {
        ring.setAttribute('r', (baseR + t * spread).toFixed(2));
        ring.style.opacity = String(0.8 * (1 - t));
      });
      ring.style.opacity = '0';
    }
  }, [Boolean(sample), showResult, zoom]);

  if (!sample) return <p>{failed ? pickText(locale, '无法载入跨边界步道，请刷新重试。', 'Failed to load sample path. Please refresh.') : pickText(locale, '正在加载核查步道…', 'Loading sample path…')}</p>;

  const label = zoom
    ? pickText(locale, '裁剪切点的局部放大图', 'Close-up of the clip boundary intersection')
    : showResult ? pickText(locale, '绿色部分保留，灰线延伸出边界', 'Green segments kept inside the buffer; gray extends outside') : pickText(locale, '原始步道线段与缓冲边界', 'Original path and buffer boundary');
  const scaleBarPx = 100 * pxPerMetre;

  return <section className="study-state">
    <div className="visual-stage">
      <div className="stage-header">
        <span className="stage-kicker">
          {locale === 'en'
            ? `${sample.properties.name || 'Campus Path'} · Buffer ${radius} m${showResult ? ` · Kept ≈ ${Math.round(liveClip.clippedLength)} m` : ''}`
            : `${sample.properties.name || '校园步道'} · 缓冲区半径 ${radius} m${showResult ? ` · 保留约 ${Math.round(liveClip.clippedLength)} m` : ''}`}
        </span>
        <div className="study-controls stage-pills" role="group" aria-label={pickText(locale, '裁剪与视角切换', 'Clip and camera toggles')}>
          <button type="button" className="button compact" aria-pressed={!showResult} onClick={() => { setShowResult(false); setShowBuffer(true); }}>{pickText(locale, '裁剪前', 'Before Clip')}</button>
          <button type="button" className="button compact" aria-pressed={showResult} onClick={() => { setShowResult(true); setShowBuffer(true); }}>{pickText(locale, '裁剪后', 'After Clip')}</button>
          <button type="button" className="button compact" aria-pressed={zoom} onClick={() => { setZoom(!zoom); setShowBuffer(true); }}>{pickText(locale, '放大步道与边界交接处', 'Zoom to Cut Point')}</button>
        </div>
      </div>

      <svg ref={svgRef} className="stage-svg" viewBox={`0 0 ${FULL_W} ${FULL_H}`} data-camera={zoom ? 'cut' : 'full'} role="img" aria-label={label}>
        <defs>
          <pattern id="clip-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M28 0H0V28" fill="none" stroke="#e4ebe2" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={FULL_W} height={FULL_H} fill="url(#clip-grid)" />

        {/* Buffer circle & radius ruler */}
        {showBuffer && <>
          <circle ref={bufferCircleRef} cx={CX} cy={CY} r={targetRadiusPx} fill="#dcebe0" fillOpacity="0.55"
            stroke="#3f7359" strokeWidth="2" strokeDasharray="7 5" vectorEffect="non-scaling-stroke" />
          {!zoom && <g className="clip-ruler">
            <line ref={radiusLineRef} x1={CX} y1={CY} x2={CX + targetRadiusPx} y2={CY}
              stroke="#3f7359" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
            <text x={CX + targetRadiusPx / 2} y={CY - 7} textAnchor="middle" className="stage-dist">{radius} m</text>
          </g>}
        </>}

        {/* Original full trail (muted when clipped) */}
        <polyline points={polyline(originalMetres)} fill="none"
          stroke={showResult ? '#9ba6a0' : '#636e68'} strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />

        {/* Clipped trail inside buffer */}
        {showResult && liveClip.segments.map((seg, i) => (
          <polyline key={i} ref={i === 0 ? clippedRef : undefined} points={polyline(seg)}
            fill="none" stroke="#1f7a4c" strokeWidth="6.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        ))}

        {/* AED marker */}
        <circle cx={CX} cy={CY} r={zoom ? 1 : 5} fill="#b3412e" stroke="#fff" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
        {!zoom && <text x={CX} y={CY + 20} textAnchor="middle" className="stage-node-label" style={{ fill: '#8f3020', fontSize: '12px' }}>教学 AED</text>}

        {/* Cut point marker + pulse */}
        {showResult && liveClip.cuts.length > 0 && <>
          <circle ref={cutRingRef} className="motion-ring" cx={cutX} cy={cutY} r="0" vectorEffect="non-scaling-stroke" style={{ stroke: '#b3412e', opacity: 0 }} />
          {liveClip.cuts.map((c, idx) => {
            const [x, y] = project(c);
            return <circle key={idx} cx={x} cy={y} r={zoom ? 1.1 : 5.5} fill="#fff" stroke="#b3412e" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />;
          })}
        </>}

        {/* In-canvas callout when zoomed or showing buffer */}
        {!zoom && showBuffer && !showResult && liveClip.cuts.length > 0 && (
          <g className="stage-callout is-neutral" transform={`translate(${cutX.toFixed(1)} ${(cutY - 22).toFixed(1)})`}>
            <rect x="-56" y="-13" width="112" height="24" rx="12" />
            <text y="3" textAnchor="middle">穿过 {radius} m 边界</text>
          </g>
        )}

        {/* Scale bar (full view) */}
        {!zoom && <g transform={`translate(22 ${FULL_H - 22})`}>
          <line x1="0" y1="0" x2={scaleBarPx} y2="0" stroke="#42584a" strokeWidth="2" />
          <line x1="0" y1="-4" x2="0" y2="4" stroke="#42584a" strokeWidth="2" />
          <line x1={scaleBarPx} y1="-4" x2={scaleBarPx} y2="4" stroke="#42584a" strokeWidth="2" />
          <text x={scaleBarPx / 2} y="-6" textAnchor="middle" className="stage-muted-label">100 m</text>
        </g>}
      </svg>

      {/* Direct manipulation dock: live buffer radius slider */}
      <div className="stage-dock">
        <label className="stage-slider">
          <span>{pickText(locale, '拖动半径实时裁剪', 'Drag radius to clip live')}</span>
          <input type="range" min="100" max="450" step="10" value={radius}
            onChange={event => { setRadius(Number(event.target.value)); setShowBuffer(true); setShowResult(true); }} />
          <strong>{radius} m</strong>
        </label>
        {radius !== 300 && <button type="button" className="button compact" onClick={() => setRadius(300)}>{pickText(locale, '重置 300 m', 'Reset 300 m')}</button>}
      </div>
    </div>

    <p className="visual-note" aria-live="polite">{showResult
      ? pickText(locale, '绿色线段位于直线缓冲范围内。沿路步行的距离还要看步道如何连接、从哪里进入，以及各段是否开放通行。', 'Green segments lie within straight-line distance. Actual walking access still depends on path connectivity and barriers.')
      : showBuffer ? pickText(locale, '灰线跨过缓冲边界。切换到裁剪后，看看这条步道在哪儿被切断。', 'The gray line crosses the buffer circle. Switch to After Clip to see the exact cut points.') : pickText(locale, '先沿灰线观察原始步道的位置。', 'Inspect the original path along the gray line first.')}</p>
  </section>;
}
