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
  - GNSS focus: circles 测距交会、bands 有界误差(独立示例 tolerance 1..10)、cluster 聚簇、ellipse 主轴、dop 精度因子。inherit:true 沿用上图。
  - GNSS 模式：satAngles(3–6 个从右逆时针方向角 0..359°)、rangeSigmaM(0.5–10)、clockBiasM(-20..20)
  - 精度靶心：biasX/biasY(-30..30)、spreadSigma(2..22)
- 最小示例：
{"primitiveId":"survey_gnss_geometry","props":{"mode":"gnss_trilateration_dop","satAngles":[25,115,205,295],"rangeSigmaM":2,"clockBiasM":6}}`,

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

  concept_flow_card: `# concept_flow_card（地学/GIS 概念对照与阶段演化图板）
- 证据层：structured-primitive（开发态自动衔接本地 KB 术语/易错/关系）
- props 字段：
  - mode: "compare" | "pipeline"（单模式只传对应数组，不传另一侧，自动隐藏切换 Tab）
  - topic?: 简短副主题（≤28字，可省略以免与卡片 title 重复）
  - compare 传 items（2–3 项）：{name, badge?, rows: [{label, value}]}（2–4 行，按学科自定义维度）
  - pipeline 传 steps（2–6 项）：{title, summary?, rows: [{label, value}], askPrompt?}；summary≤20字单行预览；rows 为 2–3 行学科维度（地质/自然演化用「触发条件/关键过程/地质结果」，GIS流程用「输入数据/处理步骤/输出成果」，严禁对自然过程写「算子/输入/输出」）；activeStep: 0 起
- 最小示例：
{"primitiveId":"concept_flow_card","props":{"mode":"pipeline","steps":[{"title":"1. 湿热沼泽繁盛","summary":"高大石松类高速固碳","rows":[{"label":"环境条件","value":"低纬度湿热沼泽"},{"label":"关键过程","value":"植物快速生长与大量落叶"},{"label":"阶段结果","value":"丰富有机质来源"}]},{"title":"2. 缺氧堆积泥炭","summary":"水体缺氧抑制分解","rows":[{"label":"环境条件","value":"滞水缺氧沼泽底床"},{"label":"关键过程","value":"细菌分解受抑、遗体埋藏"},{"label":"阶段结果","value":"形成巨厚泥炭层"}]}]}}`,
};

export function getGisPrimitiveGuide(id: GisPrimitiveId): string {
  return GIS_PRIMITIVE_GUIDES[id];
}
