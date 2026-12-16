import { useState, type KeyboardEvent } from 'react';
import { assetUrl } from './base-url';
import {
  EarthCutaway3D,
  EarthTectonics3D,
  type EarthLayerId,
  type QuakeDepthFilter,
  type SeismicWaveMode,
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
import { CourseChapterDeck, type CourseChapter } from './ui/CourseChapterDeck';
import { ExhibitFrame } from './ui/ExhibitFrame';
import { ExercismQuiz, type QuizQuestion } from './ui/ExercismQuiz';
import { TactileSlider } from './ui/TactileSlider';
import { UiDisclosure } from './ui/Disclosure';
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
/* 02 · 地球内部圈层数据                                                       */
/* -------------------------------------------------------------------------- */
const EARTH_LAYERS: readonly {
  id: EarthLayerId;
  name: string;
  enName: string;
  depth: string;
  enDepth: string;
  state: string;
  enState: string;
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
    summary: '地震 P 波速度从 ~6.5 km/s 骤增至 ~8.1 km/s，标志进入密度更高的超基性地幔。',
    enSummary: 'P-wave velocity jumps sharply from ~6.5 to ~8.1 km/s, marking the transition into denser ultramafic mantle rock.',
  },
  {
    id: 'mantle',
    name: '地幔',
    enName: 'Mantle',
    depth: '深约 33–2,900 km',
    enDepth: '33–2,900 km depth',
    state: '高温固态（缓慢对流）',
    enState: 'Hot solid (slow convection)',
    summary: '占地球体积约 84%，上部软流圈呈塑性缓慢对流，是驱动板块运动与岩浆活动的热机。',
    enSummary: 'Comprises ~84% of Earth’s volume; slow ductile convection in the asthenosphere powers plate tectonics and volcanism.',
  },
  {
    id: 'gutenberg',
    name: '古登堡面（Gutenberg）',
    enName: 'Gutenberg Discontinuity',
    depth: '深约 2,900 km',
    enDepth: '~2,891 km depth',
    state: '地幔 / 外核分界面',
    enState: 'Core–Mantle boundary',
    summary: '横波（S 波）在此完全消失、纵波（P 波）骤降，是地球外核呈液态的最直接地震学证据。',
    enSummary: 'Shear S-waves vanish completely and P-waves drop sharply — the most direct seismic proof that the outer core is liquid.',
  },
  {
    id: 'outer-core',
    name: '外核',
    enName: 'Outer Core',
    depth: '深约 2,900–5,150 km',
    enDepth: '2,900–5,150 km depth',
    state: '液态铁镍合金',
    enState: 'Liquid iron–nickel alloy',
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
    summary: '温度超过 5,000 °C，但超过 330 GPa 的极端静岩压力仍把铁镍压成致密固态内核。',
    enSummary: 'Despite temperatures above 5,000 °C, crushing lithostatic pressure above 330 GPa locks iron–nickel into a dense solid sphere.',
  },
];

/* -------------------------------------------------------------------------- */
/* 03 · 岩石圈物质循环分支状态机信息                                           */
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
    specimenPhoto: string;
    specimenLabel: string;
    enSpecimenLabel: string;
  }
> = {
  magma: {
    title: '深部岩浆（熔体）',
    enTitle: 'Magma (Molten Silicate)',
    tag: '三大岩类之源',
    enTag: 'Parent melt',
    summary: '炽热熔体沿断裂上涌或滞留地壳深处，冷却速率直接决定形成细粒喷出岩还是粗粒侵入岩。',
    enSummary: 'Buoyant silicate melt rises along fractures or pools at depth; its cooling rate controls whether fine extrusive or coarse intrusive rock forms.',
    specimenPhoto: 'data/rocks/basalt.webp',
    specimenLabel: '喷出快冷示例：玄武岩（地表淬火细粒）',
    enSpecimenLabel: 'Fast cooling: Basalt (fine-grained extrusive)',
  },
  igneous: {
    title: '岩浆岩（火成岩）',
    enTitle: 'Igneous Rock',
    tag: '内动力直接结晶',
    enTag: 'Crystallized melt',
    summary: '不一定必须先风化成沉积岩——它可直接卷入造山带发生固态变质，或深埋重熔回岩浆。',
    enSummary: 'Igneous rock need not weather into sediment first — it can metamorphose directly in orogenic belts or remelt at depth.',
    specimenPhoto: 'data/rocks/gabbro.webp',
    specimenLabel: '深部缓冷标本：辉长岩（粗粒结晶结构）',
    enSpecimenLabel: 'Slow cooling: Gabbro (coarse-grained intrusive)',
  },
  sediment: {
    title: '松散沉积物',
    enTitle: 'Unconsolidated Sediment',
    tag: '外动力风化产物',
    enTag: 'Weathered clasts',
    summary: '任何暴露于地表的岩石都会被大气与水解体成砾石、砂粒与泥沙，等待压实胶结成岩。',
    enSummary: 'Any rock exposed at the surface breaks down via air and water into gravel, sand, and mud awaiting burial and cementation.',
    specimenPhoto: 'data/rocks/limestone.webp',
    specimenLabel: '成岩前身：浅海碳酸盐与碎屑堆积',
    enSpecimenLabel: 'Precursor: Shallow-marine carbonate & clastic deposits',
  },
  sedimentary: {
    title: '沉积岩',
    enTitle: 'Sedimentary Rock',
    tag: '记录地球历史的“书页”',
    enTag: 'Layered archive',
    summary: '松散碎屑或生物碳酸盐层层压实而成，保留清晰层理与标准化石；抬升后可再次风化，深埋则变质或重熔。',
    enSummary: 'Compacted and cemented layers preserving bedding and index fossils; uplift re-weathers it, while deep burial drives metamorphism or melting.',
    specimenPhoto: 'data/rocks/limestone.webp',
    specimenLabel: '代表标本：石灰岩（浅海碳酸盐沉积）',
    enSpecimenLabel: 'Reference specimen: Limestone (marine carbonate)',
  },
  metamorphic: {
    title: '变质岩',
    enTitle: 'Metamorphic Rock',
    tag: '固态重结晶改造',
    enTag: 'Solid-state recrystallization',
    summary: '先成岩浆岩或沉积岩在保持固态下重结晶形成新结构（如石灰岩变为致密糖粒状大理岩），突破固相线即重熔。',
    enSummary: 'Pre-existing rock recrystallizes under heat and pressure without melting (e.g., limestone into marble); crossing the solidus remelts it.',
    specimenPhoto: 'data/rocks/marble.webp',
    specimenLabel: '代表标本：大理岩（由石灰岩固态变质）',
    enSpecimenLabel: 'Reference specimen: Marble (metamorphosed limestone)',
  },
};

/* -------------------------------------------------------------------------- */
/* 05 · 卡片式地质年代表（地质年代 × 著名代表生物）                              */
/* -------------------------------------------------------------------------- */
const GEO_ERA_CARDS: readonly {
  id: string;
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
    id: 'archean',
    era: '太古宙 — 元古宙',
    enEra: 'Archean – Proterozoic',
    subEra: '前寒武纪 · 占地球史 88%',
    enSubEra: 'Precambrian · 88% of Earth history',
    span: '3,800 – 539 Ma',
    organism: '叠层石与蓝藻',
    organismEn: 'Stromatolites & Cyanobacteria',
    environment: '浅海泻湖 · 大氧化事件',
    enEnvironment: 'Shallow lagoons · Great Oxidation Event',
    summary: '蓝藻菌席层层捕获碳酸盐沉积形成叠层石，持续光合产氧重塑了地球大气与海洋化学环境。',
    enSummary: 'Photosynthetic cyanobacterial mats trapped carbonate sediments into stromatolites, oxygenating Earth’s atmosphere and oceans.',
    image: 'data/geo-time/01-stromatolite.jpg',
  },
  {
    id: 'cambrian',
    era: '古生代 · 寒武纪',
    enEra: 'Paleozoic · Cambrian',
    subEra: '显生宙起点',
    enSubEra: 'Dawn of the Phanerozoic',
    span: '539 – 485 Ma',
    organism: '三叶虫',
    organismEn: 'Trilobite',
    environment: '温暖浅海 · 生命大爆发',
    enEnvironment: 'Warm shelf seas · Cambrian Explosion',
    summary: '几乎所有现代动物门类在短短数千万年内集中涌现；三叶虫因演化快、分布广成为古生代经典标准化石。',
    enSummary: 'Nearly all modern animal phyla emerged rapidly; fast-evolving, widespread trilobites became classic Paleozoic index fossils.',
    image: 'data/geo-time/02-trilobite.jpg',
  },
  {
    id: 'carboniferous',
    era: '古生代 · 石炭纪',
    enEra: 'Paleozoic · Carboniferous',
    subEra: '高氧成煤期',
    enSubEra: 'High-oxygen coal swamps',
    span: '359 – 299 Ma',
    organism: '巨脉蜻蜓与鳞木蕨林',
    organismEn: 'Meganeura & Giant Ferns',
    environment: '热带沼泽 · 大气含氧 ~35%',
    enEnvironment: 'Tropical wetlands · ~35% O₂',
    summary: '高大蕨类植物登陆并铺满沼泽，超高含氧量孕育出翼展超 70 cm 的巨脉蜻蜓，植物遗体深埋形成全球主要煤层。',
    enSummary: 'Towering lycopsid forests carpeted swamps under ~35% oxygen, supporting giant dragonflies and forming Earth’s major coal seams.',
    image: 'data/geo-time/03-carboniferous.jpg',
  },
  {
    id: 'mesozoic',
    era: '中生代 · 侏罗—白垩纪',
    enEra: 'Mesozoic · Jurassic–Cretaceous',
    subEra: '爬行动物时代',
    enSubEra: 'Age of Reptiles',
    span: '201 – 66 Ma',
    organism: '霸王龙与裸子植物',
    organismEn: 'Tyrannosaurus rex',
    environment: '泛大陆裂解 · 温暖温室气候',
    enEnvironment: 'Pangaea breakup · Greenhouse climate',
    summary: '恐龙统治陆地、菊石繁盛海洋，大西洋随泛大陆裂解而张开；66 Ma 末小行星撞击终结了非鸟恐龙时代。',
    enSummary: 'Dinosaurs ruled land and ammonites thrived at sea as Pangaea rifted open, ending with the 66 Ma Chicxulub impact.',
    image: 'data/geo-time/04-mesozoic.jpg',
  },
  {
    id: 'cenozoic',
    era: '新生代 · 第四纪',
    enEra: 'Cenozoic · Quaternary',
    subEra: '冰期与人类纪元',
    enSubEra: 'Ice ages & Homo sapiens',
    span: '2.6 – 0 Ma',
    organism: '猛犸象与智人',
    organismEn: 'Woolly Mammoth & Homo sapiens',
    environment: '冰期—间冰期旋回 · 现代地貌定型',
    enEnvironment: 'Glacial–interglacial cycles',
    summary: '青藏高原隆升重塑亚洲季风，第四纪冰川反复进退雕琢现代高山与平原，智人在距今约 30 万年前登场。',
    enSummary: 'Tibetan uplift reshaped Asian monsoons while Quaternary glaciations carved modern landscapes; Homo sapiens appeared ~300 ka ago.',
    image: 'data/geo-time/05-cenozoic.jpg',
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
  const [waveMode, setWaveMode] = useState<SeismicWaveMode>('real-liquid');
  const [foundGutenberg, setFoundGutenberg] = useState(false);

  // 03 · 岩石圈物质循环分支状态机
  const [rockState, setRockState] = useState<RockStateId>('magma');
  const [lastRockProcess, setLastRockProcess] = useState<RockProcessId | null>(null);
  const [rockHistory, setRockHistory] = useState<RockStateId[]>(['magma']);
  const [didDirectMeta, setDidDirectMeta] = useState(false);
  const [didMelt, setDidMelt] = useState(false);
  const [exploredCycle, setExploredCycle] = useState(false);

  // 04 · 板块俯冲与喜马拉雅造山状态
  const [plateView, setPlateView] = useState<'globe' | 'subduction'>('globe');
  const [tectonicMode, setTectonicMode] = useState<TectonicSimMode>('subduction');
  const [depthFilter, setDepthFilter] = useState<QuakeDepthFilter>('all');
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [xray, setXray] = useState(false);
  const [subductionPct, setSubductionPct] = useState(72);
  const [exploredPlates, setExploredPlates] = useState(false);

  // 05 · 卡片式地质年代状态
  const [eraIdx, setEraIdx] = useState(1);
  const [exploredTime, setExploredTime] = useState(false);

  // 06 · 章节自测状态
  const [answers, setAnswers] = useState<Record<string, string>>({});

  const activeSphere = OUTER_SPHERES.find((s) => s.id === sphere) ?? OUTER_SPHERES[1];
  const activeLayer = EARTH_LAYERS.find((l) => l.id === layer) ?? EARTH_LAYERS[0];
  const activeRock = ROCK_STATE_INFO[rockState];
  const specimenCaption =
    rockState === 'metamorphic' && rockHistory.at(-2) === 'igneous'
      ? pickText(
          locale,
          '对照标本为石灰岩变质形成的大理岩。左图展示另一种变质构造。',
          'Reference photo shows marble (from limestone); left 3D specimen shows foliated gneiss.',
        )
      : pickText(locale, activeRock.specimenLabel, activeRock.enSpecimenLabel);
  const validRockTransitions = ROCK_TRANSITIONS.filter((tr) => tr.from === rockState);
  const activeEra = GEO_ERA_CARDS[eraIdx] ?? GEO_ERA_CARDS[1];

  const applyRockTransition = (process: RockProcessId, nextState: RockStateId) => {
    if (rockState === 'igneous' && nextState === 'metamorphic') setDidDirectMeta(true);
    if (process === 'melt') setDidMelt(true);
    setRockState(nextState);
    setLastRockProcess(process);
    setRockHistory((prev) => [...prev, nextState]);
    setExploredCycle(true);
  };

  const resetRockOrigin = (origin: RockStateId) => {
    setRockState(origin);
    setLastRockProcess(null);
    setRockHistory([origin]);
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
        '4. 在第 04 节 3D 地震带或俯冲模拟器中，>300 km 的深源地震集中出现在哪类边界？',
        '4. In Chapter 04’s global seismicity globe and subduction cutaway, where do deep-focus (>300 km) earthquakes occur?',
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
            '冷而脆的大洋板片斜插入地幔的汇聚俯冲带（贝尼奥夫带）',
            'Convergent subduction zones where cold, brittle oceanic slabs sink into the mantle (Wadati–Benioff zones)',
          ),
        },
        {
          id: 'interior',
          label: pickText(locale, '远离板块边界的稳定大陆腹地', 'Stable continental interiors far from plate margins'),
        },
      ],
      answer: 'subduction',
      explain: pickText(
        locale,
        '洋中脊炙热且薄，只发生浅源地震；唯有冷硬的大洋板片俯冲进入深部地幔，才能在 300–660 km 深度继续发生脆性破裂。',
        'Hot, thin mid-ocean ridges produce only shallow quakes; only cold subducting oceanic slabs remain brittle enough to rupture at 300–660 km depth.',
      ),
    },
    {
      id: 'q-time',
      chapterTag: pickText(locale, '05 · 地质年代', '05 · Geologic Time'),
      onReviewChapter: () => setChapterIdx(4),
      prompt: pickText(
        locale,
        '5. 在第 05 节地质年代表卡片中，哪一类生物因在寒武纪大爆发后演化极快、分布广，成为古生代经典标准化石？',
        '5. In Chapter 05’s geologic time gallery, which organism became a classic Paleozoic index fossil due to rapid evolution and wide distribution?',
      ),
      choices: [
        { id: 'trilobite', label: pickText(locale, '三叶虫（Trilobite）', 'Trilobite') },
        { id: 'mammoth', label: pickText(locale, '猛犸象（Woolly Mammoth）', 'Woolly Mammoth') },
        { id: 'trex', label: pickText(locale, '霸王龙（Tyrannosaurus rex）', 'Tyrannosaurus rex') },
      ],
      answer: 'trilobite',
      explain: pickText(
        locale,
        '三叶虫繁盛于古生代海洋（尤其寒武纪—奥陶纪），演化快、地理分布广且具硬壳易保存，是划分古生代地层的经典标准化石。',
        'Trilobites flourished across Paleozoic seas with hard exoskeletons and rapid species turnover, making them premier stratigraphic markers.',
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
        <>
          <p className="earth-question">
            {pickText(
              locale,
              '大气、海洋、生命与地表岩石如何连成一个动态系统？',
              'How do air, oceans, life, and surface rock link into one dynamic system?',
            )}
          </p>
          <div className="earth-prose-head">
            <h3>{pickText(locale, activeSphere.name, activeSphere.enName)}</h3>
            <span className="earth-prose-tag">{pickText(locale, activeSphere.driver, activeSphere.enDriver)}</span>
          </div>
          <p className="earth-conclusion">{pickText(locale, activeSphere.summary, activeSphere.enSummary)}</p>
          <div className="earth-facts-inline">
            <div>
              <span>{pickText(locale, '空间范围', 'Vertical Span')}</span>
              <strong>{pickText(locale, activeSphere.range, activeSphere.enRange)}</strong>
            </div>
            <div>
              <span>{pickText(locale, '模拟全球蒸发', 'Simulated Evap.')}</span>
              <strong>{evapRate} {pickText(locale, '千 km³/年', 'k km³/yr')}</strong>
            </div>
            <div>
              <span>{pickText(locale, '高山雪线海拔', 'Alpine Snowline')}</span>
              <strong>{snowlineM.toLocaleString()} m</strong>
            </div>
          </div>
          <div className="earth-side-controls">
            <div className="earth-side-buttons" role="group" aria-label={pickText(locale, '选择外部圈层', 'Select outer sphere')}>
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
            <div className="earth-water-bar" aria-label={pickText(locale, '全球水体储量比例', 'Global water reservoir share')}>
              <div className="earth-water-bar-track">
                <span className="is-ocean" style={{ width: '96.5%' }} />
                <span className="is-fresh" style={{ width: '3.5%' }} />
              </div>
              <div className="earth-water-bar-meta">
                <span>{pickText(locale, '海洋 96.5%', 'Oceans 96.5%')}</span>
                <span>{pickText(locale, '冰川与地下水 3.4% · 河湖 0.01%', 'Ice & GW 3.4% · Rivers 0.01%')}</span>
              </div>
            </div>
          </div>
        </>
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
          meta={pickText(locale, '3D 剖切 · 地震波对照', '3D Cutaway · Seismic Waves')}
          variant="globe"
        >
          <div className="earth-canvas-pane">
            <EarthCutaway3D activeLayer={layer} waveMode={waveMode} />
          </div>
        </ExhibitFrame>
      ),
      readout: () => (
        <>
          <p className="earth-question">
            {pickText(locale, '地震波怎样揭示地球内部的结构？', 'How do seismic waves reveal Earth’s hidden interior?')}
          </p>
          <div className="earth-prose-head">
            <h3>{pickText(locale, activeLayer.name, activeLayer.enName)}</h3>
          </div>
          <p className="earth-conclusion earth-conclusion--fixed">
            {pickText(locale, activeLayer.summary, activeLayer.enSummary)}
          </p>
          <div className="earth-facts-inline earth-facts-inline--fixed">
            <div>
              <span>{pickText(locale, '深度 / 厚度', 'Depth / Thickness')}</span>
              <strong>{pickText(locale, activeLayer.depth, activeLayer.enDepth)}</strong>
            </div>
            <div>
              <span>{pickText(locale, '物态', 'Physical State')}</span>
              <strong>{pickText(locale, activeLayer.state, activeLayer.enState)}</strong>
            </div>
          </div>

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
            <text x="190" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--earth-gutenberg)">2900</text>
            <text x="288" y="98" textAnchor="middle" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">5150</text>
            <text x="368" y="98" textAnchor="end" fontSize="13" fontFamily="var(--mono)" fill="var(--muted)">6371 km</text>
          </svg>

          <div className="earth-side-buttons" role="group" aria-label={pickText(locale, '地震波探测与液态外核假设对照', 'Seismic wave contrast: real liquid vs hypothetical solid core')}>
            {(
              [
                ['real-liquid', pickText(locale, 'P/S 波 · 真实液态外核', 'Real Liquid Outer Core')],
                ['hypo-solid', pickText(locale, '假设全固态地核', 'Hypothetical Solid Core')],
                ['off', pickText(locale, '隐藏射线', 'Hide Rays')],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                className="button compact"
                aria-pressed={waveMode === m}
                onClick={() => {
                  setWaveMode(m);
                  if (m === 'real-liquid' || m === 'hypo-solid') setFoundGutenberg(true);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <UiDisclosure
            className="earth-param-disclosure"
            summary={pickText(
              locale,
              '界面与波速参考（图中地壳厚度已放大，射线为示意）',
              'PREM Discontinuities & Velocities (crust exaggerated)',
            )}
          >
            <dl className="earth-param-grid">
              <div><dt>{pickText(locale, '莫霍面（33 km）', 'Moho (33 km)')}</dt><dd>Vp 6.5 → 8.1 km/s</dd></div>
              <div><dt>{pickText(locale, '古登堡面（2,891 km）', 'Gutenberg (2,891 km)')}</dt><dd>{pickText(locale, 'Vp 13.7 → 8.1 · Vs 消失', 'Vp 13.7 → 8.1 · Vs drops to 0')}</dd></div>
              <div><dt>{pickText(locale, '莱曼面（5,150 km）', 'Lehmann (5,150 km)')}</dt><dd>{pickText(locale, '液态外核 → 固态内核', 'Liquid outer → Solid inner core')}</dd></div>
            </dl>
          </UiDisclosure>
        </>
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
          '探索目标：为当前岩样选择下一步地质作用（试试让岩浆岩不经沉积直接变质）',
          'Goal: Pick the next geological process (try metamorphosing igneous rock directly without sedimentation)',
        ),
        done: exploredCycle && (didDirectMeta || rockHistory.length >= 4),
        doneLabel: pickText(
          locale,
          '已完成：岩石循环是非线性分支网络，而非单向死环',
          'Done: The rock cycle is a branching network, not a one-way loop',
        ),
      },
      canvas: () => (
        <RockCycleStage
          currentState={rockState}
          lastProcess={lastRockProcess}
          history={rockHistory}
          onApplyTransition={applyRockTransition}
          onSelectState={resetRockOrigin}
        />
      ),
      readout: () => (
        <>
          <p className="earth-question">
            {pickText(
              locale,
              '岩石循环一定要走完“岩浆岩→沉积岩→变质岩”单向死环吗？',
              'Must every rock follow a rigid one-way Igneous → Sedimentary → Metamorphic loop?',
            )}
          </p>
          <div className="earth-prose-head">
            <h3>{pickText(locale, activeRock.title, activeRock.enTitle)}</h3>
            <span className="earth-prose-tag">{pickText(locale, activeRock.tag, activeRock.enTag)}</span>
          </div>
          <p className="earth-conclusion">{pickText(locale, activeRock.summary, activeRock.enSummary)}</p>
          <div className="earth-side-controls earth-side-controls--rock">
            <div className="earth-side-buttons earth-rock-actions" role="group" aria-label={pickText(locale, '选择下一步地质作用', 'Choose next geological process')}>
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
            </div>
            <div className="earth-side-buttons earth-rock-origins" role="group" aria-label={pickText(locale, '切换岩石起点', 'Switch starting rock')}>
              {(
                [
                  ['magma', pickText(locale, '起点：岩浆', 'Start: Magma')],
                  ['igneous', pickText(locale, '起点：岩浆岩', 'Start: Igneous')],
                  ['sedimentary', pickText(locale, '起点：石灰岩', 'Start: Limestone')],
                ] as const
              ).map(([origin, label]) => (
                <button
                  key={origin}
                  type="button"
                  className="button compact"
                  aria-pressed={rockHistory[0] === origin && rockHistory.length === 1}
                  onClick={() => resetRockOrigin(origin)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <ul className="earth-inquiry-list" aria-label={pickText(locale, '本节探究任务', 'Inquiry checklist')}>
            <li className={didDirectMeta ? 'is-done' : undefined}>
              <span>{didDirectMeta ? '✓' : '○'}</span>
              {pickText(locale, '让岩浆岩不经沉积直接变质', 'Metamorphose igneous rock directly')}
            </li>
            <li className={didMelt ? 'is-done' : undefined}>
              <span>{didMelt ? '✓' : '○'}</span>
              {pickText(locale, '触发一次深埋重熔回到岩浆', 'Trigger deep remelting back to magma')}
            </li>
            <li className={rockHistory.length >= 4 ? 'is-done' : undefined}>
              <span>{rockHistory.length >= 4 ? '✓' : '○'}</span>
              {pickText(
                locale,
                `连续走出 3 步演化路径（${Math.min(3, Math.max(0, rockHistory.length - 1))}/3）`,
                `Trace a 3-step transformation path (${Math.min(3, Math.max(0, rockHistory.length - 1))}/3)`,
              )}
            </li>
          </ul>
          <figure className="earth-specimen-card earth-specimen-card--fixed">
            <img src={assetUrl(activeRock.specimenPhoto)} alt={specimenCaption} />
            <figcaption>{specimenCaption}</figcaption>
          </figure>
        </>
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
          '探索目标：开启「透视地幔」或切至「2.5D 造山剖面」，拖动滑条观察俯冲与碰撞',
          'Goal: Toggle Mantle X-Ray or switch to 2.5D Orogeny Cutaway to scrub subduction and collision',
        ),
        done: exploredPlates,
        doneLabel: pickText(
          locale,
          '已完成：观察了板块汇聚对地表与地下构造的影响',
          'Done: Explored how plate convergence reshapes trenches, arcs, and mountain roots',
        ),
      },
      canvas: () =>
        plateView === 'globe' ? (
          <ExhibitFrame
            code="04"
            title={pickText(locale, '全球地震带与板块边界', 'Global Seismicity & Plate Margins')}
            meta={pickText(locale, '3D 球面 · 震源深度', '3D Globe · Focal Depth')}
            variant="globe"
          >
            <div className="earth-canvas-pane">
              <EarthTectonics3D
                depthFilter={depthFilter}
                showBoundaries={showBoundaries}
                xray={xray}
              />
            </div>
          </ExhibitFrame>
        ) : (
          <SubductionSim mode={tectonicMode} subductionPct={subductionPct} />
        ),
      readout: () => (
        <>
          <p className="earth-question">
            {pickText(
              locale,
              '大洋板块俯冲与大陆板块碰撞，分别怎样重塑海沟、火山与高山？',
              'How do oceanic subduction and continental collision sculpt trenches, volcanic arcs, and high mountains?',
            )}
          </p>
          <div className="earth-prose-head">
            <h3>
              {plateView === 'globe'
                ? pickText(locale, '3D 全球地震带与板块边界', '3D Global Seismicity & Plates')
                : tectonicMode === 'subduction'
                  ? pickText(locale, '安第斯洋陆俯冲', 'Andean Oceanic Subduction')
                  : pickText(locale, '喜马拉雅 70 Ma 碰撞造山剖面', 'Himalayan 70 Ma Collision')}
            </h3>
          </div>
          <p className="earth-conclusion">
            {plateView === 'globe'
              ? pickText(
                  locale,
                  '无需画出边界线，全球 150 余例地震点群本身就会勾勒出环太平洋火环、洋中脊与喜马拉雅带。',
                  'Even without drawn boundary lines, 150+ plotted earthquakes naturally trace the Ring of Fire, mid-ocean ridges, and Alpine–Himalayan belt.',
                )
              : tectonicMode === 'subduction'
                ? pickText(
                    locale,
                    '拖动推进深度，观察冷硬大洋板片斜插地幔、海沟加深、板片脱水促使地幔楔部分熔融，形成火山弧与贝尼奥夫带深源地震。',
                    'Scrub slab depth to watch a cold oceanic plate bend into the mantle, deepening the trench and triggering flux melting beneath the volcanic arc.',
                  )
                : pickText(
                    locale,
                    '从 7,000 万年前推进至今日，观察特提斯洋闭合、地壳加厚与海相化石抬升。年代与高度为教学示意。',
                    'Scrub from 70 Ma to present as the Tethys Ocean closes, crustal roots thicken, and marine ammonites ride thrust folds to alpine summits.',
                  )}
          </p>
          {plateView === 'subduction' &&
            (tectonicMode === 'subduction' ? (
              <div className="earth-facts-inline">
                <div>
                  <span>{pickText(locale, '海沟深度', 'Trench Depth')}</span>
                  <strong>-{trenchDepthKm} km</strong>
                </div>
                <div>
                  <span>{pickText(locale, '大陆造山抬升', 'Arc Uplift')}</span>
                  <strong>+{upliftMeters.toLocaleString()} m</strong>
                </div>
                <div>
                  <span>{pickText(locale, '火山弧状态', 'Volcanic Arc')}</span>
                  <strong>
                    {volcProg < 0.1
                      ? pickText(locale, '尚未触发', 'Dormant')
                      : volcProg < 0.5
                        ? pickText(locale, '岩浆上涌成长', 'Magma Rising')
                        : pickText(locale, '高耸喷发期', 'Active Eruption')}
                  </strong>
                </div>
              </div>
            ) : (
              <div className="earth-facts-inline">
                <div>
                  <span>{pickText(locale, '地质时钟', 'Geologic Clock')}</span>
                  <strong>
                    {himalayaMa === 0 ? pickText(locale, '0 Ma（今日）', '0 Ma (Present)') : `${himalayaMa} Ma`}
                  </strong>
                </div>
                <div>
                  <span>{pickText(locale, '菊石化石海拔', 'Ammonite Elev.')}</span>
                  <strong>{fossilElevM >= 0 ? `+${fossilElevM.toLocaleString()} m` : `${fossilElevM.toLocaleString()} m`}</strong>
                </div>
                <div>
                  <span>{pickText(locale, '高原地壳厚度', 'Crustal Thickness')}</span>
                  <strong>{crustRootKm} km</strong>
                </div>
              </div>
            ))}
          <div className="earth-side-controls">
            <div className="earth-side-buttons" role="group" aria-label={pickText(locale, '切换板块视图', 'Switch plate view')}>
              <button
                type="button"
                className="button compact"
                aria-pressed={plateView === 'globe'}
                onClick={() => setPlateView('globe')}
              >
                {pickText(locale, '3D 全球地震带', '3D Seismicity Globe')}
              </button>
              <button
                type="button"
                className="button compact"
                aria-pressed={plateView === 'subduction'}
                onClick={() => {
                  setPlateView('subduction');
                  setExploredPlates(true);
                }}
              >
                {pickText(locale, '2.5D 造山剖面', '2.5D Orogeny Cutaway')}
              </button>
            </div>

            {plateView === 'globe' ? (
              <>
                <div className="earth-side-buttons" role="group" aria-label={pickText(locale, '按震源深度筛选', 'Filter by focal depth')}>
                  {(
                    [
                      ['all', pickText(locale, '全部震源', 'All Depths')],
                      ['shallow', pickText(locale, '浅源 <70 km', 'Shallow <70 km')],
                      ['mid', pickText(locale, '中源 70–300 km', 'Mid 70–300 km')],
                      ['deep', pickText(locale, '深源 >300 km', 'Deep >300 km')],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      className="button compact"
                      aria-pressed={depthFilter === key}
                      onClick={() => {
                        setDepthFilter(key);
                        if (key === 'deep') setExploredPlates(true);
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="earth-side-buttons">
                  <button
                    type="button"
                    className="button compact"
                    aria-pressed={xray}
                    onClick={() => {
                      setXray((v) => !v);
                      setExploredPlates(true);
                    }}
                  >
                    {xray ? pickText(locale, '透视地幔：开', 'Mantle X-Ray: On') : pickText(locale, '透视地幔：关', 'Mantle X-Ray: Off')}
                  </button>
                  <button
                    type="button"
                    className="button compact"
                    aria-pressed={showBoundaries}
                    onClick={() => setShowBoundaries((v) => !v)}
                  >
                    {showBoundaries
                      ? pickText(locale, '板块边界线：显', 'Plate Borders: On')
                      : pickText(locale, '板块边界线：隐', 'Plate Borders: Off')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="earth-side-buttons" role="group" aria-label={pickText(locale, '切换 2.5D 构造场景', 'Switch tectonic mode')}>
                  <button
                    type="button"
                    className="button compact"
                    aria-pressed={tectonicMode === 'subduction'}
                    onClick={() => setTectonicMode('subduction')}
                  >
                    {pickText(locale, '洋陆俯冲（安第斯）', 'Subduction (Andes)')}
                  </button>
                  <button
                    type="button"
                    className="button compact"
                    aria-pressed={tectonicMode === 'collision'}
                    onClick={() => {
                      setTectonicMode('collision');
                      setExploredPlates(true);
                    }}
                  >
                    {pickText(locale, '陆陆碰撞（喜马拉雅）', 'Collision (Himalaya)')}
                  </button>
                </div>
                <TactileSlider
                  label={
                    tectonicMode === 'subduction'
                      ? pickText(locale, '板片俯冲推进深度', 'Subducting Slab Depth')
                      : pickText(locale, '地质演进时钟（70 Ma → 0 Ma）', 'Geologic Clock (70 Ma → 0 Ma)')
                  }
                  min={10}
                  max={100}
                  step={1}
                  value={subductionPct}
                  valueText={
                    tectonicMode === 'subduction'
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
              </>
            )}

            {(plateView === 'globe' || tectonicMode === 'subduction') && (
              <div className="earth-quake-legend" aria-hidden="true">
                <span><i className="is-shallow" />{pickText(locale, '浅源 <70 km', 'Shallow <70 km')}</span>
                <span><i className="is-mid" />{pickText(locale, '中源 70–300 km', 'Mid 70–300 km')}</span>
                <span><i className="is-deep" />{pickText(locale, '深源 >300 km', 'Deep >300 km')}</span>
              </div>
            )}
          </div>
        </>
      ),
    },

    /* --------------------------- 05 卡片式地质年代 --------------------------- */
    {
      id: 'geologic-time',
      code: '05',
      title: pickText(locale, '地质年代', 'Geologic Time'),
      mission: {
        prompt: pickText(
          locale,
          '探索目标：点击下方 5 张地质年代生物卡，观察地球从叠层石到第四纪的演化历程',
          'Goal: Browse the 5 era cards below from Precambrian stromatolites to the Quaternary',
        ),
        done: exploredTime,
        doneLabel: pickText(
          locale,
          '已完成：标准化石是划分地质年代最直观的“时间印章”',
          'Done: Index fossils serve as intuitive time-stamps across Earth’s 4.56 Ga history',
        ),
      },
      canvas: () => (
        <ExhibitFrame
          code="05"
          title={pickText(locale, activeEra.era, activeEra.enEra)}
          meta={`${activeEra.span} · ${pickText(locale, '代表古生物', 'Index Organism')}`}
          variant="gallery"
          footer={
            <div className="earth-era-strip" role="group" aria-label={pickText(locale, '卡片式地质年代表', 'Geologic time cards')}>
              {GEO_ERA_CARDS.map((card, idx) => {
                const isSel = idx === eraIdx;
                return (
                  <button
                    key={card.id}
                    type="button"
                    className={`earth-era-thumb${isSel ? ' is-active' : ''}`}
                    aria-pressed={isSel}
                    onClick={() => {
                      setEraIdx(idx);
                      setExploredTime(true);
                    }}
                  >
                    <img src={assetUrl(card.image)} alt="" aria-hidden="true" />
                    <span className="earth-era-thumb-meta">
                      <strong>{pickText(locale, card.organism.split('与')[0], card.organismEn.split('&')[0].trim())}</strong>
                      <em>{card.span.split('–')[0].trim()} Ma</em>
                    </span>
                  </button>
                );
              })}
            </div>
          }
        >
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
              <span className="earth-era-en">{activeEra.organismEn}</span>
            </figcaption>
          </figure>
        </ExhibitFrame>
      ),
      readout: () => (
        <>
          <p className="earth-question">
            {pickText(
              locale,
              '45.6 亿年地球史中，每个时代由哪些标志性生命刻下印记？',
              'Which signature organisms mark each chapter of Earth’s 4.56-billion-year history?',
            )}
          </p>
          <div className="earth-prose-head">
            <h3>{pickText(locale, activeEra.era, activeEra.enEra)}</h3>
            <span className="earth-prose-tag">{pickText(locale, activeEra.subEra, activeEra.enSubEra)}</span>
          </div>
          <p className="earth-conclusion">{pickText(locale, activeEra.summary, activeEra.enSummary)}</p>
          <div className="earth-facts-inline">
            <div>
              <span>{pickText(locale, '年代跨度', 'Time Span')}</span>
              <strong>{activeEra.span}</strong>
            </div>
            <div>
              <span>{pickText(locale, '代表生物', 'Signature Life')}</span>
              <strong>{pickText(locale, activeEra.organism, activeEra.organismEn)}</strong>
            </div>
            <div>
              <span>{pickText(locale, '典型环境', 'Environment')}</span>
              <strong>{pickText(locale, activeEra.environment, activeEra.enEnvironment)}</strong>
            </div>
          </div>
          <div className="earth-side-controls">
            <TactileSlider
              label={pickText(locale, '沿地质年代表滑动', 'Scrub Geologic Timeline')}
              min={0}
              max={GEO_ERA_CARDS.length - 1}
              step={1}
              value={eraIdx}
              valueText={pickText(locale, activeEra.era, activeEra.enEra)}
              onChange={(v) => {
                setEraIdx(v);
                setExploredTime(true);
              }}
            />
          </div>
        </>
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
