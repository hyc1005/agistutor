import { useObservationChoice } from './concept-guide';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { geoEqualEarth, geoGraticule10, geoMercator, geoPath, geoProjection, type GeoProjection } from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { ease, prefersReducedMotion, useMotionScript } from './motion';

const africa = new Set('12 24 72 108 120 132 140 148 174 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'.split(' ').map(Number));

/**
 * Blend between Mercator (t = 0) and Equal Earth (t = 1) in screen coordinates so
 * students can watch Greenland shrink relative to Africa in one continuous motion.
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
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  }).scale(1).translate([0, 0]);
  return { projection: blended, centerY: 0 };
}

export function WorldMap({ world, projection, highlight = false, centerY = 240, label, overlayGreenland = false }: {
  world: FeatureCollection<Geometry>;
  projection: GeoProjection;
  highlight?: boolean;
  centerY?: number;
  label: string;
  overlayGreenland?: boolean;
}) {
  const configured = centerY === 0
    ? projection.clipExtent([[2, 2], [718, 478]])
    : projection.translate([360, centerY]).clipExtent([[2, 2], [718, 478]]);
  const path = geoPath(configured);
  const greenland = overlayGreenland ? world.features.find(item => Number(item.id) === 304) : null;
  const gPoint = configured([-42, 72]);
  const aPoint = configured([20, 6]);
  const dx = gPoint && aPoint ? aPoint[0] - gPoint[0] : 0;
  const dy = gPoint && aPoint ? aPoint[1] - gPoint[1] : 0;

  return <svg className="projection-map" viewBox="0 0 720 480" role="img" aria-label={label}>
    <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#bdccc2" strokeWidth="0.6" />
    {world.features.map((item, index) => <path key={index} d={path(item) ?? ''} fill={highlight && Number(item.id) === 304 ? '#71599c' : highlight && africa.has(Number(item.id)) ? '#ba682e' : highlight ? '#d5d2c7' : '#7fa790'} stroke="#fff" strokeWidth="0.5" />)}
    {greenland && aPoint && <g className="greenland-overlay" style={{ transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` }}>
      <path d={path(greenland) ?? ''} fill="rgba(113, 89, 156, 0.52)" stroke="#3e2666" strokeWidth="1.6" strokeDasharray="4 3" />
    </g>}
    {overlayGreenland && aPoint && <g className="stage-callout is-neutral" transform={`translate(${aPoint[0].toFixed(1)} ${(aPoint[1] - 32).toFixed(1)})`}>
      <rect x="-62" y="-13" width="124" height="24" rx="12" />
      <text y="3" textAnchor="middle">真实面积约 1 / 14</text>
    </g>}
    {highlight && ([['格陵兰', -42, 73], ['非洲', 20, 4]] as const).map(([name, lon, lat]) => {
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
    fetch('/data/world-110m.topo.json').then((response) => {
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
  }, [target]);

  const { projection, centerY } = useMemo(() => interpolateProjection(morph), [morph]);
  const visualRatio = (1.6 + morph * 12.4).toFixed(morph >= 0.99 ? 0 : 1);
  const greenlandBarPct = Math.round(62 - morph * 55);

  return <section className={compact ? "atlas-study" : "projection-practice atlas-study"} aria-label="非洲与格陵兰的投影比较">
    <div className="atlas-surface">
      {!compact && world && <div className="area-meter" aria-hidden="true">
        <div className="area-meter-title">{morph >= 0.99 ? '真实面积比 14 : 1' : `图上视觉比 ≈ ${visualRatio} : 1`}</div>
        <div className="area-bar-row"><span>非洲</span><i><b style={{ width: '100%', background: '#ba682e' }} /></i></div>
        <div className="area-bar-row"><span>格陵兰</span><i><b style={{ width: `${greenlandBarPct}%`, background: '#71599c' }} /></i></div>
      </div>}
      {error ? <p role="alert">世界边界加载失败，请刷新页面重试。</p> : !world ? <p role="status">正在加载世界边界…</p> :
        <WorldMap world={world} projection={projection} overlayGreenland={!compact && overlay && morph > 0.75}
          highlight centerY={centerY} label={mercator ? '墨卡托投影，非洲为橙色，格陵兰为紫色' : '等面积投影，非洲为橙色，格陵兰为紫色'} />}
    </div>
    <div className="atlas-guide">
      {!compact && <h2>换一种投影看看</h2>}
      <div className="projection-switch" role="group" aria-label="选择地图投影">
        <button type="button" className="button compact" aria-pressed={example === 'mercator'} onClick={() => { setExample('mercator'); setOverlay(false); }}>墨卡托投影</button>
        <button type="button" className="button compact" aria-pressed={example === 'equal'} onClick={() => setExample('equal')}>{compact ? '等面积投影' : 'Equal Earth 等面积投影'}</button>
        {!compact && <button type="button" className="button compact" aria-pressed={overlay && morph > 0.75} onClick={() => {
          if (example !== 'equal') setExample('equal');
          setOverlay(!overlay);
        }}>将格陵兰叠放到非洲上</button>}
      </div>
      {!compact && <div className="stage-dock projection-dock">
        <label className="stage-slider">
          <span>手动拖动变形</span>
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
        ? '墨卡托投影保留局部角度，却会放大高纬度地区。看看北方的格陵兰在图上占了多大一块。'
        : '等面积投影保留面积比例。切换后，非洲的面积约为格陵兰的 14 倍。'}</p>
      {children}
    </div>
  </section>;
}
