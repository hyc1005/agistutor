import { useState } from 'react';
import {
  geoAzimuthalEqualArea,
  geoConicEqualArea,
  geoEqualEarth,
  geoMercator,
  geoOrthographic,
  geoStereographic,
} from 'd3-geo';
import { geoGuyou } from 'd3-geo-projection';
import { assetUrl } from './base-url';
import { pickText, useLocale } from './i18n';
import { WorldMap, type useWorldMap } from './projection-map';
import { TactileTabs } from './ui/TactileTabs';

type Family = 'equal' | 'conformal';

const PROJECTION_OPTIONS = {
  equal: [
    {
      id: 'equal-earth',
      name: 'Equal Earth 等面积',
      enName: 'Equal Earth',
      keep: '保全球面积比例',
      enKeep: 'Global area proportions',
      trade: '高纬度边缘轻微斜拉',
      enTrade: 'Mild shear near high-latitude edges',
      create: () => geoEqualEarth().scale(130),
    },
    {
      id: 'conic-equal',
      name: '等面积圆锥投影',
      enName: 'Albers Equal-Area Conic',
      keep: '保中纬度东西向区域面积',
      enKeep: 'Mid-latitude east–west areas',
      trade: '远离标准纬线处形状变扁',
      enTrade: 'Shape flattens far from standard parallels',
      create: () => geoConicEqualArea().parallels([20, 50]).rotate([-105, 0]).scale(100),
    },
    {
      id: 'azimuthal-equal',
      name: '兰伯特方位等面积投影',
      enName: 'Lambert Azimuthal Equal-Area',
      keep: '保中心向外面积与方位',
      enKeep: 'Area and azimuth from center',
      trade: '半球外缘明显挤压',
      enTrade: 'Strong compression near outer rim',
      create: () => geoAzimuthalEqualArea().rotate([-10, -30]).clipAngle(175).scale(110),
    },
  ],
  conformal: [
    {
      id: 'mercator',
      name: '墨卡托投影',
      enName: 'Mercator',
      keep: '保局部角度与正北方向',
      enKeep: 'Local angles & compass bearings',
      trade: '高纬度面积急剧膨胀',
      enTrade: 'Extreme high-latitude area inflation',
      create: () => geoMercator().scale(100),
    },
    {
      id: 'guyou',
      name: '居尤等角投影',
      enName: 'Guyou Conformal',
      keep: '保局部形状，适合拼接成方形',
      enKeep: 'Local shape in square tiles',
      trade: '四角边缘面积放大',
      enTrade: 'Area enlargement toward corners',
      create: () => geoGuyou().scale(95),
    },
    {
      id: 'stereographic',
      name: '立体投影',
      enName: 'Stereographic',
      keep: '保极区与局部圆形状',
      enKeep: 'Local circles & polar shape',
      trade: '离中心越远放得越大',
      enTrade: 'Scale grows outward from center',
      create: () => geoStereographic().rotate([-10, -30]).clipAngle(130).scale(115),
    },
  ],
} as const;

type QuizItem = {
  id: string;
  prompt: [zh: string, en: string];
  choices: { id: string; label: [zh: string, en: string] }[];
  answer: string;
  explain: [zh: string, en: string];
};

const SELECTION_QUIZ: readonly QuizItem[] = [
  {
    id: 'forest-area',
    prompt: [
      '1. 做一张「全球各国森林面积」专题图，要直观比较俄罗斯和巴西谁的林地大，该选哪种投影？',
      '1. Mapping global forest area to visually compare Russia and Brazil—which projection fits best?',
    ],
    choices: [
      { id: 'equal-earth', label: ['Equal Earth 等面积投影', 'Equal Earth (Equal-Area)'] },
      { id: 'mercator', label: ['Web 墨卡托等角投影', 'Web Mercator (Conformal)'] },
      { id: 'stereo', label: ['极地立体投影', 'Polar Stereographic'] },
    ],
    answer: 'equal-earth',
    explain: [
      '比面积要选等面积投影。墨卡托会把高纬度的俄罗斯拉大好几倍，容易看错大小。',
      'Area comparisons require an equal-area projection; Mercator severely inflates high-latitude countries like Russia.',
    ],
  },
  {
    id: 'city-nav',
    prompt: [
      '2. 做城市驾车导航底图，要求十字路口保持 90°、正北朝上，该选哪种？',
      '2. City turn-by-turn navigation basemap where intersections stay 90° and north stays up—which one?',
    ],
    choices: [
      { id: 'equal-earth', label: ['Equal Earth 等面积投影', 'Equal Earth (Equal-Area)'] },
      { id: 'mercator', label: ['Web 墨卡托等角投影', 'Web Mercator (Conformal)'] },
      { id: 'azimuthal', label: ['兰伯特方位等面积投影', 'Lambert Azimuthal Equal-Area'] },
    ],
    answer: 'mercator',
    explain: [
      '导航看重局部角度和方向，不比全球面积。墨卡托能保住路口直角，缩放拼接也方便。',
      'Navigation relies on local angles and compass bearings; Mercator keeps street corners crisp at 90°.',
    ],
  },
  {
    id: 'arctic-route',
    prompt: [
      '3. 画北极圈科考航线与海冰分布，重点看北极点周边轮廓，该选哪种？',
      '3. Charting Arctic routes and sea ice around the North Pole—which projection fits best?',
    ],
    choices: [
      { id: 'mercator', label: ['Web 墨卡托投影', 'Web Mercator'] },
      { id: 'conic', label: ['中纬度圆锥投影', 'Mid-latitude Conic'] },
      { id: 'stereo', label: ['极地方位 / 立体投影', 'Polar Azimuthal / Stereographic'] },
    ],
    answer: 'stereo',
    explain: [
      '墨卡托画不出极点；极地方位或立体投影把中心对准北极，极区变形最小。',
      'Mercator stretches poles to infinity; polar azimuthal or stereographic projections center cleanly on the pole.',
    ],
  },
];

export function EarthProjectionModules({ data }: { data: ReturnType<typeof useWorldMap> }) {
  const [locale] = useLocale();
  const { world, error } = data;
  const [planeMode, setPlaneMode] = useState<'distortion' | 'comparison'>('distortion');
  const [probeLat, setProbeLat] = useState(60);
  const [family, setFamily] = useState<Family>('equal');
  const [chosen, setChosen] = useState<string>('equal-earth');
  const [showTissot, setShowTissot] = useState(true);
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const selectFamily = (next: Family) => {
    setFamily(next);
    setChosen(PROJECTION_OPTIONS[next][0].id);
  };

  const allOptions = [...PROJECTION_OPTIONS.equal, ...PROJECTION_OPTIONS.conformal];
  const selected = allOptions.find(item => item.id === chosen) ?? PROJECTION_OPTIONS.equal[0];
  const mercatorAreaFactor = 1 / Math.cos((probeLat * Math.PI) / 180) ** 2;
  const answeredCount = Object.keys(answers).length;
  const correctCount = SELECTION_QUIZ.filter(q => answers[q.id] === q.answer).length;

  return (
    <div className="earth-modules">
      {/* 阶段 2：机制验证（默认展开） */}
      <section className="earth-module-card" aria-labelledby="earth-mechanism-heading">
        <div className="earth-module-head">
          <span className="earth-step-badge">02 · {pickText(locale, '变形原因', 'Mechanism')}</span>
          <h2 id="earth-mechanism-heading">
            {pickText(locale, '球面摊平为什么会变形', 'Why Flattening a Sphere Distorts')}
          </h2>
        </div>

        <figure className="editorial-illus">
          <img
            src={assetUrl('/data/illus-orange-peel.jpg')}
            width="1280"
            height="720"
            loading="lazy"
            alt={pickText(
              locale,
              '手绘科普示意：把球面橘子皮剥开压平到方格网上，边缘自然裂开拉伸',
              'Illustration showing a peeled orange flattened onto a grid, splitting and stretching along its edges',
            )}
          />
          <figcaption>
            {pickText(
              locale,
              '把橘子皮压平必然裂开或拉伸；投影只是在决定把变形放到哪儿。',
              'Flattening a sphere inevitably tears or stretches the surface; map projections choose where distortion goes.',
            )}
          </figcaption>
        </figure>

        <div className="earth-module-toolbar">
          <TactileTabs
            value={planeMode}
            onValueChange={setPlaneMode}
            layoutId="earth-plane-mode"
            ariaLabel={pickText(locale, '切换右侧对比平面', 'Switch right-hand plane projection')}
            items={[
              { value: 'distortion', label: pickText(locale, '墨卡托平面（看高纬膨胀）', 'Mercator Plane (Polar Inflation)') },
              { value: 'comparison', label: pickText(locale, '等面积平面（看 1.0× 保真）', 'Equal-Area Plane (True 1.0×)') },
            ]}
          />
        </div>

        <div className={`projection-illustration ${planeMode}`} aria-live="polite">
          <div className="illustration-pair">
            <figure>
              <figcaption>
                {pickText(locale, '三维球面：红圆始终半径 1000 km（面积 1.0×）', '3D Sphere: red circle stays 1,000 km radius (1.0× area)')}
              </figcaption>
              {world && (
                <WorldMap
                  world={world}
                  highlight
                  probeLat={probeLat}
                  projection={geoOrthographic().rotate([-10, -Math.min(54, probeLat * 0.65)]).scale(205).clipAngle(90)}
                  label={pickText(locale, '地球球面探测圆示意', 'Spherical probe circle')}
                />
              )}
            </figure>
            <div className="illustration-arrow" aria-hidden="true">→</div>
            <figure>
              <figcaption>
                {planeMode === 'distortion'
                  ? (locale === 'en'
                      ? `Mercator plane: inflated ${mercatorAreaFactor.toFixed(1)}× at ${probeLat}°N`
                      : `墨卡托平面：${probeLat}°N 处面积被撑大 ${mercatorAreaFactor.toFixed(1)} 倍`)
                  : (locale === 'en'
                      ? `Equal-area plane: stays true 1.0× at ${probeLat}°N`
                      : `等面积平面：${probeLat}°N 处面积始终保真 1.0 倍`)}
              </figcaption>
              {world && (
                <WorldMap
                  world={world}
                  highlight
                  probeLat={probeLat}
                  projection={planeMode === 'distortion' ? geoMercator().scale(91) : geoEqualEarth().scale(130)}
                  centerY={planeMode === 'distortion' ? 305 : 240}
                  label={
                    planeMode === 'distortion'
                      ? pickText(locale, '墨卡托变形探测圆示意', 'Mercator distortion probe')
                      : pickText(locale, '等面积平面探测圆示意', 'Equal-area probe')
                  }
                />
              )}
            </figure>
          </div>
          <div className="stage-dock projection-dock">
            <label className="stage-slider">
              <span>{pickText(locale, '把红圆从赤道拖向北极', 'Drag probe circle from equator toward the pole')}</span>
              <input
                type="range"
                min="0"
                max="75"
                step="5"
                value={probeLat}
                onChange={e => setProbeLat(Number(e.target.value))}
              />
              <strong>
                {probeLat}°N ·{' '}
                {planeMode === 'distortion'
                  ? (locale === 'en' ? `${mercatorAreaFactor.toFixed(1)}× area` : `放大 ${mercatorAreaFactor.toFixed(1)}×`)
                  : (locale === 'en' ? 'True 1.0×' : '保真 1.0×')}
              </strong>
            </label>
          </div>
        </div>
      </section>

      {/* 阶段 3：6 种经典投影 + Tissot 变形圆（默认展开） */}
      <section className="earth-module-card" aria-labelledby="earth-gallery-heading">
        <div className="earth-module-head">
          <span className="earth-step-badge">03 · {pickText(locale, '投影对比', 'Projection Families')}</span>
          <h2 id="earth-gallery-heading">
            {pickText(locale, '6 种常见投影对比', 'Compare 6 Classic Projections')}
          </h2>
          <p className="earth-module-lead">
            {pickText(
              locale,
              '图中红圆是 Tissot 变形圆：等角投影里它保持正圆但大小不同；等面积投影里它面积一致但边缘会压扁。',
              'Red circles are Tissot indicatrices: conformal maps keep them round at varying sizes; equal-area maps keep their area equal while shearing shapes.',
            )}
          </p>
        </div>

        <div className="earth-module-toolbar">
          <TactileTabs
            value={family}
            onValueChange={selectFamily}
            layoutId="earth-proj-family"
            ariaLabel={pickText(locale, '选择投影家族', 'Choose projection family')}
            items={[
              { value: 'equal', label: pickText(locale, '等面积投影（保大小）', 'Equal-Area (True Size)') },
              { value: 'conformal', label: pickText(locale, '等角投影（保角度）', 'Conformal (True Angles)') },
            ]}
          />
          <button
            type="button"
            className="button compact tissot-toggle"
            aria-pressed={showTissot}
            onClick={() => setShowTissot(v => !v)}
          >
            {showTissot
              ? pickText(locale, '✓ 已显示 Tissot 变形圆', '✓ Tissot Circles On')
              : pickText(locale, '显示 Tissot 变形圆', 'Show Tissot Circles')}
          </button>
        </div>

        <div className="projection-demo" aria-live="polite">
          <div className="projection-demo-heading">
            <div>
              <strong>{pickText(locale, selected.name, selected.enName)}</strong>
              <span className="projection-tradeoff">
                {locale === 'en'
                  ? `Preserves: ${selected.enKeep} · Trade-off: ${selected.enTrade}`
                  : `保：${selected.keep} · 失：${selected.trade}`}
              </span>
            </div>
            <label>
              {pickText(locale, '切换投影', 'Projection')}{' '}
              <select
                value={chosen}
                onChange={event => {
                  const nextId = event.target.value;
                  setChosen(nextId);
                  setFamily(PROJECTION_OPTIONS.equal.some(item => item.id === nextId) ? 'equal' : 'conformal');
                }}
              >
                <optgroup label={pickText(locale, '等面积投影', 'Equal-Area')}>
                  {PROJECTION_OPTIONS.equal.map(item => (
                    <option value={item.id} key={item.id}>
                      {pickText(locale, item.name, item.enName)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={pickText(locale, '等角投影', 'Conformal')}>
                  {PROJECTION_OPTIONS.conformal.map(item => (
                    <option value={item.id} key={item.id}>
                      {pickText(locale, item.name, item.enName)}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          </div>
          {world && (
            <div key={chosen} className="projection-map-enter">
              <WorldMap
                world={world}
                highlight
                showTissot={showTissot}
                projection={selected.create()}
                label={pickText(locale, `${selected.name}示意地图`, `${selected.enName} map`)}
              />
            </div>
          )}
        </div>
      </section>

      {/* 阶段 4：场景选型自测 */}
      <section className="earth-module-card" aria-labelledby="earth-quiz-heading">
        <div className="earth-module-head">
          <span className="earth-step-badge">04 · {pickText(locale, '选型自测', 'Scenario Check')}</span>
          <h2 id="earth-quiz-heading">
            {pickText(locale, '不同用途怎么选投影', 'Choosing a Projection')}
          </h2>
        </div>

        <div className="earth-quiz-list">
          {SELECTION_QUIZ.map(item => {
            const picked = answers[item.id];
            const isCorrect = picked === item.answer;
            return (
              <article key={item.id} className="earth-quiz-item">
                <p className="earth-quiz-prompt">{pickText(locale, item.prompt[0], item.prompt[1])}</p>
                <div className="earth-quiz-options" role="group" aria-label={pickText(locale, item.prompt[0], item.prompt[1])}>
                  {item.choices.map(choice => {
                    const isPicked = picked === choice.id;
                    const stateClass =
                      picked === undefined
                        ? ''
                        : choice.id === item.answer
                          ? 'is-correct'
                          : isPicked
                            ? 'is-wrong'
                            : '';
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        className={`button compact earth-quiz-btn ${stateClass}`}
                        aria-pressed={isPicked}
                        onClick={() => setAnswers(prev => ({ ...prev, [item.id]: choice.id }))}
                      >
                        {pickText(locale, choice.label[0], choice.label[1])}
                      </button>
                    );
                  })}
                </div>
                {picked && (
                  <p className={`earth-quiz-feedback ${isCorrect ? 'is-correct' : 'is-wrong'}`} aria-live="polite">
                    <strong>
                      {isCorrect
                        ? pickText(locale, '对。', 'Correct. ')
                        : pickText(locale, '不太对。', 'Not quite. ')}
                    </strong>
                    {pickText(locale, item.explain[0], item.explain[1])}
                  </p>
                )}
              </article>
            );
          })}
        </div>

        {answeredCount === SELECTION_QUIZ.length && (
          <div className="earth-quiz-summary" aria-live="polite">
            <span>
              {locale === 'en'
                ? `${SELECTION_QUIZ.length}/${SELECTION_QUIZ.length} done (${correctCount} correct).`
                : `${SELECTION_QUIZ.length} 题都做完了，答对 ${correctCount} 题。`}
            </span>
            <a className="button primary compact" href="#/projection/lab">
              {pickText(locale, '去 RustGIS 实操 →', 'Open RustGIS Lab →')}
            </a>
          </div>
        )}
      </section>

      {error && (
        <p role="alert">
          {pickText(locale, '世界边界加载失败，请刷新页面重试。', 'Failed to load world boundaries. Please refresh and try again.')}
        </p>
      )}
    </div>
  );
}
