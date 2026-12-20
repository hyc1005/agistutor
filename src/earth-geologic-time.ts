type TimeUnit = {
  id: string;
  group: 'precambrian' | 'paleozoic' | 'mesozoic' | 'cenozoic';
  shortName: string;
  baseMa: string;
  icsColor: string;
  era: string;
  enEra?: string;
  subEra: string;
  enSubEra?: string;
  organism: string;
  organismEn?: string;
  environment: string;
  enEnvironment?: string;
  summary: string;
  enSummary?: string;
  image: string;
};

// ICS v2024/12, youngest first. Each younger boundary is the next unit’s base.
const units: readonly TimeUnit[] = [
  {
    id: 'quaternary',
    group: 'cenozoic',
    shortName: '第四纪',
    baseMa: '2.58',
    icsColor: '#f9f97f',
    era: '新生代 · 第四纪',
    enEra: 'Cenozoic · Quaternary',
    subEra: '冰期旋回与人类纪元',
    enSubEra: 'Ice ages & Homo sapiens',
    organism: '猛犸象与智人',
    organismEn: 'Woolly Mammoth & Homo sapiens',
    environment: '青藏隆升 · 冰期—间冰期旋回',
    enEnvironment: 'Tibetan uplift · Glacial cycles',
    summary: '冰川反复进退，改变了许多地区的地貌。智人约在 30 万年前出现。',
    enSummary: 'Tibetan uplift reshaped Asian monsoons while Quaternary glaciations carved modern landscapes; Homo sapiens appeared ~300 ka ago.',
    image: 'data/geo-time/05-cenozoic.jpg',
  },
  {
    id: 'neogene',
    group: 'cenozoic',
    shortName: '新近纪',
    baseMa: '23.04',
    icsColor: '#ffe619',
    era: '新生代 · 新近纪',
    subEra: '草原扩张',
    organism: '古马类与长鼻类',
    environment: '开阔草原与疏林',
    summary: '气候逐渐变凉，许多地区的草原扩张。三趾马等食草动物在开阔环境中繁盛。',
    image: 'data/geo-time/neogene.webp',
  },
  {
    id: 'paleogene',
    group: 'cenozoic',
    shortName: '古近纪',
    baseMa: '66.00',
    icsColor: '#fd9a52',
    era: '新生代 · 古近纪',
    subEra: '哺乳动物辐射演化',
    organism: '早期马类',
    environment: '始新世温暖森林',
    summary: '白垩纪末大灭绝后，哺乳动物迅速分化。始新世早期，小型马类在森林中采食嫩叶。',
    image: 'data/geo-time/paleogene.webp',
  },
  {
    id: 'cretaceous',
    group: 'mesozoic',
    shortName: '白垩纪',
    baseMa: '143.1',
    icsColor: '#7fc64e',
    era: '中生代 · 白垩纪',
    enEra: 'Mesozoic · Cretaceous',
    subEra: '高海平面 · 66.0 Ma 撞击界线',
    enSubEra: 'High sea level · K–Pg impact',
    organism: '菊石与被子植物',
    organismEn: 'Ammonites & Flowering Plants',
    environment: '广海白垩沉积 · K–Pg 界线',
    enEnvironment: 'Chalk seas · K–Pg boundary',
    summary: '海平面较高，许多浅海里积起厚厚的白垩层。约 6,600 万年前，小行星撞击地球。',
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
    organism: '恐龙与银杏苏铁林',
    organismEn: 'Dinosaurs & Gymnosperms',
    environment: '大西洋初张 · 温暖温室气候',
    enEnvironment: 'Atlantic rifting · Greenhouse',
    summary: '泛大陆逐渐裂开，大西洋开始扩张。温暖的陆地上，恐龙和裸子植物繁盛。',
    enSummary: 'Pangaea began rifting open as warm ice-free greenhouse climates supported dinosaurs and vast conifer forests.',
    image: 'data/geo-time/04-mesozoic.jpg',
  },
  {
    id: 'triassic',
    group: 'mesozoic',
    shortName: '三叠纪',
    baseMa: '251.902',
    icsColor: '#812b92',
    era: '中生代 · 三叠纪',
    subEra: '生态恢复与恐龙出现',
    organism: '早期恐龙与针叶树',
    environment: '泛大陆季节性河谷',
    summary: '二叠纪末大灭绝后，陆地生态系统逐渐恢复。晚三叠世的河谷中出现了早期恐龙。',
    image: 'data/geo-time/triassic.webp',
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
    organism: '异齿龙与裸子植物',
    organismEn: 'Dimetrodon & Early Conifers',
    environment: '泛大陆干旱红层 · 大火成岩省',
    enEnvironment: 'Arid Pangaea · Siberian Traps',
    summary: '各大陆拼合成泛大陆。二叠纪末，地球经历了已知规模最大的生物大灭绝。',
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
    organism: '巨脉蜻蜓与鳞木蕨林',
    organismEn: 'Meganeura & Giant Ferns',
    environment: '热带沼泽 · 大气含氧 ~35%',
    enEnvironment: 'Tropical wetlands · ~35% O₂',
    summary: '湿热的沼泽里长着大片森林。埋在地下的植物遗体后来形成了煤层。',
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
    subEra: '鱼类时代 · 森林兴起',
    enSubEra: 'Age of Fishes & Land Flora',
    organism: '邓氏鱼与提塔利克鱼',
    organismEn: 'Dunkleosteus & Tiktaalik',
    environment: '河口浅滩 · 维管植物成林',
    enEnvironment: 'Coastal estuaries · First forests',
    summary: '海洋里出现了多种有颌鱼类。陆地上，维管植物开始形成森林。',
    enSummary: 'Jawed fishes diversified while lobe-finned fish approached land and vascular plants built Earth’s earliest forests.',
    image: 'data/geo-time/02b-devonian.jpg',
  },
  {
    id: 'silurian',
    group: 'paleozoic',
    shortName: '志留纪',
    baseMa: '443.1',
    icsColor: '#b3e1b6',
    era: '古生代 · 志留纪',
    subEra: '早期维管植物',
    organism: '海蝎与早期陆生植物',
    environment: '浅水海岸与湿润陆地',
    summary: '海蝎在浅水环境中活动。陆地上出现了低矮的维管植物，分叉的茎顶端长有孢子囊。',
    image: 'data/geo-time/silurian.webp',
  },
  {
    id: 'ordovician',
    group: 'paleozoic',
    shortName: '奥陶纪',
    baseMa: '486.85',
    icsColor: '#009270',
    era: '古生代 · 奥陶纪',
    subEra: '海洋生物多样化',
    organism: '直壳头足类与海百合',
    environment: '浅海陆棚',
    summary: '海洋生物在奥陶纪大幅分化。直壳头足类在水中游动，海百合和腕足动物生活在海底。',
    image: 'data/geo-time/ordovician.webp',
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
    organism: '三叶虫',
    organismEn: 'Trilobite',
    environment: '温暖陆表浅海 · 硬壳动物兴起',
    enEnvironment: 'Warm shelf seas · Biomineralization',
    summary: '许多动物类群在这一时期迅速分化。三叶虫等动物长出了容易保存为化石的硬壳。',
    enSummary: 'Major animal phyla emerged rapidly with mineralized shells, marking the onset of the Phanerozoic fossil record.',
    image: 'data/geo-time/02-trilobite.jpg',
  },
  {
    id: 'precambrian',
    group: 'precambrian',
    shortName: '前寒武纪',
    baseMa: '4567',
    icsColor: '#f74370',
    era: '前寒武纪（冥古·太古·元古宙）',
    enEra: 'Precambrian',
    subEra: '大氧化事件 · 占地球史 88%',
    enSubEra: 'Great Oxidation · 88% of history',
    organism: '叠层石与蓝藻',
    organismEn: 'Stromatolites & Cyanobacteria',
    environment: '原始海洋 · 大气由还原转富氧',
    enEnvironment: 'Early oceans · Oxygenation',
    summary: '微生物席一层层捕获沉积物，形成叠层石。蓝藻通过光合作用释放氧气。',
    enSummary: 'Photosynthetic cyanobacterial mats trapped carbonate into stromatolites, oxygenating Earth’s atmosphere and oceans.',
    image: 'data/geo-time/01-stromatolite.jpg',
  },
];

export const GEO_ERA_CARDS = units.map((unit, index) => {
  const top = units[index - 1]?.baseMa ?? '0';
  return {
    ...unit,
    enEra: unit.enEra ?? unit.era,
    enSubEra: unit.enSubEra ?? unit.subEra,
    organismEn: unit.organismEn ?? unit.organism,
    enEnvironment: unit.enEnvironment ?? unit.environment,
    enSummary: unit.enSummary ?? unit.summary,
    span: unit.baseMa + ' – ' + top + ' Ma',
    topMa: Number(top),
  };
});
export type Era = typeof GEO_ERA_CARDS[number];
export const earthAge = Number(GEO_ERA_CARDS[GEO_ERA_CARDS.length - 1].baseMa);
export const timeGroups = (['precambrian', 'paleozoic', 'mesozoic', 'cenozoic'] as const).map(id => {
  const members = GEO_ERA_CARDS.filter(unit => unit.group === id);
  const oldest = members[members.length - 1];
  return {
    id, label: { precambrian: '前寒武纪', paleozoic: '古生代', mesozoic: '中生代', cenozoic: '新生代' }[id],
    color: { precambrian: '#f74370', paleozoic: '#99c08d', mesozoic: '#67c5ca', cenozoic: '#f2f91d' }[id],
    startRow: GEO_ERA_CARDS.indexOf(members[0]) + 1,
    members,
    count: members.length,
    oldest,
    percent: (Number(oldest.baseMa) - members[0].topMa) / earthAge * 100,
  };
});

const overviews = {
  paleozoic: {
    subEra: '海洋繁盛与生命登陆',
    organism: '三叶虫、鱼类与早期四足动物',
    environment: '浅海、煤沼与泛大陆',
    summary: '从寒武纪到二叠纪，海洋动物多样化，陆地上逐渐出现森林和脊椎动物。二叠纪末大灭绝标志着古生代结束。',
  },
  mesozoic: {
    subEra: '恐龙兴盛与泛大陆裂解',
    organism: '恐龙、菊石与早期鸟类',
    environment: '泛大陆裂解与海洋扩张',
    summary: '三叠纪出现早期恐龙，侏罗纪大型恐龙繁盛，白垩纪被子植物广泛扩展。白垩纪末大灭绝结束了中生代。',
  },
  cenozoic: {
    subEra: '哺乳动物多样化',
    organism: '古马类、长鼻类与人类',
    environment: '气候变凉与冰期旋回',
    summary: '古近纪哺乳动物迅速分化，新近纪许多地区草原扩张，第四纪多次经历冰期与间冰期的交替。',
  },
};

export function timeSelection(id: string) {
  const period = GEO_ERA_CARDS.find(unit => unit.id === id);
  if (period) return period;
  const group = timeGroups.find(item => item.id === id);
  if (!group || group.id === 'precambrian') {
    return GEO_ERA_CARDS.find(unit => unit.id === 'cambrian') ?? GEO_ERA_CARDS[0];
  }
  const info = overviews[group.id];
  const topMa = group.members[0].topMa;
  const baseMa = group.oldest.baseMa;
  return {
    ...info, id, group: group.id, members: group.members, baseMa, topMa,
    era: group.label, enEra: group.label, enSubEra: info.subEra, enSummary: info.summary,
    organismEn: info.organism, enEnvironment: info.environment,
    span: baseMa + ' – ' + topMa + ' Ma',
  };
}

export type TimeSelection = ReturnType<typeof timeSelection>;
