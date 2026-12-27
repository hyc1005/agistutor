import { gnssSummary, isGnssFocus } from './gnss-lesson.ts';
import {
  CHOROPLETH_DATASETS,
  classifyValues,
} from './math/choropleth.ts';
import {
  computeSpatialSqlFilter,
  computeVectorOverlay,
  DE9IM_SPECS,
} from './math/geometry.ts';
import {
  computeTerrainProfileLos,
  DEFAULT_TERRAIN_ELEVATIONS,
  STRATIFIED_PRESETS,
} from './math/profile.ts';
import {
  computeD8Preset,
  computeFocalKernel,
  computeHornSlopeAspect,
  computeMapAlgebra,
} from './math/raster.ts';
import {
  computeSpectralIndex,
  interpretNdvi,
  SPECTRAL_TARGETS,
} from './math/spectral.ts';
import {
  generateDijkstraSteps,
  generateLinearHeapSteps,
  generateQuadtreeSteps,
  generateRtreeSteps,
  generateTraversalSteps,
} from './math/structures.ts';
import {
  computeGnssDop, UNIFORM_FOUR,
  computeLevelingTraverse,
  computePrecisionAccuracy,
  DEFAULT_LEVELING_STATIONS,
} from './math/survey-gnss.ts';
import {
  GIS_PRIMITIVE_IDS,
  type ChoroplethClassifierProps,
  type ChoroplethDatasetId,
  type ChoroplethRampId,
  type ClassificationMethod,
  type ConceptCompareItem,
  type ConceptCompareRow,
  type ConceptFlowCardProps,
  type ConceptFlowMode,
  type ConceptPipelineStep,
  type De9imRelationKind,
  type FocalKernelKind,
  type GisPrimitiveId,
  type GisPrimitivePropsMap,
  type GisPrimitiveSpec,
  type LevelingStationInput,
  type MapAlgebraOp,
  type OverlayOpKind,
  type PrimitivePropAdjustment,
  type ProfileCrossSectionProps,
  type ProfileMode,
  type RasterGridInspectorProps,
  type RasterInspectorMode,
  type RasterPresetId,
  type SpatialGeometryLabProps,
  type SpatialGeometryMode,
  type SpatialSqlPredicate,
  type SpatialStructureStepperProps,
  type SpectralBandId,
  type SpectralBandLabProps,
  type SpectralIndexKind,
  type SpectralTargetId,
  type StratifiedLayerItem,
  type StratifiedPresetId,
  type StructureStepperMode,
  type SurveyGnssGeometryProps,
  type SurveyGnssMode,
} from './types.ts';

export { GIS_PRIMITIVE_IDS };

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function toFinite(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

function roundTo(v: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(v * f) / f;
}

function trimText(raw: unknown, maxChars: number, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const s = raw.trim();
  if (!s) return fallback;
  return Array.from(s).slice(0, maxChars).join('');
}

function pickEnum<T extends string>(raw: unknown, valid: readonly T[], fallback: T): T {
  if (typeof raw === 'string') {
    const norm = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
    for (const v of valid) {
      if (v.toLowerCase() === norm || v === raw.trim()) return v;
    }
  }
  return fallback;
}

/* ── 1. raster_grid_inspector ────────────────────────────────────────────── */
const RASTER_MODES: readonly RasterInspectorMode[] = [
  'd8_hydrology',
  'terrain_slope_aspect',
  'focal_kernel',
  'map_algebra',
];
const RASTER_PRESETS: readonly RasterPresetId[] = ['valley', 'confluence', 'ridge', 'flat'];
const FOCAL_KINDS: readonly FocalKernelKind[] = ['mean', 'gaussian', 'sobel_x', 'laplacian', 'median'];
const ALGEBRA_OPS: readonly MapAlgebraOp[] = ['weighted_sum', 'difference', 'reclassify', 'ndvi_grid'];

const rasterGridSpec: GisPrimitiveSpec<'raster_grid_inspector'> = {
  id: 'raster_grid_inspector',
  title: '栅格像元与邻域算子检视器',
  getEvidenceTier: () => 'local-authoritative',
  propHints: {
    mode: 'd8_hydrology|terrain_slope_aspect|focal_kernel|map_algebra',
    preset: 'valley|confluence|ridge|flat',
    kernel: 'mean|gaussian|sobel_x|laplacian|median',
    algebraOp: 'weighted_sum|difference|reclassify|ndvi_grid',
    cellSize: '1–100',
    riverThreshold: '2–20',
    reclassThreshold: '95–135',
    focusRow: '0–6',
    focusCol: '0–6',
    weightA: '0–1',
  },
  validateAndNormalize(raw): RasterGridInspectorProps {
    const o = raw ?? {};
    return {
      mode: pickEnum(o.mode, RASTER_MODES, 'd8_hydrology'),
      preset: pickEnum(o.preset, RASTER_PRESETS, 'confluence'),
      kernel: pickEnum(o.kernel, FOCAL_KINDS, 'mean'),
      algebraOp: pickEnum(o.algebraOp, ALGEBRA_OPS, 'weighted_sum'),
      cellSize: Math.round(clamp(toFinite(o.cellSize, 30), 1, 100)),
      riverThreshold: Math.round(clamp(toFinite(o.riverThreshold, 7), 2, 20)),
      reclassThreshold: Math.round(clamp(toFinite(o.reclassThreshold, 112), 95, 135)),
      focusRow: Math.round(clamp(toFinite(o.focusRow, 3), 0, 6)),
      focusCol: Math.round(clamp(toFinite(o.focusCol, 3), 0, 6)),
      weightA: roundTo(clamp(toFinite(o.weightA, 0.6), 0, 1), 2),
    };
  },
  computeGroundTruthSummary(p): string {
    const { label, grid, d8 } = computeD8Preset(p.preset);
    if (p.mode === 'd8_hydrology') {
      let riverCells = 0;
      for (const row of d8.cells) {
        for (const cell of row) {
          if (cell.acc >= p.riverThreshold) riverCells += 1;
        }
      }
      const focus = d8.cells[p.focusRow][p.focusCol];
      return `D8 流向与汇流累积（${label}，7×7 栅格）：最大汇流累积量 = ${d8.maxAcc}，阈值 ≥ ${p.riverThreshold} 提取河道像元 ${riverCells} 个，洼地 ${d8.sinks.length} 个；像元 (${p.focusRow},${p.focusCol}) 高程 ${focus.elev} m、D8 编码 ${focus.code}、累积量 ${focus.acc}。`;
    }
    if (p.mode === 'terrain_slope_aspect') {
      const sa = computeHornSlopeAspect(grid, p.cellSize);
      const cell = sa[p.focusRow][p.focusCol];
      return `Horn 3×3 地形坡度与坡向（${label}，像元分辨率 ${p.cellSize} m）：焦点像元 (${p.focusRow},${p.focusCol}) 坡度 = ${cell.slopeDeg.toFixed(2)}°（${cell.slopePct.toFixed(1)}%），坡向 = ${cell.aspectDeg < 0 ? '平地（无确定坡向）' : `${cell.aspectDeg.toFixed(1)}° ${cell.aspectLabel}`}。`;
    }
    if (p.mode === 'focal_kernel') {
      const res = computeFocalKernel(grid, p.kernel, p.focusRow, p.focusCol);
      return `3×3 邻域卷积滤波（${res.spec.label}，${label}）：像元 (${p.focusRow},${p.focusCol}) 原始值 = ${grid[p.focusRow][p.focusCol]}，滤波输出 = ${res.focusOutput.toFixed(2)}。`;
    }
    const alg = computeMapAlgebra(grid, p.algebraOp, p.weightA, p.reclassThreshold);
    return `栅格地图代数（${alg.formulaLabel}）：输出范围 [${alg.minOut.toFixed(2)}, ${alg.maxOut.toFixed(2)}]，均值 ${alg.meanOut.toFixed(2)}，满足高值/条件像元 ${alg.passCount}/49 个；焦点 (${p.focusRow},${p.focusCol}) 输出 = ${alg.output[p.focusRow][p.focusCol].toFixed(2)}。`;
  },
  extractGroundingText(p): string {
    return `数字高程模型 DEM 栅格数据 坡度 坡向 D8 流向 汇流累积量 像元 地图代数 ${p.mode}`;
  },
};

/* ── 2. spatial_geometry_lab ─────────────────────────────────────────────── */
const GEOM_MODES: readonly SpatialGeometryMode[] = ['overlay_ops', 'de9im_topology', 'spatial_sql_filter'];
const OVERLAY_OPS: readonly OverlayOpKind[] = ['intersection', 'union', 'difference', 'sym_difference', 'clip', 'buffer'];
const DE9IM_RELS: readonly De9imRelationKind[] = [
  'disjoint',
  'touches',
  'crosses',
  'within',
  'contains',
  'overlaps',
  'equals',
  'covers',
];
const SQL_PREDS: readonly SpatialSqlPredicate[] = ['ST_Intersects', 'ST_Within', 'ST_DWithin'];

const spatialGeometrySpec: GisPrimitiveSpec<'spatial_geometry_lab'> = {
  id: 'spatial_geometry_lab',
  title: '矢量叠加、拓扑与空间 SQL 实验室',
  getEvidenceTier: () => 'local-authoritative',
  propHints: {
    mode: 'overlay_ops|de9im_topology|spatial_sql_filter',
    overlayOp: 'intersection|union|difference|sym_difference|clip|buffer',
    bufferRadius: '5–35',
    de9imRelation: 'disjoint|touches|crosses|within|contains|overlaps|equals|covers',
    sqlPredicate: 'ST_Intersects|ST_Within|ST_DWithin',
    sqlStage: 'bbox_filter|exact_refine',
    queryX: '15–75',
    queryY: '15–75',
    querySize: '16–45',
    dwithinDist: '4–28',
  },
  validateAndNormalize(raw): SpatialGeometryLabProps {
    const o = raw ?? {};
    return {
      mode: pickEnum(o.mode, GEOM_MODES, 'spatial_sql_filter'),
      overlayOp: pickEnum(o.overlayOp, OVERLAY_OPS, 'intersection'),
      bufferRadius: Math.round(clamp(toFinite(o.bufferRadius, 16), 5, 35)),
      de9imRelation: pickEnum(o.de9imRelation, DE9IM_RELS, 'overlaps'),
      sqlPredicate: pickEnum(o.sqlPredicate, SQL_PREDS, 'ST_Intersects'),
      sqlStage: o.sqlStage === 'bbox_filter' ? 'bbox_filter' : 'exact_refine',
      queryX: Math.round(clamp(toFinite(o.queryX, 46), 15, 75)),
      queryY: Math.round(clamp(toFinite(o.queryY, 44), 15, 75)),
      querySize: Math.round(clamp(toFinite(o.querySize, 26), 16, 45)),
      dwithinDist: Math.round(clamp(toFinite(o.dwithinDist, 10), 4, 28)),
    };
  },
  computeGroundTruthSummary(p): string {
    if (p.mode === 'overlay_ops') {
      const res = computeVectorOverlay(p.overlayOp, p.bufferRadius);
      if (p.overlayOp === 'clip') {
        return `矢量叠加分析（${res.opLabel}）：原线长 ${(res.totalLineLength ?? 0).toFixed(1)} m，被边界 B 裁剪后保留 ${(res.clippedLength ?? 0).toFixed(1)} m。${res.attributeNote}`;
      }
      return `矢量叠加分析（${res.opLabel}）：图层 A 面积 ${res.areaA} m²，图层 B 面积 ${res.areaB} m²，输出几何面积 = ${res.resultArea.toFixed(1)} m²。${res.attributeNote}`;
    }
    if (p.mode === 'de9im_topology') {
      const spec = DE9IM_SPECS[p.de9imRelation];
      const code = spec.matrix.flat().join('');
      const truePreds = Object.entries(spec.predicates)
        .filter(([, ok]) => ok)
        .map(([k]) => k)
        .join('、');
      return `DE-9IM 九交模型（${spec.label}）：矩阵编码 ${code}；成立谓词：${truePreds}。${spec.note}`;
    }
    const ev = computeSpatialSqlFilter(p.queryX, p.queryY, p.querySize, p.sqlPredicate, p.dwithinDist);
    return `PostGIS 两阶段空间过滤（${p.sqlPredicate}，查询框中心 (${p.queryX},${p.queryY}) 边长 ${p.querySize}）：第 1 阶段 GiST 外包框（MBR）粗筛命中 ${ev.bboxCandidates}/6 个候选，第 2 阶段精确几何过滤保留 ${ev.exactMatches} 个结果（剔除 ${ev.falsePositives} 个外包框假阳性）。`;
  },
  extractGroundingText(p): string {
    return `矢量数据 叠加分析 缓冲区 裁剪 空间索引 空间查询 拓扑关系 ${p.sqlPredicate}`;
  },
};

/* ── 3. spectral_band_lab ────────────────────────────────────────────────── */
const TARGET_IDS: readonly SpectralTargetId[] = [
  'healthy_veg',
  'stressed_veg',
  'clear_water',
  'turbid_water',
  'dry_soil',
  'wet_soil',
  'urban',
  'snow_ice',
];
const BAND_IDS: readonly SpectralBandId[] = ['blue', 'green', 'red', 'nir', 'swir1', 'swir2'];
const INDEX_KINDS: readonly SpectralIndexKind[] = ['NDVI', 'NDWI', 'NDBI'];

const spectralBandSpec: GisPrimitiveSpec<'spectral_band_lab'> = {
  id: 'spectral_band_lab',
  title: '遥感光谱曲线与波段合成实验室',
  getEvidenceTier: () => 'local-authoritative',
  propHints: {
    targets: '1–4 项地物枚举',
    redChannel: 'blue|green|red|nir|swir1|swir2',
    greenChannel: 'blue|green|red|nir|swir1|swir2',
    blueChannel: 'blue|green|red|nir|swir1|swir2',
    view: 'curve|compare|index',
    indexKind: 'NDVI|NDWI|NDBI',
    customRed: '0.02–0.90',
    customNir: '0.02–0.90',
    showAtmosphere: 'boolean',
  },
  validateAndNormalize(raw): SpectralBandLabProps {
    const o = raw ?? {};
    let targets: SpectralTargetId[] = ['healthy_veg', 'clear_water', 'dry_soil'];
    if (Array.isArray(o.targets) && o.targets.length > 0) {
      const valid = [...new Set(
        o.targets
          .filter((x): x is string => typeof x === 'string')
          .map((x) => x.trim().toLowerCase().replace(/[\s-]+/g, '_'))
          .filter((x): x is SpectralTargetId => (TARGET_IDS as readonly string[]).includes(x)),
      )].slice(0, 4);
      if (valid.length > 0) targets = valid;
    }
    return {
      targets,
      ...(typeof o.observedBand==='string' && BAND_IDS.some(id=>id===o.observedBand) ? { observedBand:pickEnum(o.observedBand,BAND_IDS,'nir') } : {}),
      redChannel: pickEnum(o.redChannel, BAND_IDS, 'nir'),
      greenChannel: pickEnum(o.greenChannel, BAND_IDS, 'red'),
      blueChannel: pickEnum(o.blueChannel, BAND_IDS, 'green'),
      ...(o.view==='curve'||o.view==='compare'||o.view==='index'?{view:o.view}:{}),
      indexKind: pickEnum(o.indexKind, INDEX_KINDS, 'NDVI'),
      customRed: roundTo(clamp(toFinite(o.customRed, 0.05), 0.02, 0.9), 2),
      customNir: roundTo(clamp(toFinite(o.customNir, 0.52), 0.02, 0.9), 2),
      showAtmosphere: o.showAtmosphere === undefined ? true : Boolean(o.showAtmosphere),
    };
  },
  computeGroundTruthSummary(p): string {
    const compositeName = `${p.redChannel.toUpperCase()}-${p.greenChannel.toUpperCase()}-${p.blueChannel.toUpperCase()}`;
    const targetReadouts = p.targets
      .map((id) => {
        const prof = SPECTRAL_TARGETS[id];
        const idxVal = computeSpectralIndex(p.indexKind, prof.bands);
        return `${prof.label} ${p.indexKind}=${idxVal.toFixed(2)}`;
      })
      .join('、');
    const customNdvi = computeSpectralIndex('NDVI', {
      red: p.customRed,
      green: 0.12,
      nir: p.customNir,
      swir1: 0.24,
    });
    return `遥感光谱与波段合成（RGB=${compositeName}）：${targetReadouts}；自定义像元（Red=${p.customRed.toFixed(2)}, NIR=${p.customNir.toFixed(2)}）NDVI = ${customNdvi.toFixed(3)}（${interpretNdvi(customNdvi)}）。`;
  },
  extractGroundingText(): string {
    return '遥感 多光谱影像 假彩色影像 光谱分辨率 归一化植被指数 NDVI 近红外 红光 波段 反射率';
  },
};

/* ── 4. survey_gnss_geometry ─────────────────────────────────────────────── */
const SURVEY_MODES: readonly SurveyGnssMode[] = [
  'leveling_traverse',
  'gnss_trilateration_dop',
  'precision_accuracy_target',
];

function normalizeStations(raw: unknown): LevelingStationInput[] {
  if (!Array.isArray(raw) || raw.length < 2) return DEFAULT_LEVELING_STATIONS.map((s) => ({ ...s }));
  const parsed: LevelingStationInput[] = [];
  for (let i = 0; i < Math.min(5, raw.length); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    parsed.push({
      from: trimText(r.from, 10, `P${i}`),
      to: trimText(r.to, 10, `P${i + 1}`),
      backsight: roundTo(clamp(toFinite(r.backsight, 1.4), 0.1, 4.9), 3),
      foresight: roundTo(clamp(toFinite(r.foresight, 1.2), 0.1, 4.9), 3),
      distKm: roundTo(clamp(toFinite(r.distKm, 0.5), 0.1, 5), 2),
    });
  }
  return parsed.length >= 2 ? parsed : DEFAULT_LEVELING_STATIONS.map((s) => ({ ...s }));
}

function normalizeSatAngles(raw: unknown): number[] {
  if (!Array.isArray(raw) || raw.length < 3) return [...UNIFORM_FOUR];
  const out = raw
    .slice(0, 6)
    .map((v) => ((Math.round(toFinite(v, 0)) % 360) + 360) % 360);
  return out.length >= 3 ? out : [...UNIFORM_FOUR];
}

const surveyGnssSpec: GisPrimitiveSpec<'survey_gnss_geometry'> = {
  id: 'survey_gnss_geometry',
  title: '测绘水准与 GNSS 定位精度实验室',
  getEvidenceTier: () => 'local-authoritative',
  propHints: {
    mode: 'leveling_traverse|gnss_trilateration_dop|precision_accuracy_target',
    startElev: '-500–5000',
    targetEndElev: '-500–5000',
    closedLoop: 'boolean',
    rangeSigmaM: '0.5–10',
    clockBiasM: '-20–20',
    biasX: '-30–30',
    biasY: '-30–30',
    spreadSigma: '2–22',
  },
  validateAndNormalize(raw): SurveyGnssGeometryProps {
    const o = raw ?? {};
    return {
      mode: pickEnum(o.mode, SURVEY_MODES, 'gnss_trilateration_dop'),
      ...(isGnssFocus(o.focus) && (!o.mode || o.mode==='gnss_trilateration_dop') ? {
        focus:o.focus,third:o.third===true,tolerance:Math.round(clamp(toFinite(o.tolerance,6),1,10)),
        direction:clamp(toFinite(o.direction,63),0,360)%360
      }:{}),
      startElev: roundTo(clamp(toFinite(o.startElev, 45.2), -500, 5000), 3),
      targetEndElev: roundTo(clamp(toFinite(o.targetEndElev, 45.8), -500, 5000), 3),
      closedLoop: Boolean(o.closedLoop),
      stations: normalizeStations(o.stations),
      satAngles: normalizeSatAngles(o.satAngles),
      rangeSigmaM: roundTo(clamp(toFinite(o.rangeSigmaM, 2.0), 0.5, 10), 1),
      clockBiasM: roundTo(clamp(toFinite(o.clockBiasM, 6), -20, 20), 1),
      biasX: Math.round(clamp(toFinite(o.biasX, 14), -30, 30)),
      biasY: Math.round(clamp(toFinite(o.biasY, -8), -30, 30)),
      spreadSigma: Math.round(clamp(toFinite(o.spreadSigma, 6), 2, 22)),
    };
  },
  computeGroundTruthSummary(p): string {
    if (p.mode === 'leveling_traverse') {
      const lv = computeLevelingTraverse(p.startElev, p.targetEndElev, p.closedLoop, p.stations);
      const verdict = lv.withinTolerance ? '在容许限差内（可平差分配）' : '超限（需检查外业重测）';
      return `${lv.closedLoop ? '闭合' : '附合'}水准路线（${lv.rows.length} 测段，总长 ${lv.totalDistKm.toFixed(2)} km）：实测总高差 ${lv.sumDeltaH.toFixed(3)} m，理论高差 ${lv.theoreticalDeltaH.toFixed(3)} m，高差闭合差 f_h = ${lv.closureMm >= 0 ? '+' : ''}${lv.closureMm.toFixed(1)} mm（容许 ±${lv.allowableMm.toFixed(1)} mm，${verdict}）。`;
    }
    if (p.mode === 'gnss_trilateration_dop') {
      if(p.focus) return gnssSummary(p);
      const dop = computeGnssDop(p.satAngles, p.rangeSigmaM);
      if (dop.illConditioned) return 'GNSS 二维交会方向不足或接近退化，无法可靠估计定位精度。请分散卫星方位。';
      return `GNSS 二维位置与钟差简化模型 · 卫星几何与定位精度（${dop.satAngles.length} 颗星，从右逆时针方向角 ${dop.satAngles.join('°/')}°，测距误差 σ=${p.rangeSigmaM.toFixed(1)} m，钟差偏置 ${p.clockBiasM >= 0 ? '+' : ''}${p.clockBiasM.toFixed(1)} m）：GDOP = ${dop.gdop.toFixed(2)}，HDOP = ${dop.hdop.toFixed(2)}，独立等精度假设下的平面均方根误差 = ${dop.positionSigmaM.toFixed(2)} m（几何构型：${dop.geometryGrade}）。`;
    }
    const pa = computePrecisionAccuracy(p.biasX, p.biasY, p.spreadSigma);
    return `精密度与准确度统计（12 次重复观测）：系统偏移均值 = ${pa.meanBias.toFixed(1)}，随机标准差 σ = ${pa.stdDev.toFixed(1)}，均方根误差 RMSE = ${pa.rmse.toFixed(1)}（${pa.verdict}）。`;
  },
  extractGroundingText(): string {
    return '高程 基准面 高差 米 WGS84 定位 误差 精密度 准确度';
  },
};

/* ── 5. choropleth_classifier ────────────────────────────────────────────── */
const CHORO_DATASETS: readonly ChoroplethDatasetId[] = ['skewed_income', 'urban_density', 'bimodal_rain'];
const CHORO_METHODS: readonly ClassificationMethod[] = ['equal_interval', 'quantile', 'jenks', 'std_dev'];
const CHORO_RAMPS: readonly ChoroplethRampId[] = ['teal', 'ochre', 'cobalt', 'diverging'];

const choroplethSpec: GisPrimitiveSpec<'choropleth_classifier'> = {
  id: 'choropleth_classifier',
  title: '制图数据分级与专题符号化实验室',
  getEvidenceTier: () => 'local-authoritative',
  propHints: {
    dataset: 'skewed_income|urban_density|bimodal_rain',
    method: 'equal_interval|quantile|jenks|std_dev',
    classes: '3–7',
    ramp: 'teal|ochre|cobalt|diverging',
  },
  validateAndNormalize(raw): ChoroplethClassifierProps {
    const o = raw ?? {};
    const dataset = pickEnum(o.dataset, CHORO_DATASETS, 'skewed_income');
    const customValues =
      Array.isArray(o.customValues)
        ? o.customValues
            .map((v) => toFinite(v, Number.NaN))
            .filter((v) => Number.isFinite(v))
            .slice(0, 32)
        : undefined;
    const validCustom = customValues && customValues.length >= 6 ? customValues : undefined;
    const unitLabel = trimText(o.unitLabel, 12, CHOROPLETH_DATASETS[dataset].unit);
    return {
      dataset,
      method: pickEnum(o.method, CHORO_METHODS, 'jenks'),
      classes: Math.round(clamp(toFinite(o.classes, 5), 3, 7)),
      ramp: pickEnum(o.ramp, CHORO_RAMPS, 'teal'),
      ...(validCustom ? { customValues: validCustom } : {}),
      unitLabel,
    };
  },
  computeGroundTruthSummary(p): string {
    const meta = CHOROPLETH_DATASETS[p.dataset];
    const vals = p.customValues ?? meta.values;
    const res = classifyValues(vals, p.method, p.classes);
    const brkText = res.breaks.map((b) => b.toFixed(1)).join(' / ');
    return `专题分级设色（${p.customValues ? '自定义数据' : meta.label}，${res.methodLabel}，${res.classes} 级）：断点 [${brkText}] ${p.unitLabel}，各级区域数 [${res.counts.join(', ')}]，方差拟合优度 GVF = ${(res.gvf * 100).toFixed(1)}%。`;
  },
  extractGroundingText(): string {
    return '分级设色 专题地图 地图符号 图例 分类 颜色';
  },
};

/* ── 6. spatial_structure_stepper ────────────────────────────────────────── */
const STRUCT_MODES: readonly StructureStepperMode[] = [
  'quadtree',
  'rtree',
  'dijkstra',
  'bfs_dfs',
  'linear_heap',
];

const spatialStructureSpec: GisPrimitiveSpec<'spatial_structure_stepper'> = {
  id: 'spatial_structure_stepper',
  title: '空间索引与图算法步进器',
  getEvidenceTier: () => 'local-authoritative',
  propHints: {
    mode: 'quadtree|rtree|dijkstra|bfs_dfs|linear_heap',
    step: '0–10',
    quadCapacity: '1–3',
    traversalKind: 'bfs|dfs',
    linearKind: 'stack|queue|min_heap',
    blockFastEdge: 'boolean',
  },
  validateAndNormalize(raw): SpatialStructureStepperProps {
    const o = raw ?? {};
    const mode = pickEnum(o.mode, STRUCT_MODES, 'dijkstra');
    const quadCapacity = Math.round(clamp(toFinite(o.quadCapacity, 1), 1, 3));
    const traversalKind = o.traversalKind === 'dfs' ? 'dfs' : 'bfs';
    const linearKind = pickEnum(o.linearKind, ['stack', 'queue', 'min_heap'] as const, 'min_heap');
    const blockFastEdge = Boolean(o.blockFastEdge);

    let maxStep = 3;
    if (mode === 'quadtree') maxStep = generateQuadtreeSteps(quadCapacity).steps.length - 1;
    else if (mode === 'rtree') maxStep = generateRtreeSteps().length - 1;
    else if (mode === 'dijkstra') maxStep = generateDijkstraSteps(blockFastEdge).length - 1;
    else if (mode === 'bfs_dfs') maxStep = generateTraversalSteps(traversalKind).length - 1;
    else maxStep = generateLinearHeapSteps(linearKind).length - 1;

    return {
      mode,
      step: Math.round(clamp(toFinite(o.step, maxStep), 0, maxStep)),
      quadCapacity,
      traversalKind,
      linearKind,
      blockFastEdge,
    };
  },
  computeGroundTruthSummary(p): string {
    if (p.mode === 'quadtree') {
      const { steps } = generateQuadtreeSteps(p.quadCapacity);
      const cur = steps[Math.min(p.step, steps.length - 1)];
      return `四叉树空间剖分（步 ${cur.stepIndex + 1}/${steps.length}，${cur.title}）：${cur.detail}`;
    }
    if (p.mode === 'rtree') {
      const steps = generateRtreeSteps();
      const cur = steps[Math.min(p.step, steps.length - 1)];
      return `R-Tree 范围查询剪枝（步 ${cur.stepIndex + 1}/${steps.length}，${cur.title}）：已访问 [${cur.visited.join(',')}]，剪枝跳过 [${cur.pruned.join(',') || '无'}]，候选命中 [${cur.matched.join(',') || '无'}]。`;
    }
    if (p.mode === 'dijkstra') {
      const steps = generateDijkstraSteps(p.blockFastEdge);
      const cur = steps[Math.min(p.step, steps.length - 1)];
      const last = steps[steps.length - 1];
      const pathStr = last.shortestPath.join(' → ');
      return `Dijkstra 路网最短路径（步 ${cur.stepIndex + 1}/${steps.length}，${cur.title}）：最优路径 ${pathStr}，路网距离 = ${last.shortestCost} m（欧氏直线仅 ${last.straightDist} m，${p.blockFastEdge ? '主干 A–C 封闭绕行' : '主干畅通'}）。`;
    }
    if (p.mode === 'bfs_dfs') {
      const steps = generateTraversalSteps(p.traversalKind);
      const cur = steps[Math.min(p.step, steps.length - 1)];
      return `${p.traversalKind.toUpperCase()} 图遍历（步 ${cur.stepIndex + 1}/${steps.length}，${cur.title}）：${cur.detail}`;
    }
    const steps = generateLinearHeapSteps(p.linearKind);
    const cur = steps[Math.min(p.step, steps.length - 1)];
    return `数据结构操作步进（${p.linearKind}，步 ${cur.stepIndex + 1}/${steps.length}，${cur.title}）：当前状态 [${cur.elements.join(', ')}]。${cur.detail}`;
  },
  extractGroundingText(p): string {
    return p.mode === 'dijkstra'
      ? '路网距离 缓冲区 空间分析 最短路径'
      : '空间索引 空间查询 边界框 检索 加速';
  },
};

/* ── 7. profile_cross_section ────────────────────────────────────────────── */
const PROFILE_MODES: readonly ProfileMode[] = ['terrain_profile', 'stratified_layers'];
const STRAT_PRESETS: readonly StratifiedPresetId[] = [
  'earth_interior',
  'soil_horizons',
  'atmosphere_layers',
  'geologic_strata',
];
const LAYER_TONES = ['teal', 'slate', 'ochre', 'cobalt', 'moss', 'terracotta'] as const;

function normalizeCustomLayers(raw: unknown): StratifiedLayerItem[] | undefined {
  if (!Array.isArray(raw) || raw.length < 2) return undefined;
  const out: StratifiedLayerItem[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const name = trimText(r.name, 24, '');
    if (!name) continue;
    out.push({
      name,
      depthLabel: trimText(r.depthLabel, 18, ''),
      thickness: roundTo(clamp(toFinite(r.thickness, 1.2), 0.6, 3), 2),
      summary: trimText(r.summary, 64, ''),
      tone: pickEnum(r.tone, LAYER_TONES, LAYER_TONES[out.length % LAYER_TONES.length]),
    });
  }
  return out.length >= 2 ? out : undefined;
}

const profileCrossSectionSpec: GisPrimitiveSpec<'profile_cross_section'> = {
  id: 'profile_cross_section',
  title: '地形剖面、通视线与地学分层图解',
  getEvidenceTier: (p) => (p.mode === 'terrain_profile' ? 'local-authoritative' : 'structured-primitive'),
  propHints: {
    mode: 'terrain_profile|stratified_layers',
    stepDistM: '10–500',
    observerIdx: '0–13',
    targetIdx: '0–13',
    observerHeightM: '0–80',
    stratifiedPreset: 'earth_interior|soil_horizons|atmosphere_layers|geologic_strata',
    selectedLayerIdx: '0–5',
  },
  validateAndNormalize(raw): ProfileCrossSectionProps {
    const o = raw ?? {};
    const mode = pickEnum(o.mode, PROFILE_MODES, 'terrain_profile');
    let elevations = [...DEFAULT_TERRAIN_ELEVATIONS];
    if (Array.isArray(o.elevations)) {
      const parsed = o.elevations
        .map((v) => toFinite(v, Number.NaN))
        .filter((v) => Number.isFinite(v))
        .map((v) => Math.round(clamp(v, -500, 8848)))
        .slice(0, 14);
      if (parsed.length >= 5) elevations = parsed;
    }
    const maxIdx = elevations.length - 1;
    const observerIdx = Math.round(clamp(toFinite(o.observerIdx, 0), 0, maxIdx));
    let targetIdx = Math.round(clamp(toFinite(o.targetIdx, maxIdx), 0, maxIdx));
    if (targetIdx === observerIdx) targetIdx = observerIdx === maxIdx ? maxIdx - 1 : observerIdx + 1;

    const stratifiedPreset = pickEnum(o.stratifiedPreset, STRAT_PRESETS, 'earth_interior');
    const customLayers = normalizeCustomLayers(o.customLayers);
    const layerCount = (customLayers ?? STRATIFIED_PRESETS[stratifiedPreset].layers).length;

    return {
      mode,
      elevations,
      stepDistM: Math.round(clamp(toFinite(o.stepDistM, 100), 10, 500)),
      observerIdx,
      targetIdx,
      observerHeightM: Math.round(clamp(toFinite(o.observerHeightM, 15), 0, 80)),
      stratifiedPreset,
      selectedLayerIdx: Math.round(clamp(toFinite(o.selectedLayerIdx, 0), 0, layerCount - 1)),
      ...(customLayers ? { customLayers } : {}),
    };
  },
  computeGroundTruthSummary(p): string {
    if (p.mode === 'terrain_profile') {
      const los = computeTerrainProfileLos(
        p.elevations,
        p.stepDistM,
        p.observerIdx,
        p.targetIdx,
        p.observerHeightM,
      );
      const visText = los.visible
        ? `通视（最小净空 +${los.minClearanceM.toFixed(1)} m）`
        : `被剖面第 ${los.blockingIdx} 号山脊点（高程 ${los.elevations[los.blockingIdx!]} m）遮挡，最低净空 ${los.minClearanceM.toFixed(1)} m`;
      return `地形纵断面与通视线分析（全长 ${los.totalDistM} m，累计爬升 ${los.totalAscentM} m，最大坡度 ${los.maxSlopePct.toFixed(1)}%）：观察点 #${los.observerIdx}（塔高 +${los.observerHeightM} m → ${los.observerTopElev} m）望向目标 #${los.targetIdx}（${los.targetElev} m）判定为${visText}。`;
    }
    const preset = STRATIFIED_PRESETS[p.stratifiedPreset];
    const layers = p.customLayers ?? preset.layers;
    const sel = layers[Math.min(p.selectedLayerIdx, layers.length - 1)];
    return `${preset.title}（共 ${layers.length} 层，${preset.axisNote}）：当前聚焦「${sel.name}」（${sel.depthLabel}）— ${sel.summary}`;
  },
  extractGroundingText(p): string {
    return p.mode === 'terrain_profile'
      ? '数字高程模型 DEM 高程 坡度 等高线 地形'
      : '高程 地球 圈层 剖面 地层';
  },
};

/* ── 8. concept_flow_card ────────────────────────────────────────────────── */
const DEFAULT_COMPARE_ITEMS: readonly ConceptCompareItem[] = [
  {
    name: '地理坐标系 (GCS)',
    badge: 'EPSG:4326 · 单位：度',
    rows: [
      { label: '核心本质', value: '以参考椭球面和经纬度（λ, φ）定位地球表面位置。' },
      { label: '典型适用', value: '全球数据交换、GNSS 原始定位、跨区存储。' },
      { label: '边界与易错', value: '经度每度米长随纬度变化，不能直接用度做平面面积或缓冲区量算。' },
    ],
  },
  {
    name: '投影坐标系 (PCS)',
    badge: 'UTM / CGCS2000 · 单位：米',
    rows: [
      { label: '核心本质', value: '通过地图投影将椭球面展平为平面直角坐标（X, Y）。' },
      { label: '典型适用', value: '面积统计、距离测量、缓冲区分析与专题制图。' },
      { label: '边界与易错', value: '必然引入长度/面积/角度变形，跨大范围需谨慎选投影。' },
    ],
  },
];

const DEFAULT_PIPELINE_STEPS: readonly ConceptPipelineStep[] = [
  {
    title: '1. 原始多光谱影像',
    summary: '辐射定标与大气校正',
    rows: [
      { label: '输入数据', value: 'DN 原始计数值' },
      { label: '处理步骤', value: '辐射定标与大气校正' },
      { label: '输出成果', value: '地表反射率（Red / NIR）' },
    ],
    askPrompt: '为什么遥感定量分析前要做辐射定标与大气校正？',
  },
  {
    title: '2. 波段代数运算',
    summary: '计算归一化植被指数 NDVI',
    rows: [
      { label: '输入数据', value: 'Red 与 NIR 波段' },
      { label: '处理步骤', value: 'NDVI = (NIR - Red) / (NIR + Red)' },
      { label: '输出成果', value: '[-1, 1] 归一化植被指数栅格' },
    ],
    askPrompt: 'NDVI 在高郁闭度森林中为什么会出现饱和现象？',
  },
  {
    title: '3. 矢量边界裁剪与统计',
    summary: '按研究区裁剪并分区统计',
    rows: [
      { label: '输入数据', value: 'NDVI 栅格 + 研究区多边形' },
      { label: '处理步骤', value: '裁剪 (Clip) + 分区统计' },
      { label: '输出成果', value: '各子区域植被覆盖均值与分级图' },
    ],
    askPrompt: '矢量裁剪与分区统计在空间分析中如何配合使用？',
  },
];

function cloneDefaultCompareItems(): ConceptCompareItem[] {
  return DEFAULT_COMPARE_ITEMS.map((x) => ({
    ...x,
    rows: x.rows.map((r) => ({ ...r })),
  }));
}

function cloneDefaultPipelineSteps(): ConceptPipelineStep[] {
  return DEFAULT_PIPELINE_STEPS.map((x) => ({
    ...x,
    rows: x.rows.map((r) => ({ ...r })),
  }));
}

function normalizeCompareRows(r: Record<string, unknown>): ConceptCompareRow[] {
  const rows: ConceptCompareRow[] = [];
  if (Array.isArray(r.rows)) {
    for (const rawRow of r.rows) {
      if (rows.length >= 4) break;
      if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) continue;
      const rowRec = rawRow as Record<string, unknown>;
      const label = trimText(rowRec.label, 14, '');
      const value = trimText(rowRec.value, 90, '');
      if (label && value) {
        rows.push({ label, value });
      }
    }
  }
  if (rows.length >= 2) return rows;

  const legacyPairs: Array<[string, string]> = [
    ['核心本质', trimText(r.essence, 90, '')],
    ['典型适用', trimText(r.useCase, 90, '')],
    ['边界与易错', trimText(r.limitation, 90, '')],
  ];
  const legacyRows: ConceptCompareRow[] = [];
  for (const [label, value] of legacyPairs) {
    if (value) legacyRows.push({ label, value });
  }
  if (legacyRows.length > 0) {
    for (const row of legacyRows) {
      if (rows.length >= 4) break;
      if (!rows.some((existing) => existing.label === row.label)) {
        rows.push(row);
      }
    }
  }
  if (rows.length > 0) return rows;

  return [
    { label: '核心特征', value: '核心特征与定义' },
    { label: '关键要点', value: '典型表现与判别依据' },
  ];
}

function parseCustomCompareItems(raw: unknown): ConceptCompareItem[] {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const out: ConceptCompareItem[] = [];
  for (const item of raw.slice(0, 3)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const name = trimText(r.name, 26, '');
    if (!name) continue;
    out.push({
      name,
      ...(typeof r.badge === 'string' && r.badge.trim() ? { badge: trimText(r.badge, 24, '') } : {}),
      rows: normalizeCompareRows(r),
    });
  }
  return out.length >= 2 ? out : [];
}

function normalizePipelineStepRows(r: Record<string, unknown>): ConceptCompareRow[] {
  const rows: ConceptCompareRow[] = [];
  if (Array.isArray(r.rows)) {
    for (const rawRow of r.rows) {
      if (rows.length >= 3) break;
      if (!rawRow || typeof rawRow !== 'object' || Array.isArray(rawRow)) continue;
      const rowRec = rawRow as Record<string, unknown>;
      const label = trimText(rowRec.label, 14, '');
      const value = trimText(rowRec.value, 90, '');
      if (label && value) {
        rows.push({ label, value });
      }
    }
  }
  if (rows.length >= 2) return rows;

  const legacyPairs: Array<[string, string]> = [
    ['前置条件', trimText(r.input, 90, '')],
    ['关键过程', trimText(r.operator, 90, '')],
    ['阶段结果', trimText(r.output, 90, '')],
  ];
  for (const [label, value] of legacyPairs) {
    if (rows.length >= 3) break;
    if (value && !rows.some((existing) => existing.label === label)) {
      rows.push({ label, value });
    }
  }
  if (rows.length > 0) return rows;

  return [
    { label: '关键过程', value: '阶段演变或处理要点' },
    { label: '阶段结果', value: '主要变化与产出' },
  ];
}

function parseCustomPipelineSteps(raw: unknown): ConceptPipelineStep[] {
  if (!Array.isArray(raw) || raw.length < 2) return [];
  const out: ConceptPipelineStep[] = [];
  for (let i = 0; i < Math.min(6, raw.length); i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;
    const title = trimText(r.title, 26, '');
    if (!title) continue;
    const rows = normalizePipelineStepRows(r);
    const explicitSummary = trimText(r.summary, 24, '');
    const fallbackSummary = trimText(
      rows[1]?.value ?? rows[0]?.value ?? '',
      20,
      '',
    );
    const summary = explicitSummary || fallbackSummary;
    out.push({
      title,
      ...(summary ? { summary } : {}),
      rows,
      ...(typeof r.askPrompt === 'string' && r.askPrompt.trim()
        ? { askPrompt: trimText(r.askPrompt, 90, '') }
        : {}),
    });
  }
  return out.length >= 2 ? out : [];
}

const conceptFlowSpec: GisPrimitiveSpec<'concept_flow_card'> = {
  id: 'concept_flow_card',
  title: 'GIS 概念对照与阶段演化图板',
  getEvidenceTier: () => 'structured-primitive',
  propHints: {
    mode: 'compare|pipeline',
    topic: '≤28字主题',
    activeStep: '0–5',
  },
  validateAndNormalize(raw): ConceptFlowCardProps {
    const o = raw ?? {};
    const requestedMode: ConceptFlowMode = o.mode === 'pipeline' ? 'pipeline' : 'compare';
    const customItems = parseCustomCompareItems(o.items);
    const customSteps = parseCustomPipelineSteps(o.steps);

    let mode: ConceptFlowMode = requestedMode;
    let items: ConceptCompareItem[] = customItems;
    let steps: ConceptPipelineStep[] = customSteps;

    if (customItems.length > 0 && customSteps.length === 0) {
      mode = 'compare';
      steps = [];
    } else if (customSteps.length > 0 && customItems.length === 0) {
      mode = 'pipeline';
      items = [];
    } else if (customItems.length === 0 && customSteps.length === 0) {
      if (requestedMode === 'pipeline') {
        mode = 'pipeline';
        items = [];
        steps = cloneDefaultPipelineSteps();
      } else {
        mode = 'compare';
        items = cloneDefaultCompareItems();
        steps = [];
      }
    }

    const defaultTopic =
      mode === 'compare'
        ? items.map((i) => i.name).join(' vs ')
        : '';
    return {
      mode,
      topic: trimText(o.topic, 32, defaultTopic),
      items,
      steps,
      activeStep: Math.round(clamp(toFinite(o.activeStep, 0), 0, Math.max(0, steps.length - 1))),
    };
  },
  computeGroundTruthSummary(p): string {
    if (p.mode === 'compare') {
      const names = p.items.map((i) => i.name).join(' vs ');
      const dims = [...new Set(p.items.flatMap((i) => i.rows.map((r) => r.label)))].slice(0, 4).join('、');
      return `结构化概念对照（${p.topic || names}）：从${dims || '核心特征'}等维度对比 ${names}。`;
    }
    const flow = p.steps.map((s) => s.title).join(' → ');
    const cur = p.steps[Math.min(p.activeStep, Math.max(0, p.steps.length - 1))];
    const curBrief = cur?.summary || cur?.rows[0]?.value || '';
    const prefix = p.topic ? `阶段演化/流程（${p.topic}）` : '阶段演化/流程';
    return cur
      ? `${prefix}：${flow}；当前聚焦「${cur.title}」${curBrief ? `（${curBrief}）` : ''}。`
      : `${prefix}。`;
  },
  extractGroundingText(p): string {
    if (p.mode === 'compare') {
      return [
        p.topic,
        ...p.items.flatMap((i) => [
          i.name,
          i.badge ?? '',
          ...i.rows.flatMap((r) => [r.label, r.value]),
        ]),
      ].join(' ');
    }
    return [
      p.topic,
      ...p.steps.flatMap((s) => [
        s.title,
        s.summary ?? '',
        ...s.rows.flatMap((r) => [r.label, r.value]),
      ]),
    ].join(' ');
  },
};

export const GIS_PRIMITIVE_REGISTRY: { [K in GisPrimitiveId]: GisPrimitiveSpec<K> } = {
  raster_grid_inspector: rasterGridSpec,
  spatial_geometry_lab: spatialGeometrySpec,
  spectral_band_lab: spectralBandSpec,
  survey_gnss_geometry: surveyGnssSpec,
  choropleth_classifier: choroplethSpec,
  spatial_structure_stepper: spatialStructureSpec,
  profile_cross_section: profileCrossSectionSpec,
  concept_flow_card: conceptFlowSpec,
};

export function getGisPrimitiveSpec<K extends GisPrimitiveId>(id: K): GisPrimitiveSpec<K> {
  return GIS_PRIMITIVE_REGISTRY[id];
}

export function diffExplicitPrimitiveAdjustments<K extends GisPrimitiveId>(
  primitiveId: K,
  raw: Record<string, unknown> | undefined,
  normalized: GisPrimitivePropsMap[K],
): PrimitivePropAdjustment[] {
  if (!raw) return [];
  const spec = GIS_PRIMITIVE_REGISTRY[primitiveId];
  const normRec = normalized as unknown as Record<string, unknown>;
  const adjustments: PrimitivePropAdjustment[] = [];

  for (const [field, hint] of Object.entries(spec.propHints)) {
    if (!(field in raw) || raw[field] === undefined) continue;
    const rawVal = raw[field];
    const normVal = normRec[field];

    if (typeof normVal === 'number') {
      const parsed =
        typeof rawVal === 'number'
          ? rawVal
          : typeof rawVal === 'string' && rawVal.trim() !== ''
            ? Number(rawVal)
            : Number.NaN;
      if (!Number.isFinite(parsed) || parsed !== normVal) {
        adjustments.push({ field, from: rawVal, to: normVal, hint });
      }
    } else if (typeof normVal === 'boolean') {
      if (typeof rawVal !== 'boolean') {
        adjustments.push({ field, from: rawVal, to: normVal, hint });
      }
    } else if (typeof normVal === 'string') {
      if (typeof rawVal !== 'string' || rawVal.trim().toLowerCase().replace(/[\s-]+/g, '_') !== normVal.toLowerCase()) {
        if (rawVal !== normVal) {
          adjustments.push({ field, from: rawVal, to: normVal, hint });
        }
      }
    }
  }
  return adjustments;
}
