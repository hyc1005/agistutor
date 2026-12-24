import { geoDistance } from 'd3-geo';
import {
  DEFAULT_GEOSTAT_SAMPLES,
  estimateIDW,
  sphericalSemivariogram,
} from '../../geostat-math.ts';
import type {
  GisWidgetId,
  GisWidgetPropsMap,
  GisWidgetSpec,
  IdwSurfaceProps,
  ProjectionAreaStudyProps,
  ProjectionEarthProps,
  ProjectionName,
  VariogramCurveProps,
} from './types.ts';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function toFiniteNumber(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && raw.trim() !== '') {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function normalizeProjection(raw: unknown): ProjectionName {
  if (typeof raw !== 'string') return 'mercator';
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (key === 'mercator' || key === 'web_mercator' || key === 'webmercator' || key === '墨卡托') {
    return 'mercator';
  }
  if (key === 'equal_earth' || key === 'equalearth' || key === '等积' || key === '等面积') {
    return 'equal_earth';
  }
  if (key === 'orthographic' || key === 'ortho' || key === 'globe' || key === '正射' || key === '正射地球') {
    return 'orthographic';
  }
  return 'mercator';
}

/**
 * Local areal distortion ratio relative to the equator along the same meridian.
 * Matches `Earth.tsx` so text explanation and interactive diagram share one ground truth.
 */
export function computeProjectionAreaRatio(projection: ProjectionName, lat: number): number {
  const rad = Math.PI / 180;
  if (projection === 'mercator') {
    const c = Math.cos(lat * rad);
    return 1 / (c * c);
  }
  if (projection === 'equal_earth') return 1;
  const depth = (y: number) => Math.cos(geoDistance([0, 23], [30, y]));
  return depth(lat) / depth(0);
}

const PROJECTION_LABELS: Record<ProjectionName, string> = {
  mercator: '墨卡托投影（Mercator）',
  equal_earth: 'Equal Earth 等积投影',
  orthographic: '正射地球投影（Orthographic）',
};

const projectionEarthSpec: GisWidgetSpec<'projection_earth'> = {
  id: 'projection_earth',
  title: '地球与投影变形交互图',
  initialHeight: 380,
  validateAndNormalize(raw): ProjectionEarthProps {
    const obj = raw ?? {};
    return {
      projection: normalizeProjection(obj.projection),
      lat: Math.round(clamp(toFiniteNumber(obj.lat, 60), 10, 75)),
      lon: Math.round(clamp(toFiniteNumber(obj.lon, -10), -180, 180)),
    };
  },
  computeGroundTruthSummary(props): string {
    const ratio = computeProjectionAreaRatio(props.projection, props.lat);
    const label = PROJECTION_LABELS[props.projection];
    if (props.projection === 'mercator') {
      const linearScale = 1 / Math.cos((props.lat * Math.PI) / 180);
      return `${label}：北纬 ${props.lat}° 相对赤道的局部面积变形比 = sec²(${props.lat}°) = ${ratio.toFixed(2)}x，线性比例尺放大 ${linearScale.toFixed(2)}x。`;
    }
    if (props.projection === 'equal_earth') {
      return `${label}：北纬 ${props.lat}° 相对赤道的局部面积变形比恒为 ${ratio.toFixed(2)}x（保留面积比例，高纬度以形状剪切换取等积）。`;
    }
    return `${label}（中央经度 ${Math.abs(props.lon)}°${props.lon < 0 ? 'W' : 'E'}）：北纬 ${props.lat}° 相对赤道的局部图面面积比为 ${ratio.toFixed(2)}x（正射投影越靠近球缘透视压缩越强）。`;
  },
};

// Deterministic Natural Earth 110m teaching-boundary ratios (Africa vs Greenland).
// Real spherical area ratio Africa/Greenland ≈ 14.0x (Greenland ≈ 7.1% of Africa);
// On Mercator, Greenland's projected area approaches Africa's (~1.05x Africa / ~14x relative exaggeration).
const AFRICA_TO_GREENLAND_SPHERICAL = 14.0;
const GREENLAND_PCT_EQUAL_AREA = 100 / AFRICA_TO_GREENLAND_SPHERICAL; // ~7.1%
const MERCATOR_EXAGGERATION_FACTOR = 14.0;

const projectionAreaStudySpec: GisWidgetSpec<'projection_area_study'> = {
  id: 'projection_area_study',
  title: '格陵兰岛与非洲面积对比',
  initialHeight: 340,
  validateAndNormalize(raw): ProjectionAreaStudyProps {
    const obj = raw ?? {};
    const mode = obj.mode === 'overlay' ? 'overlay' : 'side_by_side';
    const showMercatorScale = Boolean(obj.showMercatorScale);
    return { mode, showMercatorScale };
  },
  computeGroundTruthSummary(props): string {
    const viewLabel = props.mode === 'overlay'
      ? (props.showMercatorScale ? '轮廓叠加（墨卡托相对面积比）' : '轮廓叠加（等积真实比例）')
      : '墨卡托 vs 等积并排对比';
    return `格陵兰岛与非洲整块陆地面积对比（${viewLabel}）：按球面真实面积，非洲约为格陵兰岛的 ${AFRICA_TO_GREENLAND_SPHERICAL.toFixed(1)} 倍（格陵兰岛仅占非洲面积的约 ${GREENLAND_PCT_EQUAL_AREA.toFixed(1)}%）；在墨卡托投影上，格陵兰岛相对非洲的图面面积被放大约 ${MERCATOR_EXAGGERATION_FACTOR.toFixed(0)} 倍，视觉上接近非洲大小。`;
  },
};

const idwSurfaceSpec: GisWidgetSpec<'idw_surface'> = {
  id: 'idw_surface',
  title: '反距离权重插值（IDW）交互面',
  initialHeight: 440,
  validateAndNormalize(raw): IdwSurfaceProps {
    const obj = raw ?? {};
    return {
      power: roundTo(clamp(toFiniteNumber(obj.power, 2), 1, 4), 1),
      probeX: Math.round(clamp(toFiniteNumber(obj.probeX, 43), 0, 100)),
      probeY: Math.round(clamp(toFiniteNumber(obj.probeY, 44), 0, 100)),
      showWeights: Boolean(obj.showWeights),
    };
  },
  computeGroundTruthSummary(props): string {
    const { value, weights } = estimateIDW(
      props.probeX,
      props.probeY,
      DEFAULT_GEOSTAT_SAMPLES,
      props.power,
    );
    const ranked = DEFAULT_GEOSTAT_SAMPLES
      .map((s, idx) => ({ ...s, w: weights[idx] ?? 0 }))
      .sort((a, b) => b.w - a.w);
    const top2 = ranked
      .slice(0, 2)
      .map((s) => `${s.id} ${s.label}（观测值 ${s.z}，权重 ${(s.w * 100).toFixed(1)}%）`)
      .join('、');
    return `IDW 空间插值（7 个教学样点，幂次 p = ${props.power.toFixed(1)}）：探针 (${props.probeX}, ${props.probeY}) 估值 = ${value.toFixed(2)}；主导样点为 ${top2}。幂次越大，近邻样点权重越集中，局部高低值“牛眼”越突出。`;
  },
};

const variogramCurveSpec: GisWidgetSpec<'variogram_curve'> = {
  id: 'variogram_curve',
  title: '球状半变异函数交互曲线',
  initialHeight: 400,
  validateAndNormalize(raw): VariogramCurveProps {
    const obj = raw ?? {};
    const range = Math.round(clamp(toFiniteNumber(obj.range, 50), 10, 100));
    const nugget = roundTo(clamp(toFiniteNumber(obj.nugget, 0.2), 0, 0.4), 2);
    const minSill = roundTo(nugget + 0.1, 2);
    const maxSill = roundTo(nugget + 1.2, 2);
    let rawSill: number;
    if (obj.sill !== undefined) {
      rawSill = toFiniteNumber(obj.sill, nugget + 0.8);
    } else if (obj.partialSill !== undefined) {
      rawSill = nugget + toFiniteNumber(obj.partialSill, 0.8);
    } else {
      rawSill = Math.max(minSill, Math.min(maxSill, 1.0));
    }
    const sill = roundTo(clamp(rawSill, minSill, maxSill), 2);
    const distance = Math.round(clamp(toFiniteNumber(obj.distance, 25), 0, 120));
    return {
      range,
      nugget,
      sill,
      distance,
      showParams: Boolean(obj.showParams),
    };
  },
  computeGroundTruthSummary(props): string {
    const partialSill = roundTo(Math.max(0.1, props.sill - props.nugget), 2);
    const gamma = sphericalSemivariogram(props.distance, {
      range: props.range,
      nugget: props.nugget,
      partialSill,
    });
    const covariance = Math.max(0, props.sill - gamma);
    const status = props.distance >= props.range
      ? '已达到基台（空间相关性趋于消失）'
      : `距变程尚余 ${props.range - props.distance} 个距离单位`;
    return `球状半变异函数（变程 a = ${props.range}，块金值 c₀ = ${props.nugget.toFixed(2)}，偏基台 c₁ = ${partialSill.toFixed(2)}，总基台 = ${props.sill.toFixed(2)}）：距离 h = ${props.distance} 处 γ(${props.distance}) = ${gamma.toFixed(3)}，协方差 C(${props.distance}) = ${covariance.toFixed(3)}（${status}）。`;
  },
};

export const GIS_WIDGET_REGISTRY: { [K in GisWidgetId]: GisWidgetSpec<K> } = {
  projection_earth: projectionEarthSpec,
  projection_area_study: projectionAreaStudySpec,
  idw_surface: idwSurfaceSpec,
  variogram_curve: variogramCurveSpec,
};

export const GIS_WIDGET_IDS = Object.keys(GIS_WIDGET_REGISTRY) as GisWidgetId[];

export function getGisWidgetSpec<K extends GisWidgetId>(id: K): GisWidgetSpec<K> {
  return GIS_WIDGET_REGISTRY[id];
}

export function formatWidgetFollowUpPrompt<K extends GisWidgetId>(
  widgetId: K,
  props: GisWidgetPropsMap[K],
): string {
  const spec = GIS_WIDGET_REGISTRY[widgetId];
  const summary = spec.computeGroundTruthSummary(props);
  return `基于上方「${spec.title}」中我刚调整的参数（${summary}），请直接解释当前参数下的地理原理与数值变化。除非我明确要求切换其他模型或视角，否则不要重复调用 render_gis_widget 生成重复图示。`;
}
