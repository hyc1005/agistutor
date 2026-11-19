import { useObservationChoice } from './concept-guide';
import { useEffect, useState, type ReactNode } from 'react';
import { geoEqualEarth, geoGraticule10, geoMercator, geoPath, type GeoProjection } from 'd3-geo';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

const africa = new Set('12 24 72 108 120 132 140 148 174 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'.split(' ').map(Number));
export function WorldMap({ world, projection, highlight = false, centerY = 240, label }: { world: FeatureCollection<Geometry>; projection: GeoProjection; highlight?: boolean; centerY?: number; label: string }) {
  const path = geoPath(projection.translate([360, centerY]).clipExtent([[2, 2], [718, 478]]));
  return <svg className="projection-map" viewBox="0 0 720 480" role="img" aria-label={label}>
    <path d={path(geoGraticule10()) ?? ''} fill="none" stroke="#bdccc2" strokeWidth="0.6" />
    {world.features.map((item, index) => <path key={index} d={path(item) ?? ''} fill={highlight && Number(item.id) === 304 ? '#71599c' : highlight && africa.has(Number(item.id)) ? '#ba682e' : highlight ? '#d5d2c7' : '#7fa790'} stroke="#fff" strokeWidth="0.5" />)}
    {highlight && ([['格陵兰', -42, 73], ['非洲', 20, 4]] as const).map(([name, lon, lat]) => {
      const point = projection([lon, lat]);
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
  const { world, error } = data;
  const mercator = example === 'mercator';
  return <section className={compact ? "atlas-study" : "projection-practice atlas-study"} aria-label="非洲与格陵兰的投影比较">
    <div className="atlas-surface">
      {error ? <p role="alert">世界边界加载失败，请刷新页面重试。</p> : !world ? <p role="status">正在加载世界边界…</p> :
        <WorldMap world={world} projection={mercator ? geoMercator().scale(91) : geoEqualEarth().scale(130)}
          highlight centerY={mercator ? 305 : 240} label={mercator ? '墨卡托投影，非洲为橙色，格陵兰为紫色' : '等面积投影，非洲为橙色，格陵兰为紫色'} />}
    </div>
    <div className="atlas-guide">
      {!compact && <h2>换一种投影看看</h2>}
      <div className="projection-switch" role="group" aria-label="选择地图投影">
        <button type="button" className="button compact" aria-pressed={mercator} onClick={() => setExample('mercator')}>墨卡托投影</button>
        <button type="button" className="button compact" aria-pressed={!mercator} onClick={() => setExample('equal')}>{compact ? '等面积投影' : 'Equal Earth 等面积投影'}</button>
      </div>
      <p aria-live="polite">{mercator
        ? '墨卡托投影保留局部角度，却会放大高纬度地区。看看北方的格陵兰在图上占了多大一块。'
        : '等面积投影保留面积比例。切换后，非洲的面积约为格陵兰的 14 倍。'}</p>
      {children}
    </div>
  </section>;
}
