import type { StratifiedLayerItem, StratifiedPresetId } from '../types.ts';

export const DEFAULT_TERRAIN_ELEVATIONS: readonly number[] = [
  120, 148, 182, 235, 290, 260, 215, 245, 275, 220, 175,
];

export interface TerrainLosResult {
  elevations: number[];
  stepDistM: number;
  totalDistM: number;
  observerIdx: number;
  targetIdx: number;
  observerHeightM: number;
  observerTopElev: number;
  targetElev: number;
  totalAscentM: number;
  totalDescentM: number;
  maxSlopePct: number;
  visible: boolean;
  blockingIdx: number | null;
  minClearanceM: number;
  sightlineZ: Array<number | null>;
}

/**
 * Exact terrain longitudinal profile and Line-of-Sight (LOS) visibility calculation.
 */
export function computeTerrainProfileLos(
  rawElevations: readonly number[],
  stepDistM: number,
  observerIdx: number,
  targetIdx: number,
  observerHeightM: number,
): TerrainLosResult {
  const elevations =
    rawElevations.length >= 5 ? [...rawElevations] : [...DEFAULT_TERRAIN_ELEVATIONS];
  const n = elevations.length;
  const step = Math.max(10, Math.min(500, stepDistM));
  const obs = Math.max(0, Math.min(n - 1, Math.round(observerIdx)));
  let tgt = Math.max(0, Math.min(n - 1, Math.round(targetIdx)));
  if (tgt === obs) tgt = obs === n - 1 ? n - 2 : obs + 1;
  const obsH = Math.max(0, Math.min(80, observerHeightM));

  let totalAscentM = 0;
  let totalDescentM = 0;
  let maxSlopePct = 0;
  for (let i = 1; i < n; i++) {
    const dz = elevations[i] - elevations[i - 1];
    if (dz > 0) totalAscentM += dz;
    else totalDescentM += -dz;
    const slopePct = (Math.abs(dz) / step) * 100;
    if (slopePct > maxSlopePct) maxSlopePct = slopePct;
  }

  const observerTopElev = elevations[obs] + obsH;
  const targetElev = elevations[tgt];
  const lo = Math.min(obs, tgt);
  const hi = Math.max(obs, tgt);
  const span = Math.max(1, hi - lo);

  const sightlineZ: Array<number | null> = Array(n).fill(null);
  let visible = true;
  let blockingIdx: number | null = null;
  let minClearanceM = Infinity;

  for (let i = lo; i <= hi; i++) {
    const t = Math.abs(i - obs) / span;
    const zLos = observerTopElev + (targetElev - observerTopElev) * t;
    sightlineZ[i] = zLos;
    if (i !== obs && i !== tgt) {
      const clearance = zLos - elevations[i];
      if (clearance < minClearanceM) {
        minClearanceM = clearance;
      }
      if (clearance < -1e-6 && blockingIdx === null) {
        visible = false;
        blockingIdx = i;
      }
    }
  }

  if (!Number.isFinite(minClearanceM)) {
    minClearanceM = 0;
  }

  return {
    elevations,
    stepDistM: step,
    totalDistM: (n - 1) * step,
    observerIdx: obs,
    targetIdx: tgt,
    observerHeightM: obsH,
    observerTopElev,
    targetElev,
    totalAscentM,
    totalDescentM,
    maxSlopePct,
    visible,
    blockingIdx,
    minClearanceM,
    sightlineZ,
  };
}

export const STRATIFIED_PRESETS: Record<
  StratifiedPresetId,
  { title: string; axisNote: string; layers: readonly StratifiedLayerItem[] }
> = {
  earth_interior: {
    title: '地球内部圈层剖面',
    axisNote: '深度（0 → 6,371 km）',
    layers: [
      { name: '地壳 (Crust)', depthLabel: '0–33 km', thickness: 1, summary: '硅铝/硅镁质刚性表层，底界为莫霍界面。', tone: 'ochre' },
      { name: '上地幔（含软流层）', depthLabel: '33–660 km', thickness: 1.5, summary: '橄榄岩为主，软流层具塑性流变，驱动板块运动。', tone: 'terracotta' },
      { name: '下地幔', depthLabel: '660–2,891 km', thickness: 2, summary: '高压钙钛矿相固体硅酸盐，底界为古登堡界面。', tone: 'slate' },
      { name: '外核（液态铁镍）', depthLabel: '2,891–5,150 km', thickness: 1.8, summary: '横波（S 波）无法穿透，液态对流激发地球磁场。', tone: 'cobalt' },
      { name: '内核（固态铁镍）', depthLabel: '5,150–6,371 km', thickness: 1.4, summary: '超高压下呈固态，纵波（P 波）在此明显增速。', tone: 'teal' },
    ],
  },
  soil_horizons: {
    title: '典型自然土壤发生层剖面',
    axisNote: '地表向下（O → R 层）',
    layers: [
      { name: 'O 层（有机质层）', depthLabel: '0–5 cm', thickness: 0.9, summary: '枯枝落叶与腐殖质富集，生物活动最旺盛。', tone: 'moss' },
      { name: 'A 层（腐殖质表土层）', depthLabel: '5–25 cm', thickness: 1.3, summary: '有机质与矿物质混合，色暗疏松，淋溶作用显著。', tone: 'teal' },
      { name: 'E 层（淋溶层）', depthLabel: '25–45 cm', thickness: 1.1, summary: '黏粒、铁铝氧化物被下渗水淋失，色调较浅。', tone: 'slate' },
      { name: 'B 层（淀积层）', depthLabel: '45–90 cm', thickness: 1.7, summary: '承接上层淋溶而来的黏粒与铁铝氧化物，质地较紧实。', tone: 'ochre' },
      { name: 'C / R 层（母质与基岩）', depthLabel: '> 90 cm', thickness: 1.6, summary: '半风化碎屑母质向下过渡为未风化基岩。', tone: 'terracotta' },
    ],
  },
  atmosphere_layers: {
    title: '地球大气垂直分层结构',
    axisNote: '海拔高度（向上递增）',
    layers: [
      { name: '热层 (Thermosphere)', depthLabel: '85–500 km', thickness: 1.3, summary: '吸收太阳极紫外辐射，气温随高度急升，含电离层（影响 GNSS 延迟）。', tone: 'cobalt' },
      { name: '中间层 (Mesosphere)', depthLabel: '50–85 km', thickness: 1.2, summary: '气温随高度骤降至约 -90°C，流星多在此烧蚀。', tone: 'slate' },
      { name: '平流层 (Stratosphere)', depthLabel: '12–50 km', thickness: 1.5, summary: '臭氧吸收紫外线致逆温增暖，气流平稳，适合民航巡航。', tone: 'teal' },
      { name: '对流层 (Troposphere)', depthLabel: '0–12 km', thickness: 1.8, summary: '集中约 75% 大气质量与几乎全部水汽，产生云雨天气与对流层延迟。', tone: 'moss' },
    ],
  },
  geologic_strata: {
    title: '沉积地层层序与不整合剖面',
    axisNote: '由新到老（上新下老律）',
    layers: [
      { name: '第四纪冲积松散层', depthLabel: '0–15 m', thickness: 1.1, summary: '最新沉积砂砾与黏土，常含浅层孔隙地下水。', tone: 'moss' },
      { name: '新近纪砂岩层', depthLabel: '15–60 m', thickness: 1.4, summary: '交错层理发育，渗透性好，常构成优质含水层。', tone: 'ochre' },
      { name: '古近纪泥页岩（隔水层）', depthLabel: '60–110 m', thickness: 1.3, summary: '细粒致密，具明显水平层理，阻隔上下水力联系。', tone: 'slate' },
      { name: '中生代灰岩基底', depthLabel: '> 110 m', thickness: 1.7, summary: '碳酸盐岩易发育岩溶溶洞，与上覆层间常见沉积不整合面。', tone: 'cobalt' },
    ],
  },
};
