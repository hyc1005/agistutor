import { lazy, Suspense, useState, type ReactNode } from 'react';
import { ConceptGuide, useObservationChoice } from './concept-guide';
import { conceptLessons } from './concept-lessons';
import { getConceptLesson } from './concept-lessons-en';
import { ClipReview, CourseTask } from './course-task';
import { courseAction, courseById, practiceRoutes } from './curriculum';
import { pickText, useLocale, type Locale } from './i18n';
import { localizedCourse, localizedCourseStatus } from './i18n-curriculum';
import { useWorldMap } from './projection-map';
import { assetUrl } from './base-url';
import { StageShell } from './ui/StageShell';
import { TactileTabs } from './ui/TactileTabs';
import { UiDisclosure } from './ui/Disclosure';

const VisualCards = lazy(() => import('./visual-cards').then(m => ({ default: m.VisualCards })));
const EarthWorkbench = lazy(() => import('./earth-workbench').then(m => ({ default: m.EarthWorkbench })));
const SurveyWorkbench = lazy(() => import('./survey-workbench').then(m => ({ default: m.SurveyWorkbench })));
const GnssLabPanel = lazy(() => import('./gnss-modules').then(m => ({ default: m.GnssLabPanel })));
const GnssErrorQuiz = lazy(() => import('./gnss-modules').then(m => ({ default: m.GnssErrorQuiz })));
const ProgrammingWorkbench = lazy(() => import('./programming-modules').then(m => ({ default: m.ProgrammingWorkbench })));
const ProgrammingQuiz = lazy(() => import('./programming-modules').then(m => ({ default: m.ProgrammingQuiz })));
const StructuresWorkbench = lazy(() => import('./structures-modules').then(m => ({ default: m.StructuresWorkbench })));
const GeostatStage = lazy(() => import('./stage-geostat').then(m => ({ default: m.GeostatStage })));
const PostgisStage = lazy(() => import('./stage-postgis').then(m => ({ default: m.PostgisStage })));
const CartographyClassificationLab = lazy(() => import('./cartography-modules').then(m => ({ default: m.CartographyClassificationLab })));
const Integrated3SStage = lazy(() => import('./stage-3s').then(m => ({ default: m.Integrated3SStage })));

type ExplanationItem = {
  title: string;
  enTitle?: string;
  body: string;
  enBody?: string;
  points?: string[];
  enPoints?: string[];
  diagram?: (locale: Locale) => ReactNode;
  more?: {
    summary: string;
    paragraphs: string[];
    table?: { headers: string[]; rows: string[][] };
    enTable?: { headers: string[]; rows: string[][] };
  };
};

const explanations: Record<string, ExplanationItem[]> = {
  earth: [
    {
      title: '地震波（P 波与 S 波）如何探测地球内部',
      enTitle: 'How Seismic P- and S-Waves Probe Earth’s Interior',
      body: '纵波（P 波）与横波（S 波）从地表同步向下传播，波速随深度突变的位置即为圈层分界面：',
      enBody: 'Longitudinal P-waves and transverse S-waves travel downward from the surface; abrupt velocity jumps mark internal boundaries:',
      diagram: (locale) => (
        <svg
          className="concept-glossary-diagram concept-glossary-diagram--wide"
          viewBox="0 0 490 274"
          role="img"
          aria-label={pickText(locale, 'PREM 地震纵波与横波随深度变化的线性波速剖面图（0 至 6371 千米）', 'Linear-depth PREM seismic P- and S-wave velocity profile from 0 to 6,371 km')}
        >
          {/* Strictly linear depth plot: x = 72..327 (0..15 km/s, 17px/km/s), y = 44..248 (0..6371 km) */}
          <rect x="72" y="44" width="255" height="3" fill="var(--earth-prem-crust-bg)" />
          <rect x="72" y="47" width="255" height="89.6" fill="var(--earth-prem-mantle-bg)" />
          <rect x="72" y="136.6" width="255" height="72.3" fill="var(--earth-prem-outer-bg)" />
          <rect x="72" y="208.9" width="255" height="39.1" fill="var(--earth-prem-inner-bg)" />

          {[0, 3, 6, 9, 12, 15].map((v) => {
            const x = 72 + v * 17;
            return (
              <g key={v}>
                <line x1={x} y1="44" x2={x} y2="248" stroke="var(--line)" strokeWidth="1" />
                <text x={x} y="36" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">{v}</text>
              </g>
            );
          })}
          <text x="200" y="17" textAnchor="middle" fontSize="13.5" fontWeight="600" fill="var(--ink)">
            {pickText(locale, '波速 (km/s)', 'Velocity (km/s)')}
          </text>
          <line x1="72" y1="44" x2="327" y2="44" stroke="var(--line-strong)" strokeWidth="1.4" />
          <line x1="72" y1="44" x2="72" y2="248" stroke="var(--line-strong)" strokeWidth="1.4" />

          {/* Discontinuity reference lines (strictly linear depth) */}
          <line x1="72" y1="45.2" x2="327" y2="45.2" stroke="var(--earth-moho)" strokeWidth="1.2" strokeDasharray="4 3" />
          <line x1="72" y1="136.6" x2="327" y2="136.6" stroke="var(--earth-gutenberg)" strokeWidth="1.4" strokeDasharray="4 3" />
          <line x1="72" y1="208.9" x2="327" y2="208.9" stroke="var(--line-strong)" strokeWidth="1.1" strokeDasharray="3 3" />

          {/* Left linear depth ticks (>=13px) */}
          <text x="64" y="48" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">0</text>
          <text x="64" y="141" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--earth-gutenberg)">2900</text>
          <text x="64" y="213" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">5150</text>
          <text x="64" y="252" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">6371</text>
          <text x="16" y="146" textAnchor="middle" fontSize="13" fill="var(--muted)" transform="rotate(-90 16 146)">
            {pickText(locale, '深度 (km)', 'Depth (km)')}
          </text>

          {/* Right stratum & discontinuity labels (>=13px) */}
          <text x="336" y="50" fontSize="13" fill="var(--earth-moho)" fontWeight="600">
            {pickText(locale, '地壳 / 莫霍面 33', 'Crust / Moho 33')}
          </text>
          <text x="336" y="96" fontSize="13.5" fill="var(--ink)" fontWeight="600">
            {pickText(locale, '地幔', 'Mantle')}
          </text>
          <text x="336" y="141" fontSize="13" fill="var(--earth-gutenberg)" fontWeight="600">
            {pickText(locale, '古登堡面', 'Gutenberg')}
          </text>
          <text x="336" y="177" fontSize="13.5" fill="var(--ink)" fontWeight="600">
            {pickText(locale, '外核（液态）', 'Outer Core')}
          </text>
          <text x="336" y="233" fontSize="13.5" fill="var(--ink)" fontWeight="600">
            {pickText(locale, '内核（固态）', 'Inner Core')}
          </text>

          {/* PREM S-wave (0 -> 2891 km, terminates at liquid outer core) */}
          <path
            d="M 126.4,44 L 138.3,45.1 L 148.2,45.2 L 150.9,51 L 155.8,56.8 L 173.2,65.5 L 185.6,92 L 193.9,124.1 L 195.4,136.6"
            fill="none"
            stroke="var(--earth-amber)"
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <circle cx="195.4" cy="136.6" r="4" fill="var(--earth-danger)" />
          <text x="148" y="102" fontSize="13.5" fontWeight="700" fill="var(--earth-amber)">
            {pickText(locale, 'S 波', 'S-wave')}
          </text>
          <text x="112" y="158" fontSize="13" fontWeight="600" fill="var(--earth-danger)">
            {pickText(locale, 'S 波消失', 'S-wave stops')}
          </text>

          {/* PREM P-wave: 3 separate segments with dashed discontinuity jumps (no backtrack) */}
          <path
            d="M 170.6,44 L 187.6,45.1 L 208,45.2 L 217.5,51 L 227.2,56.8 L 254.8,65.5 L 278.9,92 L 299.6,124.1 L 305.2,136.6"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <line x1="305.2" y1="136.6" x2="209" y2="136.6" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
          <path
            d="M 209,136.6 L 224.2,156.1 L 241.3,188.1 L 248.1,208.9"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.6"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <line x1="248.1" y1="208.9" x2="259.5" y2="208.9" stroke="var(--accent)" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.7" />
          <path
            d="M 259.5,208.9 L 263.4,248"
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <text x="276" y="76" fontSize="13.5" fontWeight="700" fill="var(--accent)">
            {pickText(locale, 'P 波', 'P-wave')}
          </text>
        </svg>
      ),
      points: [
        '莫霍面（33 km）：P 波与 S 波波速同时突增，进入高密度地幔。',
        '古登堡面（2,900 km）：S 波完全消失、P 波骤降，直接证明外核为液态。',
      ],
      enPoints: [
        'Moho (33 km): both P- and S-wave speeds jump into the denser mantle.',
        'Gutenberg (2,900 km): S-waves vanish and P-waves drop sharply, proving a liquid outer core.',
      ],
    },
    {
      title: '大地水准面 vs 参考椭球体',
      enTitle: 'Geoid vs. Reference Ellipsoid',
      body: '两者在各地相差几米到近百米，决定海拔与 GPS 高度口径：',
      enBody: 'They differ by meters up to ~100 m globally, separating sea-level elevation from GPS ellipsoidal height:',
      diagram: (locale) => (
        <>
          <svg
            className="concept-glossary-diagram"
            viewBox="0 0 420 76"
            role="img"
            aria-label={pickText(locale, '大地水准面起伏与光滑参考椭球体对照示意', 'Wavy geoid surface compared with smooth reference ellipsoid')}
          >
            <path d="M 16 54 Q 210 18 404 54" fill="none" stroke="var(--accent)" strokeWidth="2.2" strokeDasharray="6 4" />
            <path d="M 16 50 C 86 24, 146 66, 210 38 C 274 10, 332 62, 404 42" fill="none" stroke="var(--earth-geoid-line)" strokeWidth="2.5" />
            <line x1="266" y1="24" x2="266" y2="38" stroke="var(--earth-amber)" strokeWidth="2.2" />
            <text x="274" y="34" fontSize="13.5" fontFamily="var(--mono)" fontWeight="700" fill="var(--earth-amber)">±100 m</text>
          </svg>
          <div className="concept-glossary-legend">
            <span><i className="concept-legend-swatch is-geoid" aria-hidden="true" />{pickText(locale, '大地水准面（海拔 0 m）', 'Geoid (0 m elevation)')}</span>
            <span><i className="concept-legend-swatch is-ellipsoid" aria-hidden="true" />{pickText(locale, '参考椭球体（WGS84 / CGCS2000）', 'Reference ellipsoid (WGS84 / CGCS2000)')}</span>
          </div>
        </>
      ),
      points: [
        '海拔从重力等位面（大地水准面）起算。',
        'GPS 原始椭球高从光滑旋转椭球起算。',
      ],
      enPoints: [
        'Orthometric elevation is measured from the gravity equipotential surface (geoid).',
        'Raw GPS height is measured from the smooth reference ellipsoid.',
      ],
    },
    {
      title: '地理坐标系（°）vs 投影坐标系（m）',
      enTitle: 'Geographic CRS (°) vs. Projected CRS (m)',
      body: '量算距离与面积前，必须先从角度单位转到米制平面：',
      enBody: 'Always reproject from angular degrees to a metric planar CRS before computing distance or area:',
      diagram: (locale) => (
        <svg
          className="concept-glossary-diagram"
          viewBox="0 0 430 112"
          role="img"
          aria-label={pickText(locale, '经纬网随纬度收窄与平面米制格网对照', 'Converging geographic meridians projected to a uniform metric grid')}
        >
          <path d="M 48 82 Q 62 46 78 16 M 92 82 Q 92 46 92 16 M 136 82 Q 122 46 106 16" fill="none" stroke="var(--line-strong)" strokeWidth="1.5" />
          <path d="M 54 70 L 130 70 M 66 44 L 118 44 M 75 22 L 109 22" fill="none" stroke="var(--line-strong)" strokeWidth="1.5" />
          <text x="92" y="104" textAnchor="middle" fontSize="13.5" fill="var(--muted)">
            {pickText(locale, '地理坐标（°）越北越窄', 'Geographic (°) narrows')}
          </text>
          <path d="M 164 50 L 222 50" stroke="var(--accent)" strokeWidth="2.2" />
          <polygon points="226,50 216,45 216,55" fill="var(--accent)" />
          <text x="194" y="40" textAnchor="middle" fontSize="13.5" fontWeight="600" fill="var(--accent)">
            {pickText(locale, '投影', 'Project')}
          </text>
          <rect x="252" y="16" width="120" height="66" fill="none" stroke="var(--accent)" strokeWidth="1.6" />
          <path d="M 292 16 L 292 82 M 332 16 L 332 82 M 252 38 L 372 38 M 252 60 L 372 60" stroke="var(--accent)" strokeWidth="1.1" opacity="0.65" />
          <text x="312" y="104" textAnchor="middle" fontSize="13.5" fill="var(--ink)">
            {pickText(locale, '投影坐标（m）等距量算', 'Projected (m) metric')}
          </text>
        </svg>
      ),
      points: [
        '1° 经度随纬度按 cos(φ) 缩短，不能直接拿度算米制缓冲或面积。',
      ],
      enPoints: [
        '1° of longitude shrinks by cos(φ) toward the poles—never run metric buffers or area stats in degrees.',
      ],
    },
    {
      title: '面积、角度、距离无法同时保真',
      enTitle: 'Area, Angles & Distance Trade-offs',
      body: '按任务核心需求做取舍：',
      enBody: 'Choose a projection based on the property your task must preserve:',
      more: {
        summary: '常见投影选型对照表',
        paragraphs: [],
        table: {
          headers: ['投影类型', '保真特征', '典型代价', '适用场景'],
          rows: [
            ['Equal Earth 等面积', '全球面积比例一致', '高纬边缘轻微斜拉', '全球专题统计、面积对比'],
            ['Albers 等面积圆锥', '中纬度面积保真', '远离标准纬线变形增大', '中国/美国等中纬东西向区域'],
            ['Web 墨卡托（等角）', '90° 路口与正北方向', '高纬度面积急剧膨胀', '在线瓦片地图、城市导航'],
            ['极地立体（等角）', '极点周边形状与局部圆', '远离极区尺度放大', '南北极科考与极地航线'],
            ['方位等距', '中心出发的距离与方位', '外圈大陆拉宽变形', '航程圈、信号与地震波距离'],
          ],
        },
        enTable: {
          headers: ['Projection', 'Preserves', 'Trade-off', 'Best For'],
          rows: [
            ['Equal Earth', 'Global area proportions', 'Mild oblique shear near poles', 'Global thematic & area comparisons'],
            ['Albers Equal-Area', 'Mid-latitude area', 'Shape flattens off standard parallels', 'East–west countries (China, US)'],
            ['Web Mercator', '90° corners & true north', 'Extreme high-latitude inflation', 'Web map tiles & city navigation'],
            ['Polar Stereographic', 'Local polar shapes', 'Scale grows away from the pole', 'Arctic/Antarctic mapping'],
            ['Azimuthal Equidistant', 'Distance & bearing from center', 'Outer rim stretches tangentially', 'Flight range & seismic rings'],
          ],
        },
      },
    },
  ],
  programming: [
    { title: '变量与 GIS 字段类型', body: '属性表里每一列都有类型：建筑名是文本（str），FID 或 EPSG 是整数（int），面积和高程是小数（float）。变量就是给这些值贴上名字。' },
    { title: 'if 条件与属性筛选', body: '在 GIS 里写属性查询（如 AREA_M2 > 2000）和 Python 的 if 判断是一回事：满足条件的要素保留，不满足的跳过。' },
    { title: 'for 循环与批量处理', body: '图层里动辄几千条要素，手工改不完。for 循环会把同一套换算或筛选规则自动套到每一条要素上。' },
  ],
  survey: [
    { title: '坐标不是孤立的数字', body: '同一栋楼换套坐标系，经纬度或平面坐标就会变样。拿到一组数，先问清楚坐标系和单位。' },
    { title: '高程、高差和楼高', body: '高程是相对海平面（高程基准）有多高，高差是两点谁比谁高，楼高只是建筑自己从地基到屋顶的高度。' },
    {
      title: '水准测量怎么接力',
      body: '已知点加后视算出仪器视线有多高，再减前视就得到下一点的高程。搬站时靠中间同一个转点接上。',
      more: {
        summary: '展开水准测量核心公式与检核速查表',
        paragraphs: [
          '水准测量中“后视”指已知点（或转点起点）上的读数 a，“前视”指待测点上的读数 b。两站接力时，转点 TP 先作为第一站前视点算出高程，搬站后不动位置，作为第二站后视点继续往下传。',
        ],
        table: {
          headers: ['计算项', '核心公式', '说明'],
          rows: [
            ['视线高（仪高法）', 'H_i = H_A + a', '已知点高程加后视读数，得到水平视线海拔'],
            ['待测点高程', 'H_B = H_i − b', '水平视线高减去前视读数，推出前视点高程'],
            ['单站高差', 'Δh = a − b', '后视减前视；正值表示上坡，负值表示下坡'],
            ['计算校核', 'Σa − Σb = H_终 − H_起', '所有后视之和减前视之和，必须等于终起高程差'],
          ],
        },
      },
    },
    { title: '测回来对不对得上', body: '绕一圈测回已知点，算出的高程和原值差了多少就是闭合差。差太多就得查读数和记录，别硬着头皮用。' },
  ],
  gnss: [
    { title: '距离交会（伪距）', body: '卫星广播发信时间，手机按「光速 × 传播时间」算出到每颗星的距离，多颗星的球面交会出一个位置。' },
    { title: '为什么必须至少 4 颗星', body: '三维坐标有 (X, Y, Z) 三个未知数，再加上手机自身的时钟偏差 Δt，一共 4 个未知数，所以至少要 4 颗星联立求解。' },
    {
      title: '星多不一定准：几何与环境误差',
      body: '卫星挤在天空同一块时交角太尖（DOP 大），误差会被放大；高楼反射和遮挡也会把定位拉偏。',
      more: {
        summary: '展开常见定位误差对照表',
        paragraphs: [
          '实际外业定位精度同时受时钟、卫星几何分布和周围环境影响。遇到定位漂移时，可以按下面四类快速排查：',
        ],
        table: {
          headers: ['误差来源', '典型现象', '应对方式'],
          rows: [
            ['接收机钟差 Δt', '所有星距离同步偏大或偏小（1 μs ≈ 300 m）', '用第 4 颗及以上卫星联立解算消去'],
            ['观测几何差（DOP 大）', '窄巷/高架下定位点明显晃动', '移到开阔处，接收天空四面分散的卫星'],
            ['多路径效应', '玻璃幕墙/水面旁定位跳到马路对面', '远离大面积光滑反射面，改用抗多路径天线'],
            ['信号遮挡', '隧道、地库、密林内收不到星或中断', '依赖惯导/路网推算，出遮挡区后重新锁定'],
          ],
        },
      },
    },
  ],
  remote: [
    { title: '栅格就是像素拼成的地图', body: '遥感影像由一个个像元组成，30 米分辨率意味着每个格子覆盖地面 30×30 米，里面往往混着多种地物。' },
    {
      title: 'Landsat 7（ETM+）卫星与波段',
      body: 'Landsat 7 是 NASA 与 USGS 联合运行的经典陆地观测卫星，本课使用其 30 米分辨率的蓝、绿、红与近红外 4 个核心波段。',
      more: {
        summary: '展开 Landsat 7 详细介绍与 4 个波段对照',
        paragraphs: [
          'Landsat 7 于 1999 年发射，搭载增强型专题制图仪（ETM+），在约 705 km 高的太阳同步轨道运行，每 16 天对全球同一地点重访一次。其免费开放的长期存档，是农业、生态与城市变化监测最常用的中等分辨率数据源之一。',
          '为什么本课影像边缘会出现规则黑条？2003 年 5 月起，Landsat 7 的扫描行校正器（SLC）发生硬件故障（称为 SLC-off），导致影像两侧约 22% 区域缺少扫描数据。我们在判读地物时，需要把这类传感器缺失条带和真实地表区分开。',
        ],
        table: {
          headers: ['波段', '光谱范围', '分辨率', '核心作用'],
          rows: [
            ['B1 蓝光', '0.45–0.52 μm', '30 m', '穿透浅水，辅助区分土壤与植被、针叶与阔叶'],
            ['B2 绿光', '0.52–0.60 μm', '30 m', '对应健康叶片的绿光反射小峰，观察植被活力'],
            ['B3 红光', '0.63–0.69 μm', '30 m', '叶绿素强吸收区，用来区分植被与裸土、道路'],
            ['B4 近红外 (NIR)', '0.77–0.90 μm', '30 m', '健康植物强烈反射、水体强烈吸收，最适合识别植被与水岸边界'],
          ],
        },
      },
    },
    {
      title: '真彩色（3-2-1）vs 标准假彩色（4-3-2）',
      body: '屏幕只有红、绿、蓝三个显示通道。把不同波段填进这三个通道，就能得到贴近人眼的真彩色，或突出植被的假彩色。',
      more: {
        summary: '展开波段组合与地物显色对照',
        paragraphs: [
          '真彩色（R=B3 红、G=B2 绿、B=B1 蓝）与人眼在飞机上看到的自然颜色一致，适合直观辨认道路、建筑与农田轮廓；但森林、农田与阴影在暗绿色区有时不易拉开差距。',
          '标准假彩色（R=B4 近红外、G=B3 红、B=B2 绿）把人眼看不见的近红外放进红色通道：健康植被因为近红外反射极强而呈现鲜明红色，水体吸收近红外而呈深蓝或黑色，裸土与城镇建筑呈灰白或浅青色。',
        ],
      },
    },
    { title: '看颜色，更要挑毛病', body: '云、阴影、季节和传感器故障都会改变画面。看到奇怪的黑条或异色块，先查数据有没有缺失。' },
  ],
  database: [
    { title: '空间对象 = 形状 + 属性', body: '设施表里一行就是一个对象：除了编号、名称和类别，还多了一列几何字段记它长在哪儿。' },
    { title: '先想问题再建字段', body: '巡检要按类别和优先级排班，表里就得有唯一编号、类别和优先级；定好字段类型能少踩很多脏数据坑。' },
    { title: 'AND 严，OR 宽', body: 'AND 要求所有条件同时成立，结果越筛越少；OR 只要满足一条就放行，结果会变多。' },
    { title: '查完一定要回地图看一眼', body: '数量对、名字对，还要看点是不是落在对的地方。坐标错位或空值常常让结果表面正常、实际跑偏。' },
  ],
  software: [
    { title: '工程文件不等于原始数据', body: '工程记录的是图层顺序、配色和分析步骤，数据本身还在图层文件里。交付前记得重新打开验一遍。' },
    { title: '图层顺序决定谁盖住谁', body: '面放下面、线放中间、点放最上，小地物才不会被大块底图糊住。' },
    { title: '留好参数，别人才复现得了', body: '输入图层是谁、缓冲半径多少米、单位是什么、输出叫什么——把这几件事写清楚，同学就能原样跑出你的结果。' },
  ],
  web3d: [
    { title: '加上高程，平面就立起来了', body: '三维场景让起伏一眼可见，但透视和遮挡也会骗人，拿不准方向时切回俯视核对一下。' },
    { title: 'DEM 就是装满高程的网格', body: '数字高程模型把地形切成小格子，每个格子填一个海拔数。格子越细，山沟和坡坎越清楚。' },
    { title: '坡度看陡不陡，坡向看水往哪流', body: '坡度是高差比水平距离；坡向指向最陡的下降方向。平地到处一样高，也就谈不上朝哪边斜。' },
    { title: '山脊和山谷别只盯一个点', body: '把等高线、剖面和三维坡面合在一起看，山谷往低处收、山脊往高处凸，比单看一个数字靠谱得多。' },
  ],
  cartography: [
    { title: '先问这张图给谁看', body: '给新生找急救点的图，主角是 AED 和路；给物业修路灯的图，主角是灯杆。别想在一张图里塞进所有东西。' },
    { title: '用颜色和粗细拉开主次', body: '重要的地物跳出来，背景底图往后退。图例里写什么，图上就得长什么样。' },
    { title: '分级配色决定第一眼印象', body: '同一组数据换种分段方法，地图冷暖就会大变样——给数值分档时，记得把边界标清楚。' },
    { title: '完整成图的四件套', body: '标题说明看什么，图例解释符号，比例尺给距离感，来源和日期交代可信度。' },
  ],
  gis: [
    { title: 'GIS 专门回答“在哪”和“有什么关系”', body: '把位置和表格绑到一起，地图就不再只是挂在墙上的画，而成了能查、能算的空间数据库。' },
    { title: '点、线、面各司其职', body: '急救点用点，步道用线，教学楼轮廓用面；同类地物放进同一图层，方便一起上色和计算。' },
    { title: '图动表动，表动图动', body: '地图上的多边形和属性表里的一行是同一个对象的两面，点哪边都能立刻定位另一边。' },
    { title: '算面积别忘看单位和口径', body: '轮廓占地面积只是建筑底面的投影大小，不等于所有楼层加起来的建筑面积；平方千米和平方米相差一百万倍。' },
  ],
  analysis: [
    { title: '先有具体问题，再挑工具', body: '别为了点工具而点工具——先问清楚“离 AED 300 米内有哪些路”，再去选缓冲和裁剪。' },
    { title: '缓冲区画的是直线距离圈', body: '点的 300 米缓冲区就是一个半径 300 米的圆。算之前一定看一眼坐标系单位是不是米。' },
    { title: '裁剪像拿饼干模具压一下', body: '用缓冲圈把步道压出圈内那一段，生成新图层，原来的完整步道图层不会被改坏。' },
    { title: '圈内不等于走得到', body: '直线 300 米里可能隔着围墙或河沟；真要算步行几分钟能到，还得上路网分析。' },
  ],
};

const relatedPractice: Record<string, [string, string]> = {
  programming: ['development', '到 WebGIS 设计与开发体验查询流程'],
  structures: ['web3d', '到三维／网络 GIS 比较路线'],
  '3s': ['remote', '到遥感原理与图像处理体验影像判读'],
};

function BuildingComparison({ step }: { step: number }) {
  const [locale] = useLocale();
  const [active, setActive] = useObservationChoice(step, step === 2 ? 1 : 0);
  const [unit, setUnit] = useObservationChoice<'m2' | 'km2'>(step, step === 3 ? 'km2' : 'm2');
  const buildings = [
    { id: 'BLD-01', name: 'Walker Hall', geom: pickText(locale, '面 (Polygon)', 'Polygon'), areaM2: '2,251', areaKm2: '0.002251', x: '15.7%', y: '60.7%', style: 'walker' },
    { id: 'BLD-02', name: 'Olson Hall', geom: pickText(locale, '面 (Polygon)', 'Polygon'), areaM2: '1,935', areaKm2: '0.001935', x: '89%', y: '37.7%', style: 'olson' },
  ];
  const current = buildings[active];
  return <StageShell
    kicker={pickText(locale, '建筑轮廓与属性表', 'Building Footprints & Attribute Table')}
    controls={
      <TactileTabs
        value={unit}
        onValueChange={setUnit}
        layoutId="building-unit-tabs"
        ariaLabel={pickText(locale, '切换面积单位', 'Switch area unit')}
        items={[
          { value: 'm2', label: pickText(locale, '平方米 (m²)', 'Square metres (m²)') },
          { value: 'km2', label: pickText(locale, '平方千米 (area_km2)', 'Square km (area_km2)') },
        ]}
      />
    }
    dock={<>
      <span className="stage-hint" aria-live="polite">
        {locale === 'en' ? (
          <>Selected <strong>{current.name}</strong> (<code>{current.id}</code>): footprint ≈ <strong>{current.areaM2} m²</strong> = <strong>{current.areaKm2} km²</strong></>
        ) : (
          <>当前选中 <strong>{current.name}</strong>（<code>{current.id}</code>）：占地约 <strong>{current.areaM2} m²</strong> = <strong>{current.areaKm2} km²</strong></>
        )}
      </span>
      <span className="stage-hint">{pickText(locale, '换算：1 km² = 1,000,000 m²', 'Conversion: 1 km² = 1,000,000 m²')}</span>
    </>}
  >
    <div className="visual-explainer" style={{ padding: '16px' }}>
      <figure className="case-map">
        <div className="campus-symbol-map">
          <img className="case-thumbnail" src={assetUrl('/data/building-area-preview.svg')} width="360" height="146"
            alt={pickText(locale, '校园建筑轮廓，橙色为 Walker Hall，紫色为 Olson Hall', 'Campus building footprints: Walker Hall in orange and Olson Hall in purple')} />
          {buildings.map((building, index) => <button key={building.name} type="button" className="map-feature"
            aria-label={pickText(locale, `在地图选中 ${building.name}`, `Select ${building.name} on map`)} aria-pressed={index === active}
            style={{ left: building.x, top: building.y }} onClick={() => setActive(index)}>
            {index === active && <i key={`${building.name}-${step}`} className={`feature-pulse ${building.style}`} aria-hidden="true" />}
          </button>)}
        </div>
        <figcaption>{pickText(locale, '校园地物 © OpenStreetMap 贡献者', 'Campus features © OpenStreetMap contributors')}</figcaption>
      </figure>
      <table className="study-table building-records">
        <caption>{pickText(locale, '建筑属性表', 'Building Attribute Table')}</caption>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">{pickText(locale, '名称（name）', 'Name (name)')}</th>
            <th scope="col">{pickText(locale, '几何', 'Geometry')}</th>
            <th scope="col">{unit === 'm2' ? pickText(locale, '面积（m²）', 'Area (m²)') : pickText(locale, 'area_km2（km²）', 'area_km2 (km²)')}</th>
          </tr>
        </thead>
        <tbody>{buildings.map((building, index) => <tr key={building.name} className={step > 0 && step < 3 && index === active ? 'study-active' : ''}>
          <td><code>{building.id}</code></td>
          <th scope="row"><button className="text-button" aria-pressed={index === active} onClick={() => setActive(index)}>
            <span className={`building-swatch ${building.style}`} />{building.name}</button></th>
          <td>{building.geom}</td>
          <td className={step === 3 ? 'study-active' : undefined}><strong>{unit === 'm2' ? building.areaM2 : building.areaKm2}</strong></td>
        </tr>)}</tbody>
      </table>
    </div>
  </StageShell>;
}

function SymbolComparison({ step }: { step: number }) {
  const [locale] = useLocale();
  const [emphasis, setEmphasis] = useObservationChoice(step, step > 0);
  const [focusKey, setFocusKey] = useState<'aed' | 'trail' | null>(null);
  return <figure className="case-map symbol-comparison">
    <div className="study-controls" role="group" aria-label={pickText(locale, '校园地图符号对照', 'Campus map symbol comparison')}>
      <button className="button compact" aria-pressed={!emphasis} onClick={() => setEmphasis(false)}>{pickText(locale, '统一灰度', 'Uniform Grayscale')}</button>
      <button className="button compact" aria-pressed={emphasis} onClick={() => setEmphasis(true)}>{pickText(locale, '突出 AED 与步道', 'Highlight AED & Paths')}</button>
    </div>
    <div className={step === 3 ? 'cartography-paper cartography-paper-enter' : undefined}>
      {step === 3 && <div className="cartography-paper-title"><strong>{pickText(locale, '校园 AED 与步道', 'Campus AED & Paths')}</strong><span aria-label={pickText(locale, '指北针', 'North arrow')}>{pickText(locale, '↑ 北', '↑ N')}</span></div>}
      <img className={`case-thumbnail${emphasis ? '' : ' grayscale-map'}`} src={assetUrl('/data/aed-preview.svg')} width="360" height="146" alt={pickText(locale, '同一幅校园步道和教学 AED 地图', 'Campus paths and training AED map')} />
      {step >= 2 && <div className="cartography-key" aria-label={pickText(locale, '图例', 'Legend')}>
        <span className={focusKey === 'aed' ? 'is-highlighted' : undefined} tabIndex={0}
          onMouseEnter={() => setFocusKey('aed')} onMouseLeave={() => setFocusKey(null)}
          onFocus={() => setFocusKey('aed')} onBlur={() => setFocusKey(null)}><i className="aed-key" />{pickText(locale, '教学 AED', 'Training AED')}</span>
        <span className={focusKey === 'trail' ? 'is-highlighted' : undefined} tabIndex={0}
          onMouseEnter={() => setFocusKey('trail')} onMouseLeave={() => setFocusKey(null)}
          onFocus={() => setFocusKey('trail')} onBlur={() => setFocusKey(null)}><i className="trail-key" />{pickText(locale, '缓冲范围内步道', 'Clipped paths in buffer')}</span>
      </div>}
      {step === 3 && <small>{pickText(locale, '布局示意 · 比例尺在 RustGIS 中随地图范围设置', 'Layout preview · Scale bar updates with map extent in RustGIS')}</small>}
    </div>
    <figcaption aria-live="polite">
      {emphasis
        ? pickText(locale, '红点是教学 AED，绿色线段是缓冲范围内的校园步道。', 'Red marks the training AED; green highlights campus paths inside the 300 m buffer.')
        : pickText(locale, '灰度地图中，AED 点较难与道路交点区分。', 'In uniform grayscale, the AED blends into path intersections.')}{' '}
      {pickText(locale, '校园地物 © OpenStreetMap 贡献者', 'Campus features © OpenStreetMap contributors')}
    </figcaption>
  </figure>;
}

function EarthCourseFlow({ practice }: { practice?: string }) {
  const [locale] = useLocale();
  const data = useWorldMap();
  return (
    <Suspense fallback={<div className="stage-loading">{pickText(locale, '正在准备地球科学工作台…', 'Loading Earth Science workbench…')}</div>}>
      <EarthWorkbench data={data} practice={practice} />
    </Suspense>
  );
}

export default function CurriculumDetail({ id }: { id: string }) {
  const [locale] = useLocale();
  const course = courseById(id);
  if (!course) {
    return <main className="layout course-detail">
      <a className="back" href="#/">{pickText(locale, '← 课程路线', '← Curriculum')}</a>
      <div className="detail-missing">
        <h1>{pickText(locale, '没有找到这门课程', 'Course Not Found')}</h1>
        <p>{pickText(locale, '课程可能已调整链接。回到课程路线重新选择。', 'This course link may have changed. Return to the curriculum roadmap to choose a course.')}</p>
        <a className="button" href="#/">{pickText(locale, '返回课程路线', 'Back to Curriculum')}</a>
      </div>
    </main>;
  }
  const copy = localizedCourse(course, locale);
  const prerequisites = course.prerequisites.map((item) => courseById(item)).filter((item): item is NonNullable<typeof item> => !!item);
  const action = courseAction(course);
  const practice = practiceRoutes[id];
  const lessonCopy = conceptLessons[id] ? getConceptLesson(id, locale) : null;
  const relatedEn: Record<string, string> = {
    programming: 'Explore query workflows in WebGIS Development',
    structures: 'Compare shortest routes in 3D GIS & Terrain',
    '3s': 'Inspect multispectral imagery in Remote Sensing',
  };
  return <main className="layout course-detail">
    <a className="back" href="#/">{pickText(locale, '← 课程路线', '← Curriculum')}</a>
    <header className="detail-head">
      <div className="detail-head-main">
        <h1>{copy.name}</h1>
      </div>
      <div className="detail-head-actions">
        <div className="study-controls">
          {practice ? <a className="button primary" href={practice}>{pickText(locale, '进入 RustGIS 实操（电脑）', 'Open RustGIS Lab (Desktop)')}</a> :
            action.status === '可自练' && <button className="button" onClick={() => document.getElementById('course-task')?.focus()}>{pickText(locale, '查看概念演示', 'View Interactive Demo')}</button>}
        </div>
      </div>
    </header>

    <div className={conceptLessons[id] ? 'lesson-reading guided-reading' : 'lesson-reading'}>
      <section className="detail-main">
        {id === 'earth' && <EarthCourseFlow practice={practice} />}
        {id === 'survey' && (
          <section id="course-task" tabIndex={-1}>
            <Suspense fallback={<div className="stage-loading">正在准备测量学工作台…</div>}>
              <SurveyWorkbench />
            </Suspense>
          </section>
        )}
        {action.status === "可自练" && id !== 'survey' && <section id="course-task" tabIndex={-1}><CourseTask key={id} id={id} practice={practice} goals={[...copy.goals].slice(0, 3)} /></section>}
        {id === 'gnss' && <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}><GnssLabPanel /><GnssErrorQuiz /></Suspense>}
        {id === 'programming' && <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}><ProgrammingWorkbench /><ProgrammingQuiz /></Suspense>}
        {id === 'structures' && <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}><StructuresWorkbench /></Suspense>}
        {id === 'database' && <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}><PostgisStage /></Suspense>}
        {id === '3s' && <Suspense fallback={<div className="stage-loading">正在准备交互舞台…</div>}><Integrated3SStage /></Suspense>}
        {['gis', 'analysis', 'cartography'].includes(id) && lessonCopy && <section>
          <ConceptGuide key={id} courseId={id} question={lessonCopy.question} steps={lessonCopy.steps} practice={practice} goals={[...copy.goals].slice(0, 3)}>{step =>
            id === 'gis' ? <BuildingComparison step={step} /> :
            id === 'analysis' ? <ClipReview step={step} /> : <SymbolComparison step={step} />
          }</ConceptGuide>
          {id === 'analysis' && <p><a href="#/cartography/lab/aed">{pickText(locale, '用分析成果制作校园图 →', 'Make a campus map from these results →')}</a></p>}
        </section>}
        {id === 'analysis' && <Suspense fallback={<div className="stage-loading">正在准备地统计舞台…</div>}><GeostatStage /></Suspense>}
        {id === 'cartography' && <Suspense fallback={<div className="stage-loading">正在准备分级设色实验…</div>}><CartographyClassificationLab /></Suspense>}
        <div className="course-reference">
        <Suspense fallback={null}><VisualCards id={id} /></Suspense>
        {explanations[id] && <details className="course-topics course-unit-details">
          <summary>{pickText(locale, '更多概念速查', id === 'earth' ? 'Quick Concept Reference' : 'Quick Concept Reference (ZH)')}</summary>
          {explanations[id].map(section => {
            const pts = locale === 'en' && section.enPoints ? section.enPoints : section.points;
            const tbl = locale === 'en' && section.more?.enTable ? section.more.enTable : section.more?.table;
            return (
              <UiDisclosure key={section.title} summary={pickText(locale, section.title, section.enTitle ?? section.title)} className="concept-glossary-more">
                <div className="concept-glossary-body">
                  {section.diagram?.(locale)}
                  <p>{pickText(locale, section.body, section.enBody ?? section.body)}</p>
                  {pts && (
                    <ul className="concept-glossary-points">
                      {pts.map(pt => <li key={pt}>{pt}</li>)}
                    </ul>
                  )}
                  {section.more && (
                    <>
                      {section.more.paragraphs.map(text => <p key={text}>{text}</p>)}
                      {tbl && <table className="study-table concept-glossary-table">
                        <thead>
                          <tr>{tbl.headers.map(h => <th key={h} scope="col">{h}</th>)}</tr>
                        </thead>
                        <tbody>
                          {tbl.rows.map(row => <tr key={row[0]}>
                            {row.map((cell, idx) => idx === 0 ? <th key={cell} scope="row">{cell}</th> : <td key={cell}>{cell}</td>)}
                          </tr>)}
                        </tbody>
                      </table>}
                    </>
                  )}
                </div>
              </UiDisclosure>
            );
          })}
        </details>}
        {id === 'cartography' && <section className="map-examples"><h2>地图实例</h2><p>观察地图的目的、符号和图例，再比较不同地图的表达方式。</p><ul>
          <li><a href="https://wellcomecollection.org/works/dx4prdbj" target="_blank" rel="noreferrer">John Snow 霍乱分布图</a>
            找出病例集中在哪些街道，并观察这些街道与水泵的位置关系。来源：Wellcome Collection，Public Domain Mark。</li>
          <li><a href="https://www.nps.gov/yose/planyourvisit/upload/campgroundmap2013.jpg" target="_blank" rel="noreferrer">优胜美地国家公园露营地图</a>
            选一个营地，顺着道路找出如何到达，再用图例核对营地符号。来源：美国国家公园管理局。</li>
          <li><a href="https://mzj.beijing.gov.cn/attach/0/a1750b0e6cd940009ddb67405ea17b94.pdf" target="_blank" rel="noreferrer">北京市行政区域界线基础地理底图</a>
            选一个相邻区，沿行政界线找出穿过界线的道路，再核对图例。来源：北京市规划和自然资源委员会、北京市民政局；审图号：京 S（2023）063 号。</li>
        </ul><h2>成图评阅</h2><p>以第一次到校园的访客为读者。在 RustGIS 完成一张 A4 校园图，再对照下面的要点检查成图。</p>
          <p className="visual-note">从访客角度检查。AED 要容易找到，步道符号要与图例对应，标题、比例尺和指北针要清楚，重要地物要完整露出。</p>
          <p>请同学独立指出 AED，再根据图例辨认一段步道。记下对方停顿的位置，改图后请对方再找一次。</p>
        </section>}
        {id === 'cartography' && <p><a href="#/cartography/lab/aed">用本机 AED 分析成果制图</a> · <a href="#/curriculum/software">进入工程复核</a></p>}
        {!conceptLessons[id] && <>
          <h2 id={action.status === "课程介绍" ? "course-task" : undefined} tabIndex={-1}>{pickText(locale, '学习目标', 'Learning Objectives')}</h2>
          <ul className="goal-list">{copy.goals.slice(0, 3).map((goal) => <li key={goal}>{goal}</li>)}</ul>
        </>}

        {relatedPractice[id] && <p>
          {pickText(locale, '这门课提供课程介绍。', 'This course provides an overview. ')}
          <a href={`#/curriculum/${relatedPractice[id][0]}`}>
            {pickText(locale, relatedPractice[id][1], relatedEn[id] ?? relatedPractice[id][1])} →
          </a>
        </p>}
        <div className="prereq-inline-bar">
          <strong className="prereq-inline-label">{pickText(locale, '建议先修', 'Prerequisites')}</strong>
          {prerequisites.length ? (
            <ul className="prereq-inline-list">
              {prerequisites.map((item) => (
                <li key={item.id}>
                  <a href={`#/curriculum/${item.id}`}>{localizedCourse(item, locale).name}</a>
                  <span>（{localizedCourseStatus(item, locale)}）</span>
                </li>
              ))}
            </ul>
          ) : (
            <span className="prereq-inline-none">{pickText(locale, '零先修门槛 · 课程路线起点，可直接开始', 'None · Starting point of the curriculum')}</span>
          )}
        </div>
        </div>
      </section>

    </div>
  </main>;
}
