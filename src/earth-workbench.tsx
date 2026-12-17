import { useEffect, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { setAgentActivity } from './agent-context';
import { assetUrl } from './base-url';
import {
  EarthCutaway3D,
  EarthTectonics3D,
  type EarthLayerId,
  type PlateBoundaryFilter,
} from './earth-3d';
import {
  OuterSpheresSim,
  ROCK_TRANSITIONS,
  RockCycleStage,
  SubductionSim,
  type OuterSphereId,
  type RockProcessId,
  type RockStateId,
  type TectonicSimMode,
} from './earth-interactive-stages';
import { tectonics, waterCycle } from './earth-model';
import { pickText, useLocale } from './i18n';
import { ChapterReadout, CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { ExercismQuiz, type QuizQuestion } from './ui/ExercismQuiz';
import { SpecimenPreview } from './ui/SpecimenPreview';
import { TactileSlider } from './ui/TactileSlider';
import './styles/stage-earth.css';

/* -------------------------------------------------------------------------- */
/* 01 · 地球外部圈层数据                                                       */
/* -------------------------------------------------------------------------- */
const OUTER_SPHERES: readonly {
  id: OuterSphereId;
  name: string;
  enName: string;
  range: string;
  enRange: string;
  driver: string;
  enDriver: string;
  summary: string;
  enSummary: string;
}[] = [
  {
    id: 'atmosphere',
    name: '大气圈',
    enName: 'Atmosphere',
    range: '地表至 ~100 km（对流层 ~12 km）',
    enRange: 'Surface to ~100 km (troposphere ~12 km)',
    driver: '太阳辐射 + 气压梯度',
    enDriver: 'Solar radiation + pressure gradients',
    summary: '包裹地球的气体包层，所有云、雨、风与高空水汽输送都集中在最底部的对流层内。',
    enSummary: 'The gaseous envelope surrounding Earth; clouds, rainfall, wind, and moisture transport concentrate within the lowest troposphere.',
  },
  {
    id: 'hydrosphere',
    name: '水圈',
    enName: 'Hydrosphere',
    range: '海洋占 96.5% · 淡水 3.5%',
    enRange: 'Oceans 96.5% · Freshwater 3.5%',
    driver: '太阳蒸发 + 重力径流',
    enDriver: 'Solar evaporation + gravity runoff',
    summary: '液态、固态与气态水构成连续循环系统，是塑造地表河谷、三角洲和沉积层的主力介质。',
    enSummary: 'Liquid, frozen, and vapor water form a continuous hydrologic cycle that sculpts valleys, deltas, and sedimentary basins.',
  },
  {
    id: 'biosphere',
    name: '生物圈',
    enName: 'Biosphere',
    range: '海下 ~10 km 至高空 ~10 km',
    enRange: '~10 km below sea to ~10 km aloft',
    driver: '光合作用 + 生物地球化学循环',
    enDriver: 'Photosynthesis + biogeochemical cycles',
    summary: '横跨大气底层、水圈与岩石圈表层，改造大气成分（产氧固碳）并参与风化与成岩。',
    enSummary: 'Spans the lower atmosphere, oceans, and upper crust — oxygenating the air, sequestering carbon, and accelerating rock weathering.',
  },
  {
    id: 'lithosphere',
    name: '岩石圈表层',
    enName: 'Upper Lithosphere',
    range: '地表至 5–70 km 地壳顶部',
    enRange: 'Surface down to 5–70 km crust',
    driver: '风化剥蚀 + 构造抬升',
    enDriver: 'Weathering & erosion + tectonic uplift',
    summary: '外动力地质作用的承载体，与大气和水接触后发生物理破碎与化学风化，形成土壤与沉积物。',
    enSummary: 'The solid crustal substrate where air and water drive physical fragmentation and chemical weathering into soils and sediments.',
  },
];

/* -------------------------------------------------------------------------- */
/* 02 · 地球内部圈层数据（附 PREM 实测纵/横波速参考）                           */
/* -------------------------------------------------------------------------- */
const EARTH_LAYERS: readonly {
  id: EarthLayerId;
  name: string;
  enName: string;
  depth: string;
  enDepth: string;
  state: string;
  enState: string;
  vp: string;
  vs: string;
  summary: string;
  enSummary: string;
}[] = [
  {
    id: 'crust',
    name: '地表与地壳',
    enName: 'Surface & Crust',
    depth: '厚约 5–70 km',
    enDepth: '5–70 km thick',
    state: '固态硅酸盐岩石',
    enState: 'Solid silicate rock',
    vp: '5.8–6.8 km/s',
    vs: '3.2–3.9 km/s',
    summary: '最薄的固态外壳（大洋壳约 5–10 km，大陆壳约 35–70 km），全部人类活动与地表观测都在这里。',
    enSummary: 'Earth’s thinnest rigid shell (5–10 km oceanic, 35–70 km continental), hosting all surface ecosystems and observations.',
  },
  {
    id: 'moho',
    name: '莫霍面（Moho）',
    enName: 'Mohorovičić Discontinuity',
    depth: '大陆下约 33 km',
    enDepth: '~33 km beneath continents',
    state: '地壳 / 地幔分界面',
    enState: 'Crust / Mantle boundary',
    vp: '6.5 → 8.1 km/s',
    vs: '3.9 → 4.5 km/s',
    summary: '地震 P 波速度从 ~6.5 km/s 骤增至 ~8.1 km/s，标志进入密度更高的超基性地幔。',
    enSummary: 'P-wave velocity jumps sharply from ~6.5 to ~8.1 km/s, marking the transition into denser ultramafic mantle rock.',
  },
  {
    id: 'mantle',
    name: '地幔',
    enName: 'Mantle',
    depth: '深约 33–2,891 km',
    enDepth: '33–2,891 km depth',
    state: '高温固态（缓慢对流）',
    enState: 'Hot solid (slow convection)',
    vp: '8.1–13.7 km/s',
    vs: '4.5–7.3 km/s',
    summary: '占地球体积约 84%，上部软流圈呈塑性缓慢对流，是驱动板块运动与岩浆活动的热机。',
    enSummary: 'Comprises ~84% of Earth’s volume; slow ductile convection in the asthenosphere powers plate tectonics and volcanism.',
  },
  {
    id: 'gutenberg',
    name: '古登堡面（Gutenberg）',
    enName: 'Gutenberg Discontinuity',
    depth: '深约 2,891 km',
    enDepth: '~2,891 km depth',
    state: '地幔 / 外核分界面',
    enState: 'Core–Mantle boundary',
    vp: '13.7 → 8.1 km/s',
    vs: '7.3 → 0（完全消失）',
    summary: '横波（S 波）在此完全消失、纵波（P 波）骤降，是地球外核呈液态的最直接地震学证据。',
    enSummary: 'Shear S-waves vanish completely and P-waves drop sharply — the most direct seismic proof that the outer core is liquid.',
  },
  {
    id: 'outer-core',
    name: '外核',
    enName: 'Outer Core',
    depth: '深约 2,891–5,150 km',
    enDepth: '2,891–5,150 km depth',
    state: '液态铁镍合金',
    enState: 'Liquid iron–nickel alloy',
    vp: '8.1–10.4 km/s',
    vs: '0 km/s（液态阻断）',
    summary: '高温液态铁镍在地球自转与热浮力下对流，通过“地球发电机”效应产生保护大气的主磁场。',
    enSummary: 'Convecting molten iron–nickel driven by heat and rotation powers the geodynamo that shields Earth’s atmosphere.',
  },
  {
    id: 'inner-core',
    name: '内核',
    enName: 'Inner Core',
    depth: '深约 5,150–6,371 km',
    enDepth: '5,150–6,371 km depth',
    state: '超高压固态铁镍',
    enState: 'Solid iron–nickel (>330 GPa)',
    vp: '11.0–11.3 km/s',
    vs: '3.5–3.7 km/s（恢复）',
    summary: '温度超过 5,000 °C，但超过 330 GPa 的极端静岩压力仍把铁镍压成致密固态内核。',
    enSummary: 'Despite temperatures above 5,000 °C, crushing lithostatic pressure above 330 GPa locks iron–nickel into a dense solid sphere.',
  },
];

/* -------------------------------------------------------------------------- */
/* 03 · 岩石圈物质循环（严守冷却速率与原岩—变质岩血统对应）                      */
/* -------------------------------------------------------------------------- */
const ROCK_STATE_INFO: Record<
  RockStateId,
  {
    title: string;
    enTitle: string;
    tag: string;
    enTag: string;
    summary: string;
    enSummary: string;
  }
> = {
  magma: {
    title: '深部岩浆（硅酸盐熔体）',
    enTitle: 'Magma (Silicate Melt)',
    tag: '三大岩类之源',
    enTag: 'Parent melt',
    summary: '上地幔减压或俯冲脱水引发部分熔融形成岩浆；冷却速率决定其结晶为细粒喷出岩还是粗粒侵入岩。',
    enSummary: 'Partial melting in the upper mantle creates silicate melt; cooling rate controls whether fine extrusive or coarse intrusive rock crystallizes.',
  },
  igneous: {
    title: '岩浆岩（火成岩）',
    enTitle: 'Igneous Rock',
    tag: '喷出快冷 vs 侵入缓冷',
    enTag: 'Extrusive vs Intrusive',
    summary: '岩浆冷却结晶而成：地表快冷成细粒玄武岩，深部缓冷成粗粒辉长岩；可直接进入变质作用，不必先经沉积。',
    enSummary: 'Crystallized from magma: rapid surface cooling yields fine basalt while slow deep cooling grows coarse gabbro; it can metamorphose directly.',
  },
  sediment: {
    title: '松散碎屑沉积物',
    enTitle: 'Clastic Sediment',
    tag: '外动力风化搬运产物',
    enTag: 'Weathered clasts',
    summary: '地表岩石经风化剥蚀、流水/风力搬运堆积为砾石、砂粒与泥沙，压实胶结后形成碎屑沉积岩。',
    enSummary: 'Exposed rock weathers and erodes into gravel, sand, and mud that compact and cement into clastic sedimentary rock.',
  },
  sedimentary: {
    title: '沉积岩',
    enTitle: 'Sedimentary Rock',
    tag: '碎屑成岩 / 化学碳酸盐',
    enTag: 'Clastic / Carbonate',
    summary: '碎屑物压实胶结成砂岩/页岩，浅海化学与生物沉积则形成石灰岩；深埋时先经高温高压变质，再达深熔界线。',
    enSummary: 'Compacted clasts form sandstone/shale while shallow marine precipitation forms limestone; deep burial drives metamorphism before melting.',
  },
  metamorphic: {
    title: '变质岩',
    enTitle: 'Metamorphic Rock',
    tag: '原岩决定变质产物',
    enTag: 'Protolith-controlled',
    summary: '在固态高温高压下重结晶：硅酸盐岩浆岩/碎屑岩变为具定向片理的片麻岩，碳酸盐石灰岩则变为糖粒状大理岩。',
    enSummary: 'Solid-state recrystallization: silicate igneous/clastic protoliths form foliated gneiss, whereas carbonate limestone recrystallizes into marble.',
  },
};

/* -------------------------------------------------------------------------- */
/* 05 · ICS v2024/12 国际年代地层表（严格下老上新 · 官方色号与底界年龄）          */
/* -------------------------------------------------------------------------- */
const GEO_ERA_CARDS: readonly {
  id: string;
  group: 'precambrian' | 'paleozoic' | 'mesozoic' | 'cenozoic';
  shortName: string;
  baseMa: string;
  icsColor: string;
  icsDarkInk?: boolean;
  era: string;
  enEra: string;
  subEra: string;
  enSubEra: string;
  span: string;
  organism: string;
  organismEn: string;
  environment: string;
  enEnvironment: string;
  summary: string;
  enSummary: string;
  image: string;
}[] = [
  {
    id: 'quaternary',
    group: 'cenozoic',
    shortName: '第四纪',
    baseMa: '2.58',
    icsColor: '#f9f97f',
    icsDarkInk: true,
    era: '新生代 · 第四纪',
    enEra: 'Cenozoic · Quaternary',
    subEra: '冰期旋回与人类纪元',
    enSubEra: 'Ice ages & Homo sapiens',
    span: '2.58 – 0 Ma',
    organism: '猛犸象与智人',
    organismEn: 'Woolly Mammoth & Homo sapiens',
    environment: '青藏隆升 · 冰期—间冰期旋回',
    enEnvironment: 'Tibetan uplift · Glacial cycles',
    summary: '青藏高原隆升重塑亚洲季风，第四纪冰川反复进退雕琢现代地貌，智人于约 30 万年前登场。',
    enSummary: 'Tibetan uplift reshaped Asian monsoons while Quaternary glaciations carved modern landscapes; Homo sapiens appeared ~300 ka ago.',
    image: 'data/geo-time/05-cenozoic.jpg',
  },
  {
    id: 'cretaceous',
    group: 'mesozoic',
    shortName: '白垩纪',
    baseMa: '143.1',
    icsColor: '#7fc64e',
    icsDarkInk: true,
    era: '中生代 · 白垩纪',
    enEra: 'Mesozoic · Cretaceous',
    subEra: '高海平面 · 66.0 Ma 撞击界线',
    enSubEra: 'High sea level · K–Pg impact',
    span: '143.1 – 66.0 Ma',
    organism: '菊石与被子植物兴起',
    organismEn: 'Ammonites & Flowering Plants',
    environment: '广海白垩沉积 · K–Pg 界线',
    enEnvironment: 'Chalk seas · K–Pg boundary',
    summary: '全球高海平面沉积巨厚白垩与海相菊石；66.0 Ma 希克苏鲁伯小行星撞击终结中生代。',
    enSummary: 'High sea levels deposited vast chalk seas rich in ammonites until the 66.0 Ma Chicxulub impact ended the Mesozoic.',
    image: 'data/geo-time/04b-cretaceous.jpg',
  },
  {
    id: 'jurassic',
    group: 'mesozoic',
    shortName: '侏罗纪',
    baseMa: '201.4',
    icsColor: '#34b2c9',
    era: '中生代 · 侏罗纪',
    enEra: 'Mesozoic · Jurassic',
    subEra: '泛大陆裂解 · 恐龙繁盛',
    enSubEra: 'Pangaea breakup · Dinosaurs',
    span: '201.4 – 143.1 Ma',
    organism: '恐龙与银杏苏铁林',
    organismEn: 'Dinosaurs & Gymnosperms',
    environment: '大西洋初张 · 温暖温室气候',
    enEnvironment: 'Atlantic rifting · Greenhouse',
    summary: '泛大陆开始沿大西洋裂解，温暖无冰盖的温室气候孕育了陆地恐龙与裸子植物森林的鼎盛。',
    enSummary: 'Pangaea began rifting open as warm ice-free greenhouse climates supported dinosaurs and vast conifer forests.',
    image: 'data/geo-time/04-mesozoic.jpg',
  },
  {
    id: 'permian',
    group: 'paleozoic',
    shortName: '二叠纪',
    baseMa: '298.9',
    icsColor: '#f04028',
    era: '古生代 · 二叠纪',
    enEra: 'Paleozoic · Permian',
    subEra: '泛大陆合拢 · 251.9 Ma 大灭绝',
    enSubEra: 'Pangaea & End-Permian Crisis',
    span: '298.9 – 251.9 Ma',
    organism: '异齿龙与裸子植物',
    organismEn: 'Dimetrodon & Early Conifers',
    environment: '泛大陆干旱红层 · 大火成岩省',
    enEnvironment: 'Arid Pangaea · Siberian Traps',
    summary: '各大陆拼合为统一泛大陆；251.9 Ma 西伯利亚大火成岩省喷发引发史上最剧烈生物大灭绝。',
    enSummary: 'Continents assembled into Pangaea before 251.9 Ma Siberian Traps volcanism triggered Earth’s largest mass extinction.',
    image: 'data/geo-time/03b-permian.jpg',
  },
  {
    id: 'carboniferous',
    group: 'paleozoic',
    shortName: '石炭纪',
    baseMa: '358.86',
    icsColor: '#67a599',
    era: '古生代 · 石炭纪',
    enEra: 'Paleozoic · Carboniferous',
    subEra: '高氧成煤期',
    enSubEra: 'High-oxygen coal swamps',
    span: '358.86 – 298.9 Ma',
    organism: '巨脉蜻蜓与鳞木蕨林',
    organismEn: 'Meganeura & Giant Ferns',
    environment: '热带沼泽 · 大气含氧 ~35%',
    enEnvironment: 'Tropical wetlands · ~35% O₂',
    summary: '高大蕨类铺满湿热沼泽，植物遗体大量埋藏固碳形成全球主要煤层，并推高大气含氧量。',
    enSummary: 'Towering lycopsid forests buried vast carbon into global coal seams while pushing atmospheric oxygen near 35%.',
    image: 'data/geo-time/03-carboniferous.jpg',
  },
  {
    id: 'devonian',
    group: 'paleozoic',
    shortName: '泥盆纪',
    baseMa: '419.62',
    icsColor: '#cb8c37',
    era: '古生代 · 泥盆纪',
    enEra: 'Paleozoic · Devonian',
    subEra: '鱼类时代 · 植物登陆',
    enSubEra: 'Age of Fishes & Land Flora',
    span: '419.62 – 358.86 Ma',
    organism: '邓氏鱼与提塔利克鱼',
    organismEn: 'Dunkleosteus & Tiktaalik',
    environment: '河口浅滩 · 维管植物登陆成林',
    enEnvironment: 'Coastal estuaries · First forests',
    summary: '有颌鱼类称霸海洋，肉鳍鱼演化出登陆过渡特征，维管植物首次在陆地成林并加速风化成土。',
    enSummary: 'Jawed fishes diversified while lobe-finned fish approached land and vascular plants built Earth’s earliest forests.',
    image: 'data/geo-time/02b-devonian.jpg',
  },
  {
    id: 'cambrian',
    group: 'paleozoic',
    shortName: '寒武纪',
    baseMa: '538.8',
    icsColor: '#7fa056',
    era: '古生代 · 寒武纪',
    enEra: 'Paleozoic · Cambrian',
    subEra: '显生宙起点 · 生命大爆发',
    enSubEra: 'Cambrian Explosion',
    span: '538.8 – 486.85 Ma',
    organism: '三叶虫',
    organismEn: 'Trilobite',
    environment: '温暖陆表浅海 · 硬壳动物兴起',
    enEnvironment: 'Warm shelf seas · Biomineralization',
    summary: '现代动物主要门类在短期内集中涌现并演化出矿化硬壳，标志着显生宙化石记录的正式开启。',
    enSummary: 'Major animal phyla emerged rapidly with mineralized shells, marking the onset of the Phanerozoic fossil record.',
    image: 'data/geo-time/02-trilobite.jpg',
  },
  {
    id: 'precambrian',
    group: 'precambrian',
    shortName: '前寒武',
    baseMa: '4567',
    icsColor: '#f74370',
    era: '前寒武纪（冥古·太古·元古宙）',
    enEra: 'Precambrian',
    subEra: '大氧化事件 · 占地球史 88%',
    enSubEra: 'Great Oxidation · 88% of history',
    span: '4,567 – 538.8 Ma',
    organism: '叠层石与蓝藻',
    organismEn: 'Stromatolites & Cyanobacteria',
    environment: '原始海洋 · 大气由还原转富氧',
    enEnvironment: 'Early oceans · Oxygenation',
    summary: '蓝藻菌席层层捕获碳酸盐形成叠层石，光合产氧触发大氧化事件，为后续复杂生命奠定基础。',
    enSummary: 'Photosynthetic cyanobacterial mats trapped carbonate into stromatolites, oxygenating Earth’s atmosphere and oceans.',
    image: 'data/geo-time/01-stromatolite.jpg',
  },
];

export function EarthWorkbench() {
  const [locale] = useLocale();
  const [chapterIdx, setChapterIdx] = useState(0);

  // 01 · 外部圈层状态
  const [sphere, setSphere] = useState<OuterSphereId>('hydrosphere');
  const [solarPower, setSolarPower] = useState(65);
  const [exploredOuter, setExploredOuter] = useState(false);

  // 02 · 内部圈层状态
  const [layer, setLayer] = useState<EarthLayerId>('crust');
  const [foundGutenberg, setFoundGutenberg] = useState(false);

  // 03 · 岩石圈物质循环分支状态机（含喷出/侵入与碎屑/碳酸盐原岩血统）
  const [rockState, setRockState] = useState<RockStateId>('magma');
  const [lastRockProcess, setLastRockProcess] = useState<RockProcessId | null>(null);
  const [rockHistory, setRockHistory] = useState<RockStateId[]>(['magma']);
  const [igneousMode, setIgneousMode] = useState<'basalt' | 'gabbro'>('basalt');
  const [carbonateProtolith, setCarbonateProtolith] = useState(false);
  const [didDirectMeta, setDidDirectMeta] = useState(false);
  const [didMelt, setDidMelt] = useState(false);
  const [exploredCycle, setExploredCycle] = useState(false);

  // 04 · 板块俯冲与喜马拉雅造山状态（一级 3 场景直达）
  const [plateScene, setPlateScene] = useState<'globe' | TectonicSimMode>('globe');
  const [boundaryFilter, setBoundaryFilter] = useState<PlateBoundaryFilter>('all');
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [subductionPct, setSubductionPct] = useState(72);
  const [exploredPlates, setExploredPlates] = useState(false);

  // 05 · ICS v2024/12 纵向国际地质年代表状态（默认选中寒武纪 idx=6）
  const [eraIdx, setEraIdx] = useState(6);
  const [exploredTime, setExploredTime] = useState(false);

  // 06 · 章节自测状态
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const activeSphere = OUTER_SPHERES.find((s) => s.id === sphere) ?? OUTER_SPHERES[1];
  const activeLayer = EARTH_LAYERS.find((l) => l.id === layer) ?? EARTH_LAYERS[0];
  const activeRock = ROCK_STATE_INFO[rockState];
  const validRockTransitions = ROCK_TRANSITIONS.filter((tr) => tr.from === rockState);
  const activeEra = GEO_ERA_CARDS[eraIdx] ?? GEO_ERA_CARDS[1];

  useEffect(() => {
    setAgentActivity('earth', {
      chapterIdx,
      sphere,
      solarPower,
      layer,
      rockState,
      igneousMode,
      carbonateProtolith,
      plateScene,
      boundaryFilter,
      eraId: activeEra.id,
    });
  }, [chapterIdx, sphere, solarPower, layer, rockState, igneousMode, carbonateProtolith, plateScene, boundaryFilter, activeEra.id]);

  const applyRockTransition = (process: RockProcessId, nextState: RockStateId) => {
    if (rockState === 'igneous' && nextState === 'metamorphic') setDidDirectMeta(true);
    if (process === 'melt') setDidMelt(true);
    // Clastic lithification from weathered sediment produces clastic (non-carbonate) sedimentary rock
    if (process === 'lithify') setCarbonateProtolith(false);
    if (rockState === 'igneous' && nextState === 'metamorphic') setCarbonateProtolith(false);
    setRockState(nextState);
    setLastRockProcess(process);
    setRockHistory((prev) => [...prev, nextState]);
    setExploredCycle(true);
  };

  const resetRockOrigin = (origin: RockStateId) => {
    setRockState(origin);
    setLastRockProcess(null);
    setRockHistory([origin]);
    setCarbonateProtolith(origin === 'sedimentary');
  };

  const selectLayer = (next: EarthLayerId) => {
    setLayer(next);
    if (next === 'gutenberg' || next === 'outer-core') setFoundGutenberg(true);
  };

  const onSvgLayerKey = (next: EarthLayerId) => (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectLayer(next);
    }
  };

  const { evapRate, snowlineM } = waterCycle(solarPower);
  const { slabDepthKm, volcProg, trenchDepthKm, upliftMeters, himalayaMa, fossilElevM, crustRootKm } = tectonics(subductionPct);

  // 06 章节自测题（严格 1-对-1 对应 01–05 节）
  const quizItems: readonly QuizQuestion[] = [
    {
      id: 'q-outer',
      chapterTag: pickText(locale, '01 · 地球外部圈层', '01 · Outer Spheres'),
      onReviewChapter: () => setChapterIdx(0),
      prompt: pickText(
        locale,
        '1. 在第 01 节实时水循环模拟中，把海水抬升到高空并驱动全球水汽输送的根本能量来源是什么？',
        '1. In Chapter 01’s hydrologic cycle, what primary energy source lifts ocean moisture aloft to drive global transport?',
      ),
      choices: [
        {
          id: 'solar',
          label: pickText(
            locale,
            '太阳辐射能（驱动蒸发与大气环流），随后由重力完成降水与径流',
            'Solar radiation (drives evaporation & atmospheric transport), with gravity completing rainfall and runoff',
          ),
        },
        {
          id: 'core',
          label: pickText(
            locale,
            '地球内核放射性衰变热直接加热表层海水',
            'Radioactive decay heat from Earth’s inner core directly boiling ocean water',
          ),
        },
        {
          id: 'tide',
          label: pickText(
            locale,
            '月球引力潮汐把海水推上陆地高山',
            'Lunar tidal gravity pushing seawater up onto mountain peaks',
          ),
        },
      ],
      answer: 'solar',
      explain: pickText(
        locale,
        '水循环由太阳辐射提供蒸发与上升动力，再由地球重力把凝结水带回海洋，贯通大气、水、生物与岩石圈表层。',
        'Solar energy powers evaporation and atmospheric advection, while gravity returns condensed water via precipitation, rivers, and groundwater.',
      ),
    },
    {
      id: 'q-interior',
      chapterTag: pickText(locale, '02 · 地球内部圈层', '02 · Earth’s Interior'),
      onReviewChapter: () => setChapterIdx(1),
      prompt: pickText(
        locale,
        '2. 回想第 02 节深度剖面：科学家凭什么断定 2,900 km 古登堡面以下的外核是液态？',
        '2. From Chapter 02’s seismic cutaway, how do geophysicists know the outer core below 2,900 km is liquid?',
      ),
      choices: [
        {
          id: 'drill',
          label: pickText(locale, '深海钻探已经打穿地幔直接采到了液态铁样本', 'Deep ocean drilling has already pierced the mantle to sample molten iron'),
        },
        {
          id: 'swave',
          label: pickText(
            locale,
            '只能在固体中传播的地震横波（S 波）在 2,900 km 处突然消失',
            'Shear S-waves, which only propagate through solids, terminate abruptly at 2,900 km',
          ),
        },
        {
          id: 'temp',
          label: pickText(locale, '地表火山喷出的岩浆全部来自地球外核', 'All volcanic lava at the surface originates directly from the outer core'),
        },
      ],
      answer: 'swave',
      explain: pickText(
        locale,
        '人类最深钻孔仅约 12.2 km；S 波无法穿过液体，它在古登堡面骤然中断、P 波波速骤降，是液态外核的直接证据。',
        'Human drilling reaches only ~12.2 km. Because liquids lack shear strength, S-waves vanish at the Gutenberg discontinuity while P-waves slow sharply.',
      ),
    },
    {
      id: 'q-rock',
      chapterTag: pickText(locale, '03 · 岩浆与三大岩转化', '03 · Rock Cycle'),
      onReviewChapter: () => setChapterIdx(2),
      prompt: pickText(
        locale,
        '3. 在第 03 节岩石循环中，沉积岩（如石灰岩）变成变质岩（如大理岩）与变成岩浆岩的关键区别是什么？',
        '3. In Chapter 03’s rock cycle, what distinguishes metamorphism (limestone → marble) from forming igneous rock?',
      ),
      choices: [
        {
          id: 'solid',
          label: pickText(
            locale,
            '变质作用在固态高温高压下重结晶（不完全熔融），完全熔融再结晶则成岩浆岩',
            'Metamorphism recrystallizes rock in the solid state without melting; complete melting and cooling yields igneous rock',
          ),
        },
        {
          id: 'cool',
          label: pickText(locale, '变质岩是在地表海水里直接冷却形成的', 'Metamorphic rocks form by rapid quenching directly in surface seawater'),
        },
        {
          id: 'same',
          label: pickText(locale, '两者没有区别，只要温度高就都叫变质岩', 'There is no difference — any heated rock is classified as metamorphic'),
        },
      ],
      answer: 'solid',
      explain: pickText(
        locale,
        '岩石循环的核心分界在于是否突破固相线：固态高温高压重结晶形成变质岩；彻底重熔成岩浆再冷却结晶则回到岩浆岩。',
        'Crossing the solidus is the key boundary: solid-state recrystallization creates metamorphic rock, whereas melting and crystallizing returns to igneous rock.',
      ),
    },
    {
      id: 'q-plates',
      chapterTag: pickText(locale, '04 · 板块俯冲与动力', '04 · Plate Subduction'),
      onReviewChapter: () => setChapterIdx(3),
      prompt: pickText(
        locale,
        '4. 在板块构造体系中，深海沟、火山弧与贝尼奥夫带地震主要伴生于哪类板块边界？',
        '4. In plate tectonics, which plate boundary generates deep ocean trenches, volcanic arcs, and Wadati–Benioff seismicity?',
      ),
      choices: [
        {
          id: 'ridge',
          label: pickText(locale, '大西洋中脊等离散型生长边界', 'Divergent mid-ocean ridges such as the Mid-Atlantic Ridge'),
        },
        {
          id: 'subduction',
          label: pickText(
            locale,
            '冷硬大洋板片斜插入地幔的汇聚俯冲带（如环太平洋带）',
            'Convergent subduction zones where dense oceanic slabs sink into the mantle',
          ),
        },
        {
          id: 'interior',
          label: pickText(locale, '远离板块边界的稳定克拉通大陆腹地', 'Stable continental cratons far from plate margins'),
        },
      ],
      answer: 'subduction',
      explain: pickText(
        locale,
        '离散洋中脊岩石圈薄且炙热，只形成张裂谷与浅源地震；汇聚俯冲带中大洋板片下插造就海沟，板片脱水诱发地幔楔部分熔融形成火山弧。',
        'Divergent ridges form rift valleys and shallow quakes; convergent subduction bends oceanic slabs into trenches and triggers flux melting beneath volcanic arcs.',
      ),
    },
    {
      id: 'q-time',
      chapterTag: pickText(locale, '05 · 地质年代', '05 · Geologic Time'),
      onReviewChapter: () => setChapterIdx(4),
      prompt: pickText(
        locale,
        '5. 野外露头中，三层倾斜沉积岩被一条暗色玄武岩岩脉斜向切穿，二者又同时在顶部被波状侵蚀面截断，其上覆盖水平砂岩。按层序律与切割律，先后顺序正确的是？',
        '5. Three tilted sedimentary beds are cut by a basalt dike, both truncated by a wavy erosion surface beneath horizontal sandstone. What is the chronological order?',
      ),
      choices: [
        {
          id: 'wrong-top',
          label: pickText(locale, '水平砂岩沉积 → 玄武岩岩脉切穿 → 下部岩层倾斜', 'Horizontal sandstone → dike intrusion → lower tilting'),
        },
        {
          id: 'correct-order',
          label: pickText(
            locale,
            '下部沉积并倾斜 → 岩脉切穿 → 抬升侵蚀成不整合面 → 水平砂岩覆盖',
            'Lower beds & tilting → dike cuts across → uplift & unconformity → horizontal sandstone',
          ),
        },
        {
          id: 'wrong-dike',
          label: pickText(locale, '岩脉最先侵入 → 下部沉积岩沉积 → 水平砂岩沉积', 'Dike intrudes first → lower beds → horizontal sandstone'),
        },
      ],
      answer: 'correct-order',
      explain: pickText(
        locale,
        '未倒转岩层遵循下老上新（层序律）；岩脉切穿倾斜岩层说明侵入更晚（切割律）；侵蚀面截断岩脉，最后沉积的顶部水平砂岩最年轻。',
        'Superposition places older beds below; cross-cutting shows the dike is younger than tilted beds; the unconformity postdates the dike and predates the horizontal cover.',
      ),
    },
  ];

  const chapters: readonly CourseChapter[] = [
    /* ------------------------------ 01 外部圈层 ------------------------------ */
    {
      id: 'outer-spheres',
      code: '01',
      title: pickText(locale, '地球外部圈层', 'Outer Spheres'),
      mission: {
        prompt: pickText(
          locale,
          '探索目标：拖动太阳辐射滑条观察水循环粒子加速，或点选流域中的圈层',
          'Goal: Scrub solar radiation to accelerate the hydrologic cycle, or click any sphere in the watershed',
        ),
        done: exploredOuter,
        doneLabel: pickText(
          locale,
          '已完成：外动力水循环由太阳辐射与重力共同驱动',
          'Done: Solar radiation and gravity jointly drive Earth’s outer hydrologic cycle',
        ),
      },
      canvas: () => (
        <OuterSpheresSim
          activeSphere={sphere}
          solarPower={solarPower}
          onSelectSphere={(id) => {
            setSphere(id);
            setExploredOuter(true);
          }}
        />
      ),
      readout: () => (
        <ChapterReadout
          question={pickText(
            locale,
            '大气、海洋、生命与地表岩石如何连成一个动态系统？',
            'How do air, oceans, life, and surface rock link into one dynamic system?',
          )}
          title={pickText(locale, activeSphere.name, activeSphere.enName)}
          tag={pickText(locale, activeSphere.driver, activeSphere.enDriver)}
          conclusion={pickText(locale, activeSphere.summary, activeSphere.enSummary)}
          steadyConclusion
          metrics={[
            {
              label: pickText(locale, '空间范围', 'Vertical Span'),
              value: pickText(locale, activeSphere.range, activeSphere.enRange),
            },
            {
              label: pickText(locale, '模拟蒸发', 'Simulated Evap.'),
              value: `${evapRate} ${pickText(locale, '千 km³/年', 'k km³/yr')}`,
            },
            {
              label: pickText(locale, '高山雪线', 'Alpine Snowline'),
              value: `${snowlineM.toLocaleString()} m`,
            },
          ]}
          controls={
            <>
              <div className="chapter-readout-buttons" role="group" aria-label={pickText(locale, '选择外部圈层', 'Select outer sphere')}>
                {OUTER_SPHERES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="button compact"
                    aria-pressed={sphere === item.id}
                    onClick={() => {
                      setSphere(item.id);
                      setExploredOuter(true);
                    }}
                  >
                    {pickText(locale, item.name, item.enName)}
                  </button>
                ))}
              </div>
              <TactileSlider
                label={pickText(locale, '太阳辐射驱动强度', 'Solar Radiation Drive')}
                min={20}
                max={100}
                step={1}
                value={solarPower}
                valueText={`${solarPower}%`}
                onChange={(v) => {
                  setSolarPower(v);
                  setExploredOuter(true);
                }}
              />
            </>
          }
          extra={
            <div className="earth-water-bar" aria-label={pickText(locale, '全球水体储量比例', 'Global water reservoir share')}>
              <div className="earth-water-bar-track">
                <span className="is-ocean" style={{ width: '96.5%' }} />
                <span className="is-fresh" style={{ width: '3.5%' }} />
              </div>
              <div className="earth-water-bar-meta">
                <span>{pickText(locale, '海洋 96.5%', 'Oceans 96.5%')}</span>
                <span>{pickText(locale, '淡水 3.5%（河湖 0.01%）', 'Freshwater 3.5%')}</span>
              </div>
            </div>
          }
        />
      ),
    },

    /* ------------------------------ 02 内部圈层 ------------------------------ */
    {
      id: 'interior',
      code: '02',
      title: pickText(locale, '地球内部圈层', 'Earth’s Interior'),
      mission: {
        prompt: pickText(
          locale,
          '探索目标：在深度剖面点选「古登堡面」或「外核」，查看液态外核证据',
          'Goal: Select the Gutenberg Discontinuity or Outer Core to inspect liquid-core evidence',
        ),
        done: foundGutenberg,
        doneLabel: pickText(
          locale,
          '已完成：古登堡面（2,900 km）S 波消失证明外核呈液态',
          'Done: S-waves vanishing at 2,900 km prove the outer core is liquid',
        ),
      },
      canvas: () => (
        <ExhibitFrame
          code="02"
          title={pickText(locale, '地球内部圈层', 'Earth’s Interior')}
          meta={pickText(locale, '3D 剖切 · 圈层结构', '3D Cutaway · Internal Layers')}
          variant="globe"
        >
          <div className="earth-canvas-pane">
            <EarthCutaway3D activeLayer={layer} />
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          question={pickText(locale, '地震波怎样揭示地球内部的结构？', 'How do seismic waves reveal Earth’s hidden interior?')}
          title={pickText(locale, activeLayer.name, activeLayer.enName)}
          conclusion={pickText(locale, activeLayer.summary, activeLayer.enSummary)}
          steadyConclusion
          steadyMetrics
          metrics={[
            {
              label: pickText(locale, '深度 / 厚度', 'Depth / Thickness'),
              value: pickText(locale, activeLayer.depth, activeLayer.enDepth),
            },
            {
              label: pickText(locale, '物态', 'Physical State'),
              value: pickText(locale, activeLayer.state, activeLayer.enState),
            },
          ]}
          controls={
            <svg
              className="earth-depth-profile"
              viewBox="0 0 380 104"
              role="group"
              aria-label={pickText(locale, '地球径向深度剖面选择器', 'Radial Earth depth profile selector')}
            >
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'crust'} onClick={() => selectLayer('crust')} onKeyDown={onSvgLayerKey('crust')}>
                <rect className="earth-depth-band" x="12" y="30" width="44" height="42" rx="4" fill={layer === 'crust' ? 'var(--earth-crust)' : 'var(--earth-crust-muted)'} stroke={layer === 'crust' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="34" y="56" textAnchor="middle" fontSize="13" fontWeight="700" fill={layer === 'crust' ? 'var(--earth-band-ink-light)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '地壳', 'Crust')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'mantle'} onClick={() => selectLayer('mantle')} onKeyDown={onSvgLayerKey('mantle')}>
                <rect className="earth-depth-band" x="60" y="30" width="128" height="42" fill={layer === 'mantle' ? 'var(--earth-mantle)' : 'var(--earth-mantle-muted)'} stroke={layer === 'mantle' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="124" y="56" textAnchor="middle" fontSize="13.5" fontWeight="700" fill={layer === 'mantle' ? 'var(--earth-band-ink-light)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '地幔', 'Mantle')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'outer-core'} onClick={() => selectLayer('outer-core')} onKeyDown={onSvgLayerKey('outer-core')}>
                <rect className="earth-depth-band" x="192" y="30" width="94" height="42" fill={layer === 'outer-core' ? 'var(--earth-outer-core)' : 'var(--earth-outer-core-muted)'} stroke={layer === 'outer-core' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="239" y="56" textAnchor="middle" fontSize="13" fontWeight="700" fill={layer === 'outer-core' ? 'var(--earth-band-ink-dark)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '外核', 'Outer')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'inner-core'} onClick={() => selectLayer('inner-core')} onKeyDown={onSvgLayerKey('inner-core')}>
                <rect className="earth-depth-band" x="288" y="30" width="80" height="42" rx="4" fill={layer === 'inner-core' ? 'var(--earth-inner-core)' : 'var(--earth-inner-core-muted)'} stroke={layer === 'inner-core' ? 'var(--ink)' : 'none'} strokeWidth="2" />
                <text x="328" y="56" textAnchor="middle" fontSize="13" fontWeight="700" fill={layer === 'inner-core' ? 'var(--earth-band-ink-dark)' : 'var(--ink)'} pointerEvents="none">
                  {pickText(locale, '内核', 'Inner')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'moho'} onClick={() => selectLayer('moho')} onKeyDown={onSvgLayerKey('moho')}>
                <rect x="46" y="2" width="24" height="82" fill="transparent" pointerEvents="all" />
                <line x1="58" y1="22" x2="58" y2="82" stroke="var(--earth-moho)" strokeWidth={layer === 'moho' ? 3 : 2} />
                <text x="58" y="16" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--earth-moho)">
                  {pickText(locale, '莫霍面', 'Moho')}
                </text>
              </g>
              <g className="earth-depth-hit" role="button" tabIndex={0} aria-pressed={layer === 'gutenberg'} onClick={() => selectLayer('gutenberg')} onKeyDown={onSvgLayerKey('gutenberg')}>
                <rect x="178" y="2" width="24" height="82" fill="transparent" pointerEvents="all" />
                <line x1="190" y1="22" x2="190" y2="82" stroke="var(--earth-gutenberg)" strokeWidth={layer === 'gutenberg' ? 3 : 2} />
                <text x="190" y="16" textAnchor="middle" fontSize="13" fontWeight="700" fill="var(--earth-gutenberg)">
                  {pickText(locale, '古登堡面', 'Gutenberg')}
                </text>
              </g>
              <text x="12" y="98" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">0</text>
              <text x="58" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--earth-moho)">33</text>
              <text x="190" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--earth-gutenberg)">2891</text>
              <text x="288" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">5150</text>
              <text x="368" y="98" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">6371 km</text>
            </svg>
          }
          extra={
            <div className="earth-prem-strip" aria-label={pickText(locale, 'PREM 实测纵横波速参考', 'PREM P and S wave velocities')}>
              <div className="earth-prem-cell">
                <span className="earth-prem-k is-p">PREM · 纵波 Vp</span>
                <strong>{activeLayer.vp}</strong>
              </div>
              <div className="earth-prem-cell">
                <span className="earth-prem-k is-s">PREM · 横波 Vs</span>
                <strong>{activeLayer.vs}</strong>
              </div>
            </div>
          }
        />
      ),
    },

    /* ------------------------- 03 岩浆与三大岩转化 ------------------------- */
    {
      id: 'rocks',
      code: '03',
      title: pickText(locale, '岩浆与三大岩转化', 'Rock Cycle'),
      mission: {
        prompt: pickText(
          locale,
          '探索目标：点选左图节点或右侧地质作用，试试让岩浆岩不经沉积直接变质',
          'Goal: Pick a node or geological process (try metamorphosing igneous rock directly)',
        ),
        done: exploredCycle && (didDirectMeta || rockHistory.length >= 4),
        doneLabel: pickText(
          locale,
          '已完成：岩石循环是非线性分支网络，且变质产物受原岩控制',
          'Done: The rock cycle is a branching network controlled by protolith composition',
        ),
      },
      canvas: () => (
        <RockCycleStage
          currentState={rockState}
          lastProcess={lastRockProcess}
          history={rockHistory}
          carbonateProtolith={carbonateProtolith}
          onApplyTransition={applyRockTransition}
          onSelectState={resetRockOrigin}
        />
      ),
      readout: () => (
        <ChapterReadout
          question={pickText(
            locale,
            '岩石循环一定要走完“岩浆岩→沉积岩→变质岩”单向死环吗？',
            'Must every rock follow a rigid one-way Igneous → Sedimentary → Metamorphic loop?',
          )}
          title={pickText(locale, activeRock.title, activeRock.enTitle)}
          tag={pickText(locale, activeRock.tag, activeRock.enTag)}
          conclusion={pickText(locale, activeRock.summary, activeRock.enSummary)}
          steadyConclusion
          controls={
            <div className="chapter-readout-buttons earth-rock-actions" role="group" aria-label={pickText(locale, '选择下一步地质作用', 'Choose next geological process')}>
              {validRockTransitions.map((tr) => (
                <button
                  key={`${tr.from}-${tr.process}-${tr.to}`}
                  type="button"
                  className="button compact"
                  onClick={() => applyRockTransition(tr.process, tr.to)}
                >
                  {pickText(locale, tr.label, tr.enLabel)} →
                </button>
              ))}
              <button
                type="button"
                className="button compact earth-rock-reset"
                disabled={rockHistory.length <= 1 && rockState === 'magma'}
                onClick={() => resetRockOrigin('magma')}
              >
                {pickText(locale, '重置', 'Reset')}
              </button>
            </div>
          }
          extra={
            <>
              <div className="earth-inquiry-inline" aria-label={pickText(locale, '本节探究进度', 'Inquiry progress')}>
                <span className={didDirectMeta ? 'is-done' : undefined}>
                  {didDirectMeta ? '✓' : '○'} {pickText(locale, '岩浆岩直接变质', 'Direct meta.')}
                </span>
                <span className={didMelt ? 'is-done' : undefined}>
                  {didMelt ? '✓' : '○'} {pickText(locale, '深埋部分熔融', 'Partial melt')}
                </span>
                <span className={rockHistory.length >= 4 ? 'is-done' : undefined}>
                  {rockHistory.length >= 4 ? '✓' : '○'} {pickText(locale, `3 步路径 ${Math.min(3, Math.max(0, rockHistory.length - 1))}/3`, `3-step ${Math.min(3, Math.max(0, rockHistory.length - 1))}/3`)}
                </span>
              </div>

              {rockState === 'igneous' ? (
                <div className="earth-rock-lineage">
                  <div className="earth-rock-subtabs" role="group" aria-label="对比喷出岩与侵入岩">
                    <button type="button" className="button compact" aria-pressed={igneousMode === 'basalt'} onClick={() => setIgneousMode('basalt')}>
                      喷出快冷 · 玄武岩
                    </button>
                    <button type="button" className="button compact" aria-pressed={igneousMode === 'gabbro'} onClick={() => setIgneousMode('gabbro')}>
                      深部缓冷 · 辉长岩
                    </button>
                  </div>
                  {igneousMode === 'basalt' ? (
                    <SpecimenPreview
                      id="rock-basalt"
                      src={assetUrl('data/rocks/basalt.jpg')}
                      title="玄武岩"
                      subtitle="Basalt"
                      tag="基性喷出岩"
                      caption="地表淬火快冷，矿物晶体来不及长大，呈致密细粒/隐晶质结构，常伴气孔构造。"
                      facts={[
                        { label: '结构特征', value: '隐晶质 / 细粒致密 · 见气孔' },
                        { label: '冷却环境', value: '地表喷出快速淬火' },
                        { label: '主要矿物', value: '斜长石 + 辉石 + 橄榄石' },
                      ]}
                    />
                  ) : (
                    <SpecimenPreview
                      id="rock-gabbro"
                      src={assetUrl('data/rocks/gabbro.jpg')}
                      title="辉长岩"
                      subtitle="Gabbro"
                      tag="基性侵入岩"
                      caption="与玄武岩成分相近，但在地壳深部保温缓冷，晶体充分生长为肉眼可见的粗粒等粒结构。"
                      facts={[
                        { label: '结构特征', value: '粗粒显晶质（肉眼可见晶面）' },
                        { label: '冷却环境', value: '地壳深部缓慢结晶' },
                        { label: '主要矿物', value: '基性斜长石 + 辉石' },
                      ]}
                    />
                  )}
                </div>
              ) : rockState === 'sedimentary' ? (
                <div className="earth-rock-lineage">
                  <div className="earth-rock-subtabs" role="group" aria-label="区分碎屑沉积岩与碳酸盐岩">
                    <button type="button" className="button compact" aria-pressed={!carbonateProtolith} onClick={() => setCarbonateProtolith(false)}>
                      碎屑成岩 · 砂岩
                    </button>
                    <button type="button" className="button compact" aria-pressed={carbonateProtolith} onClick={() => setCarbonateProtolith(true)}>
                      浅海碳酸盐 · 石灰岩
                    </button>
                  </div>
                  {carbonateProtolith ? (
                    <SpecimenPreview
                      id="rock-limestone"
                      src={assetUrl('data/rocks/limestone.jpg')}
                      title="生物碎屑石灰岩"
                      subtitle="Fossiliferous Limestone"
                      tag="化学/生物沉积岩"
                      caption="浅海碳酸钙沉淀与贝壳、海百合茎等生物碎屑共同成岩，呈致密青灰色；高温高压变质后成大理岩。"
                      facts={[
                        { label: '结构特征', value: '青灰色泥晶基质 · 含海相化石碎屑' },
                        { label: '形成环境', value: '温暖浅海碳酸盐台地' },
                        { label: '主要成分', value: '方解石（CaCO₃）' },
                      ]}
                    />
                  ) : (
                    <SpecimenPreview
                      id="rock-sandstone"
                      src={assetUrl('data/rocks/sandstone.jpg')}
                      title="层状石英砂岩"
                      subtitle="Layered Sandstone"
                      tag="碎屑沉积岩"
                      caption="风化搬运的硅质砂粒经压实与胶结成岩，保留清晰水平沉积层理与颗粒磨圆特征。"
                      facts={[
                        { label: '结构特征', value: '砂状碎屑结构 · 平行层理' },
                        { label: '形成过程', value: '风化搬运 → 压实胶结成岩' },
                        { label: '主要成分', value: '石英砂粒 + 硅质/铁质胶结物' },
                      ]}
                    />
                  )}
                </div>
              ) : rockState === 'metamorphic' && carbonateProtolith ? (
                <SpecimenPreview
                  id="rock-marble"
                  src={assetUrl('data/rocks/marble.jpg')}
                  title="大理岩"
                  subtitle="Marble"
                  tag="碳酸盐变质岩"
                  caption="由石灰岩在固态高温高压下重结晶形成，原沉积层理与化石消失，呈致密糖粒状块状构造。"
                  facts={[
                    { label: '结构构造', value: '粒状变晶结构 · 块状无片理' },
                    { label: '对应原岩', value: '石灰岩 / 白云岩（碳酸盐）' },
                    { label: '关键分界', value: '固态重结晶（未发生熔融）' },
                  ]}
                />
              ) : rockState === 'metamorphic' ? (
                <SpecimenPreview
                  id="rock-gneiss"
                  src={assetUrl('data/rocks/gneiss.jpg')}
                  title="条带状片麻岩"
                  subtitle="Banded Gneiss"
                  tag="硅酸盐变质岩"
                  caption="由岩浆岩或碎屑沉积岩经中高级区域变质形成，暗色黑云母/角闪石与浅色长英质呈定向片麻理。"
                  facts={[
                    { label: '结构构造', value: '明暗相间定向片麻状构造' },
                    { label: '对应原岩', value: '岩浆岩 / 泥砂质碎屑岩' },
                    { label: '关键分界', value: '高于绿片岩相 · 低于深熔固相线' },
                  ]}
                />
              ) : rockState === 'magma' ? (
                <div className="earth-rock-note">
                  <strong>熔体尚未固结 · 冷却速率决定岩类</strong>
                  <p>岩浆本身为高温硅酸盐熔体（非固结岩石）：喷出地表快冷成玄武岩，滞留地壳深部缓冷则成辉长岩或花岗岩。</p>
                </div>
              ) : (
                <div className="earth-rock-note">
                  <strong>松散碎屑堆积 · 尚未成岩</strong>
                  <p>风化剥蚀产物经流水、风力或冰川搬运沉积于盆地，需经历深埋压实与胶结（成岩作用）才转化为碎屑沉积岩。</p>
                </div>
              )}
            </>
          }
        />
      ),
    },

    /* --------------------------- 04 板块俯冲与动力 --------------------------- */
    {
      id: 'plates',
      code: '04',
      title: pickText(locale, '板块俯冲与动力', 'Plate Subduction'),
      mission: {
        prompt: pickText(
          locale,
          '探索目标：在「全球地震带 / 安第斯俯冲 / 喜马拉雅碰撞」间切换，观察三大板块边界与造山过程',
          'Goal: Switch across Global Seismicity, Andean Subduction, and Himalayan Collision to explore plate convergence',
        ),
        done: exploredPlates,
        doneLabel: pickText(
          locale,
          '已完成：观察了全球三大板块边界格局与汇聚造山过程',
          'Done: Explored global plate boundary regimes and convergent mountain building',
        ),
      },
      canvas: () =>
        plateScene === 'globe' ? (
          <ExhibitFrame
            code="04"
            title={pickText(locale, '全球地震带与板块边界', 'Global Seismicity & Plate Margins')}
            meta={pickText(locale, '3D 球面 · 三大边界格局', '3D Globe · Plate Regimes')}
            variant="globe"
          >
            <div className="earth-canvas-pane">
              <EarthTectonics3D
                boundaryFilter={boundaryFilter}
                showBoundaries={showBoundaries}
              />
            </div>
          </ExhibitFrame>
        ) : (
          <SubductionSim mode={plateScene} subductionPct={subductionPct} />
        ),
      readout: () => (
        <ChapterReadout
          question={pickText(
            locale,
            '全球地震带为何呈窄带分布？俯冲与碰撞怎样塑造海沟、火山与高山？',
            'Why do earthquakes cluster in narrow belts, and how do subduction and collision sculpt Earth’s relief?',
          )}
          title={
            plateScene === 'globe'
              ? pickText(locale, '全球地震带与三大板块边界', 'Global Seismicity & Plate Margins')
              : plateScene === 'subduction'
                ? pickText(locale, '安第斯洋陆俯冲', 'Andean Oceanic Subduction')
                : pickText(locale, '喜马拉雅 70 Ma 碰撞造山', 'Himalayan 70 Ma Collision')
          }
          conclusion={
            plateScene === 'globe'
              ? pickText(
                  locale,
                  '全球地震并非随机散布，而是高度集中在汇聚俯冲带、离散大洋中脊与转换断层带三大板块边界上。',
                  'Global earthquakes concentrate tightly along convergent subduction zones, divergent ridges, and transform faults.',
                )
              : plateScene === 'subduction'
                ? pickText(
                    locale,
                    '冷硬大洋板片斜插地幔，海沟加深并脱水诱发地幔楔熔融，形成火山弧与倾斜分布的贝尼奥夫带。',
                    'A cold oceanic slab bends into the mantle, deepening the trench and triggering flux melting beneath the volcanic arc.',
                  )
                : pickText(
                    locale,
                    '7,000 万年前至今特提斯洋闭合，双倍地壳根托举高原，将古海底菊石抬升至高海拔。',
                    'From 70 Ma to present, Tethys closure thickens continental crust and uplifts marine ammonite beds to alpine peaks.',
                  )
          }
          steadyConclusion
          metrics={
            plateScene === 'subduction'
              ? [
                  { label: pickText(locale, '海沟深度', 'Trench Depth'), value: `-${trenchDepthKm} km` },
                  { label: pickText(locale, '造山抬升', 'Arc Uplift'), value: `+${upliftMeters.toLocaleString()} m` },
                  {
                    label: pickText(locale, '火山弧', 'Volcanic Arc'),
                    value:
                      volcProg < 0.1
                        ? pickText(locale, '尚未触发', 'Dormant')
                        : volcProg < 0.5
                          ? pickText(locale, '岩浆上涌', 'Magma Rising')
                          : pickText(locale, '高耸喷发', 'Active Arc'),
                  },
                ]
              : plateScene === 'collision'
                ? [
                    {
                      label: pickText(locale, '地质时钟', 'Geologic Clock'),
                      value: himalayaMa === 0 ? pickText(locale, '0 Ma（今日）', '0 Ma (Present)') : `${himalayaMa} Ma`,
                    },
                    {
                      label: pickText(locale, '菊石海拔', 'Ammonite Elev.'),
                      value: fossilElevM >= 0 ? `+${fossilElevM.toLocaleString()} m` : `${fossilElevM.toLocaleString()} m`,
                    },
                    { label: pickText(locale, '地壳厚度', 'Crustal Root'), value: `${crustRootKm} km` },
                  ]
                : undefined
          }
          controls={
            <>
              <div className="chapter-readout-buttons" role="group" aria-label={pickText(locale, '切换构造场景', 'Switch tectonic scene')}>
                {(
                  [
                    ['globe', pickText(locale, '全球地震带', 'Global Quakes')],
                    ['subduction', pickText(locale, '安第斯俯冲', 'Andean Subduction')],
                    ['collision', pickText(locale, '喜马拉雅碰撞', 'Himalayan Collision')],
                  ] as const
                ).map(([sceneId, label]) => (
                  <button
                    key={sceneId}
                    type="button"
                    className="button compact"
                    aria-pressed={plateScene === sceneId}
                    onClick={() => {
                      setPlateScene(sceneId);
                      if (sceneId !== 'globe') setExploredPlates(true);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {plateScene === 'globe' ? (
                <>
                  <div className="chapter-readout-buttons" role="group" aria-label={pickText(locale, '按板块边界类型高亮', 'Highlight by plate boundary type')}>
                    {(
                      [
                        ['all', pickText(locale, '全部边界', 'All Margins')],
                        ['subduction', pickText(locale, '汇聚俯冲带', 'Convergent')],
                        ['ridge', pickText(locale, '离散生长带', 'Divergent')],
                        ['transform', pickText(locale, '转换断层带', 'Transform')],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        className="button compact"
                        aria-pressed={boundaryFilter === key}
                        onClick={() => {
                          setBoundaryFilter(key);
                          if (key !== 'all') setExploredPlates(true);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="chapter-readout-buttons">
                    <button
                      type="button"
                      className="button compact"
                      aria-pressed={showBoundaries}
                      onClick={() => {
                        setShowBoundaries((v) => !v);
                        setExploredPlates(true);
                      }}
                    >
                      {showBoundaries
                        ? pickText(locale, '板块边界线：显', 'Plate Borders: On')
                        : pickText(locale, '板块边界线：隐', 'Plate Borders: Off')}
                    </button>
                  </div>
                </>
              ) : (
                <TactileSlider
                  label={
                    plateScene === 'subduction'
                      ? pickText(locale, '板片俯冲推进深度', 'Subducting Slab Depth')
                      : pickText(locale, '地质演进时钟（70 Ma → 0 Ma）', 'Geologic Clock (70 Ma → 0 Ma)')
                  }
                  min={10}
                  max={100}
                  step={1}
                  value={subductionPct}
                  valueText={
                    plateScene === 'subduction'
                      ? `${slabDepthKm} km`
                      : himalayaMa === 0
                        ? pickText(locale, '今日', 'Present')
                        : `${himalayaMa} Ma`
                  }
                  onChange={(v) => {
                    setSubductionPct(v);
                    setExploredPlates(true);
                  }}
                />
              )}
            </>
          }
          extra={
            plateScene === 'globe' ? (
              <div className="earth-quake-legend" aria-hidden="true">
                <span><i className="is-shallow" />{pickText(locale, '汇聚俯冲带', 'Convergent')}</span>
                <span><i className="is-deep" />{pickText(locale, '离散生长带', 'Divergent')}</span>
                <span><i className="is-mid" />{pickText(locale, '转换断层带', 'Transform')}</span>
              </div>
            ) : undefined
          }
        />
      ),
    },

    /* --------------------------- 05 交互式国际地质年代表 --------------------------- */
    {
      id: 'geologic-time',
      code: '05',
      title: pickText(locale, '地质年代', 'Geologic Time'),
      mission: {
        prompt: pickText(
          locale,
          '探索目标：点击下方国际标准地质年代表中的任意年代，查看对应古环境与标志生物',
          'Goal: Click any period in the interactive Geologic Time Scale below to inspect its environment and index life',
        ),
        done: exploredTime,
        doneLabel: pickText(
          locale,
          '已完成：建立了 45.6 亿年国际地质年代表（宙→代→纪）的演化尺度',
          'Done: Explored Earth’s 4.56 Ga history across the International Chronostratigraphic Chart',
        ),
      },
      canvas: () => (
        <ExhibitFrame
          code="05"
          title={pickText(locale, activeEra.era, activeEra.enEra)}
          meta={`${activeEra.span} · ICS v2024/12`}
          variant="gallery"
        >
          <div className="earth-ics-split">
            <div className="earth-ics-column" role="group" aria-label={pickText(locale, 'ICS 国际年代地层表（下老上新）', 'ICS Chronostratigraphic Chart (oldest at bottom)')}>
              <div className="earth-ics-col-head" aria-hidden="true">
                <span>代</span>
                <span>纪（↑新 ↓老）</span>
                <span>底界 Ma</span>
              </div>
              <div className="earth-ics-grid">
                {/* Official ICS nested Era vertical bars */}
                <span className="earth-ics-era-bar is-cenozoic" style={{ gridRow: '1 / 2' }}>新生</span>
                <span className="earth-ics-era-bar is-mesozoic" style={{ gridRow: '2 / 4' }}>中生代</span>
                <span className="earth-ics-era-bar is-paleozoic" style={{ gridRow: '4 / 8' }}>古生代</span>
                <span className="earth-ics-era-bar is-precambrian" style={{ gridRow: '8 / 9' }}>前寒</span>

                {GEO_ERA_CARDS.map((card, idx) => {
                  const isSel = idx === eraIdx;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`earth-ics-row${isSel ? ' is-active' : ''}${card.icsDarkInk ? ' is-dark-ink' : ''}`}
                      style={{ '--ics-bg': card.icsColor, gridRow: `${idx + 1} / ${idx + 2}` } as CSSProperties}
                      aria-pressed={isSel}
                      onClick={() => {
                        setEraIdx(idx);
                        setExploredTime(true);
                      }}
                    >
                      <strong className="earth-ics-row-name">{card.shortName}</strong>
                      <em className="earth-ics-row-age">{card.baseMa}</em>
                    </button>
                  );
                })}
              </div>
            </div>

            <figure className="earth-era-hero earth-era-hero--fill">
              <img
                src={assetUrl(activeEra.image)}
                alt={`${pickText(locale, activeEra.era, activeEra.enEra)} · ${pickText(locale, activeEra.organism, activeEra.organismEn)}`}
                className="earth-era-hero-img"
              />
              <figcaption className="earth-era-hero-caption">
                <div>
                  <span className="earth-era-span">{activeEra.span}</span>
                  <strong>{pickText(locale, activeEra.organism, activeEra.organismEn)}</strong>
                </div>
              </figcaption>
            </figure>
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <ChapterReadout
          question={pickText(
            locale,
            '45.6 亿年地球史如何划分为宙、代、纪，每个时期由什么标志事件界定？',
            'How is Earth’s 4.56-billion-year history divided into eons, eras, and periods?',
          )}
          title={pickText(locale, activeEra.era, activeEra.enEra)}
          tag={pickText(locale, activeEra.subEra, activeEra.enSubEra)}
          conclusion={pickText(locale, activeEra.summary, activeEra.enSummary)}
          steadyConclusion
          metrics={[
            { label: pickText(locale, '年代跨度', 'Time Span'), value: activeEra.span },
            { label: pickText(locale, '代表生物', 'Signature Life'), value: pickText(locale, activeEra.organism, activeEra.organismEn) },
            { label: pickText(locale, '构造与环境', 'Tectonics & Climate'), value: pickText(locale, activeEra.environment, activeEra.enEnvironment) },
          ]}
          extra={
            <div className="earth-era-scale" aria-label={pickText(locale, '地球 45.6 亿年真实时间比例尺', 'True 4.56 Ga proportional timeline')}>
              <div className="earth-era-scale-head">
                <span>{pickText(locale, '45.6 亿年真实时间占比', 'True 4.56 Ga Scale')}</span>
                <strong>{pickText(locale, '前寒武纪 88% · 显生宙 12%', 'Precambrian 88% · Phanerozoic 12%')}</strong>
              </div>
              <div className="earth-era-scale-bar" role="group" aria-label={pickText(locale, '按地质宙占比切换年代', 'Jump by proportional eon bar')}>
                <button
                  type="button"
                  className={`earth-era-seg is-precambrian${activeEra.group === 'precambrian' ? ' is-active' : ''}`}
                  style={{ flex: 88 }}
                  aria-label={pickText(locale, '前寒武纪（占地球史 88%）', 'Precambrian (88%)')}
                  aria-pressed={activeEra.group === 'precambrian'}
                  onClick={() => { setEraIdx(7); setExploredTime(true); }}
                />
                <button
                  type="button"
                  className={`earth-era-seg is-paleozoic${activeEra.group === 'paleozoic' ? ' is-active' : ''}`}
                  style={{ flex: 6.4 }}
                  aria-label={pickText(locale, '古生代（占地球史 6.4%）', 'Paleozoic (6.4%)')}
                  aria-pressed={activeEra.group === 'paleozoic'}
                  onClick={() => { setEraIdx(6); setExploredTime(true); }}
                />
                <button
                  type="button"
                  className={`earth-era-seg is-mesozoic${activeEra.group === 'mesozoic' ? ' is-active' : ''}`}
                  style={{ flex: 4.1 }}
                  aria-label={pickText(locale, '中生代（占地球史 4.1%）', 'Mesozoic (4.1%)')}
                  aria-pressed={activeEra.group === 'mesozoic'}
                  onClick={() => { setEraIdx(2); setExploredTime(true); }}
                />
                <button
                  type="button"
                  className={`earth-era-seg is-cenozoic${activeEra.group === 'cenozoic' ? ' is-active' : ''}`}
                  style={{ flex: 1.5 }}
                  aria-label={pickText(locale, '新生代（占地球史 1.5%）', 'Cenozoic (1.5%)')}
                  aria-pressed={activeEra.group === 'cenozoic'}
                  onClick={() => { setEraIdx(0); setExploredTime(true); }}
                />
              </div>
              <div className="earth-era-scale-ticks">
                <span>4567 Ma</span>
                <span>538.8 Ma</span>
                <span>0 Ma</span>
              </div>
            </div>
          }
        />
      ),
    },

    /* ------------------------------ 06 章节自测 ------------------------------ */
    {
      id: 'quiz',
      code: '06',
      title: pickText(locale, '章节自测', 'Self-Check'),
      render: () => (
        <ExercismQuiz
          items={quizItems}
          answers={answers}
          onAnswer={(qId, choiceId) => setAnswers((prev) => ({ ...prev, [qId]: choiceId }))}
          onReset={() => setAnswers({})}
          practiceHref="#/"
          practiceLabel={pickText(locale, '返回课程路线 →', 'Back to Roadmap →')}
        />
      ),
    },
  ];

  return (
    <CourseChapterDeck
      courseId="earth"
      chapters={chapters}
      activeIndex={chapterIdx}
      onChapterChange={setChapterIdx}
      practiceHref="#/"
      practiceLabel={pickText(locale, '返回课程路线 →', 'Back to Roadmap →')}
    />
  );
}
