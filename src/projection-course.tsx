import { Answer, WrittenReview } from './course-task';
import { useEffect, useState } from 'react';
import { geoAzimuthalEqualArea, geoConicEqualArea, geoEqualEarth, geoGraticule10, geoMercator, geoOrthographic, geoPath, geoStereographic, type GeoProjection } from 'd3-geo';
import { geoGuyou } from 'd3-geo-projection';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';

const africa = new Set('12 24 72 108 120 132 140 148 174 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'.split(' ').map(Number));
type Family = 'equal' | 'conformal';
const options = {
  equal: [
    { id: 'equal-earth', name: 'Equal Earth 等面积', create: () => geoEqualEarth().scale(130) },
    { id: 'conic-equal', name: '等面积圆锥投影', create: () => geoConicEqualArea().parallels([20, 50]).rotate([-105, 0]).scale(100) },
    { id: 'azimuthal-equal', name: '兰伯特方位等面积投影', create: () => geoAzimuthalEqualArea().rotate([-10, -30]).clipAngle(175).scale(110) },
  ],
  conformal: [
    { id: 'mercator', name: '墨卡托投影', create: () => geoMercator().scale(100) },
    { id: 'guyou', name: '居尤等角投影', create: () => geoGuyou().scale(95) },
    { id: 'stereographic', name: '立体投影', create: () => geoStereographic().rotate([-10, -30]).clipAngle(130).scale(115) },
  ],
} as const;

function WorldMap({ world, projection, highlight = false, centerY = 240, label }: { world: FeatureCollection<Geometry>; projection: GeoProjection; highlight?: boolean; centerY?: number; label: string }) {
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

export default function ProjectionCourse() {
  const [world, setWorld] = useState<FeatureCollection<Geometry> | null>(null);
  const [error, setError] = useState(false);
  const [example, setExample] = useState<'mercator' | 'equal'>('mercator');
  const [illustration, setIllustration] = useState<'comparison' | 'distortion' | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [chosen, setChosen] = useState<string>('equal-earth');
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
  const showFamily = (next: Family) => { setFamily(next); setChosen(options[next][0].id); };
  const selected = [...options.equal, ...options.conformal].find((item) => item.id === chosen);
  return <main className="layout projection-course">
    <a className="back" href="#/curriculum/earth">← 返回课程</a>
    <header><p>地球科学概论 · 地图投影</p><h1>格陵兰真的和非洲一样大吗？</h1></header>
    <section className="projection-practice atlas-study" aria-label="非洲与格陵兰的投影比较">
      <div className="atlas-surface">
      {error ? <p role="alert">世界边界加载失败，请刷新页面重试。</p> : !world ? <p>正在加载世界边界…</p> : <WorldMap world={world} projection={example === 'mercator' ? geoMercator().scale(91) : geoEqualEarth().scale(130)} highlight centerY={example === 'mercator' ? 305 : 240} label={`${example === 'mercator' ? '墨卡托' : '等面积'}投影世界地图，非洲为橙色，格陵兰为紫色`} />}
      </div>
      <div className="atlas-guide"><h2>换一种投影看看</h2>
      <div className="projection-switch" role="group" aria-label="选择地图投影">
        <button className="button" aria-pressed={example === 'mercator'} onClick={() => setExample('mercator')}>墨卡托投影</button>
        <button className="button" aria-pressed={example === 'equal'} onClick={() => setExample('equal')}>Equal Earth 等面积投影</button>
      </div>
        <p aria-live="polite">{example === 'mercator' ? '观察北方的格陵兰，再看看赤道附近的非洲。切换到等面积投影，哪一块看起来变小了？' : '非洲的实际面积约为格陵兰的 14 倍。等面积投影保留面积比例，墨卡托投影会放大高纬度地区。'}</p>
        <a href="#/projection/lab">进入 RustGIS 练习 →</a>
      </div>
    </section>
    <section aria-label="为地图用途选择投影">
      <Answer prompt="如果要比较非洲与格陵兰的面积，该选哪一种投影？" options={['墨卡托', 'Equal Earth 等面积']} correct={1}
        explanation="两张图中的相对大小不同。面积比较需要保留面积比例。" />
      <Answer prompt="如果要保留局部角度，用哪一种？" options={['墨卡托', 'Equal Earth 等面积']} correct={0}
        explanation="墨卡托是等角投影。考虑用途时也要说明它会放大高纬度地区的面积。" />
      <WrittenReview prompt="写下一项选择，并用地图中的非洲和格陵兰说明理由。" criteria="同时写明用途、投影和你在图上看到的变化。" />
    </section>
    <section aria-labelledby="projection-theory"><h2 id="projection-theory">课程讲解</h2>
      <div className="projection-chapters">
        <details open><summary><span>01</span> 地球是个球体</summary><div className="chapter-content">
          <p><button className="sentence-trigger" type="button" aria-expanded={illustration === 'comparison'} onClick={() => setIllustration(illustration === 'comparison' ? null : 'comparison')}>地球表面接近球面，而地图是平面。</button></p>
          <p>地图投影是一套把地球上的位置转换到平面上的规则。</p>
          <p><button className="sentence-trigger" type="button" aria-expanded={illustration === 'distortion'} onClick={() => setIllustration(illustration === 'distortion' ? null : 'distortion')}>像摊平橘子皮一样，这个过程不可避免地改变一些空间关系。</button></p>
          {illustration && <div className={`projection-illustration ${illustration}`} aria-live="polite">
            <div className="illustration-pair" key={illustration}>
              <figure><figcaption>球面上的地球</figcaption>{world && <WorldMap world={world} projection={geoOrthographic().rotate([-15, -15]).scale(205).clipAngle(90)} label="地球球面示意" />}</figure>
              <div className="illustration-arrow" aria-hidden="true">→</div>
              <figure><figcaption>展开到平面的地图</figcaption>{world && <WorldMap world={world} projection={geoEqualEarth().scale(130)} label="等面积平面地图示意" />}</figure>
            </div>
          </div>}
        </div></details>
        <details><summary><span>02</span> 探索更多投影</summary><div className="chapter-content">
          <p>投影不能同时在所有位置保持面积、形状、方向和距离。</p>
          <p>比较地区面积时，优先考虑 <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('equal')}>等面积投影</button>；表示局部角度时，可以考虑 <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('conformal')}>等角投影</button>。</p>
          <p>任何选择都有适用范围，需要结合地图用途和地区判断。</p>
          {family && selected && <div className="projection-demo" aria-live="polite">
            <div className="projection-demo-heading"><strong>地图投影</strong><label>选择投影 <select value={chosen} onChange={(event) => setChosen(event.target.value)}><optgroup label="等面积投影">{options.equal.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</optgroup><optgroup label="等角投影">{options.conformal.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</optgroup></select></label></div>
            {world && <div key={chosen} className="projection-map-enter"><WorldMap world={world} projection={selected.create()} label={`${selected.name}示意地图`} /></div>}
          </div>}
        </div></details>
      </div>
      {error && <p role="alert">世界边界加载失败，请刷新页面重试。</p>}
    </section>

  </main>;
}
