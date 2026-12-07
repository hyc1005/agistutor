import { useMemo, useState } from 'react';
import {
  geoAzimuthalEqualArea,
  geoAzimuthalEquidistant,
  geoConicEqualArea,
  geoEqualEarth,
  geoGraticule,
  geoMercator,
  geoOrthographic,
  geoPath,
  geoStereographic,
} from 'd3-geo';
import type { Feature, Polygon } from 'geojson';
import { EarthCutaway3D, GeoidPotato3D, type EarthLayerId } from './earth-3d';
import { interpolateProjection, WorldMap, type useWorldMap } from './projection-map';
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExercismQuiz } from './ui/ExercismQuiz';
import { pickText, useLocale, type Locale } from './i18n';
import './styles/stage-earth.css';

type BiText = { zh: string; en: string };
const bi = (locale: Locale, text: BiText) => (locale === 'en' ? text.en : text.zh);

const EARTH_LAYERS: readonly {
  id: EarthLayerId;
  kind: 'layer' | 'boundary';
  name: BiText;
  tag: string;
  color: string;
  depth: BiText;
  state: BiText;
  fact: BiText;
  gisNote?: BiText;
}[] = [
  {
    id: 'crust',
    kind: 'layer',
    name: { zh: '地表与地壳', en: 'Surface & Crust' },
    tag: 'Surface & Crust',
    color: '#3b8c66',
    depth: { zh: '厚约 5–70 km', en: '5–70 km thick' },
    state: { zh: '固态岩石表层', en: 'Solid silicate shell' },
    fact: {
      zh: '陆地与海洋位于最外层薄壳，厚度不足地球半径（6,371 km）的 1%。',
      en: 'Continents and ocean basins sit on this outermost shell—less than 1% of Earth’s 6,371 km radius.',
    },
    gisNote: {
      zh: 'GIS 主要记录和处理这一薄层上的地形、水系、植被、道路与建筑。',
      en: 'GIS primarily models terrain, hydrology, vegetation, roads, and buildings on this surface layer.',
    },
  },
  {
    id: 'mantle',
    kind: 'layer',
    name: { zh: '地幔', en: 'Mantle' },
    tag: 'Mantle',
    color: '#f97316',
    depth: { zh: '深约 33–2,900 km', en: '33–2,900 km depth' },
    state: { zh: '高温固态（缓慢对流）', en: 'Hot solid (slow convection)' },
    fact: {
      zh: '占地球体积约 84%。内部缓慢热对流驱动板块运动，形成山脉、海沟与地震带。',
      en: 'Makes up ~84% of Earth’s volume. Slow thermal convection drives plate tectonics, mountain belts, and trenches.',
    },
  },
  {
    id: 'outer-core',
    kind: 'layer',
    name: { zh: '外核', en: 'Outer Core' },
    tag: 'Outer Core',
    color: '#fbbf24',
    depth: { zh: '深约 2,900–5,150 km', en: '2,900–5,150 km depth' },
    state: { zh: '液态铁镍', en: 'Liquid iron-nickel' },
    fact: {
      zh: '液态铁镍流动产生地球磁场，偏转太阳风并为罗盘提供地磁方向基准。',
      en: 'Convecting liquid iron-nickel generates Earth’s geomagnetic field, shielding the atmosphere and guiding compasses.',
    },
  },
  {
    id: 'inner-core',
    kind: 'layer',
    name: { zh: '内核', en: 'Inner Core' },
    tag: 'Inner Core',
    color: '#fef08a',
    depth: { zh: '深约 5,150–6,371 km', en: '5,150–6,371 km depth' },
    state: { zh: '超高压固态铁镍', en: 'Solid iron-nickel' },
    fact: {
      zh: '温度接近太阳表面，在极高静水压力下保持固态。',
      en: 'Approaches solar-surface temperatures yet remains solid under extreme confining pressure.',
    },
  },
  {
    id: 'moho',
    kind: 'boundary',
    name: { zh: '莫霍面', en: 'Moho' },
    tag: 'Mohorovičić Discontinuity',
    color: '#2dd4bf',
    depth: { zh: '平均深约 33 km', en: '~33 km avg. depth' },
    state: { zh: '地壳 / 地幔分界面', en: 'Crust / Mantle boundary' },
    fact: {
      zh: '地震纵波（P 波）与横波（S 波）穿过该界面时波速突增，标志着进入密度更高的地幔。',
      en: 'Seismic P- and S-wave velocities jump sharply across this boundary into the denser mantle.',
    },
  },
  {
    id: 'gutenberg',
    kind: 'boundary',
    name: { zh: '古登堡面', en: 'Gutenberg' },
    tag: 'Gutenberg Discontinuity',
    color: '#38bdf8',
    depth: { zh: '深约 2,900 km', en: '~2,900 km depth' },
    state: { zh: '地幔 / 外核分界面', en: 'Mantle / Outer Core boundary' },
    fact: {
      zh: '地震横波（S 波）在此完全消失、纵波波速骤降，直接证明外核呈液态。',
      en: 'Shear waves (S-waves) vanish and P-waves drop sharply here, proving the outer core is liquid.',
    },
  },
];

const PROJECTION_GROUPS = [
  { id: 'equal-area', label: { zh: '等面积（保大小）', en: 'Equal-Area (Preserves Area)' } },
  { id: 'conformal', label: { zh: '等角（保角度）', en: 'Conformal (Preserves Angles)' } },
  { id: 'equidistant', label: { zh: '等距（保航程）', en: 'Equidistant (Preserves Distance)' } },
] as const;

const PROJECTIONS = [
  {
    id: 'equal-earth',
    groupId: 'equal-area' as const,
    name: { zh: 'Equal Earth 等面积', en: 'Equal Earth' },
    keep: { zh: '全球面积比例一致', en: 'Global area proportions' },
    trade: { zh: '高纬边缘轻微斜拉', en: 'Mild oblique shear near poles' },
    create: () => geoEqualEarth().scale(130),
  },
  {
    id: 'conic-equal',
    groupId: 'equal-area' as const,
    name: { zh: 'Albers 等面积圆锥', en: 'Albers Equal-Area Conic' },
    keep: { zh: '中纬度东西向区域面积准确', en: 'Mid-latitude east-west areas' },
    trade: { zh: '远离标准纬线处形状变扁', en: 'Shape flattens away from standard parallels' },
    create: () => geoConicEqualArea().parallels([20, 50]).rotate([-105, 0]).scale(100),
  },
  {
    id: 'azimuthal-equal',
    groupId: 'equal-area' as const,
    name: { zh: '兰伯特方位等面积', en: 'Lambert Azimuthal Equal-Area' },
    keep: { zh: '中心向外面积与方位一致', en: 'Area and azimuth from center' },
    trade: { zh: '半球外缘明显挤压', en: 'Strong compression near outer rim' },
    create: () => geoAzimuthalEqualArea().rotate([-10, -30]).clipAngle(175).scale(110),
  },
  {
    id: 'mercator',
    groupId: 'conformal' as const,
    name: { zh: '墨卡托投影（等角）', en: 'Mercator (Conformal)' },
    keep: { zh: '局部角度与正北方向', en: 'Local angles & true north' },
    trade: { zh: '高纬度面积按 1/cos²φ 急剧膨胀', en: 'Polar area inflates by 1/cos²φ' },
    create: () => geoMercator().scale(100),
  },
  {
    id: 'stereographic',
    groupId: 'conformal' as const,
    name: { zh: '极地立体投影（等角）', en: 'Polar Stereographic (Conformal)' },
    keep: { zh: '极区局部圆与形状', en: 'Local shapes around the pole' },
    trade: { zh: '离极点越远放得越大', en: 'Scale grows rapidly away from the pole' },
    create: () => geoStereographic().rotate([0, -90]).clipAngle(115).scale(135),
  },
  {
    id: 'azimuthal-equidistant',
    groupId: 'equidistant' as const,
    name: { zh: '方位等距（北京中心）', en: 'Azimuthal Equidistant (Beijing)' },
    keep: { zh: '北京到任意点的真实距离与方位', en: 'True distance & bearing from Beijing' },
    trade: { zh: '外圈大陆被拉宽', en: 'Outer continents stretch tangentially' },
    create: () => geoAzimuthalEquidistant().rotate([-116.4, -39.9]).clipAngle(172).scale(78),
  },
] as const;

const QUIZ_DATA = [
  {
    id: 'crs-buffer',
    prompt: {
      zh: '1. WGS84 经纬度（EPSG:4326）为什么不能直接量米制距离或算面积？',
      en: '1. Why shouldn’t you compute metric distance or area directly in WGS84 (EPSG:4326)?',
    },
    choices: [
      { id: 'ok', label: { zh: '可以直接算，1° 永远等于 111 km', en: 'You can—1° is always 111 km everywhere' } },
      { id: 'deg', label: { zh: '单位是度且 1° 经度越往高纬越窄，需先转投影坐标系', en: 'Units are degrees and 1° longitude shrinks poleward; reproject to meters first' } },
      { id: 'geoid', label: { zh: '地球是扁的，经纬度精度不够', en: 'Earth is oblate so degrees lack precision' } },
    ],
    answer: 'deg',
    explain: {
      zh: '1° 经度在赤道约 111 km，到了 60°N 只剩 56 km，量算前需先换米制投影。',
      en: '1° longitude spans ~111 km at the equator but only ~56 km at 60°N. Reproject to a metric CRS first.',
    },
  },
  {
    id: 'forest-area',
    prompt: {
      zh: '2. 比较俄罗斯和巴西的森林面积，该选哪种投影？',
      en: '2. Which projection should you pick to compare forest area between Russia and Brazil?',
    },
    choices: [
      { id: 'equal-earth', label: { zh: 'Equal Earth 等面积投影', en: 'Equal Earth (equal-area)' } },
      { id: 'mercator', label: { zh: 'Web 墨卡托等角投影', en: 'Web Mercator (conformal)' } },
      { id: 'stereo', label: { zh: '极地立体投影', en: 'Polar Stereographic' } },
    ],
    answer: 'equal-earth',
    explain: {
      zh: '比面积用等面积投影，墨卡托会把高纬度的俄罗斯放大数倍。',
      en: 'Use an equal-area projection for area comparisons; Mercator inflates high-latitude Russia several times over.',
    },
  },
  {
    id: 'city-nav',
    prompt: {
      zh: '3. 城市驾车导航底图要求路口保持 90°、正北朝上，选哪种？',
      en: '3. A city driving basemap needs 90° intersections and north-up orientation. Which fits best?',
    },
    choices: [
      { id: 'equal-earth', label: { zh: 'Equal Earth 等面积投影', en: 'Equal Earth (equal-area)' } },
      { id: 'mercator', label: { zh: 'Web 墨卡托等角投影', en: 'Web Mercator (conformal)' } },
      { id: 'azimuthal', label: { zh: '方位等距投影', en: 'Azimuthal Equidistant' } },
    ],
    answer: 'mercator',
    explain: {
      zh: '导航看重局部角度与方向，墨卡托能保住路口直角。',
      en: 'Navigation prioritizes local angles and cardinal orientation, which conformal Mercator preserves.',
    },
  },
  {
    id: 'great-circle',
    prompt: {
      zh: '4. 北京飞纽约为什么在墨卡托图上向北绕过北极圈，不走直线？',
      en: '4. Why does a Beijing–New York flight curve near the Arctic on a Mercator map?',
    },
    choices: [
      { id: 'wind', label: { zh: '为了避开太平洋气流', en: 'To avoid Pacific jet streams' } },
      { id: 'gc', label: { zh: '球面最短路径是大圆弧，墨卡托直线实际多绕三千多公里', en: 'The shortest path on a sphere is a great circle; a Mercator straight line adds >3,000 km' } },
      { id: 'pole', label: { zh: '北极上空航路更宽', en: 'Airspace is wider over the pole' } },
    ],
    answer: 'gc',
    explain: {
      zh: '球面最短大圆航线约 10,980 km，墨卡托直线（恒向线）实际超过 14,000 km。',
      en: 'The great-circle route is ~10,980 km, whereas the constant-bearing Mercator line exceeds 14,000 km.',
    },
  },
] as const;

const GRATICULE_15 = geoGraticule().step([15, 15])();
const EQUATOR_LINE = {
  type: 'LineString' as const,
  coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, 0]),
};

/**
 * Clockwise spherical cell polygon (d3-geo interior convention):
 * North along lon0 -> East along lat1 -> South along lon1 -> West along lat0.
 */
function buildSphericalCell(lon0: number, lon1: number, lat0: number, lat1: number): Feature<Polygon> {
  const ring: [number, number][] = [];
  const steps = 6;
  for (let i = 0; i <= steps; i++) ring.push([lon0, lat0 + ((lat1 - lat0) * i) / steps]);
  for (let i = 1; i <= steps; i++) ring.push([lon0 + ((lon1 - lon0) * i) / steps, lat1]);
  for (let i = 1; i <= steps; i++) ring.push([lon1, lat1 - ((lat1 - lat0) * i) / steps]);
  for (let i = 1; i <= steps; i++) ring.push([lon1 - ((lon1 - lon0) * i) / steps, lat0]);
  return {
    type: 'Feature',
    properties: {},
    geometry: { type: 'Polygon', coordinates: [ring] },
  };
}

function buildParallelLine(lat: number) {
  return {
    type: 'LineString' as const,
    coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat]),
  };
}

const EQUATOR_REF_CELL = buildSphericalCell(110, 120, -5, 5);

export function EarthWorkbench({
  data,
  practice,
}: {
  data: ReturnType<typeof useWorldMap>;
  practice?: string;
}) {
  const [locale] = useLocale();
  const t = (zh: string, en: string) => pickText(locale, zh, en);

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

  // Global orthographic overview synced to `lat` along the 115°E meridian
  const {
    globeSpherePath,
    globeGraticulePath,
    globeLandPath,
    globeEquatorPath,
    globeParallelPath,
    globeEqCellPath,
    globeActiveCellPath,
    globeAnchor,
  } = useMemo(() => {
    const pitch = -(14 + lat * 0.42);
    const proj = geoOrthographic()
      .rotate([-115, pitch])
      .translate([112, 118])
      .scale(94)
      .clipAngle(90);
    const path = geoPath(proj);
    const activeCell = buildSphericalCell(110, 120, lat - 5, lat + 5);
    const anchor = proj([120, lat]);
    return {
      globeSpherePath: path({ type: 'Sphere' }) ?? '',
      globeGraticulePath: path(GRATICULE_15) ?? '',
      globeLandPath: data.world ? (path(data.world) ?? '') : '',
      globeEquatorPath: path(EQUATOR_LINE) ?? '',
      globeParallelPath: path(buildParallelLine(lat)) ?? '',
      globeEqCellPath: path(EQUATOR_REF_CELL) ?? '',
      globeActiveCellPath: path(activeCell) ?? '',
      globeAnchor: anchor ? { x: anchor[0], y: anchor[1] } : null,
    };
  }, [lat, data.world]);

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
  const quizItems = useMemo(
    () =>
      QUIZ_DATA.map((q) => ({
        id: q.id,
        prompt: bi(locale, q.prompt),
        choices: q.choices.map((c) => ({ id: c.id, label: bi(locale, c.label) })),
        answer: q.answer,
        explain: bi(locale, q.explain),
      })),
    [locale],
  );
  const answeredCount = Object.keys(answers).length;
  const correctCount = quizItems.filter((q) => answers[q.id] === q.answer).length;

  const { world, error } = data;

  const chapters: CourseChapter[] = [
    {
      id: 'layers',
      code: '01',
      title: t('地球分层', 'Interior'),
      render: () => (
        <div className="earth-split">
          <div className="earth-canvas-pane">
            <EarthCutaway3D activeLayer={layer} />
          </div>
          <div className="earth-prose" aria-live="polite">
            <div className="earth-prose-head">
              <h3>{bi(locale, activeLayer.name)}</h3>
              {locale === 'zh' && <span className="earth-prose-tag">{activeLayer.tag}</span>}
            </div>
            <div className="earth-facts-inline">
              <div>
                <span>
                  {activeLayer.kind === 'boundary'
                    ? t('界面深度', 'Boundary depth')
                    : t('深度 / 厚度', 'Depth / Thickness')}
                </span>
                <strong>{bi(locale, activeLayer.depth)}</strong>
              </div>
              <div>
                <span>
                  {activeLayer.kind === 'boundary' ? t('位置', 'Interface') : t('物态', 'State')}
                </span>
                <strong>{bi(locale, activeLayer.state)}</strong>
              </div>
            </div>
            <p>{bi(locale, activeLayer.fact)}</p>
            {activeLayer.gisNote && <p className="earth-callout-line">{bi(locale, activeLayer.gisNote)}</p>}
          </div>
        </div>
      ),
      controls: () => (
        <div className="study-controls earth-layer-controls" role="group" aria-label={t('切换地球分层与分界面', 'Switch Earth layers and discontinuities')}>
          {EARTH_LAYERS.filter((item) => item.kind === 'layer').map((item) => (
            <button
              key={item.id}
              type="button"
              className="button compact"
              aria-pressed={layer === item.id}
              onClick={() => setLayer(item.id)}
            >
              <i className="earth-swatch" style={{ background: item.color }} aria-hidden="true" />
              {bi(locale, item.name)}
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
              {bi(locale, item.name)}
            </button>
          ))}
        </div>
      ),
    },
    {
      id: 'geoid',
      code: '02',
      title: t('重力土豆', 'Geoid'),
      render: () => (
        <div className="earth-split">
          <div className="earth-canvas-pane">
            <GeoidPotato3D exaggeration={exaggeration} showEllipsoid={showEllipsoid} />
          </div>
          <div className="earth-prose">
            <div className="earth-prose-head">
              <h3>{t('大地水准面与参考椭球体', 'Geoid & Reference Ellipsoid')}</h3>
              {locale === 'zh' && <span className="earth-prose-tag">Geoid · Ellipsoid</span>}
            </div>
            <p>
              {t(
                '地球内部质量分布不均，静止海面（大地水准面）有约 ±100 m 的起伏，夸大一万倍即左侧的“重力土豆”。日常海拔从这个面起算。',
                'Uneven internal mass warps the equipotential sea surface (geoid) by about ±100 m—exaggerated 10,000× on the left. Elevation is measured above this surface.',
              )}
            </p>
            <p>
              {t(
                '不规则曲面无法直接建坐标，测绘在其外部拟合一个光滑旋转椭球（绿色线框），即参考椭球体。',
                'Because an irregular surface cannot anchor coordinate math directly, geodesy fits a smooth oblate spheroid (green wireframe) called the reference ellipsoid.',
              )}
            </p>
            <div className="earth-facts-inline">
              <div><span>{t('GPS 全球基准', 'Global GPS datum')}</span><strong>WGS84 (EPSG:4326)</strong></div>
              <div><span>{t('中国国家标准', 'China national datum')}</span><strong>CGCS2000 (EPSG:4490)</strong></div>
            </div>
          </div>
        </div>
      ),
      controls: () => (
        <>
          <label className="stage-slider">
            <span>{t('夸大重力起伏', 'Exaggeration')}</span>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={exaggeration}
              onChange={(e) => setExaggeration(Number(e.target.value))}
            />
            <strong>{exaggeration === 0 ? t('光滑椭球', 'Smooth ellipsoid') : `${Math.round(exaggeration * 100)}×`}</strong>
          </label>
          <label className="earth-inline-check">
            <input type="checkbox" checked={showEllipsoid} onChange={(e) => setShowEllipsoid(e.target.checked)} />
            {t('参考椭球体线框', 'Ellipsoid wireframe')}
          </label>
        </>
      ),
    },
    {
      id: 'grid',
      code: '03',
      title: t('1° 经纬网', '1° Graticule'),
      render: () => {
        const cellX = 360 - cellWidthPx / 2;
        const cellTop = 64;
        const cellH = 108;
        return (
          <div className="earth-split earth-split--grid">
            <div className="earth-canvas-pane">
              <svg
                className="earth-grid-svg"
                viewBox="0 0 490 248"
                role="img"
                aria-label={t(
                  `全球经纬网总览与北纬 ${lat} 度 1 度经纬网格对比`,
                  `Global graticule overview and 1-degree cell width comparison at ${lat} degrees north`,
                )}
              >
                {/* Left: Global Orthographic Overview */}
                <g className="earth-mini-globe">
                  <path d={globeSpherePath} className="earth-mini-ocean" />
                  {globeLandPath && <path d={globeLandPath} className="earth-mini-land" />}
                  <path d={globeGraticulePath} className="earth-mini-graticule" />
                  <path d={globeEquatorPath} className="earth-mini-equator" />
                  {lat > 0 && <path d={globeEqCellPath} className="earth-mini-eq-cell" />}
                  <path d={globeParallelPath} className="earth-mini-parallel" />
                  <path d={globeActiveCellPath} className="earth-mini-active-cell" />
                  <path d={globeSpherePath} className="earth-mini-rim" />
                </g>

                <text x="112" y="232" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                  {t('全球总览 · 115°E 经带（10° 示意格）', 'Global overview · 115°E (10° sample)')}
                </text>

                {/* Magnifier callout rays connecting globe cell to 1°×1° enlargement */}
                {globeAnchor && (
                  <g className="earth-grid-rays" aria-hidden="true">
                    <line x1={globeAnchor.x} y1={globeAnchor.y} x2={cellX} y2={cellTop} />
                    <line x1={globeAnchor.x} y1={globeAnchor.y} x2={cellX} y2={cellTop + cellH} />
                    <circle cx={globeAnchor.x} cy={globeAnchor.y} r="3" />
                  </g>
                )}

                {/* Right: Enlarged 1° × 1° Metric Comparison */}
                <text x="360" y="34" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                  {t('局部 1°×1°（虚线为赤道基准）', '1°×1° cell (dashed: equator)')}
                </text>
                <rect
                  x="306"
                  y={cellTop}
                  width="108"
                  height={cellH}
                  fill="none"
                  stroke="var(--line-strong)"
                  strokeWidth="1.3"
                  strokeDasharray="4 4"
                />
                <rect
                  x={cellX}
                  y={cellTop}
                  width={cellWidthPx}
                  height={cellH}
                  fill="rgba(15, 118, 110, 0.22)"
                  stroke="var(--accent)"
                  strokeWidth="2.2"
                />
                <text
                  x="360"
                  y={cellWidthPx >= 56 ? cellTop + cellH / 2 + 5 : cellTop - 8}
                  textAnchor="middle"
                  fontSize="13.5"
                  fontWeight="700"
                  fill="var(--ink)"
                >
                  {lonKm.toFixed(1)} km
                </text>
                <text x="422" y={cellTop + cellH / 2 + 4} textAnchor="start" fontSize="12" fill="var(--muted)">
                  ↕ 111.1 km
                </text>
                <text x="360" y="198" textAnchor="middle" fontSize="12.5" fontWeight="600" fill="var(--ink)">
                  {t(
                    `北纬 ${lat}°：东西宽为赤道 ${Math.round(widthRatio * 100)}%`,
                    `${lat}°N: ${Math.round(widthRatio * 100)}% of equatorial width`,
                  )}
                </text>
                <text x="360" y="232" textAnchor="middle" fontSize="11.5" fill="var(--muted)">
                  {t('真实 1° 单元尺度对比', 'Metric scale of a 1° cell')}
                </text>
              </svg>
            </div>
            <div className="earth-prose">
              <div className="earth-prose-head">
                <h3>{t('同样是 1°，南北等长、东西变窄', 'Same 1°, constant height, shrinking width')}</h3>
                <span className="earth-prose-tag">111.32 × cos(φ)</span>
              </div>
              <div className="earth-facts-inline">
                <div><span>{t('纬度 1°（南北）', '1° latitude (N–S)')}</span><strong>{t('恒约 111.1 km', '~111.1 km')}</strong></div>
                <div><span>{t(`经度 1°（${lat}°N）`, `1° longitude (${lat}°N)`)}</span><strong>{lonKm.toFixed(1)} km</strong></div>
              </div>
              <p>
                {t(
                  '经线向两极汇聚，纬度越高，1° 经度对应的东西距离越短（赤道 111 km，北京 85 km，北纬 60° 仅 56 km）。',
                  'Meridians converge toward the poles, so 1° of longitude shrinks with latitude (111 km at the equator, 85 km in Beijing, 56 km at 60°N).',
                )}
              </p>
              <p className="earth-callout-line">
                {t(
                  '经纬度（°）用于定位，不能直接量算米制距离或面积；量算前需先投影到平面坐标系（m）。',
                  'Geographic degrees (°) locate points but cannot measure metric distance or area directly—reproject to a planar CRS (m) first.',
                )}
              </p>
            </div>
          </div>
        );
      },
      controls: () => (
        <label className="stage-slider">
          <span>{t('拖动所在纬度', 'Latitude')}</span>
          <input
            type="range"
            min="0"
            max="80"
            step="1"
            value={lat}
            onChange={(e) => setLat(Number(e.target.value))}
          />
          <strong>{t(`${lat}°N · 东西宽 ${lonKm.toFixed(1)} km`, `${lat}°N · E–W ${lonKm.toFixed(1)} km`)}</strong>
        </label>
      ),
    },
    {
      id: 'morph',
      code: '04',
      title: t('投影变形', 'Distortion'),
      render: () => (
        <div className="earth-map-chapter">
          <div className="earth-map-bar">
            <strong>
              {t(
                `格陵兰 vs 非洲：${morph >= 0.99 ? '真实面积比 14 : 1' : `图上视觉比 ≈ ${visualRatio} : 1`}`,
                `Greenland vs. Africa: ${morph >= 0.99 ? 'True area ratio 14 : 1' : `Visual ratio ≈ ${visualRatio} : 1`}`,
              )}
            </strong>
            <span className="earth-map-sub">
              {t('非洲 3,037 万 km² · 格陵兰 216 万 km²', 'Africa 30.37M km² · Greenland 2.16M km²')}
            </span>
          </div>
          <div className="earth-map-stage">
            {error ? (
              <p role="alert">{t('世界边界加载失败，请刷新重试。', 'Failed to load world boundaries. Please refresh.')}</p>
            ) : !world ? (
              <p role="status">{t('正在加载世界边界…', 'Loading world boundaries…')}</p>
            ) : (
              <WorldMap
                world={world}
                projection={morphProj}
                centerY={morphCenterY}
                highlight
                overlayGreenland={overlay && morph > 0.75}
                label={t('墨卡托与 Equal Earth 等面积投影对比', 'Mercator vs. Equal Earth projection comparison')}
              />
            )}
          </div>
          <p className="earth-map-caption" aria-live="polite">
            {morph < 0.5
              ? t(
                  '墨卡托保住了局部角度，但越往两极拉得越胖，格陵兰在图上几乎和非洲一样大。',
                  'Mercator preserves local angles, but inflates high latitudes until Greenland rivals Africa in apparent size.',
                )
              : t(
                  '切到 Equal Earth 等面积投影后比例回归真实，把格陵兰叠到非洲上只有约 1/14。',
                  'Equal Earth restores true area proportions—overlaying Greenland onto Africa shows it is roughly 1/14 the size.',
                )}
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
              {t('墨卡托', 'Mercator')}
            </button>
            <button
              type="button"
              className="button compact"
              aria-pressed={morph >= 0.5 && !overlay}
              onClick={() => { setMorph(1); setOverlay(false); }}
            >
              {t('Equal Earth 等面积', 'Equal Earth')}
            </button>
            <button
              type="button"
              className="button compact"
              aria-pressed={overlay && morph > 0.75}
              onClick={() => { setMorph(1); setOverlay((v) => !v); }}
            >
              {t('格陵兰叠放到非洲', 'Overlay Greenland')}
            </button>
          </div>
          <label className="stage-slider">
            <span>{t('形变', 'Morph')}</span>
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
      title: t('投影对比', 'Gallery'),
      render: () => (
        <div className="earth-map-chapter">
          <div className="earth-map-bar">
            <strong>{bi(locale, selectedProj.name)}</strong>
            <span className="earth-map-sub">
              {t(
                `保：${selectedProj.keep.zh} · 失：${selectedProj.trade.zh}`,
                `Preserves: ${selectedProj.keep.en} · Trade-off: ${selectedProj.trade.en}`,
              )}
            </span>
          </div>
          {showFlightRoute && (
            <div className="earth-route-inline">
              <span><i className="earth-route-line gc" />{t('大圆航线（最短 ≈ 10,980 km）', 'Great circle (shortest ≈ 10,980 km)')}</span>
              <span><i className="earth-route-line rhumb" />{t('墨卡托直线（≈ 14,400 km）', 'Mercator line (≈ 14,400 km)')}</span>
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
                label={t(`${selectedProj.name.zh}示意地图`, `${selectedProj.name.en} projection map`)}
              />
            )}
          </div>
        </div>
      ),
      controls: () => (
        <>
          <select
            className="earth-select"
            aria-label={t('选择地图投影', 'Select map projection')}
            value={chosenProjId}
            onChange={(e) => setChosenProjId(e.target.value)}
          >
            {PROJECTION_GROUPS.map((group) => (
              <optgroup key={group.id} label={bi(locale, group.label)}>
                {PROJECTIONS.filter((p) => p.groupId === group.id).map((p) => (
                  <option key={p.id} value={p.id}>{bi(locale, p.name)}</option>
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
            {showTissot ? t('✓ Tissot 变形圆', '✓ Tissot indicatrix') : t('叠加 Tissot 圆', 'Tissot circles')}
          </button>
          <button
            type="button"
            className="button compact"
            aria-pressed={showFlightRoute}
            onClick={() => setShowFlightRoute((v) => !v)}
          >
            {showFlightRoute ? t('✓ 北京↔纽约航线', '✓ Beijing–NYC route') : t('叠加北京↔纽约航线', 'Beijing–NYC route')}
          </button>
        </>
      ),
    },
    {
      id: 'quiz',
      code: '06',
      title: t('选型自测', 'Quiz'),
      render: () => (
        <ExercismQuiz
          items={quizItems}
          answers={answers}
          onAnswer={(qId, choiceId) => setAnswers((prev) => ({ ...prev, [qId]: choiceId }))}
          onReset={() => setAnswers({})}
          practiceHref={practice}
          practiceLabel={t('进入 RustGIS 投影实操 →', 'Open RustGIS Projection Lab →')}
        />
      ),
      controls: () => (
        <span className="stage-hint" aria-live="polite">
          {answeredCount === quizItems.length
            ? t(`已完成全部 ${quizItems.length} 题，答对 ${correctCount} 题`, `Completed ${quizItems.length} questions · ${correctCount} correct`)
            : t(`已作答 ${answeredCount} / ${quizItems.length} 题`, `Answered ${answeredCount} / ${quizItems.length}`)}
        </span>
      ),
    },
  ];

  return (
    <CourseChapterDeck
      courseId="earth"
      chapters={chapters}
      practiceHref={practice}
      practiceLabel={t('进入 RustGIS 投影实操 →', 'Open RustGIS Projection Lab →')}
    />
  );
}
