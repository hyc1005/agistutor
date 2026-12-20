import type { EarthLayerId } from './earth-3d';
import type { OuterSphereId, RockStateId } from './earth-interactive-stages';

/* -------------------------------------------------------------------------- */
/* 01 · 地球外部圈层数据                                                       */
/* -------------------------------------------------------------------------- */
export const OUTER_SPHERES: readonly {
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
    id: 'cycle',
    name: '整体循环', enName: 'Water cycle',
    range: '海洋、陆地与大气', enRange: 'Ocean, land and air',
    driver: '太阳辐射与重力', enDriver: 'Solar energy and gravity',
    summary: '阳光让海水蒸发。水汽随风到达陆地，凝结后形成降水。水沿河流或地下通道回到海洋。',
    enSummary: 'Evaporation and transpiration return water to the air. Precipitation feeds rivers and groundwater flowing back to the ocean.',
  },
  {
    id: 'atmosphere',
    name: '大气圈',
    enName: 'Atmosphere',
    range: '对流层约 12 km',
    enRange: 'Surface to ~100 km (troposphere ~12 km)',
    driver: '水汽输送与降水',
    enDriver: 'Solar radiation + pressure gradients',
    summary: '湿润的空气沿山坡上升，遇冷后水汽凝结。迎风坡因此更容易下雨。',
    enSummary: 'The gaseous envelope surrounding Earth; clouds, rainfall, wind, and moisture transport concentrate within the lowest troposphere.',
  },
  {
    id: 'hydrosphere',
    name: '水圈',
    enName: 'Hydrosphere',
    range: '海洋占 96.5% · 淡水 2.5%',
    enRange: 'Oceans 96.5% · Freshwater 2.5%',
    driver: '蒸发与径流',
    enDriver: 'Solar evaporation + gravity runoff',
    summary: '雨水汇入河流，也会渗入地下。河流侵蚀岩石，在下游堆积泥沙。',
    enSummary: 'Liquid, frozen, and vapor water form a continuous hydrologic cycle that sculpts valleys, deltas, and sedimentary basins.',
  },
  {
    id: 'biosphere',
    name: '生物圈',
    enName: 'Biosphere',
    range: '海下 ~10 km 至高空 ~10 km',
    enRange: '~10 km below sea to ~10 km aloft',
    driver: '根系吸水与蒸腾',
    enDriver: 'Photosynthesis + biogeochemical cycles',
    summary: '根系从土壤吸水。水沿茎到达叶片，再从气孔散入空气。',
    enSummary: 'Spans the lower atmosphere, oceans, and upper crust — oxygenating the air, sequestering carbon, and accelerating rock weathering.',
  },
  {
    id: 'lithosphere',
    name: '岩石圈表层',
    enName: 'Upper Lithosphere',
    range: '土壤与近地表岩层',
    enRange: 'Soil and shallow rock',
    driver: '下渗与风化',
    enDriver: 'Weathering & erosion + tectonic uplift',
    summary: '雨水沿岩石的孔隙和裂隙渗入地下。地表径流把风化产生的碎屑带向下游。',
    enSummary: 'The solid crustal substrate where air and water drive physical fragmentation and chemical weathering into soils and sediments.',
  },
];

/* -------------------------------------------------------------------------- */
/* 02 · 地球内部圈层数据（附 PREM 参考模型纵/横波速参考）                           */
/* -------------------------------------------------------------------------- */
export const EARTH_LAYERS: readonly {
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
    summary: '地壳是地球最外层的固体薄壳。大洋地壳通常比大陆地壳薄。',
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
    summary: '纵波穿过莫霍面时，速度从约 6.5 km/s 增至约 8.1 km/s。这里是地壳和地幔的分界。',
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
    summary: '地幔约占地球体积的 84%。地幔岩石虽然是固体，却能在漫长的时间里缓慢流动。',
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
    summary: '古登堡面上方是固态地幔，下方是液态外核。',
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
    summary: '外核主要由液态铁和镍组成。导电的液态金属持续流动，产生地球的主磁场。',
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
    summary: '内核温度超过 5,000 °C。巨大的压力让铁和镍仍然保持固态。',
    enSummary: 'Despite temperatures above 5,000 °C, crushing lithostatic pressure above 330 GPa locks iron–nickel into a dense solid sphere.',
  },
];

/* -------------------------------------------------------------------------- */
/* 03 · 岩石圈物质循环（严守冷却速率与原岩—变质岩血统对应）                      */
/* -------------------------------------------------------------------------- */
export const ROCK_STATE_INFO: Record<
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
    title: '岩浆',
    enTitle: 'Magma (Silicate Melt)',
    tag: '三大岩类之源',
    enTag: 'Parent melt',
    summary: '地下岩石部分熔融，形成岩浆。岩浆冷却得越慢，晶体通常就长得越大。',
    enSummary: 'Partial melting in the upper mantle creates silicate melt; cooling rate controls whether fine extrusive or coarse intrusive rock crystallizes.',
  },
  igneous: {
    title: '岩浆岩（火成岩）',
    enTitle: 'Igneous Rock',
    tag: '喷出快冷 vs 侵入缓冷',
    enTag: 'Extrusive vs Intrusive',
    summary: '同一种玄武质岩浆在地表快速冷却，可形成细粒的玄武岩。在地下缓慢冷却，则可形成粗粒的辉长岩。',
    enSummary: 'Crystallized from magma: rapid surface cooling yields fine basalt while slow deep cooling grows coarse gabbro; it can metamorphose directly.',
  },
  sediment: {
    title: '松散碎屑沉积物',
    enTitle: 'Clastic Sediment',
    tag: '外动力风化搬运产物',
    enTag: 'Weathered clasts',
    summary: '岩石风化后产生碎屑。流水、风或冰川把碎屑搬到别处，逐渐堆积起来。',
    enSummary: 'Exposed rock weathers and erodes into gravel, sand, and mud that compact and cement into clastic sedimentary rock.',
  },
  sedimentary: {
    title: '沉积岩',
    enTitle: 'Sedimentary Rock',
    tag: '碎屑成岩 / 化学碳酸盐',
    enTag: 'Clastic / Carbonate',
    summary: '沙粒压实、胶结后可形成砂岩。浅海中的碳酸盐沉积物可形成石灰岩。',
    enSummary: 'Compacted clasts form sandstone/shale while shallow marine precipitation forms limestone; deep burial drives metamorphism before melting.',
  },
  metamorphic: {
    title: '变质岩',
    enTitle: 'Metamorphic Rock',
    tag: '原岩决定变质产物',
    enTag: 'Protolith-controlled',
    summary: '岩石在高温或高压下发生变化，仍保持固态。石灰岩可以变成大理岩，部分岩浆岩可以变成片麻岩。',
    enSummary: 'Solid-state recrystallization: silicate igneous/clastic protoliths form foliated gneiss, whereas carbonate limestone recrystallizes into marble.',
  },
};
