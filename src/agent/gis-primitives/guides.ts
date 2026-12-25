import type { GisPrimitiveId } from './types.ts';

export const GIS_PRIMITIVE_GUIDES: Record<GisPrimitiveId, string> = {
  raster_grid_inspector: `# raster_grid_inspector（栅格像元与邻域算子）
- 证据层：local-authoritative（前端精确计算并返回真值）
- props 字段：
  - mode: "d8_hydrology" | "terrain_slope_aspect" | "focal_kernel" | "map_algebra"
  - preset: "valley" | "confluence" | "ridge" | "flat"
  - kernel（focal_kernel 时）: "mean" | "gaussian" | "sobel_x" | "laplacian" | "median"
  - algebraOp（map_algebra 时）: "weighted_sum" | "difference" | "reclassify" | "ndvi_grid"
  - cellSize: 1–100（米，默认 30）；riverThreshold: 2–20（默认 7）；focusRow/focusCol: 0–6；weightA: 0–1
- 最小示例：
{"primitiveId":"raster_grid_inspector","props":{"mode":"d8_hydrology","preset":"confluence","riverThreshold":7}}`,

  spatial_geometry_lab: `# spatial_geometry_lab（矢量叠加、DE-9IM 拓扑与 PostGIS 空间 SQL）
- 证据层：local-authoritative（前端精确算面积、九交矩阵与 BBox/精确两阶段过滤）
- props 字段：
  - mode: "overlay_ops" | "de9im_topology" | "spatial_sql_filter"
  - overlayOp: "intersection" | "union" | "difference" | "sym_difference" | "clip" | "buffer"
  - bufferRadius: 5–35（默认 16）
  - de9imRelation: "disjoint"|"touches"|"crosses"|"within"|"contains"|"overlaps"|"equals"|"covers"
  - sqlPredicate: "ST_Intersects" | "ST_Within" | "ST_DWithin"；sqlStage: "bbox_filter" | "exact_refine"
  - queryX/queryY: 15–75；querySize: 16–45；dwithinDist: 4–28
- 最小示例：
{"primitiveId":"spatial_geometry_lab","props":{"mode":"spatial_sql_filter","sqlPredicate":"ST_Intersects","sqlStage":"bbox_filter"}}`,

  spectral_band_lab: `# spectral_band_lab（遥感光谱曲线、波段合成与光谱指数）
- 证据层：local-authoritative（内置 8 类典型地物光谱库，实时算 RGB 合成色与 NDVI/NDWI/NDBI）
- props 字段：
  - targets: 1–4 项数组，枚举 "healthy_veg"|"stressed_veg"|"clear_water"|"turbid_water"|"dry_soil"|"wet_soil"|"urban"|"snow_ice"
  - redChannel / greenChannel / blueChannel: "blue"|"green"|"red"|"nir"|"swir1"|"swir2"（标准假彩色：nir/red/green）
  - indexKind: "NDVI" | "NDWI" | "NDBI"
  - customRed / customNir: 0.02–0.90；showAtmosphere: boolean
- 最小示例：
{"primitiveId":"spectral_band_lab","props":{"targets":["healthy_veg","clear_water","dry_soil"],"redChannel":"nir","greenChannel":"red","blueChannel":"green","indexKind":"NDVI"}}`,

  survey_gnss_geometry: `# survey_gnss_geometry（水准路线平差、GNSS 交会/GDOP 与精度靶心）
- 证据层：local-authoritative（前端精确解算闭合差、改正数、(H^T H)^-1 DOP 与 RMSE）
- props 字段：
  - mode: "leveling_traverse" | "gnss_trilateration_dop" | "precision_accuracy_target"
  - 水准模式：startElev(-500..5000)、targetEndElev、closedLoop(boolean)、stations(2–5项 {from,to,backsight,foresight,distKm})
  - GNSS 模式：satAngles(3–6 个方位角 0..359°)、rangeSigmaM(0.5–10)、clockBiasM(-20..20)
  - 精度靶心：biasX/biasY(-30..30)、spreadSigma(2..22)
- 最小示例：
{"primitiveId":"survey_gnss_geometry","props":{"mode":"gnss_trilateration_dop","satAngles":[25,115,215,305],"rangeSigmaM":2,"clockBiasM":6}}`,

  choropleth_classifier: `# choropleth_classifier（专题分级设色与直方图断点）
- 证据层：local-authoritative（前端精确算等间距、分位数、Fisher-Jenks 自然断点与 GVF 拟合优度）
- props 字段：
  - dataset: "skewed_income" | "urban_density" | "bimodal_rain"
  - method: "equal_interval" | "quantile" | "jenks" | "std_dev"
  - classes: 3–7（默认 5）
  - ramp: "teal" | "ochre" | "cobalt" | "diverging"
  - customValues?: 6–32 个有限数值；unitLabel?: 单位字符串
- 最小示例：
{"primitiveId":"choropleth_classifier","props":{"dataset":"skewed_income","method":"jenks","classes":5,"ramp":"teal"}}`,

  spatial_structure_stepper: `# spatial_structure_stepper（空间索引、图最短路径与数据结构步进）
- 证据层：local-authoritative（前端确定性生成完整步进轨迹）
- props 字段：
  - mode: "quadtree" | "rtree" | "dijkstra" | "bfs_dfs" | "linear_heap"
  - step: 0 起步进索引（超界自动裁剪至末步）
  - quadCapacity: 1–3；traversalKind: "bfs"|"dfs"；linearKind: "stack"|"queue"|"min_heap"；blockFastEdge: boolean
- 最小示例：
{"primitiveId":"spatial_structure_stepper","props":{"mode":"dijkstra","step":2,"blockFastEdge":false}}`,

  profile_cross_section: `# profile_cross_section（地形纵断面/通视线与地学分层剖面）
- 证据层：terrain_profile 为 local-authoritative（精确算坡度与 LOS 通视遮挡）；stratified_layers 为 structured-primitive
- props 字段：
  - mode: "terrain_profile" | "stratified_layers"
  - 地形模式：elevations(5–14 个高程米数)、stepDistM(10–500)、observerIdx/targetIdx、observerHeightM(0–80)
  - 分层模式：stratifiedPreset: "earth_interior"|"soil_horizons"|"atmosphere_layers"|"geologic_strata"、selectedLayerIdx(0–5)
- 最小示例：
{"primitiveId":"profile_cross_section","props":{"mode":"terrain_profile","observerIdx":0,"targetIdx":9,"observerHeightM":15}}`,

  concept_flow_card: `# concept_flow_card（GIS / 地学概念对照与处理流水线）
- 证据层：structured-primitive（结构化教学骨架，开发态自动衔接本地 KB 术语/易错/关系）
- props 字段：
  - mode: "compare" | "pipeline"（单模式只传对应数组，不传另一侧，自动隐藏切换 Tab）
  - topic: 简短主题（≤28字）
  - compare 时传 items（2–3 项）：{name, badge?, rows: [{label, value}]}（每项 2–4 行，按学科自定义维度标签：如岩石/地貌用「成因环境/结构构造/判别要点」，空间算法用「核心原理/适用场景/易错边界」；兼容旧字段）
  - pipeline 时传 steps（2–6 项）：{title, input, operator, output, askPrompt?}；activeStep: 0 起
- 最小示例：
{"primitiveId":"concept_flow_card","props":{"mode":"compare","topic":"生物碎屑石灰岩 vs 大理岩","items":[{"name":"生物碎屑石灰岩","badge":"沉积岩","rows":[{"label":"成因环境","value":"浅海碳酸盐沉积固结"},{"label":"结构构造","value":"可见生物碎屑与层理"},{"label":"判别要点","value":"稀盐酸剧烈起泡"}]},{"name":"大理岩","badge":"变质岩","rows":[{"label":"成因环境","value":"石灰岩受热/区域变质重结晶"},{"label":"结构构造","value":"等粒变晶结构、块状构造"},{"label":"判别要点","value":"糖粒状断口、稀盐酸起泡"}]}]}}`,
};

export function getGisPrimitiveGuide(id: GisPrimitiveId): string {
  return GIS_PRIMITIVE_GUIDES[id];
}
