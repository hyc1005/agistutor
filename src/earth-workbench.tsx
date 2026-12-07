import { useMemo, useState } from 'react';
import {
  geoAzimuthalEqualArea,
  geoAzimuthalEquidistant,
  geoConicEqualArea,
  geoEqualEarth,
  geoMercator,
  geoStereographic,
} from 'd3-geo';
import { EarthCutaway3D, GeoidPotato3D, type EarthLayerId } from './earth-3d';
import { interpolateProjection, WorldMap, type useWorldMap } from './projection-map';
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExercismQuiz } from './ui/ExercismQuiz';
import './styles/stage-earth.css';

const EARTH_LAYERS: readonly {
  id: EarthLayerId;
  kind: 'layer' | 'boundary';
  name: string;
  en: string;
  color: string;
  depth: string;
  state: string;
  fact: string;
  gisNote?: string;
}[] = [
  {
    id: 'crust',
    kind: 'layer',
    name: '地表与地壳',
    en: 'Surface & Crust',
    color: '#3b8c66',
    depth: '厚约 5–70 km',
    state: '固态岩石表层',
    fact: '陆地与海洋覆盖在最外薄壳上，厚度不到地球半径（6,371 km）的 1%。',
    gisNote: 'GIS 处理的正是地球表层这一薄层上的地形、水系、植被、道路与建筑。',
  },
  {
    id: 'mantle',
    kind: 'layer',
    name: '地幔',
    en: 'Mantle',
    color: '#f97316',
    depth: '深约 33–2,900 km',
    state: '高温固态（缓慢对流）',
    fact: '占地球体积约 84%。内部热对流推动地壳板块漂移，造就山脉、海沟与地震带。',
  },
  {
    id: 'outer-core',
    kind: 'layer',
    name: '外核',
    en: 'Outer Core',
    color: '#fbbf24',
    depth: '深约 2,900–5,150 km',
    state: '液态铁镍',
    fact: '液态金属流动产生地球磁场，保护大气层并为罗盘提供地磁方向基准。',
  },
  {
    id: 'inner-core',
    kind: 'layer',
    name: '内核',
    en: 'Inner Core',
    color: '#fef08a',
    depth: '深约 5,150–6,371 km',
    state: '超高压固态铁镍',
    fact: '温度接近太阳表面，但因承受极高压力仍保持固态。',
  },
  {
    id: 'moho',
    kind: 'boundary',
    name: '莫霍面',
    en: 'Mohorovičić Discontinuity',
    color: '#2dd4bf',
    depth: '平均深约 33 km',
    state: '地壳 / 地幔分界面',
    fact: '地震纵波（P 波）与横波（S 波）穿过此界面时波速突然加快，标志着进入了密度更高的地幔。',
  },
  {
    id: 'gutenberg',
    kind: 'boundary',
    name: '古登堡面',
    en: 'Gutenberg Discontinuity',
    color: '#38bdf8',
    depth: '深约 2,900 km',
    state: '地幔 / 外核分界面',
    fact: '地震横波（S 波）在此完全消失、纵波波速骤降，这正是外核呈液态的关键证据。',
  },
];

const PROJECTIONS = [
  {
    id: 'equal-earth',
    group: '等面积（保大小）',
    name: 'Equal Earth 等面积',
    keep: '全球面积比例一致',
    trade: '高纬边缘轻微斜拉',
    create: () => geoEqualEarth().scale(130),
  },
  {
    id: 'conic-equal',
    group: '等面积（保大小）',
    name: 'Albers 等面积圆锥',
    keep: '中纬度东西向区域面积准确',
    trade: '远离标准纬线处形状变扁',
    create: () => geoConicEqualArea().parallels([20, 50]).rotate([-105, 0]).scale(100),
  },
  {
    id: 'azimuthal-equal',
    group: '等面积（保大小）',
    name: '兰伯特方位等面积',
    keep: '中心向外面积与方位一致',
    trade: '半球外缘明显挤压',
    create: () => geoAzimuthalEqualArea().rotate([-10, -30]).clipAngle(175).scale(110),
  },
  {
    id: 'mercator',
    group: '等角（保角度）',
    name: '墨卡托投影（等角）',
    keep: '局部角度与正北方向',
    trade: '高纬度面积按 1/cos²φ 急剧膨胀',
    create: () => geoMercator().scale(100),
  },
  {
    id: 'stereographic',
    group: '等角（保角度）',
    name: '极地立体投影（等角）',
    keep: '极区局部圆与形状',
    trade: '离极点越远放得越大',
    create: () => geoStereographic().rotate([0, -90]).clipAngle(115).scale(135),
  },
  {
    id: 'azimuthal-equidistant',
    group: '等距（保航程）',
    name: '方位等距（北京中心）',
    keep: '从北京出发到任意点的真实距离与方位',
    trade: '外圈大陆被拉宽',
    create: () => geoAzimuthalEquidistant().rotate([-116.4, -39.9]).clipAngle(172).scale(78),
  },
] as const;

const QUIZ_ITEMS = [
  {
    id: 'crs-buffer',
    prompt: '1. WGS84 经纬度（EPSG:4326）为什么不能直接量米制距离或算面积？',
    choices: [
      { id: 'ok', label: '可以直接算，1° 永远等于 111 km' },
      { id: 'deg', label: '单位是度且 1° 经度越往高纬越窄，需先转投影坐标系' },
      { id: 'geoid', label: '地球是扁的，经纬度精度不够' },
    ],
    answer: 'deg',
    explain: '1° 经度在赤道约 111 km，到了 60°N 只剩 56 km，量算前需先换米制投影。',
  },
  {
    id: 'forest-area',
    prompt: '2. 比较俄罗斯和巴西的森林面积，该选哪种投影？',
    choices: [
      { id: 'equal-earth', label: 'Equal Earth 等面积投影' },
      { id: 'mercator', label: 'Web 墨卡托等角投影' },
      { id: 'stereo', label: '极地立体投影' },
    ],
    answer: 'equal-earth',
    explain: '比面积用等面积投影，墨卡托会把高纬度的俄罗斯放大数倍。',
  },
  {
    id: 'city-nav',
    prompt: '3. 城市驾车导航底图要求路口保持 90°、正北朝上，选哪种？',
    choices: [
      { id: 'equal-earth', label: 'Equal Earth 等面积投影' },
      { id: 'mercator', label: 'Web 墨卡托等角投影' },
      { id: 'azimuthal', label: '方位等距投影' },
    ],
    answer: 'mercator',
    explain: '导航看重局部角度与方向，墨卡托能保住路口直角。',
  },
  {
    id: 'great-circle',
    prompt: '4. 北京飞纽约为什么在墨卡托图上向北绕过北极圈，不走直线？',
    choices: [
      { id: 'wind', label: '为了避开太平洋气流' },
      { id: 'gc', label: '球面最短路径是大圆弧，墨卡托直线实际多绕三千多公里' },
      { id: 'pole', label: '北极上空航路更宽' },
    ],
    answer: 'gc',
    explain: '球面最短大圆航线约 10,980 km，墨卡托直线（恒向线）实际超过 14,000 km。',
  },
] as const;

export function EarthWorkbench({
  data,
  practice,
}: {
  data: ReturnType<typeof useWorldMap>;
  practice?: string;
}) {
  // 01 Cutaway state
  const [layer, setLayer] = useState<EarthLayerId>('crust');
  const activeLayer = EARTH_LAYERS.find((x) => x.id === layer) ?? EARTH_LAYERS[0];

  // 02 Geoid state
  const [exaggeration, setExaggeration] = useState(75);
  const [showEllipsoid, setShowEllipsoid] = useState(true);

  // 03 1° Grid state
  const [lat, setLat] = useState(40);
  const lonKm = 111.32 * Math.cos((lat * Math.PI) / 180);
  const widthRatio = Math.cos((lat * Math.PI) / 180);
  const cellWidthPx = Math.max(14, Math.round(108 * widthRatio));

  // 04 Morph state (Mercator <-> Equal Earth + Greenland overlay)
  const [morph, setMorph] = useState(0);
  const [overlay, setOverlay] = useState(false);
  const { projection: morphProj, centerY: morphCenterY } = useMemo(() => interpolateProjection(morph), [morph]);
  const visualRatio = (1.6 + morph * 12.4).toFixed(morph >= 0.99 ? 0 : 1);

  // 05 Gallery state (default overlays OFF for uncluttered view)
  const [chosenProjId, setChosenProjId] = useState<string>('equal-earth');
  const [showTissot, setShowTissot] = useState(false);
  const [showFlightRoute, setShowFlightRoute] = useState(false);
  const selectedProj = PROJECTIONS.find((p) => p.id === chosenProjId) ?? PROJECTIONS[0];

  // 06 Quiz state
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const answeredCount = Object.keys(answers).length;
  const correctCount = QUIZ_ITEMS.filter((q) => answers[q.id] === q.answer).length;

  const { world, error } = data;

  const chapters: CourseChapter[] = [
    {
      id: 'layers',
      code: '01',
      title: '地球分层',
      render: () => (
        <div className="earth-split">
          <div className="earth-canvas-pane">
            <EarthCutaway3D activeLayer={layer} />
          </div>
          <div className="earth-prose" aria-live="polite">
            <div className="earth-prose-head">
              <h3>{activeLayer.name}</h3>
              <span className="earth-prose-tag">{activeLayer.en}</span>
            </div>
            <div className="earth-facts-inline">
              <div><span>{activeLayer.kind === 'boundary' ? '界面深度' : '深度 / 厚度'}</span><strong>{activeLayer.depth}</strong></div>
              <div><span>{activeLayer.kind === 'boundary' ? '位置' : '物态'}</span><strong>{activeLayer.state}</strong></div>
            </div>
            <p>{activeLayer.fact}</p>
            {activeLayer.gisNote && <p className="earth-callout-line">{activeLayer.gisNote}</p>}
          </div>
        </div>
      ),
      controls: () => (
        <div className="study-controls earth-layer-controls" role="group" aria-label="切换地球分层与分界面">
          {EARTH_LAYERS.filter((item) => item.kind === 'layer').map((item) => (
            <button
              key={item.id}
              type="button"
              className="button compact"
              aria-pressed={layer === item.id}
              onClick={() => setLayer(item.id)}
            >
              <i className="earth-swatch" style={{ background: item.color }} aria-hidden="true" />
              {item.name}
            </button>
          ))}
          <span className="earth-control-sep" aria-hidden="true" />
          {EARTH_LAYERS.filter((item) => item.kind === 'boundary').map((item) => (
            <button
              key={item.id}
              type="button"
              className="button compact"
              aria-pressed={layer === item.id}
              onClick={() => setLayer(item.id)}
            >
              <i className="earth-swatch-line" style={{ background: item.color }} aria-hidden="true" />
              {item.name}
            </button>
          ))}
        </div>
      ),
    },
    {
      id: 'geoid',
      code: '02',
      title: '重力土豆',
      render: () => (
        <div className="earth-split">
          <div className="earth-canvas-pane">
            <GeoidPotato3D exaggeration={exaggeration} showEllipsoid={showEllipsoid} />
          </div>
          <div className="earth-prose">
            <div className="earth-prose-head">
              <h3>大地水准面与参考椭球体</h3>
              <span className="earth-prose-tag">Geoid · Ellipsoid</span>
            </div>
            <p>
              地球内部质量分布不均，静止海面（大地水准面）有约 ±100 米的起伏，夸大一万倍就是左边的“重力土豆”。日常说的海拔从这个面起算。
            </p>
            <p>
              凹凸曲面没法直接算坐标，测绘在外面套了一层最贴合的光滑旋转椭球（绿色线框），这就是参考椭球体。
            </p>
            <div className="earth-facts-inline">
              <div><span>GPS 全球基准</span><strong>WGS84 (EPSG:4326)</strong></div>
              <div><span>中国国家标准</span><strong>CGCS2000 (EPSG:4490)</strong></div>
            </div>
          </div>
        </div>
      ),
      controls: () => (
        <>
          <label className="stage-slider">
            <span>夸大重力起伏</span>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={exaggeration}
              onChange={(e) => setExaggeration(Number(e.target.value))}
            />
            <strong>{exaggeration === 0 ? '光滑椭球' : `${Math.round(exaggeration * 100)}×`}</strong>
          </label>
          <label className="earth-inline-check">
            <input type="checkbox" checked={showEllipsoid} onChange={(e) => setShowEllipsoid(e.target.checked)} />
            参考椭球体线框
          </label>
        </>
      ),
    },
    {
      id: 'grid',
      code: '03',
      title: '1° 经纬网',
      render: () => (
        <div className="earth-split">
          <div className="earth-canvas-pane">
            <svg viewBox="0 0 300 190" role="img" aria-label="1度经纬网格随纬度变窄示意">
              <rect
                x="96"
                y="26"
                width="108"
                height="108"
                fill="none"
                stroke="var(--line-strong)"
                strokeWidth="1.3"
                strokeDasharray="4 4"
              />
              <text x="150" y="17" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                虚线：赤道 1°×1°（111.3 × 111.1 km）
              </text>
              <rect
                x={150 - cellWidthPx / 2}
                y="26"
                width={cellWidthPx}
                height="108"
                fill="rgba(15, 118, 110, 0.22)"
                stroke="var(--accent)"
                strokeWidth="2.2"
              />
              <text x="150" y="84" textAnchor="middle" fontSize="13.5" fontWeight="700" fill="var(--ink)">
                {lonKm.toFixed(1)} km
              </text>
              <text x="216" y="84" textAnchor="start" fontSize="12" fill="var(--muted)">
                ↕ 111.1 km
              </text>
              <text x="150" y="164" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)">
                北纬 {lat}° 处：1° 经度宽仅剩赤道的 {Math.round(widthRatio * 100)}%
              </text>
            </svg>
          </div>
          <div className="earth-prose">
            <div className="earth-prose-head">
              <h3>同样是 1°，南北等长、东西变窄</h3>
              <span className="earth-prose-tag">111.32 × cos(φ)</span>
            </div>
            <div className="earth-facts-inline">
              <div><span>纬度 1°（南北）</span><strong>恒约 111.1 km</strong></div>
              <div><span>经度 1°（{lat}°N）</span><strong>{lonKm.toFixed(1)} km</strong></div>
            </div>
            <p>
              经线向两极汇聚，越往高纬度 1° 经度越窄（赤道 111 km、北京 85 km、北纬 60° 只剩 56 km）。
            </p>
            <p className="earth-callout-line">
              经纬度（单位：°）适合定位，但不能直接拿来量距离或算面积；做米制量算前，得先投影成平面坐标（单位：m）。
            </p>
          </div>
        </div>
      ),
      controls: () => (
        <label className="stage-slider">
          <span>拖动所在纬度</span>
          <input
            type="range"
            min="0"
            max="80"
            step="5"
            value={lat}
            onChange={(e) => setLat(Number(e.target.value))}
          />
          <strong>{lat}°N · 东西宽 {lonKm.toFixed(1)} km</strong>
        </label>
      ),
    },
    {
      id: 'morph',
      code: '04',
      title: '投影变形',
      render: () => (
        <div className="earth-map-chapter">
          <div className="earth-map-bar">
            <strong>格陵兰 vs 非洲：{morph >= 0.99 ? '真实面积比 14 : 1' : `图上视觉比 ≈ ${visualRatio} : 1`}</strong>
            <span className="earth-map-sub">非洲 3,037 万 km² · 格陵兰 216 万 km²</span>
          </div>
          <div className="earth-map-stage">
            {error ? (
              <p role="alert">世界边界加载失败，请刷新重试。</p>
            ) : !world ? (
              <p role="status">正在加载世界边界…</p>
            ) : (
              <WorldMap
                world={world}
                projection={morphProj}
                centerY={morphCenterY}
                highlight
                overlayGreenland={overlay && morph > 0.75}
                label="墨卡托与 Equal Earth 等面积投影对比"
              />
            )}
          </div>
          <p className="earth-map-caption" aria-live="polite">
            {morph < 0.5
              ? '墨卡托保住了局部角度，但越往两极拉得越胖，格陵兰看着快赶上非洲。'
              : '切到 Equal Earth 等面积投影后比例回归真实，把格陵兰叠到非洲上只有约 1/14。'}
          </p>
        </div>
      ),
      controls: () => (
        <>
          <div className="study-controls">
            <button
              type="button"
              className="button compact"
              aria-pressed={morph < 0.5}
              onClick={() => { setMorph(0); setOverlay(false); }}
            >
              墨卡托
            </button>
            <button
              type="button"
              className="button compact"
              aria-pressed={morph >= 0.5 && !overlay}
              onClick={() => { setMorph(1); setOverlay(false); }}
            >
              Equal Earth 等面积
            </button>
            <button
              type="button"
              className="button compact"
              aria-pressed={overlay && morph > 0.75}
              onClick={() => { setMorph(1); setOverlay((v) => !v); }}
            >
              格陵兰叠放到非洲
            </button>
          </div>
          <label className="stage-slider">
            <span>形变</span>
            <input
              type="range"
              min="0"
              max="100"
              step="2"
              value={Math.round(morph * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                setMorph(v);
                if (v <= 0.75) setOverlay(false);
              }}
            />
            <strong>{Math.round(morph * 100)}%</strong>
          </label>
        </>
      ),
    },
    {
      id: 'gallery',
      code: '05',
      title: '投影对比',
      render: () => (
        <div className="earth-map-chapter">
          <div className="earth-map-bar">
            <strong>{selectedProj.name}</strong>
            <span className="earth-map-sub">保：{selectedProj.keep} · 失：{selectedProj.trade}</span>
          </div>
          {showFlightRoute && (
            <div className="earth-route-inline">
              <span><i className="earth-route-line gc" />大圆航线（最短 ≈ 10,980 km）</span>
              <span><i className="earth-route-line rhumb" />墨卡托直线（≈ 14,400 km）</span>
            </div>
          )}
          <div className="earth-map-stage" key={chosenProjId}>
            {world && (
              <WorldMap
                world={world}
                highlight
                showTissot={showTissot}
                showFlightRoute={showFlightRoute}
                projection={selectedProj.create()}
                label={`${selectedProj.name}示意地图`}
              />
            )}
          </div>
        </div>
      ),
      controls: () => (
        <>
          <select
            className="earth-select"
            aria-label="选择地图投影"
            value={chosenProjId}
            onChange={(e) => setChosenProjId(e.target.value)}
          >
            {(['等面积（保大小）', '等角（保角度）', '等距（保航程）'] as const).map((group) => (
              <optgroup key={group} label={group}>
                {PROJECTIONS.filter((p) => p.group === group).map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
          <button
            type="button"
            className="button compact"
            aria-pressed={showTissot}
            onClick={() => setShowTissot((v) => !v)}
          >
            {showTissot ? '✓ Tissot 变形圆' : '叠加 Tissot 圆'}
          </button>
          <button
            type="button"
            className="button compact"
            aria-pressed={showFlightRoute}
            onClick={() => setShowFlightRoute((v) => !v)}
          >
            {showFlightRoute ? '✓ 北京↔纽约航线' : '叠加北京↔纽约航线'}
          </button>
        </>
      ),
    },
    {
      id: 'quiz',
      code: '06',
      title: '选型自测',
      render: () => (
        <ExercismQuiz
          items={QUIZ_ITEMS}
          answers={answers}
          onAnswer={(qId, choiceId) => setAnswers((prev) => ({ ...prev, [qId]: choiceId }))}
          onReset={() => setAnswers({})}
          practiceHref={practice}
          practiceLabel="进入 RustGIS 投影实操 →"
        />
      ),
      controls: () => (
        <span className="stage-hint" aria-live="polite">
          {answeredCount === QUIZ_ITEMS.length
            ? `已完成全部 ${QUIZ_ITEMS.length} 题，答对 ${correctCount} 题`
            : `已作答 ${answeredCount} / ${QUIZ_ITEMS.length} 题`}
        </span>
      ),
    },
  ];

  return (
    <CourseChapterDeck
      courseId="earth"
      chapters={chapters}
      practiceHref={practice}
      practiceLabel="进入 RustGIS 投影实操 →"
    />
  );
}
