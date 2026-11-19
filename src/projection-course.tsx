import { ConceptGuide } from './concept-guide';
import { conceptLessons } from './concept-lessons';
import { ProjectionComparison, useWorldMap, WorldMap } from './projection-map';
import { useState } from 'react';
import { geoAzimuthalEqualArea, geoConicEqualArea, geoEqualEarth, geoMercator, geoOrthographic, geoStereographic } from 'd3-geo';
import { geoGuyou } from 'd3-geo-projection';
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

export default function ProjectionCourse() {
  const data = useWorldMap();
  const { world, error } = data;
  const [illustration, setIllustration] = useState<'comparison' | 'distortion' | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [chosen, setChosen] = useState<string>('equal-earth');
  const showFamily = (next: Family) => { setFamily(next); setChosen(options[next][0].id); };
  const selected = [...options.equal, ...options.conformal].find((item) => item.id === chosen);
  return <main className="layout projection-course">
    <a className="back" href="#/curriculum/earth">← 返回课程</a>
    <header><p>地球科学概论 · 地图投影</p><h1>格陵兰真的和非洲一样大吗？</h1></header>
    <ConceptGuide steps={conceptLessons.earth.steps} practice="#/projection/lab">
      {step => <ProjectionComparison data={data} step={step} />}
    </ConceptGuide>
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
