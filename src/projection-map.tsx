import { useObservationChoice } from './concept-guide';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { geoCircle, geoEqualEarth, geoGraticule10, geoMercator, geoPath, geoProjection, type GeoProjection } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, Geometry, Polygon } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { ease, prefersReducedMotion, useMotionScript } from './motion';
import { pickText, useLocale } from './i18n';
import { assetUrl } from './base-url';

const africa = new Set('12 24 72 108 120 132 140 148 174 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'.split(' ').map(Number));

/**
 * Standalone simplified Greenland outline (WGS84 lon/lat) used exclusively for the
 * animated "fly Greenland onto Africa" ghost instance — never touches loaded world GeoJSON.
 */
const GREENLAND_GHOST: Feature<Polygon> = {
  type: 'Feature',
  properties: { name: 'Greenland (simplified)' },
  geometry: {
    type: 'Polygon',
    coordinates: [[
      [-44, 60], [-51, 64], [-54, 69], [-58, 75], [-68, 77], [-72, 79],
      [-58, 82], [-34, 83.5], [-18, 81.5], [-17, 77], [-21, 73],
      [-22, 70], [-30, 68], [-38, 65], [-42, 61], [-44, 60],
    ]],
  },
};

/**
 * Blend between Mercator (t = 0) and Equal Earth (t = 1) in screen coordinates.
 * Note: d3-geo's geoProjection negates raw Y (screenY = ty - scale * rawY),
 * so we negate the interpolated screen Y here to keep the map dead-center.
 */
export function interpolateProjection(t: number): { projection: GeoProjection; centerY: number } {
  const k = Math.max(0, Math.min(1, t));
  if (k <= 0) return { projection: geoMercator().scale(91), centerY: 305 };
  if (k >= 1) return { projection: geoEqualEarth().scale(130), centerY: 240 };
  const merc = geoMercator().scale(91).translate([360, 305]);
  const eq = geoEqualEarth().scale(130).translate([360, 240]);
  const blended = geoProjection((lonRad, latRad) => {
    const lon = (lonRad * 180) / Math.PI;
    const lat = Math.max(-85, Math.min(85, (latRad * 180) / Math.PI));
    const a = merc([lon, lat]);
    const b = eq([lon, lat]);
    if (!a || !b) return [0, 0];
    const x = a[0] + (b[0] - a[0]) * k;
    const y = a[1] + (b[1] - a[1]) * k;
    return [x, -y];
  }).scale(1).translate([360, 305 + (240 - 305) * k]);
  return { projection: blended, centerY: 0 };
}

const BEIJING: [number, number] = [116.4, 39.9];
const NEW_YORK: [number, number] = [-74.0, 40.7];

const GREAT_CIRCLE_ROUTE: Feature<Geometry> = {
  type: 'Feature',
  properties: { name: 'Great Circle (Beijing - New York)' },
  geometry: {
    type: 'LineString',
    coordinates: [BEIJING, NEW_YORK],
  },
};

/**
 * Constant-bearing (Mercator straight line) sample across the Pacific from Beijing (116.4°E)
 * to New York (-74.0°W, i.e. 286.0°E). Split at the antimeridian (±180°) so d3-geo renders
 * clean segments without wrap-around spikes.
 */
function buildRhumbLine(): Feature<Geometry> {
  const seg1: [number, number][] = [];
  const seg2: [number, number][] = [];
  const totalLonSpan = (360 - 74.0) - 116.4; // 169.6°
  const steps = 36;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const rawLon = 116.4 + totalLonSpan * t;
    const lat = 39.9 + (40.7 - 39.9) * t;
    if (rawLon <= 180) {
      seg1.push([rawLon, lat]);
    } else {
      if (seg2.length === 0) {
        const t180 = (180 - 116.4) / totalLonSpan;
        const lat180 = 39.9 + (40.7 - 39.9) * t180;
        seg1.push([179.95, lat180]);
        seg2.push([-179.95, lat180]);
      }
      seg2.push([rawLon - 360, lat]);
    }
  }
  return {
    type: 'Feature',
    properties: { name: 'Rhumb Line (Beijing - New York)' },
    geometry: {
      type: 'MultiLineString',
      coordinates: [seg1, seg2],
    },
  };
}

const RHUMB_ROUTE = buildRhumbLine();

export function WorldMap({ world, projection, highlight = false, centerY = 240, label, overlayGreenland = false, showTissot = false, showFlightRoute = false, probeLat, rotation, draggable = false, onRotateChange }: {
  world: FeatureCollection<Geometry>;
  projection: GeoProjection;
  highlight?: boolean;
  centerY?: number;
  label: string;
  overlayGreenland?: boolean;
  showTissot?: boolean;
  showFlightRoute?: boolean;
  probeLat?: number;
  rotation?: readonly [number, number];
  draggable?: boolean;
  onRotateChange?: (next: [number, number]) => void;
}) {
  const [locale] = useLocale();
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; lon: number; lat: number } | null>(null);
  if (rotation && typeof projection.rotate === 'function') {
    projection.rotate([rotation[0], rotation[1], 0]);
  }
  const configured = centerY === 0
    ? projection.clipExtent([[2, 2], [718, 478]])
    : projection.translate([360, centerY]).clipExtent([[2, 2], [718, 478]]);
  const path = geoPath(configured);

  // Independent ghost Greenland outline projected at true Equal Earth scale, animated along an arc to Africa.
  const ghostRef = useRef<SVGGElement>(null);
  const arcRef = useRef<SVGPathElement>(null);
  const badgeRef = useRef<SVGGElement>(null);

  const ghostProjection = useMemo(() => geoEqualEarth().scale(130).translate([360, 240]), []);
  const ghostPathD = useMemo(() => geoPath(ghostProjection)(GREENLAND_GHOST) ?? '', [ghostProjection]);
  const gStart = ghostProjection([-42, 72]) ?? [270, 90];
  const aEnd = ghostProjection([20, 6]) ?? [400, 225];
  const dx = aEnd[0] - gStart[0];
  const dy = aEnd[1] - gStart[1];
  const ctrlX = (gStart[0] + aEnd[0]) / 2 + 48;
  const ctrlY = (gStart[1] + aEnd[1]) / 2 - 26;
  const arcD = `M${gStart[0].toFixed(1)},${gStart[1].toFixed(1)} Q${ctrlX.toFixed(1)},${ctrlY.toFixed(1)} ${aEnd[0].toFixed(1)},${aEnd[1].toFixed(1)}`;

  useMotionScript(async ({ tween }) => {
    const ghost = ghostRef.current, arc = arcRef.current, badge = badgeRef.current;
    if (!overlayGreenland || !ghost) return;
    if (badge) badge.style.opacity = '0';
    if (arc) {
      const len = arc.getTotalLength?.() || 1;
      arc.style.strokeDasharray = `${len}`;
      arc.style.strokeDashoffset = `${len}`;
    }
    if (prefersReducedMotion()) {
      ghost.setAttribute('transform', `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
      if (arc) { arc.style.strokeDasharray = '5 4'; arc.style.strokeDashoffset = '0'; }
      if (badge) badge.style.opacity = '1';
      return;
    }
    ghost.setAttribute('transform', 'translate(0 0)');
    await tween(760, t => {
      const k = ease.inOut(t);
      // Quadratic Bezier offset from gStart
      const bx = (1 - k) * (1 - k) * gStart[0] + 2 * (1 - k) * k * ctrlX + k * k * aEnd[0];
      const by = (1 - k) * (1 - k) * gStart[1] + 2 * (1 - k) * k * ctrlY + k * k * aEnd[1];
      ghost.setAttribute('transform', `translate(${(bx - gStart[0]).toFixed(1)} ${(by - gStart[1]).toFixed(1)})`);
      if (arc) {
        const len = arc.getTotalLength?.() || 1;
        arc.style.strokeDashoffset = (len * (1 - k)).toFixed(1);
      }
    });
    ghost.setAttribute('transform', `translate(${dx.toFixed(1)} ${dy.toFixed(1)})`);
    if (arc) { arc.style.strokeDasharray = '5 4'; arc.style.strokeDashoffset = '0'; }
    if (badge) await tween(240, t => { badge.style.opacity = String(t); });
  }, [overlayGreenland]);

  const tissotCircles = useMemo(() => showTissot ? [
    geoCircle().center([-100, 0]).radius(6.5)(),
    geoCircle().center([20, 0]).radius(6.5)(),
    geoCircle().center([120, 0]).radius(6.5)(),
    geoCircle().center([-100, 35]).radius(6.5)(),
    geoCircle().center([105, 35]).radius(6.5)(),
    geoCircle().center([-60, -35]).radius(6.5)(),
    geoCircle().center([135, -30]).radius(6.5)(),
    geoCircle().center([-42, 68]).radius(6.5)(),
    geoCircle().center([80, 68]).radius(6.5)(),
  ] : [], [showTissot]);

  const probeCircle = useMemo(() => (
    probeLat !== undefined ? geoCircle().center([10, probeLat]).radius(9)() : null
  ), [probeLat]);
  const equatorRefCircle = useMemo(() => (
    probeLat !== undefined && probeLat > 2 ? geoCircle().center([10, 0]).radius(9)() : null
  ), [probeLat]);

  const beijingPt = showFlightRoute ? configured(BEIJING) : null;
  const nyPt = showFlightRoute ? configured(NEW_YORK) : null;

  const onPointerDown = draggable && onRotateChange ? (e: React.PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    dragRef.current = {
      x: e.clientX,
      y: e.clientY,
      lon: rotation?.[0] ?? 0,
      lat: rotation?.[1] ?? 0,
    };
  } : undefined;

  const onPointerMove = draggable && onRotateChange ? (e: React.PointerEvent<SVGSVGElement>) => {
    const start = dragRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const rawLon = ((start.lon + dx * 0.42 + 540) % 360) - 180;
    const rawLat = Math.max(-68, Math.min(68, start.lat - dy * 0.34));
    onRotateChange([Math.round(rawLon), Math.round(rawLat)]);
  } : undefined;

  const onPointerUp = draggable && onRotateChange ? () => {
    dragRef.current = null;
    setDragging(false);
  } : undefined;

  return <svg
    className={`projection-map${draggable ? ' is-draggable' : ''}${dragging ? ' is-dragging' : ''}`}
    viewBox="0 0 720 480"
    role="img"
    aria-label={label}
    onPointerDown={onPointerDown}
    onPointerMove={onPointerMove}
    onPointerUp={onPointerUp}
    onPointerCancel={onPointerUp}
  >
    <path d={path(geoGraticule10()) ?? ''} className="projection-map-graticule" />
    {world.features.map((item, index) => {
      const idNum = Number(item.id);
      const customFill = highlight && idNum === 304 ? '#71599c' : highlight && africa.has(idNum) ? '#ba682e' : undefined;
      return (
        <path
          key={index}
          d={path(item) ?? ''}
          className={highlight ? 'projection-map-land' : 'projection-map-land-plain'}
          style={customFill ? { fill: customFill } : undefined}
        />
      );
    })}
    {tissotCircles.map((circle, idx) => (
      <path key={idx} d={path(circle) ?? ''} fill="rgba(179, 65, 46, 0.24)" stroke="#b3412e" strokeWidth="1.5" />
    ))}
    {showFlightRoute && (
      <g className="flight-routes">
        <path d={path(RHUMB_ROUTE) ?? ''} fill="none" stroke="#d97706" strokeWidth="2.2" strokeDasharray="6 4" opacity="0.9" />
        <path d={path(GREAT_CIRCLE_ROUTE) ?? ''} fill="none" stroke="var(--accent)" strokeWidth="2.8" />
        {beijingPt && (
          <g transform={`translate(${beijingPt[0].toFixed(1)} ${beijingPt[1].toFixed(1)})`}>
            <circle r="4.5" fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.5" />
            <text x="8" y="4" className="atlas-label">{pickText(locale, '北京', 'Beijing')}</text>
          </g>
        )}
        {nyPt && (
          <g transform={`translate(${nyPt[0].toFixed(1)} ${nyPt[1].toFixed(1)})`}>
            <circle r="4.5" fill="var(--accent)" stroke="var(--panel)" strokeWidth="1.5" />
            <text x="-8" y="4" textAnchor="end" className="atlas-label">{pickText(locale, '纽约', 'New York')}</text>
          </g>
        )}
      </g>
    )}
    {equatorRefCircle && (
      <path d={path(equatorRefCircle) ?? ''} fill="none" stroke="#b3412e" strokeWidth="1.3" strokeDasharray="4 3" opacity="0.55" />
    )}
    {probeCircle && (
      <path d={path(probeCircle) ?? ''} fill="rgba(196, 56, 38, 0.28)" stroke="#b3412e" strokeWidth="2.1" />
    )}
    {overlayGreenland && <>
      <path ref={arcRef} d={arcD} fill="none" stroke="#5b3e8c" strokeWidth="1.8" strokeDasharray="5 4" opacity="0.72" />
      <g ref={ghostRef} className="greenland-ghost">
        <path d={ghostPathD} fill="rgba(113, 89, 156, 0.56)" stroke="#3e2666" strokeWidth="1.8" strokeDasharray="4 3" />
      </g>
      <g ref={badgeRef} className="stage-callout is-neutral" transform={`translate(${aEnd[0].toFixed(1)} ${(aEnd[1] - 32).toFixed(1)})`} style={{ opacity: 0 }}>
        <rect x="-68" y="-13" width="136" height="24" rx="12" />
        <text y="3" textAnchor="middle">{pickText(locale, '真实面积约 1 / 14', 'True area ≈ 1 / 14')}</text>
      </g>
    </>}
    {highlight && ([
      [pickText(locale, '格陵兰', 'Greenland'), -42, 73],
      [pickText(locale, '非洲', 'Africa'), 20, 4],
    ] as const).map(([name, lon, lat]) => {
      const point = configured([lon, lat]);
      return point && <text key={name} x={point[0]} y={point[1]} className="atlas-label">{name}</text>;
    })}
  </svg>;
}

export function useWorldMap() {
  const [world, setWorld] = useState<FeatureCollection<Geometry> | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(assetUrl('/data/world-110m.topo.json')).then((response) => {
      if (!response.ok) throw new Error('data unavailable');
      return response.json();
    }).then((data: Topology<{ countries: GeometryCollection }>) => {
      if (active) setWorld(feature(data, data.objects.countries) as FeatureCollection<Geometry>);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  return { world, error };
}

export function ProjectionComparison({ compact = false, data, children, step = 0 }: {
  compact?: boolean;
  data: ReturnType<typeof useWorldMap>;
  children?: ReactNode;
  step?: number;
}) {
  const [locale] = useLocale();
  const [example, setExample] = useObservationChoice<'mercator' | 'equal'>(step, step < 2 ? 'mercator' : 'equal');
  const [overlay, setOverlay] = useObservationChoice(step, step === 3);
  const target = example === 'equal' ? 1 : 0;
  const [morph, setMorph] = useState(target);
  const morphRef = useRef(target);
  const manualScrub = useRef(false);
  const { world, error } = data;
  const mercator = morph < 0.5;

  useMotionScript(async ({ tween }) => {
    if (manualScrub.current) { manualScrub.current = false; return; }
    const start = morphRef.current;
    if (Math.abs(start - target) < 0.001) return;
    if (prefersReducedMotion()) {
      morphRef.current = target;
      setMorph(target);
      return;
    }
    const immediate = start + (target - start) * 0.08;
    morphRef.current = immediate;
    setMorph(immediate);
    let lastPaint = 0;
    await tween(600, t => {
      const next = immediate + (target - immediate) * ease.inOut(t);
      const now = performance.now();
      if (t < 1 && window.innerWidth < 760 && now - lastPaint < 48) return;
      lastPaint = now;
      morphRef.current = next;
      setMorph(next);
    });
    morphRef.current = target;
    setMorph(target);
  }, [target, step]);

  const { projection, centerY } = useMemo(() => interpolateProjection(morph), [morph]);
  const visualRatio = (1.6 + morph * 12.4).toFixed(morph >= 0.99 ? 0 : 1);
  const greenlandBarPct = Math.round(62 - morph * 55);

  return <section className={compact ? "atlas-study" : "projection-practice atlas-study"} aria-label={pickText(locale, '非洲与格陵兰的投影比较', 'Africa vs. Greenland projection comparison')}>
    <div className="atlas-surface">
      {!compact && world && <div className="area-meter" aria-hidden="true">
        <div className="area-meter-title">
          {morph >= 0.99
            ? pickText(locale, '真实面积比 14 : 1', 'True area ratio 14 : 1')
            : (locale === 'en' ? `Visual ratio ≈ ${visualRatio} : 1` : `图上视觉比 ≈ ${visualRatio} : 1`)}
        </div>
        <div className="area-bar-row"><span>{pickText(locale, '非洲', 'Africa')}</span><i><b style={{ width: '100%', background: '#ba682e' }} /></i></div>
        <div className="area-bar-row"><span>{pickText(locale, '格陵兰', 'Greenland')}</span><i><b style={{ width: `${greenlandBarPct}%`, background: '#71599c' }} /></i></div>
      </div>}
      {error ? <p role="alert">{pickText(locale, '世界边界加载失败，请刷新页面重试。', 'Failed to load world boundaries. Please refresh.')}</p>
        : !world ? <p role="status">{pickText(locale, '正在加载世界边界…', 'Loading world map…')}</p> :
        <WorldMap world={world} projection={projection} overlayGreenland={!compact && overlay && morph > 0.75}
          highlight centerY={centerY} label={mercator
            ? pickText(locale, '墨卡托投影，非洲为橙色，格陵兰为紫色', 'Mercator projection showing Africa in orange and Greenland in purple')
            : pickText(locale, '等面积投影，非洲为橙色，格陵兰为紫色', 'Equal-area projection showing Africa in orange and Greenland in purple')} />}
    </div>
    <div className="atlas-guide">
      {!compact && <h2>{pickText(locale, '换一种投影看看', 'Switch map projection')}</h2>}
      <div className="projection-switch" role="group" aria-label={pickText(locale, '选择地图投影', 'Choose map projection')}>
        <button type="button" className="button compact" aria-pressed={example === 'mercator'} onClick={() => { setExample('mercator'); setOverlay(false); }}>{pickText(locale, '墨卡托投影', 'Mercator')}</button>
        <button type="button" className="button compact" aria-pressed={example === 'equal'} onClick={() => setExample('equal')}>
          {compact ? pickText(locale, '等面积投影', 'Equal-Area') : pickText(locale, 'Equal Earth 等面积投影', 'Equal Earth (Equal-Area)')}
        </button>
        {!compact && <button type="button" className="button compact" aria-pressed={overlay && morph > 0.75} onClick={() => {
          if (example !== 'equal') setExample('equal');
          setOverlay(!overlay);
        }}>{pickText(locale, '将格陵兰叠放到非洲上', 'Overlay Greenland on Africa')}</button>}
      </div>
      {!compact && <div className="stage-dock projection-dock">
        <label className="stage-slider">
          <span>{pickText(locale, '手动拖动变形', 'Scrub morph')}</span>
          <input type="range" min="0" max="100" step="1" value={Math.round(morph * 100)}
            onChange={event => {
              const v = Number(event.target.value) / 100;
              manualScrub.current = true;
              morphRef.current = v;
              setMorph(v);
              setExample(v >= 0.5 ? 'equal' : 'mercator');
              if (v <= 0.75) setOverlay(false);
            }} />
          <strong>{Math.round(morph * 100)}%</strong>
        </label>
      </div>}
      <p aria-live="polite">{mercator
        ? pickText(locale, '墨卡托保住了局部角度，代价是越往两极拉得越胖——格陵兰看着快赶上非洲了。', 'Mercator preserves local angles, at the cost of severe polar inflation—making Greenland look nearly as large as Africa.')
        : pickText(locale, '切到等面积投影后，面积比例回归真实：非洲大约是格陵兰的 14 倍。', 'In an equal-area projection, true proportions return: Africa is roughly 14 times larger than Greenland.')}</p>
      {children}
    </div>
  </section>;
}
