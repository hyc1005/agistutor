import { idwLesson } from './idw-lesson.ts';
import { variogramLesson } from './variogram-lesson.ts';
import { isIdwFocus, isVariogramFocus } from '../visual-plan.ts';
import { normalizeStudy, samplesFor, scenes, analysisFor } from './experiment.ts';
import { geoDistance } from 'd3-geo';
import {
  DEFAULT_GEOSTAT_SAMPLES,
  estimateIDW,
  sphericalSemivariogram,
} from '../../geostat-math.ts';
import {
  GIS_WIDGET_IDS,
  type GisWidgetId,
  type GisWidgetPropsMap,
  type GisWidgetSpec,
  type IdwSurfaceProps,
  type ProjectionAreaStudyProps,
  type ProjectionEarthProps,
  type ProjectionName,
  type VariogramCurveProps,
  type WidgetAnchor,
  type WidgetPropAdjustment,
} from './types.ts';

export { GIS_WIDGET_IDS };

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

const PROJECTION_ALIASES: Record<string, ProjectionName> = {
  mercator: 'mercator',
  web_mercator: 'mercator',
  webmercator: 'mercator',
  墨卡托: 'mercator',
  equal_earth: 'equal_earth',
  equalearth: 'equal_earth',
  等积: 'equal_earth',
  等面积: 'equal_earth',
  orthographic: 'orthographic',
  ortho: 'orthographic',
  globe: 'orthographic',
  正射: 'orthographic',
  正射地球: 'orthographic',
};

function parseProjectionAlias(raw: unknown): ProjectionName | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return PROJECTION_ALIASES[key] ?? null;
}

function normalizeProjection(raw: unknown): ProjectionName {
  return parseProjectionAlias(raw) ?? 'mercator';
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
  propHints: {
    projection: 'mercator|equal_earth|orthographic',
    lat: '10–75',
    lon: '-180–180',
  },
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
  propHints: {
    mode: 'side_by_side|overlay',
    showMercatorScale: 'boolean',
  },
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
  propHints: {
    power: '1–4',
    probeX: '0–100',
    probeY: '0–100',
    showWeights: 'boolean',
  },
  validateAndNormalize(raw): IdwSurfaceProps {
    const obj = raw ?? {};
    return {
      ...(obj.study ? {study:normalizeStudy(obj.study)} : {}),
      ...(obj.study && typeof obj.selectedSample==='string' &&
        /^S[1-9]\d{0,2}$/.test(obj.selectedSample) && Number(obj.selectedSample.slice(1))<=normalizeStudy(obj.study).count
        ? {selectedSample:obj.selectedSample}:{}),
      ...(obj.study && isIdwFocus(obj.focus) ? {
        focus: obj.focus,
        referencePower: roundTo(clamp(toFiniteNumber(obj.referencePower, 1), 1, 4), 1),
      } : {}),
      power: roundTo(clamp(toFiniteNumber(obj.power, 2), 1, 4), 1),
      probeX: Math.round(clamp(toFiniteNumber(obj.probeX, 43), 0, 100)),
      probeY: Math.round(clamp(toFiniteNumber(obj.probeY, 44), 0, 100)),
      showWeights: Boolean(obj.showWeights),
    };
  },
  computeGroundTruthSummary(props): string {
    const points=props.study?samplesFor(props.study):DEFAULT_GEOSTAT_SAMPLES;
    if (props.focus && props.study) {
      const result = idwLesson(props,props.study,points);
      return 'IDW · '+scenes[props.study.scene]+' · '+points.length+' 个模拟样点，p = '+props.power+
        '，探针 ('+props.probeX+', '+props.probeY+') 估值 '+result.value.toFixed(2)+'%。'+result.reason;
    }
    const { value, weights } = estimateIDW(
      props.probeX,
      props.probeY,
      points,
      props.power,
    );
    const ranked = points
      .map((s, idx) => ({ ...s, w: weights[idx] ?? 0 }))
      .sort((a, b) => b.w - a.w);
    const top2 = ranked
      .slice(0, 2)
      .map((s) => `${s.id} ${s.label}（观测值 ${s.z}，权重 ${(s.w * 100).toFixed(1)}%）`)
      .join('、');
    const leaders = ranked.filter(p => Math.abs(p.w - ranked[0].w) < 1e-12);
    const explanation = ranked[0].w === 1
      ? '命中 ' + ranked[0].id + '，直接取观测值。'
      : leaders.length === points.length
        ? '样点等距，各占 ' + (100 / points.length).toFixed(2) + '%，改变幂次不改变估值。'
        : leaders.length > 1
          ? leaders.map(p => p.id).join('、') + ' 并列最大权重，各占 ' + (100 * ranked[0].w).toFixed(2) + '%。'
          : '主导样点为 ' + top2 + '。提高幂次会增加最近点的权重。';
    return `IDW 空间插值（${points.length} 个教学样点${props.study?" · 模拟含水量 %":""}，幂次 p = ${props.power.toFixed(1)}）：探针 (${props.probeX}, ${props.probeY}) 估值 = ${value.toFixed(2)}；${explanation}`;
  },
};

const variogramCurveSpec: GisWidgetSpec<'variogram_curve'> = {
  id: 'variogram_curve',
  title: '球状半变异函数交互曲线',
  initialHeight: 400,
  propHints: {
    range: '10–100',
    nugget: '0–0.4',
    sill: 'nugget+0.1–nugget+1.2',
    distance: '0–120',
    showParams: 'boolean',
  },
  validateAndNormalize(raw): VariogramCurveProps {
    const obj = raw ?? {};
    // Study distances are metres. Legacy nugget and sill use a different scale.
    const study = obj.study ? normalizeStudy(obj.study) : undefined;
    const nested = (obj.study as {manual?: {range?:number}} | undefined)?.manual?.range;
    const range = study
      ? Math.round(clamp(Number.isFinite(nested) ? nested! : toFiniteNumber(obj.range, 50), 1, 150))
      : Math.round(clamp(toFiniteNumber(obj.range, 50), 10, 100));
    if (study?.manual) study.manual.range = range;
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
    const distance = Math.round(clamp(toFiniteNumber(obj.distance, 25), 0, study && isVariogramFocus(obj.focus)?150:120));
    const focus=study && isVariogramFocus(obj.focus)?obj.focus:undefined;
    const width=obj.width===16?16:8;
    const selected=study && focus ? analysisFor(study,width,Array.isArray(obj.pair)?obj.pair:undefined):undefined;
    if(study && selected) study.group=selected.bin.k;
    return {
      ...(study ? {study} : {}),
      ...(selected && focus ? {focus,width:width as 8|16,pair:[selected.pair.a.id,selected.pair.b.id] as [string,string]} : {}),
      range,
      nugget,
      sill,
      distance,
      showParams: Boolean(obj.showParams),
    };
  },
  computeGroundTruthSummary(props): string {
    if(props.study){
      const s=props.study;
      if(props.focus) return variogramLesson(props,s).summary;
      const {bins,bin:selected,auto}=analysisFor(s);
      return [scenes[s.scene]+' · '+s.count+' 个模拟样点', '平均距离 '+selected.h.toFixed(1)+' m 的 '+selected.n+' 对，经验半变异值 '+selected.g.toFixed(2)+' %²',
        '手调变程 '+s.manual?.range+' m，块金 '+s.manual?.nugget+'，偏基台 '+s.manual?.partialSill,
        s.auto?(auto?'拟合候选变程 '+(auto.range===150||auto.range<=bins[0].h||auto.partialSill<1e-6?'不确定':auto.range+' m')+'，块金 '+auto.nugget.toFixed(2)+'，偏基台 '+auto.partialSill.toFixed(2):'不足以拟合'):''].filter(Boolean).join('。');
    }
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

export function getGisWidgetSpec<K extends GisWidgetId>(id: K): GisWidgetSpec<K> {
  return GIS_WIDGET_REGISTRY[id];
}

export function diffExplicitAdjustments<K extends GisWidgetId>(
  widgetId: K,
  raw: Record<string, unknown> | undefined,
  normalized: GisWidgetPropsMap[K],
): WidgetPropAdjustment[] {
  if (!raw) return [];
  const spec = GIS_WIDGET_REGISTRY[widgetId];
  const normRecord = normalized as unknown as Record<string, unknown>;
  const adjustments: WidgetPropAdjustment[] = [];

  for (const [field, hint] of Object.entries(spec.propHints)) {
    if (!(field in raw) || raw[field] === undefined) continue;
    const rawVal = raw[field];
    const normVal = normRecord[field];

    if (typeof normVal === 'number') {
      const parsed =
        typeof rawVal === 'number'
          ? rawVal
          : typeof rawVal === 'string' && rawVal.trim() !== ''
            ? Number(rawVal)
            : Number.NaN;
      if (!Number.isFinite(parsed) || parsed !== normVal) {
        adjustments.push({ field, from: rawVal, to: normVal, hint: field === 'range' && normRecord.study ? '1–150 m，study.manual.range 优先' :
          field==='distance' && isVariogramFocus(normRecord.focus)?'0–150 m':hint });
      }
    } else if (typeof normVal === 'boolean') {
      if (typeof rawVal !== 'boolean') {
        adjustments.push({ field, from: rawVal, to: normVal, hint });
      }
    } else if (widgetId === 'projection_earth' && field === 'projection') {
      if (parseProjectionAlias(rawVal) === null) {
        adjustments.push({ field, from: rawVal, to: normVal, hint });
      }
    } else if (rawVal !== normVal) {
      adjustments.push({ field, from: rawVal, to: normVal, hint });
    }
  }

  return adjustments;
}

const PROJECTION_SHORT_LABELS: Record<ProjectionName, string> = {
  mercator: '墨卡托',
  equal_earth: 'Equal Earth',
  orthographic: '正射地球',
};

export function formatWidgetAnchorLabel<K extends GisWidgetId>(
  widgetId: K,
  props: GisWidgetPropsMap[K],
): string {
  switch (widgetId) {
    case 'projection_earth': {
      const p = props as ProjectionEarthProps;
      return `${PROJECTION_SHORT_LABELS[p.projection]} · ${p.lat}°N`;
    }
    case 'projection_area_study': {
      const p = props as ProjectionAreaStudyProps;
      return p.mode === 'overlay'
        ? p.showMercatorScale
          ? '面积对比 · 墨卡托叠加'
          : '面积对比 · 等积叠加'
        : '面积对比 · 并排';
    }
    case 'idw_surface': {
      const p = props as IdwSurfaceProps;
      return `IDW · p=${p.power.toFixed(1)} (${p.probeX},${p.probeY})`;
    }
    case 'variogram_curve': {
      const p = props as VariogramCurveProps;
      if (p.study) return '半变异 · 手调变程 ' + p.study.manual?.range + ' m';
      return `半变异 · a=${p.range}, h=${p.distance}`;
    }
  }
}

const ANCHOR_TRUTH_MAX_CHARS = 220;

function truncateChars(text: string, maxChars: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxChars) return text;
  return `${chars.slice(0, maxChars - 1).join('')}…`;
}

export function buildWidgetAnchor<K extends GisWidgetId>(
  callId: string,
  widgetId: K,
  props: GisWidgetPropsMap[K],
): WidgetAnchor<K> {
  const spec = GIS_WIDGET_REGISTRY[widgetId];
  const normalized = spec.validateAndNormalize(props as unknown as Record<string, unknown>);
  const summary = spec.computeGroundTruthSummary(normalized);
  return {
    callId,
    widgetId,
    title: spec.title,
    label: formatWidgetAnchorLabel(widgetId, normalized),
    props: normalized,
    truth: truncateChars(summary, ANCHOR_TRUTH_MAX_CHARS),
  };
}

export function serializeWidgetAnchor(anchor: WidgetAnchor): string {
  return JSON.stringify({
    callId: anchor.callId,
    widgetId: anchor.widgetId,
    props: anchor.props,
    truth: truncateChars(anchor.truth, ANCHOR_TRUTH_MAX_CHARS),
  });
}

export const DEFAULT_ANCHOR_FOLLOW_UP_TEXT = '请基于当前图示参数解释地理原理与数值变化。';

export function formatAnchoredUserInput(userText: string, anchor: WidgetAnchor): string {
  const cleanText = userText.trim() || DEFAULT_ANCHOR_FOLLOW_UP_TEXT;
  return `<widget_anchor>${serializeWidgetAnchor(anchor)}</widget_anchor>\n${cleanText}`;
}

export function formatWidgetFollowUpPrompt<K extends GisWidgetId>(
  widgetId: K,
  props: GisWidgetPropsMap[K],
): string {
  const spec = GIS_WIDGET_REGISTRY[widgetId];
  const summary = spec.computeGroundTruthSummary(props);
  return `基于上方「${spec.title}」中我刚调整的参数（${summary}），请直接解释当前参数下的地理原理与数值变化。除非我明确要求切换其他模型或视角，否则不要重复调用 render_gis_widget 生成重复图示。`;
}
