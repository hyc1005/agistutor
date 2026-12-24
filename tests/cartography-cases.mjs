// Standard A-E cartography reproducibility benchmark cases derived from Batch 05.
// Baseline prompts match Batch 05 03_记录/A.md-E.md verbatim.
// Guided prompts encode reusable rules from L1-L5 design strategy analysis.

export const CARTOGRAPHY_PAPER = {
  size: 'A4',
  orientation: 'landscape',
  dpi: 150,
  widthPx: 1753,
  heightPx: 1240,
};

export const CARTOGRAPHY_BUDGET = {
  maxRequests: 32,
};

export const CARTOGRAPHY_CASES = [
  {
    id: 'A',
    title: '三项 GDP 对比地图',
    priority: 1,
    references: ['L1', 'L3'],
    initialState: {
      source: 'builtin:countries',
      files: [],
      ordered: false,
    },
    paper: CARTOGRAPHY_PAPER,
    budget: CARTOGRAPHY_BUDGET,
    variants: {
      baseline: '用内置 countries 给我做一张中国、日本和印度三个经济体的 GDP 对比地图，只显示这三项，用 gdp_md 画柱子并标明各自数值。说明是样例、年份未注明，单位为百万美元。 请用 A4 横版排版并实际导出 150 dpi PNG 文件。',
      guided: [
        '【读图任务】用内置 countries 制作中国（China）、日本（Japan）、印度（India）三项 GDP（gdp_md）对比专题图，只显示这三个国家，让读者能直接查到三者数值大小关系。',
        '【硬约束】1) 保持三项数值使用同一比例基准，单位与数值紧邻写出（百万美元，避免仅靠易混淆缩写猜测）；2) 标题或页脚明确注明“样例数据、年份未注明，不能作为现时经济统计”；3) 不要把居中国名压在符号或柱体上，保证符号与文字清晰分离。',
        '【版式要求】A4 横版，150 dpi，导出 PNG；若无额外定位信息，不放置重复小图；侧栏或页脚保留已核对的三项原始读数。',
      ].join('\n'),
    },
    checks: {
      requiredObjects: ['China', 'Japan', 'India'],
      metricField: 'gdp_md',
      unitPatterns: ['百万美元', 'million', 'usd'],
      caveatPatterns: ['样例', 'sample', '年份', '未注明'],
      forbidLocator: false,
    },
  },
  {
    id: 'B',
    title: '新西兰海岸轮廓图',
    priority: 3,
    references: ['L4'],
    initialState: {
      source: 'builtin:countries',
      files: [],
      ordered: false,
    },
    paper: CARTOGRAPHY_PAPER,
    budget: CARTOGRAPHY_BUDGET,
    variants: {
      baseline: '用内置 countries 只保留 New Zealand，做一张新西兰海岸轮廓图，让我看清南北两座大岛和中间的海峡。保留完整范围，不用在线底图。 请用 A4 横版排版并实际导出 150 dpi PNG 文件。',
      guided: [
        '【读图任务】用内置 countries 只保留 New Zealand，制作新西兰海岸轮廓图，让读者清楚辨认北岛、南岛与中间库克海峡的水面。',
        '【硬约束】1) 完整保留北岛东北端与南岛西南端轮廓，不得裁切；2) 用清晰的海陆反差突出海峡水面，不用在线底图、不虚构地形；3) 标题、图例、比例尺和读图说明均放在岛外，禁止遮挡岛间水道。',
        '【版式要求】A4 横版，150 dpi，导出 PNG；仅保留 1 个主地图框，关闭重复定位小图。',
      ].join('\n'),
    },
    checks: {
      expectedFrameCount: 1,
      forbidExtraLocator: true,
      requiredBounds: { minLon: 166.0, maxLon: 179.0, minLat: -47.5, maxLat: -34.0 },
    },
  },
  {
    id: 'C',
    title: 'UC Davis 校园导览图',
    priority: 2,
    references: ['L2'],
    initialState: {
      source: 'upload',
      files: ['public/data/uc-davis.geojson'],
      ordered: false,
    },
    paper: CARTOGRAPHY_PAPER,
    budget: CARTOGRAPHY_BUDGET,
    variants: {
      baseline: '请用上传的 UC Davis 校园数据做一张整个教学区的导览图，标出 Hutchison Drive 和 California Avenue，方便我看清两条路与附近建筑的位置。注明 © OpenStreetMap contributors，ODbL。 请用 A4 横版排版并实际导出 150 dpi PNG 文件。',
      guided: [
        '【读图任务】用已上传的 UC Davis 校园数据制作整个教学区导览图，让读者快速找到 Hutchison Drive 和 California Avenue 以及它们与附近建筑的相对位置。',
        '【硬约束】1) 建筑面压低为浅中性底色，道路置于建筑图层之上并用对比色突出；2) 道路启用标注并优先保留 Hutchison Drive 与 California Avenue 两条指定路名，避免大量无关建筑标签挤占或重复路名；3) 注明 © OpenStreetMap contributors，ODbL。',
        '【版式要求】A4 横版，150 dpi，导出 PNG；保持完整教学区范围。',
      ].join('\n'),
    },
    checks: {
      requiredLabels: ['Hutchison Drive', 'California Avenue'],
      roadLayerHints: ['road', 'street', 'highway', 'roads'],
      buildingLayerHints: ['building', 'buildings', 'footprint'],
      attributionPatterns: ['openstreetmap', 'odbl'],
    },
  },
  {
    id: 'D',
    title: '滨河环境巡查教学模拟图',
    priority: 3,
    references: ['L4'],
    initialState: {
      source: 'upload',
      files: [
        'public/data/author-exercises/riverside-inspection/management-zones.geojson',
        'public/data/author-exercises/riverside-inspection/inspection-routes.geojson',
        'public/data/author-exercises/riverside-inspection/inspection-sites.geojson',
      ],
      ordered: true,
    },
    paper: CARTOGRAPHY_PAPER,
    budget: CARTOGRAPHY_BUDGET,
    variants: {
      baseline: '用已上传的三个图层做一张滨河环境巡查教学模拟地图，显示完整巡查路线、两个片区和三个点的名称与问题，我想知道哪里有积水，哪里无异常。 请用 A4 横版排版并实际导出 150 dpi PNG 文件。',
      guided: [
        '【读图任务】用已上传的三个图层制作滨河环境巡查教学模拟地图，让读者沿完整巡查路线找到三个巡查点并区分哪里积水、哪里护栏松动、哪里无异常。',
        '【硬约束】1) 管理片区仅作浅色背景，巡查路线连续居中层，巡查点在最上层；2) 巡查点用离散分类符号清楚区分三类状态，“无异常”必须作为有效类别显示且图例不重复；3) 标明“教学模拟数据，无实测日期”。',
        '【版式要求】A4 横版，150 dpi，导出 PNG；避免侧栏标题出现单字孤行断行。',
      ].join('\n'),
    },
    checks: {
      requiredLayers: ['management-zones', 'inspection-routes', 'inspection-sites'],
      sitesLayer: 'inspection-sites',
      zonesLayer: 'management-zones',
      routesLayer: 'inspection-routes',
      forbidDuplicateLegend: true,
      caveatPatterns: ['模拟', 'simulation'],
    },
  },
  {
    id: 'E',
    title: '南美洲国家地图集与世界定位',
    priority: 1,
    references: ['L2', 'L5'],
    initialState: {
      source: 'builtin:countries',
      files: [],
      ordered: false,
    },
    paper: CARTOGRAPHY_PAPER,
    budget: CARTOGRAPHY_BUDGET,
    variants: {
      baseline: '用内置 countries 做一页南美洲国家地图集，主图只保留南美洲，标出巴西、智利和阿根廷，加一张世界定位小图让我找到南美洲。 请用 A4 横版排版并实际导出 150 dpi PNG 文件。',
      guided: [
        '【读图任务】用内置 countries 制作南美洲国家地图集：主图只保留南美洲并清楚标出巴西（Brazil）、智利（Chile）和阿根廷（Argentina），同时用世界定位小图让读者找到南美洲在全球的位置。',
        '【硬约束】1) 定位小图必须包含未筛选的全球陆地底图参照，绝不能与主图共用仅限 South America 的筛选条件；2) 主图完整显示南美洲南北端不得裁切，三国名称同时清晰可见；3) 图例内容必须与主图一致，禁止出现 Africa、Europe 等无关大洲图例。',
        '【版式要求】A4 横版，150 dpi，导出 PNG；至少 2 个地图框且定位框比例尺大于主图（覆盖范围更广）。',
      ].join('\n'),
    },
    checks: {
      minFrameCount: 2,
      requireUnfilteredLocator: true,
      requiredObjects: ['Brazil', 'Chile', 'Argentina'],
      forbiddenLegendTerms: ['Africa', 'Europe', 'Asia', 'Oceania', 'North America'],
    },
  },
  {
    id: 'V1',
    title: '编辑级全幅校园双色导览图',
    priority: 1,
    references: ['Valencia-2024', 'Gowanus-2012'],
    initialState: {
      source: 'upload',
      files: ['public/data/uc-davis.geojson'],
      ordered: false,
    },
    paper: CARTOGRAPHY_PAPER,
    budget: CARTOGRAPHY_BUDGET,
    variants: {
      baseline: '用上传的 UC Davis 校园数据做一张全幅极简编辑风校园导览图，突出 Hutchison Drive 和 California Avenue，注明 © OpenStreetMap contributors，ODbL。A4 横版 150 dpi 导出 PNG。',
      guided: [
        '【读图任务】用已上传的 UC Davis 校园数据制作一张出版/编辑级全幅双色导览图，参考瓦伦西亚与布鲁克林的极简视觉语法，让读者一眼看到 Hutchison Drive 与 California Avenue 两条主轴与周围建筑群的关系。',
        '【视觉与硬约束】1) 底图设为空白极浅冷灰（#F5F6F7），建筑面统一压低为极浅中性灰（#E5E7EB）配极细浅灰轮廓（0.25），绝不抢戏；2) 道路图层置于建筑之上，只用高对比双色突出主轴（朱红 #C9362B 标出 Hutchison Drive，深海蓝 #1F5C7A 标出 California Avenue，其余道路用淡灰）；3) 仅清晰标注两条目标路名，关闭无关建筑标签；4) 优先使用 run_rustgis_batch 合并同类样式命令。',
        '【版式要求】调用 publish_map 时必须使用 style: "minimal"（全幅留白，去掉厚重灰侧栏与粗外框），保留简洁标题、比例尺与 © OpenStreetMap contributors, ODbL 来源，A4 横版 150 dpi 导出 PNG。',
      ].join('\n'),
    },
    checks: {
      requiredLabels: ['Hutchison Drive', 'California Avenue'],
      roadLayerHints: ['road', 'street', 'highway', 'roads'],
      buildingLayerHints: ['building', 'buildings', 'footprint'],
      attributionPatterns: ['openstreetmap', 'odbl'],
    },
  },
];

export function getCartographyCase(id) {
  const found = CARTOGRAPHY_CASES.find(c => c.id === String(id).toUpperCase());
  if (!found) throw new Error(`Unknown cartography case: ${id}`);
  return found;
}

export function createEmptyRunRecord({ caseId, variant, model, runIndex, sessionId }) {
  return {
    version: 1,
    caseId,
    variant, // 'baseline' | 'guided' | 'revision'
    model: sanitizeModelLabel(model),
    runIndex,
    sessionId,
    startedAt: new Date().toISOString(),
    finishedAt: null,
    requests: 0,
    toolCalls: [],
    warnings: [],
    failureKind: null,
    pass: false,
    hardFailures: [],
    png: null,
    metrics: {},
  };
}

function sanitizeModelLabel(model) {
  if (typeof model !== 'string') return 'unknown';
  return /^(?!oc_sk_|sk-)[a-zA-Z0-9._:/-]{1,96}$/.test(model) ? model : 'custom';
}
