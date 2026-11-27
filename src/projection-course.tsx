import { ConceptGuide } from './concept-guide';
import { conceptLessons } from './concept-lessons';
import { ProjectionComparison, useWorldMap, WorldMap } from './projection-map';
import { useState } from 'react';
import { geoAzimuthalEqualArea, geoConicEqualArea, geoEqualEarth, geoMercator, geoOrthographic, geoStereographic } from 'd3-geo';
import { geoGuyou } from 'd3-geo-projection';

type Family = 'equal' | 'conformal';
const options = {
  equal: [
    { id: 'equal-earth', name: 'Equal Earth 等面积', keep: '保全球面积比例', trade: '高纬度边缘轻微斜拉', create: () => geoEqualEarth().scale(130) },
    { id: 'conic-equal', name: '等面积圆锥投影', keep: '保中纬度东西向区域面积', trade: '远离标准纬线处形状变扁', create: () => geoConicEqualArea().parallels([20, 50]).rotate([-105, 0]).scale(100) },
    { id: 'azimuthal-equal', name: '兰伯特方位等面积投影', keep: '保中心向外面积与方位', trade: '半球外缘明显挤压', create: () => geoAzimuthalEqualArea().rotate([-10, -30]).clipAngle(175).scale(110) },
  ],
  conformal: [
    { id: 'mercator', name: '墨卡托投影', keep: '保局部角度与正北方向', trade: '高纬度面积急剧膨胀', create: () => geoMercator().scale(100) },
    { id: 'guyou', name: '居尤等角投影', keep: '保局部形状，适合拼接成方形', trade: '四角边缘面积放大', create: () => geoGuyou().scale(95) },
    { id: 'stereographic', name: '立体投影', keep: '保极区与局部圆形状', trade: '离中心越远放得越大', create: () => geoStereographic().rotate([-10, -30]).clipAngle(130).scale(115) },
  ],
} as const;

export default function ProjectionCourse() {
  const data = useWorldMap();
  const { world, error } = data;
  const [illustration, setIllustration] = useState<'comparison' | 'distortion' | null>(null);
  const [probeLat, setProbeLat] = useState(60);
  const [family, setFamily] = useState<Family | null>(null);
  const [chosen, setChosen] = useState<string>('equal-earth');
  const showFamily = (next: Family) => { setFamily(next); setChosen(options[next][0].id); };
  const selected = [...options.equal, ...options.conformal].find((item) => item.id === chosen);
  const mercatorAreaFactor = 1 / Math.cos((probeLat * Math.PI) / 180) ** 2;

  return <main className="layout projection-course">
    <a className="back" href="#/curriculum/earth">← 返回课程</a>
    <header><p>地球科学概论 · 地图投影</p><h1>格陵兰真的和非洲一样大吗？</h1></header>
    <ConceptGuide steps={conceptLessons.earth.steps} practice="#/projection/lab">
      {step => <ProjectionComparison data={data} step={step} />}
    </ConceptGuide>

    <section aria-labelledby="projection-theory"><h2 id="projection-theory">为什么一定会变形？</h2>
      <div className="projection-chapters">
        <details open><summary><span>01</span> 球面摊平，总得有一头让步</summary><div className="chapter-content">
          <figure className="editorial-illus">
            <img src="/data/illus-orange-peel.jpg" width="1280" height="720" loading="lazy" alt="手绘科普示意：把球面橘子皮剥开压平到方格网上，边缘自然裂开拉伸" />
            <figcaption>把球面剥开硬压成矩形方格网，边缘要么裂开，要么被硬生生拉胖——地图投影就是在决定把变形藏在哪儿。</figcaption>
          </figure>
          <p>点下面任意一句，拖动同一枚红圆从赤道滑向北极，亲眼看投影怎么变形：</p>
          <div className="study-controls">
            <button className="button compact sentence-trigger" type="button" aria-expanded={illustration === 'comparison'}
              aria-pressed={illustration === 'comparison'}
              onClick={() => setIllustration(illustration === 'comparison' ? null : 'comparison')}>地球表面接近球面，而地图是平面</button>
            <button className="button compact sentence-trigger" type="button" aria-expanded={illustration === 'distortion'}
              aria-pressed={illustration === 'distortion'}
              onClick={() => setIllustration(illustration === 'distortion' ? null : 'distortion')}>像摊平橘子皮一样，不可避免地改变面积或形状</button>
          </div>
          {illustration && <div className={`projection-illustration ${illustration}`} aria-live="polite">
            <div className="illustration-pair" key={illustration}>
              <figure>
                <figcaption>三维球面：红圆始终半径 1000 km（面积 1.0×）</figcaption>
                {world && <WorldMap world={world} highlight probeLat={probeLat}
                  projection={geoOrthographic().rotate([-10, -Math.min(54, probeLat * 0.65)]).scale(205).clipAngle(90)} label="地球球面探测圆示意" />}
              </figure>
              <div className="illustration-arrow" aria-hidden="true">→</div>
              <figure>
                <figcaption>
                  {illustration === 'distortion'
                    ? `墨卡托平面：${probeLat}°N 处面积被撑大 ${mercatorAreaFactor.toFixed(1)} 倍`
                    : `等面积平面：${probeLat}°N 处面积始终保真 1.0 倍`}
                </figcaption>
                {world && <WorldMap world={world} highlight probeLat={probeLat}
                  projection={illustration === 'distortion' ? geoMercator().scale(91) : geoEqualEarth().scale(130)}
                  centerY={illustration === 'distortion' ? 305 : 240}
                  label={illustration === 'distortion' ? '墨卡托变形探测圆示意' : '等面积平面探测圆示意'} />}
              </figure>
            </div>
            <div className="stage-dock projection-dock">
              <label className="stage-slider">
                <span>把红圆从赤道拖向北极</span>
                <input type="range" min="0" max="75" step="5" value={probeLat} onChange={e => setProbeLat(Number(e.target.value))} />
                <strong>{probeLat}°N · {illustration === 'distortion' ? `放大 ${mercatorAreaFactor.toFixed(1)}×` : '保真 1.0×'}</strong>
              </label>
            </div>
          </div>}
        </div></details>

        <details><summary><span>02</span> 换 6 种常见投影亲自比一比</summary><div className="chapter-content">
          <p>没有“万能不失真”的投影——要看清谁大谁小，选 <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('equal')}>等面积投影</button>；要保住局部角度和方向，选 <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('conformal')}>等角投影</button>。</p>
          {family && selected && <div className="projection-demo" aria-live="polite">
            <div className="projection-demo-heading">
              <div>
                <strong>{selected.name}</strong>
                <span className="projection-tradeoff">保：{selected.keep} · 失：{selected.trade}</span>
              </div>
              <label>切换投影 <select value={chosen} onChange={(event) => setChosen(event.target.value)}>
                <optgroup label="等面积投影">{options.equal.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</optgroup>
                <optgroup label="等角投影">{options.conformal.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</optgroup>
              </select></label>
            </div>
            {world && <div key={chosen} className="projection-map-enter"><WorldMap world={world} highlight projection={selected.create()} label={`${selected.name}示意地图`} /></div>}
          </div>}
        </div></details>
      </div>
      {error && <p role="alert">世界边界加载失败，请刷新页面重试。</p>}
    </section>
  </main>;
}
