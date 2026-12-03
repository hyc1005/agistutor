import { ConceptGuide } from './concept-guide';
import { getConceptLesson } from './concept-lessons-en';
import { ProjectionComparison, useWorldMap, WorldMap } from './projection-map';
import { useState } from 'react';
import { geoAzimuthalEqualArea, geoConicEqualArea, geoEqualEarth, geoMercator, geoOrthographic, geoStereographic } from 'd3-geo';
import { geoGuyou } from 'd3-geo-projection';
import { assetUrl } from './base-url';
import { pickText, useLocale } from './i18n';

type Family = 'equal' | 'conformal';
const options = {
  equal: [
    { id: 'equal-earth', name: 'Equal Earth 等面积', enName: 'Equal Earth', keep: '保全球面积比例', enKeep: 'Global area proportions', trade: '高纬度边缘轻微斜拉', enTrade: 'Mild shear near high-latitude edges', create: () => geoEqualEarth().scale(130) },
    { id: 'conic-equal', name: '等面积圆锥投影', enName: 'Albers Equal-Area Conic', keep: '保中纬度东西向区域面积', enKeep: 'Mid-latitude east–west areas', trade: '远离标准纬线处形状变扁', enTrade: 'Shape flattens far from standard parallels', create: () => geoConicEqualArea().parallels([20, 50]).rotate([-105, 0]).scale(100) },
    { id: 'azimuthal-equal', name: '兰伯特方位等面积投影', enName: 'Lambert Azimuthal Equal-Area', keep: '保中心向外面积与方位', enKeep: 'Area and azimuth from center', trade: '半球外缘明显挤压', enTrade: 'Strong compression near outer rim', create: () => geoAzimuthalEqualArea().rotate([-10, -30]).clipAngle(175).scale(110) },
  ],
  conformal: [
    { id: 'mercator', name: '墨卡托投影', enName: 'Mercator', keep: '保局部角度与正北方向', enKeep: 'Local angles & compass bearings', trade: '高纬度面积急剧膨胀', enTrade: 'Extreme high-latitude area inflation', create: () => geoMercator().scale(100) },
    { id: 'guyou', name: '居尤等角投影', enName: 'Guyou Conformal', keep: '保局部形状，适合拼接成方形', enKeep: 'Local shape in square tiles', trade: '四角边缘面积放大', enTrade: 'Area enlargement toward corners', create: () => geoGuyou().scale(95) },
    { id: 'stereographic', name: '立体投影', enName: 'Stereographic', keep: '保极区与局部圆形状', enKeep: 'Local circles & polar shape', trade: '离中心越远放得越大', enTrade: 'Scale grows outward from center', create: () => geoStereographic().rotate([-10, -30]).clipAngle(130).scale(115) },
  ],
} as const;

export default function ProjectionCourse() {
  const [locale] = useLocale();
  const data = useWorldMap();
  const { world, error } = data;
  const [illustration, setIllustration] = useState<'comparison' | 'distortion' | null>(null);
  const [probeLat, setProbeLat] = useState(60);
  const [family, setFamily] = useState<Family | null>(null);
  const [chosen, setChosen] = useState<string>('equal-earth');
  const showFamily = (next: Family) => { setFamily(next); setChosen(options[next][0].id); };
  const selected = [...options.equal, ...options.conformal].find((item) => item.id === chosen);
  const mercatorAreaFactor = 1 / Math.cos((probeLat * Math.PI) / 180) ** 2;
  const earthLesson = getConceptLesson('earth', locale);

  return <main className="layout projection-course">
    <a className="back" href="#/curriculum/earth">{pickText(locale, '← 返回课程', '← Back to Course')}</a>
    <header>
      <p>{pickText(locale, '地球科学概论 · 地图投影', 'Earth Science · Map Projections')}</p>
      <h1>{pickText(locale, '格陵兰真的和非洲一样大吗？', 'Is Greenland really as big as Africa?')}</h1>
    </header>
    <ConceptGuide courseId="earth" steps={earthLesson.steps} practice="#/projection/lab">
      {step => <ProjectionComparison data={data} step={step} />}
    </ConceptGuide>

    <section aria-labelledby="projection-theory">
      <h2 id="projection-theory">{pickText(locale, '为什么一定会变形？', 'Why must every flat map distort?')}</h2>
      <div className="projection-chapters">
        <details open>
          <summary><span>01</span> {pickText(locale, '球面摊平，总得有一头让步', 'Flattening a sphere always trades something off')}</summary>
          <div className="chapter-content">
            <figure className="editorial-illus">
              <img src={assetUrl('/data/illus-orange-peel.jpg')} width="1280" height="720" loading="lazy"
                alt={pickText(locale, '手绘科普示意：把球面橘子皮剥开压平到方格网上，边缘自然裂开拉伸', 'Illustration showing a peeled orange flattened onto a grid, splitting and stretching along its edges')} />
              <figcaption>{pickText(locale, '球面展平为平面必然产生裂隙或拉伸，地图投影本质上是在分配变形的位置与类型。', 'Flattening a sphere inevitably tears or stretches the surface; map projections choose where and what kind of distortion occurs.')}</figcaption>
            </figure>
            <div className="study-controls">
              <button className="button compact sentence-trigger" type="button" aria-expanded={illustration === 'comparison'}
                aria-pressed={illustration === 'comparison'}
                onClick={() => setIllustration(illustration === 'comparison' ? null : 'comparison')}>
                {pickText(locale, '地球表面接近球面，而地图是平面', 'Earth is nearly spherical, while maps are flat')}
              </button>
              <button className="button compact sentence-trigger" type="button" aria-expanded={illustration === 'distortion'}
                aria-pressed={illustration === 'distortion'}
                onClick={() => setIllustration(illustration === 'distortion' ? null : 'distortion')}>
                {pickText(locale, '像摊平橘子皮一样，不可避免地改变面积或形状', 'Flattening it inevitably alters area or shape')}
              </button>
            </div>
            {illustration && <div className={`projection-illustration ${illustration}`} aria-live="polite">
              <div className="illustration-pair" key={illustration}>
                <figure>
                  <figcaption>{pickText(locale, '三维球面：红圆始终半径 1000 km（面积 1.0×）', '3D Sphere: red circle stays 1000 km radius (1.0× area)')}</figcaption>
                  {world && <WorldMap world={world} highlight probeLat={probeLat}
                    projection={geoOrthographic().rotate([-10, -Math.min(54, probeLat * 0.65)]).scale(205).clipAngle(90)}
                    label={pickText(locale, '地球球面探测圆示意', 'Spherical probe circle')} />}
                </figure>
                <div className="illustration-arrow" aria-hidden="true">→</div>
                <figure>
                  <figcaption>
                    {illustration === 'distortion'
                      ? (locale === 'en'
                          ? `Mercator plane: inflated ${mercatorAreaFactor.toFixed(1)}× at ${probeLat}°N`
                          : `墨卡托平面：${probeLat}°N 处面积被撑大 ${mercatorAreaFactor.toFixed(1)} 倍`)
                      : (locale === 'en'
                          ? `Equal-area plane: stays true 1.0× at ${probeLat}°N`
                          : `等面积平面：${probeLat}°N 处面积始终保真 1.0 倍`)}
                  </figcaption>
                  {world && <WorldMap world={world} highlight probeLat={probeLat}
                    projection={illustration === 'distortion' ? geoMercator().scale(91) : geoEqualEarth().scale(130)}
                    centerY={illustration === 'distortion' ? 305 : 240}
                    label={illustration === 'distortion'
                      ? pickText(locale, '墨卡托变形探测圆示意', 'Mercator distortion probe')
                      : pickText(locale, '等面积平面探测圆示意', 'Equal-area probe')} />}
                </figure>
              </div>
              <div className="stage-dock projection-dock">
                <label className="stage-slider">
                  <span>{pickText(locale, '把红圆从赤道拖向北极', 'Drag probe circle from equator toward the pole')}</span>
                  <input type="range" min="0" max="75" step="5" value={probeLat} onChange={e => setProbeLat(Number(e.target.value))} />
                  <strong>{probeLat}°N · {illustration === 'distortion'
                    ? (locale === 'en' ? `${mercatorAreaFactor.toFixed(1)}× area` : `放大 ${mercatorAreaFactor.toFixed(1)}×`)
                    : (locale === 'en' ? 'True 1.0×' : '保真 1.0×')}</strong>
                </label>
              </div>
            </div>}
          </div>
        </details>

        <details>
          <summary><span>02</span> {pickText(locale, '换 6 种常见投影亲自比一比', 'Compare 6 classic map projections interactively')}</summary>
          <div className="chapter-content">
            <p>
              {locale === 'en' ? (
                <>No single projection is distortion-free—to compare sizes faithfully, choose <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('equal')}>equal-area projections</button>; to preserve local angles and bearings, choose <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('conformal')}>conformal projections</button>.</>
              ) : (
                <>没有“万能不失真”的投影——要看清谁大谁小，选 <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('equal')}>等面积投影</button>；要保住局部角度和方向，选 <button className="sentence-trigger inline-trigger" type="button" onClick={() => showFamily('conformal')}>等角投影</button>。</>
              )}
            </p>
            {family && selected && <div className="projection-demo" aria-live="polite">
              <div className="projection-demo-heading">
                <div>
                  <strong>{pickText(locale, selected.name, selected.enName)}</strong>
                  <span className="projection-tradeoff">
                    {locale === 'en'
                      ? `Preserves: ${selected.enKeep} · Trade-off: ${selected.enTrade}`
                      : `保：${selected.keep} · 失：${selected.trade}`}
                  </span>
                </div>
                <label>{pickText(locale, '切换投影', 'Projection')} <select value={chosen} onChange={(event) => setChosen(event.target.value)}>
                  <optgroup label={pickText(locale, '等面积投影', 'Equal-Area')}>
                    {options.equal.map((item) => <option value={item.id} key={item.id}>{pickText(locale, item.name, item.enName)}</option>)}
                  </optgroup>
                  <optgroup label={pickText(locale, '等角投影', 'Conformal')}>
                    {options.conformal.map((item) => <option value={item.id} key={item.id}>{pickText(locale, item.name, item.enName)}</option>)}
                  </optgroup>
                </select></label>
              </div>
              {world && <div key={chosen} className="projection-map-enter"><WorldMap world={world} highlight projection={selected.create()} label={pickText(locale, `${selected.name}示意地图`, `${selected.enName} map`)} /></div>}
            </div>}
          </div>
        </details>
      </div>
      {error && <p role="alert">{pickText(locale, '世界边界加载失败，请刷新页面重试。', 'Failed to load world boundaries. Please refresh and try again.')}</p>}
    </section>
  </main>;
}
