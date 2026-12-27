import { buildSceneLayer, findFeature, hasDisplayableValue } from '../scene-data.ts';
import type { SavedLayer } from '../scene-types.ts';
import { evaluateSimpleWhere } from '../unified-course.ts';
import type { PresetDatasetId } from './schema.ts';

type GeoJsonCollection = SavedLayer['data'];
type GeoJsonFeature = GeoJsonCollection['features'][number];
const MAX_MERCATOR_LAT = 85.0511;

export class CourseAuthoringError extends Error {
  readonly fieldPath: string;
  readonly hint?: string;

  constructor(fieldPath: string, message: string, hint?: string) {
    super(hint ? `[${fieldPath}] ${message}（建议：${hint}）` : `[${fieldPath}] ${message}`);
    this.name = 'CourseAuthoringError';
    this.fieldPath = fieldPath;
    this.hint = hint;
  }
}

function isPlainRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function toTrimmedString(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v.trim() || fallback;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? '是' : '否';
  return fallback;
}

const VISUAL_META_LABEL: Record<string, string> = {
  'geo-sketch': '空间几何示意画布',
  bars: '定量柱状对比',
  formula: '多滑条公式实验室',
  'compare-matrix': '多维对照矩阵',
  'profile-chart': '二维剖面/曲线图',
  timeline: '演化步骤轨道',
  diagram: '地学构造剖面',
  hotspot: '交互热点图',
  swipe: '双图卷帘对比',
  image: '展品图板',
};

/* --------------------- WGS84 GeoJSON Validation & Guard ------------------- */

function assertLonLat(coord: unknown, path: string): [number, number] {
  if (!Array.isArray(coord) || coord.length < 2) {
    throw new CourseAuthoringError(path, '坐标必须为 [经度, 纬度] 二元数组', '例如 [116.39, 39.91]');
  }
  const lon = Number(coord[0]);
  const lat = Number(coord[1]);
  if (!Number.isFinite(lon) || !Number.isFinite(lat)) {
    throw new CourseAuthoringError(path, '经纬度必须为有限数字');
  }
  if (lon < -180 || lon > 180) {
    throw new CourseAuthoringError(path, `经度 ${lon} 超出 WGS84 范围 [-180, 180]`, '请检查是否把经纬度顺序写反，或误用了投影米制坐标');
  }
  if (lat < -90 || lat > 90) {
    throw new CourseAuthoringError(path, `纬度 ${lat} 超出 WGS84 范围 [-90, 90]`, '请确认坐标格式为 [经度, 纬度]（WGS84）');
  }
  const safeLat = Math.max(-MAX_MERCATOR_LAT, Math.min(MAX_MERCATOR_LAT, lat));
  return [lon, safeLat];
}

function normalizeClosedRing(ring: unknown, path: string): [number, number][] {
  if (!Array.isArray(ring) || ring.length < 3) {
    throw new CourseAuthoringError(path, 'Polygon 环至少需要 3 个有效顶点');
  }
  const pts = ring.map((c, ci) => assertLonLat(c, `${path}[${ci}]`));
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    pts.push([first[0], first[1]]);
  }
  if (pts.length < 4) {
    throw new CourseAuthoringError(path, 'Polygon 环闭合后至少需要 4 个坐标');
  }
  return pts;
}

function normalizeGeometryCoords(geom: Record<string, unknown>, path: string): GeoJsonFeature['geometry'] {
  const gType = geom.type;
  const coords = geom.coordinates;
  if (gType === 'Point') {
    return { type: 'Point', coordinates: assertLonLat(coords, `${path}.coordinates`) };
  }
  if (gType === 'MultiPoint' || gType === 'LineString') {
    if (!Array.isArray(coords) || coords.length < (gType === 'LineString' ? 2 : 1)) {
      throw new CourseAuthoringError(`${path}.coordinates`, `${gType} 坐标点数量不足`);
    }
    const pts = coords.map((c, i) => assertLonLat(c, `${path}.coordinates[${i}]`));
    return { type: gType, coordinates: pts };
  }
  if (gType === 'MultiLineString') {
    if (!Array.isArray(coords) || coords.length === 0) {
      throw new CourseAuthoringError(`${path}.coordinates`, 'MultiLineString 缺少有效线段数组');
    }
    const lines = coords.map((line, li) => {
      if (!Array.isArray(line) || line.length < 2) {
        throw new CourseAuthoringError(`${path}.coordinates[${li}]`, 'MultiLineString 每条线至少需要 2 个顶点');
      }
      return line.map((c, ci) => assertLonLat(c, `${path}.coordinates[${li}][${ci}]`));
    });
    return { type: 'MultiLineString', coordinates: lines };
  }
  if (gType === 'Polygon') {
    if (!Array.isArray(coords) || coords.length === 0) {
      throw new CourseAuthoringError(`${path}.coordinates`, 'Polygon 缺少有效环数组');
    }
    const rings = coords.map((ring, ri) => normalizeClosedRing(ring, `${path}.coordinates[${ri}]`));
    return { type: 'Polygon', coordinates: rings };
  }
  if (gType === 'MultiPolygon') {
    if (!Array.isArray(coords) || coords.length === 0) {
      throw new CourseAuthoringError(`${path}.coordinates`, 'MultiPolygon 缺少多边形数组');
    }
    const polys = coords.map((poly, pi) => {
      if (!Array.isArray(poly) || poly.length === 0) {
        throw new CourseAuthoringError(`${path}.coordinates[${pi}]`, 'MultiPolygon 子多边形无效');
      }
      return poly.map((ring, ri) => normalizeClosedRing(ring, `${path}.coordinates[${pi}][${ri}]`));
    });
    return { type: 'MultiPolygon', coordinates: polys };
  }
  throw new CourseAuthoringError(
    `${path}.type`,
    `不支持的几何类型「${String(gType ?? '')}」`,
    '仅支持 Point / MultiPoint / LineString / MultiLineString / Polygon / MultiPolygon',
  );
}

/**
 * Split a GeoJSON FeatureCollection into pure single-geometry buckets (Point / Polyline / Polygon)
 * so MapLibre & RustGIS never reject mixed layers (e.g. Thiessen seed Points + Voronoi Polygons).
 */
export function splitGeoJsonByGeometryKind(
  collection: GeoJsonCollection,
): Array<{ kind: 'Point' | 'Polyline' | 'Polygon'; suffix: string; labelSuffix: string; data: GeoJsonCollection }> {
  const buckets: Record<'Point' | 'Polyline' | 'Polygon', GeoJsonFeature[]> = {
    Point: [],
    Polyline: [],
    Polygon: [],
  };
  for (const f of collection.features) {
    const t = f.geometry?.type;
    if (t === 'Point' || t === 'MultiPoint') buckets.Point.push(f);
    else if (t === 'LineString' || t === 'MultiLineString') buckets.Polyline.push(f);
    else if (t === 'Polygon' || t === 'MultiPolygon') buckets.Polygon.push(f);
  }
  const order: Array<{ kind: 'Point' | 'Polyline' | 'Polygon'; suffix: string; labelSuffix: string }> = [
    { kind: 'Polygon', suffix: 'polygons', labelSuffix: '面' },
    { kind: 'Polyline', suffix: 'lines', labelSuffix: '线' },
    { kind: 'Point', suffix: 'points', labelSuffix: '点' },
  ];
  return order
    .filter((entry) => buckets[entry.kind].length > 0)
    .map((entry) => ({
      ...entry,
      data: { type: 'FeatureCollection' as const, features: buckets[entry.kind] },
    }));
}

/**
 * Validate and normalize an inline GeoJSON FeatureCollection with strict WGS84 bounds checking.
 */
export function validateWgs84GeoJson(raw: unknown, maxFeatures = 60): GeoJsonCollection {
  if (!isPlainRecord(raw)) {
    throw new CourseAuthoringError('data', 'GeoJSON 数据应为对象', '请传入 { type: "FeatureCollection", features: [...] }');
  }
  if (raw.type !== 'FeatureCollection' || !Array.isArray(raw.features)) {
    throw new CourseAuthoringError('data', 'GeoJSON 必须为 FeatureCollection 且包含 features 数组');
  }
  if (raw.features.length === 0) {
    throw new CourseAuthoringError('data.features', 'GeoJSON 至少需要 1 个要素');
  }
  if (raw.features.length > maxFeatures) {
    throw new CourseAuthoringError('data.features', `内联 GeoJSON 要素数量 ${raw.features.length} 超过上限 ${maxFeatures}`, '请精简要素数量，或使用 source="preset" 绑定内置公共数据集');
  }

  const seenIds = new Set<string>();
  const features: GeoJsonFeature[] = raw.features.map((item, idx) => {
    const fPath = `data.features[${idx}]`;
    if (!isPlainRecord(item)) {
      throw new CourseAuthoringError(fPath, '要素应为对象');
    }
    if (!isPlainRecord(item.geometry)) {
      throw new CourseAuthoringError(`${fPath}.geometry`, '要素缺少有效 geometry 对象');
    }
    const normalizedGeom = normalizeGeometryCoords(item.geometry, `${fPath}.geometry`);

    let fid: string | number = typeof item.id === 'string' && item.id.trim()
      ? item.id.trim().slice(0, 64)
      : typeof item.id === 'number' && Number.isFinite(item.id)
        ? item.id
        : `feat-${idx + 1}`;
    while (seenIds.has(String(fid))) {
      fid = `feat-${idx + 1}-${seenIds.size + 1}`;
    }
    seenIds.add(String(fid));

    const props: Record<string, unknown> = isPlainRecord(item.properties)
      ? { ...item.properties }
      : {};
    return {
      type: 'Feature',
      id: fid,
      properties: props,
      geometry: normalizedGeom,
    };
  });

  return { type: 'FeatureCollection', features };
}

/* ------------------- Built-in Preset Dataset Conversion ------------------- */

export function convertPresetDatasetToGeoJson(
  presetId: PresetDatasetId,
  raw: unknown,
  options: { where?: string; maxFeatures?: number } = {},
): GeoJsonCollection {
  const maxFeatures = Math.max(1, Math.min(100, Math.round(options.maxFeatures ?? 40)));
  const where = typeof options.where === 'string' ? options.where.trim() : '';
  let features: GeoJsonFeature[] = [];

  if (presetId === 'uc-davis') {
    if (!isPlainRecord(raw) || !Array.isArray(raw.features)) {
      throw new CourseAuthoringError('presetId', 'uc-davis 数据集格式异常');
    }
    features = (raw.features as unknown[]).flatMap((item, idx) => {
      if (!isPlainRecord(item) || !isPlainRecord(item.geometry)) return [];
      const props = isPlainRecord(item.properties) ? item.properties : {};
      const id = typeof item.id === 'string' || typeof item.id === 'number' ? item.id : `campus-${idx + 1}`;
      return [{
        type: 'Feature' as const,
        id,
        properties: { ...props },
        geometry: item.geometry as unknown as GeoJsonFeature['geometry'],
      }];
    });
  } else if (presetId === 'usgs-2025-m5') {
    if (!isPlainRecord(raw) || !Array.isArray(raw.quakes)) {
      throw new CourseAuthoringError('presetId', 'usgs-2025-m5 数据集格式异常');
    }
    features = (raw.quakes as unknown[]).flatMap((q, idx) => {
      if (!Array.isArray(q) || q.length < 4) return [];
      const lon = Number(q[0]);
      const lat = Number(q[1]);
      const depthKm = Number(q[2]);
      const mag = Number(q[3]);
      if (!Number.isFinite(lon) || !Number.isFinite(lat)) return [];
      const depthBand = depthKm <= 70 ? '浅源' : depthKm <= 300 ? '中源' : '深源';
      return [{
        type: 'Feature' as const,
        id: `eq-${idx + 1}`,
        properties: {
          name: `M${mag} 地震 (${depthKm}km)`,
          mag,
          depth_km: depthKm,
          depth_band: depthBand,
          lon,
          lat,
        },
        geometry: { type: 'Point', coordinates: [lon, lat] },
      }];
    });
  } else if (presetId === 'pb2002-boundaries') {
    if (!isPlainRecord(raw) || !Array.isArray(raw.segments)) {
      throw new CourseAuthoringError('presetId', 'pb2002-boundaries 数据集格式异常');
    }
    const regimes = Array.isArray(raw.regimes) ? raw.regimes.map(String) : [];
    features = (raw.segments as unknown[]).flatMap((seg, idx) => {
      if (!Array.isArray(seg) || seg.length < 2 || !Array.isArray(seg[1]) || seg[1].length < 2) return [];
      const regimeIdx = Number(seg[0]);
      const regime = regimes[regimeIdx] ?? `regime-${regimeIdx}`;
      return [{
        type: 'Feature' as const,
        id: `pb-${idx + 1}`,
        properties: {
          name: `${regime} 边界 #${idx + 1}`,
          regime,
        },
        geometry: { type: 'LineString', coordinates: seg[1] as number[][] },
      }];
    });
  } else {
    throw new CourseAuthoringError('presetId', `不支持的内置数据集「${String(presetId)}」`, '可选值：uc-davis / usgs-2025-m5 / pb2002-boundaries');
  }

  if (where) {
    features = features.filter((f) => evaluateSimpleWhere(f.properties ?? {}, where));
    if (features.length === 0) {
      throw new CourseAuthoringError('where', `筛选条件 "${where}" 在数据集 ${presetId} 中未命中任何要素`, '请放宽条件或先不传 where 查看可用字段与取值');
    }
  }

  return {
    type: 'FeatureCollection',
    features: features.slice(0, maxFeatures),
  };
}

/* ------------------ Zero-Token Geometry Bypass Summary -------------------- */

export interface LayerAgentSummary {
  id: string;
  name: string;
  featureCount: number;
  geometryTypes: string[];
  fields: string[];
  sampleFeatureIds: (string | number)[];
  sampleProperties: Record<string, unknown>[];
}

export function summarizeLayerForAgent(layer: SavedLayer): LayerAgentSummary {
  const features = layer.data?.features ?? [];
  const geomSet = new Set<string>();
  const fieldSet = new Set<string>();
  for (const f of features) {
    if (f.geometry?.type) geomSet.add(f.geometry.type);
    if (f.properties && typeof f.properties === 'object') {
      for (const k of Object.keys(f.properties)) fieldSet.add(k);
    }
  }
  const sample = features.slice(0, 5);
  return {
    id: layer.id,
    name: layer.name,
    featureCount: features.length,
    geometryTypes: Array.from(geomSet),
    fields: Array.from(fieldSet).slice(0, 20),
    sampleFeatureIds: sample.map((f, idx) => f.id ?? idx),
    sampleProperties: sample.map((f) => ({ id: f.id, ...(f.properties ?? {}) })),
  };
}

/* --------------------- Fault-Tolerant Normalization ----------------------- */

function normalizeVisual(rawVisual: unknown, path: string): Record<string, unknown> {
  if (!isPlainRecord(rawVisual)) {
    throw new CourseAuthoringError(path, 'visual 必须为对象', '请至少指定 kind（如 bars / formula / compare-matrix / profile-chart / timeline）');
  }
  const kind = toTrimmedString(rawVisual.kind);
  if (!kind) {
    throw new CourseAuthoringError(`${path}.kind`, 'visual.kind 不能为空', '可选：bars / formula / compare-matrix / profile-chart / timeline');
  }

  if (kind === 'bars') {
    const rawItems = Array.isArray(rawVisual.items) ? rawVisual.items : [];
    if (rawItems.length === 0) {
      throw new CourseAuthoringError(`${path}.items`, 'bars 至少需要 1 个柱状项', '格式：[{ label: "区域A", value: 85 }]');
    }
    return {
      kind: 'bars',
      unit: toTrimmedString(rawVisual.unit, ''),
      items: rawItems.slice(0, 8).map((item, i) => {
        if (!isPlainRecord(item)) throw new CourseAuthoringError(`${path}.items[${i}]`, '柱状项应为对象');
        return {
          label: toTrimmedString(item.label, `项目 ${i + 1}`),
          value: Number(item.value) || 0,
          ...(item.note !== undefined ? { note: toTrimmedString(item.note) } : {}),
          ...(item.accent ? { accent: true } : {}),
        };
      }),
    };
  }

  if (kind === 'formula') {
    const rawParams = Array.isArray(rawVisual.params) ? rawVisual.params : [];
    if (rawParams.length === 0) {
      throw new CourseAuthoringError(`${path}.params`, 'formula 至少需要 1 个滑条参数', '格式：[{ name: "nir", label: "近红外", min: 0, max: 1, step: 0.05, defaultValue: 0.6 }]');
    }
    const expr = toTrimmedString(rawVisual.expression);
    if (!expr) {
      throw new CourseAuthoringError(`${path}.expression`, 'formula 缺少数学表达式 expression');
    }
    const params = rawParams.slice(0, 3).map((p, pi) => {
      if (!isPlainRecord(p)) throw new CourseAuthoringError(`${path}.params[${pi}]`, '参数应为对象');
      const min = Number.isFinite(Number(p.min)) ? Number(p.min) : 0;
      const rawMax = Number(p.max);
      const max = Number.isFinite(rawMax) && rawMax > min ? rawMax : min + 10;
      const rawStep = Number(p.step);
      const step = Number.isFinite(rawStep) && rawStep > 0 ? rawStep : Number(((max - min) / 20).toFixed(4)) || 1;
      const rawDef = Number(p.defaultValue);
      const defaultValue = Number.isFinite(rawDef) ? Math.min(max, Math.max(min, rawDef)) : Number(((min + max) / 2).toFixed(3));
      return {
        id: toTrimmedString(p.id, `p${pi + 1}`),
        name: toTrimmedString(p.name, `x${pi + 1}`),
        label: toTrimmedString(p.label, toTrimmedString(p.name, `参数 ${pi + 1}`)),
        min,
        max,
        step,
        defaultValue,
        ...(p.unit !== undefined ? { unit: toTrimmedString(p.unit) } : {}),
      };
    });
    const bands = Array.isArray(rawVisual.bands)
      ? rawVisual.bands.slice(0, 6).flatMap((b, bi) => {
          if (!isPlainRecord(b) || !Number.isFinite(Number(b.max))) return [];
          return [{
            max: Number(b.max),
            label: toTrimmedString(b.label, `区间 ${bi + 1}`),
            ...(b.tone === 'good' || b.tone === 'warn' || b.tone === 'neutral' ? { tone: b.tone } : {}),
          }];
        })
      : undefined;
    return {
      kind: 'formula',
      expression: expr,
      resultLabel: toTrimmedString(rawVisual.resultLabel, '计算结果'),
      ...(rawVisual.resultUnit !== undefined ? { resultUnit: toTrimmedString(rawVisual.resultUnit) } : {}),
      ...(Number.isFinite(Number(rawVisual.minResult)) ? { minResult: Number(rawVisual.minResult) } : {}),
      ...(Number.isFinite(Number(rawVisual.maxResult)) ? { maxResult: Number(rawVisual.maxResult) } : {}),
      params,
      ...(bands && bands.length > 0 ? { bands } : {}),
    };
  }

  if (kind === 'compare-matrix') {
    const rawCols = Array.isArray(rawVisual.columns) ? rawVisual.columns : [];
    const columns = rawCols.slice(0, 6).map((c, ci) => {
      if (typeof c === 'string') return { id: `col-${ci + 1}`, label: c.trim() || `维度 ${ci + 1}` };
      if (!isPlainRecord(c)) throw new CourseAuthoringError(`${path}.columns[${ci}]`, '列配置应为对象或字符串');
      return {
        id: toTrimmedString(c.id, `col-${ci + 1}`),
        label: toTrimmedString(c.label, toTrimmedString(c.id, `维度 ${ci + 1}`)),
      };
    });
    if (columns.length < 2) {
      throw new CourseAuthoringError(`${path}.columns`, 'compare-matrix 至少需要 2 列', '格式：[{ id: "area", label: "面积保真" }, { id: "angle", label: "角度保真" }]');
    }
    const rawRows = Array.isArray(rawVisual.rows) ? rawVisual.rows : [];
    if (rawRows.length === 0) {
      throw new CourseAuthoringError(`${path}.rows`, 'compare-matrix 至少需要 1 行');
    }
    const rows = rawRows.slice(0, 8).map((r, ri) => {
      if (!isPlainRecord(r)) throw new CourseAuthoringError(`${path}.rows[${ri}]`, '行配置应为对象');
      const values: Record<string, string> = {};
      const rowVals = r.values;
      if (Array.isArray(rowVals)) {
        columns.forEach((col, ci) => {
          values[col.id] = toTrimmedString(rowVals[ci], '—');
        });
      } else if (isPlainRecord(rowVals)) {
        columns.forEach((col) => {
          const direct = rowVals[col.id] ?? rowVals[col.label];
          values[col.id] = toTrimmedString(direct, '—');
        });
      } else {
        columns.forEach((col) => { values[col.id] = '—'; });
      }
      return {
        id: toTrimmedString(r.id, `row-${ri + 1}`),
        label: toTrimmedString(r.label, `方案 ${ri + 1}`),
        values,
        ...(r.highlight ? { highlight: true } : {}),
        ...(r.badge !== undefined ? { badge: toTrimmedString(r.badge) } : {}),
      };
    });
    return {
      kind: 'compare-matrix',
      columns,
      rows,
      ...(rawVisual.footnote !== undefined ? { footnote: toTrimmedString(rawVisual.footnote) } : {}),
    };
  }

  if (kind === 'profile-chart') {
    const rawSeries = Array.isArray(rawVisual.series) ? rawVisual.series : [];
    if (rawSeries.length === 0) {
      throw new CourseAuthoringError(`${path}.series`, 'profile-chart 至少需要 1 条曲线序列', '格式：[{ label: "高程", points: [{ x: "0km", y: 120 }, { x: "5km", y: 480 }] }]');
    }
    const series = rawSeries.slice(0, 3).map((s, si) => {
      if (!isPlainRecord(s)) throw new CourseAuthoringError(`${path}.series[${si}]`, '序列应为对象');
      const rawPts = Array.isArray(s.points) ? s.points : [];
      if (rawPts.length < 2) {
        throw new CourseAuthoringError(`${path}.series[${si}].points`, '每条曲线至少需要 2 个数据点');
      }
      const points = rawPts.slice(0, 24).map((pt, pi) => {
        if (!isPlainRecord(pt)) throw new CourseAuthoringError(`${path}.series[${si}].points[${pi}]`, '数据点应为对象');
        const y = Number(pt.y);
        if (!Number.isFinite(y)) {
          throw new CourseAuthoringError(`${path}.series[${si}].points[${pi}].y`, 'y 必须为有效数字');
        }
        return {
          x: toTrimmedString(pt.x, String(pi + 1)),
          y,
          ...(pt.note !== undefined ? { note: toTrimmedString(pt.note) } : {}),
        };
      });
      return {
        id: toTrimmedString(s.id, `series-${si + 1}`),
        label: toTrimmedString(s.label, `序列 ${si + 1}`),
        ...(s.color === 'accent' || s.color === 'secondary' || s.color === 'muted' ? { color: s.color } : {}),
        points,
      };
    });
    const bands = Array.isArray(rawVisual.bands)
      ? rawVisual.bands.slice(0, 4).flatMap((b, bi) => {
          if (!isPlainRecord(b)) return [];
          const min = Number(b.min);
          const max = Number(b.max);
          if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [];
          return [{ label: toTrimmedString(b.label, `参考带 ${bi + 1}`), min, max }];
        })
      : undefined;
    return {
      kind: 'profile-chart',
      xLabel: toTrimmedString(rawVisual.xLabel, '横轴'),
      yLabel: toTrimmedString(rawVisual.yLabel, '纵轴'),
      ...(rawVisual.yUnit !== undefined ? { yUnit: toTrimmedString(rawVisual.yUnit) } : {}),
      series,
      ...(bands && bands.length > 0 ? { bands } : {}),
    };
  }

  if (kind === 'timeline') {
    const rawSteps = Array.isArray(rawVisual.steps) ? rawVisual.steps : [];
    if (rawSteps.length === 0) {
      throw new CourseAuthoringError(`${path}.steps`, 'timeline 至少需要 1 个步骤节点');
    }
    return {
      kind: 'timeline',
      steps: rawSteps.slice(0, 8).map((s, si) => {
        if (!isPlainRecord(s)) throw new CourseAuthoringError(`${path}.steps[${si}]`, '步骤节点应为对象');
        return {
          id: toTrimmedString(s.id, `step-${si + 1}`),
          tag: toTrimmedString(s.tag, `步骤 ${String(si + 1).padStart(2, '0')}`),
          title: toTrimmedString(s.title, `阶段 ${si + 1}`),
          detail: toTrimmedString(s.detail, toTrimmedString(s.title, '查看该阶段要点。')),
          ...(s.metric !== undefined ? { metric: toTrimmedString(s.metric) } : {}),
        };
      }),
    };
  }

  if (kind === 'geo-sketch') {
    const clamp = (n: unknown) => {
      const v = Number(n);
      return Number.isFinite(v) ? Math.max(0, Math.min(100, v)) : 50;
    };
    const normPairs = (rawPts: unknown): [number, number][] =>
      Array.isArray(rawPts)
        ? rawPts.slice(0, 32).flatMap((p): [number, number][] =>
            Array.isArray(p) && p.length >= 2 ? [[clamp(p[0]), clamp(p[1])]] : [],
          )
        : [];
    const polygons = Array.isArray(rawVisual.polygons)
      ? rawVisual.polygons.slice(0, 12).flatMap((poly, pi) => {
          if (!isPlainRecord(poly)) return [];
          const pts = normPairs(poly.points);
          if (pts.length < 3) return [];
          return [{
            id: toTrimmedString(poly.id, `poly-${pi + 1}`),
            points: pts,
            ...(poly.label !== undefined && toTrimmedString(poly.label) ? { label: toTrimmedString(poly.label) } : {}),
            ...(poly.tone === 'accent' || poly.tone === 'secondary' || poly.tone === 'muted' || poly.tone === 'highlight' ? { tone: poly.tone } : {}),
          }];
        })
      : [];
    const lines = Array.isArray(rawVisual.lines)
      ? rawVisual.lines.slice(0, 16).flatMap((line, li) => {
          if (!isPlainRecord(line)) return [];
          const pts = normPairs(line.points);
          if (pts.length < 2) return [];
          return [{
            id: toTrimmedString(line.id, `line-${li + 1}`),
            points: pts,
            ...(line.label !== undefined && toTrimmedString(line.label) ? { label: toTrimmedString(line.label) } : {}),
            ...(line.dashed ? { dashed: true } : {}),
            ...(line.tone === 'accent' || line.tone === 'secondary' || line.tone === 'muted' ? { tone: line.tone } : {}),
          }];
        })
      : [];
    const points = Array.isArray(rawVisual.points)
      ? rawVisual.points.slice(0, 20).flatMap((pt, pti) => {
          if (!isPlainRecord(pt)) return [];
          return [{
            id: toTrimmedString(pt.id, `pt-${pti + 1}`),
            x: clamp(pt.x),
            y: clamp(pt.y),
            label: toTrimmedString(pt.label, `点 ${pti + 1}`),
            ...(pt.detail !== undefined && toTrimmedString(pt.detail) ? { detail: toTrimmedString(pt.detail) } : {}),
            ...(pt.tone === 'accent' || pt.tone === 'secondary' || pt.tone === 'muted' ? { tone: pt.tone } : {}),
          }];
        })
      : [];
    if (polygons.length === 0 && lines.length === 0 && points.length === 0) {
      throw new CourseAuthoringError(path, 'geo-sketch 至少需要包含 1 个多边形、线段或控制点');
    }
    return {
      kind: 'geo-sketch',
      ...(rawVisual.caption !== undefined && toTrimmedString(rawVisual.caption) ? { caption: toTrimmedString(rawVisual.caption) } : {}),
      ...(polygons.length ? { polygons } : {}),
      ...(lines.length ? { lines } : {}),
      ...(points.length ? { points } : {}),
    };
  }

  return rawVisual;
}

export function normalizeModuleInput(
  raw: unknown,
  ctx: { index: number; layers: SavedLayer[]; pathPrefix?: string },
): Record<string, unknown> {
  const prefix = ctx.pathPrefix ?? `modules[${ctx.index}]`;
  if (!isPlainRecord(raw)) {
    throw new CourseAuthoringError(prefix, '章节对象格式无效');
  }
  const kind = toTrimmedString(raw.kind);
  const modId = toTrimmedString(raw.id, `mod-${ctx.index + 1}`);

  if (kind === 'interactive') {
    // Fault-tolerant unwrap: if the model flattened chapter fields directly onto the module object, wrap them automatically.
    const ch = isPlainRecord(raw.chapter)
      ? raw.chapter
      : (Array.isArray(raw.states) || typeof raw.title === 'string' ? raw : null);
    if (!ch) {
      throw new CourseAuthoringError(`${prefix}.chapter`, 'interactive 章节缺少 chapter 对象', '请把 title / question / states 放在 chapter 对象内');
    }
    const chTitle = toTrimmedString(ch.title, `第 ${ctx.index + 1} 节`);
    const rawStates = Array.isArray(ch.states) ? ch.states : [];
    if (rawStates.length === 0) {
      throw new CourseAuthoringError(`${prefix}.chapter.states`, 'interactive 章节至少需要 1 个状态');
    }

    const states = rawStates.slice(0, 10).map((s, si) => {
      const sPath = `${prefix}.chapter.states[${si}]`;
      if (!isPlainRecord(s)) throw new CourseAuthoringError(sPath, '状态应为对象');
      const visual = normalizeVisual(s.visual, `${sPath}.visual`);
      const stTitle = toTrimmedString(s.title, `${chTitle} · 状态 ${si + 1}`);
      const metrics = Array.isArray(s.metrics)
        ? s.metrics.slice(0, 3).flatMap((m, mi) => {
            if (!isPlainRecord(m)) return [];
            const label = toTrimmedString(m.label, `指标 ${mi + 1}`);
            const value = toTrimmedString(m.value, '—');
            return [{ label, value }];
          })
        : [];
      const meter = isPlainRecord(s.meter)
        ? {
            label: toTrimmedString(s.meter.label, '读数'),
            value: toTrimmedString(s.meter.value, '—'),
          }
        : undefined;
      return {
        id: toTrimmedString(s.id, `st-${si + 1}`),
        title: stTitle,
        ...(s.tag !== undefined && toTrimmedString(s.tag) ? { tag: toTrimmedString(s.tag) } : {}),
        conclusion: toTrimmedString(s.conclusion, stTitle),
        metrics,
        visual,
        ...(meter ? { meter } : {}),
        ...(s.footerNote !== undefined && toTrimmedString(s.footerNote) ? { footerNote: toTrimmedString(s.footerNote) } : {}),
      };
    });

    const firstVisualKind = String((states[0]?.visual as Record<string, unknown>)?.kind ?? '');
    let control: Record<string, unknown> | undefined;
    if (isPlainRecord(ch.control)) {
      const cKind = toTrimmedString(ch.control.kind);
      if (cKind === 'buttons' || cKind === 'select') {
        const rawOpts = Array.isArray(ch.control.options) ? ch.control.options : [];
        const options = rawOpts.length > 0
          ? rawOpts.slice(0, 10).map((opt, oi) => {
              if (!isPlainRecord(opt)) {
                return { id: states[oi]?.id ?? `st-${oi + 1}`, label: toTrimmedString(opt, `选项 ${oi + 1}`) };
              }
              const oid = toTrimmedString(opt.id, states[oi]?.id ?? `st-${oi + 1}`);
              return {
                id: oid,
                label: toTrimmedString(opt.label, states[oi]?.title ?? `选项 ${oi + 1}`),
                ...(opt.meta !== undefined ? { meta: toTrimmedString(opt.meta) } : {}),
              };
            })
          : states.map((s) => ({ id: s.id, label: s.tag || s.title.slice(0, 16) }));
        control = {
          kind: cKind,
          label: toTrimmedString(ch.control.label, '切换视角'),
          options,
        };
      } else if (cKind === 'slider') {
        const min = Number(ch.control.min ?? 0);
        const max = Number(ch.control.max ?? 100);
        const safeMax = Number.isFinite(max) && max > min ? max : min + 100;
        const rawStops = Array.isArray(ch.control.stops) && ch.control.stops.length > 0
          ? ch.control.stops
          : states.map((s, si) => ({
              max: min + ((safeMax - min) * (si + 1)) / states.length,
              stateId: s.id,
              badge: s.tag,
            }));
        control = {
          kind: 'slider',
          label: toTrimmedString(ch.control.label, '调节参数'),
          min: Number.isFinite(min) ? min : 0,
          max: safeMax,
          step: Number(ch.control.step) > 0 ? Number(ch.control.step) : 1,
          unit: toTrimmedString(ch.control.unit, ''),
          defaultValue: Number.isFinite(Number(ch.control.defaultValue)) ? Number(ch.control.defaultValue) : min,
          stops: rawStops,
        };
      }
    } else if (states.length > 1) {
      // Auto-attach SegmentedButtons when multiple states exist without an explicit control
      control = {
        kind: 'buttons',
        label: '切换对照状态',
        options: states.map((s) => ({ id: s.id, label: (s.tag || s.title).slice(0, 24) })),
      };
    }

    return {
      kind: 'interactive',
      id: modId,
      chapter: {
        id: toTrimmedString(ch.id, modId),
        title: chTitle,
        exhibitTitle: toTrimmedString(ch.exhibitTitle, chTitle),
        exhibitMeta: toTrimmedString(ch.exhibitMeta, VISUAL_META_LABEL[firstVisualKind] ?? '交互模拟'),
        question: toTrimmedString(ch.question, `观察「${chTitle}」展品，核心空间规律是什么？`),
        ...(ch.missionPrompt !== undefined && toTrimmedString(ch.missionPrompt) ? { missionPrompt: toTrimmedString(ch.missionPrompt) } : {}),
        ...(ch.missionDoneLabel !== undefined && toTrimmedString(ch.missionDoneLabel) ? { missionDoneLabel: toTrimmedString(ch.missionDoneLabel) } : {}),
        ...(control ? { control } : {}),
        states,
      },
    };
  }

  if (kind === 'map-scene') {
    if (ctx.layers.length === 0) {
      throw new CourseAuthoringError(
        `${prefix}.kind`,
        '课程尚未挂载 GeoJSON 图层，无法添加 map-scene',
        '请先调用 attach_course_layer 绑定内置数据集或内联 GeoJSON 图层',
      );
    }
    const sc = isPlainRecord(raw.scene)
      ? raw.scene
      : (typeof raw.title === 'string' || typeof raw.body === 'string' ? raw : null);
    if (!sc) {
      throw new CourseAuthoringError(`${prefix}.scene`, 'map-scene 缺少 scene 对象', '请把 title / body / map 放在 scene 对象内');
    }
    const title = toTrimmedString(sc.title, toTrimmedString(sc.label, `地图讲解 ${ctx.index + 1}`)).slice(0, 120);
    const label = toTrimmedString(sc.label, title).slice(0, 60);
    const body = toTrimmedString(sc.body, `在左侧实景地图中观察「${title}」的空间分布特征。`).slice(0, 1600);
    const question = sc.question !== undefined ? toTrimmedString(sc.question).slice(0, 300) : undefined;
    const observation = sc.observation !== undefined ? toTrimmedString(sc.observation).slice(0, 600) : undefined;
    const rawMap = isPlainRecord(sc.map) ? sc.map : {};
    const builtLayers = new Map(ctx.layers.map((l) => [l.id, buildSceneLayer(l)]));

    const rawMapLayers = Array.isArray(rawMap.layers) && rawMap.layers.length > 0
      ? rawMap.layers.filter((l) => isPlainRecord(l) && builtLayers.has(toTrimmedString(l.id)))
      : [];
    const mapLayers = rawMapLayers.length > 0
      ? rawMapLayers
      : ctx.layers.map((l) => ({ id: l.id, visible: true }));

    // Prune guessed/invalid focus & labels references so checkSceneRefs never crashes
    const focus = Array.isArray(rawMap.focus)
      ? rawMap.focus.filter((ref) => {
          if (!isPlainRecord(ref)) return false;
          const lyr = builtLayers.get(toTrimmedString(ref.layerId));
          return Boolean(lyr && (typeof ref.featureId === 'string' || typeof ref.featureId === 'number') && findFeature(lyr, ref.featureId));
        })
      : undefined;

    const labels = Array.isArray(rawMap.labels)
      ? rawMap.labels.filter((lbl) => {
          if (!isPlainRecord(lbl) || !isPlainRecord(lbl.feature)) return false;
          const lyr = builtLayers.get(toTrimmedString(lbl.feature.layerId));
          const fid = lbl.feature.featureId;
          const field = toTrimmedString(lbl.field);
          if (!lyr || !field || !(typeof fid === 'string' || typeof fid === 'number')) return false;
          const feat = findFeature(lyr, fid);
          return Boolean(feat && hasDisplayableValue(feat, field));
        })
      : undefined;

    let table = sc.table;
    if (isPlainRecord(sc.table)) {
      const tLayerId = toTrimmedString(sc.table.layerId, ctx.layers[0].id);
      const tLayer = builtLayers.get(tLayerId);
      if (!tLayer) {
        throw new CourseAuthoringError(
          `${prefix}.scene.table.layerId`,
          `属性表引用了不存在的图层 "${tLayerId}"`,
          `可用图层 ID：${ctx.layers.map((l) => l.id).join(', ')}`,
        );
      }
      const rawFids = Array.isArray(sc.table.featureIds)
        ? sc.table.featureIds.filter((fid) => (typeof fid === 'string' || typeof fid === 'number') && Boolean(findFeature(tLayer, fid)))
        : [];
      const featureIds = rawFids.length > 0
        ? rawFids
        : tLayer.features.slice(0, 8).map((f) => f.id);
      const fields = Array.isArray(sc.table.fields) && sc.table.fields.length > 0
        ? sc.table.fields.map((f) => toTrimmedString(f)).filter(Boolean)
        : Object.keys(tLayer.features[0]?.properties ?? {}).slice(0, 4);
      table = { ...sc.table, layerId: tLayerId, featureIds, fields };
    }

    return {
      kind: 'map-scene',
      id: modId,
      scene: {
        ...sc,
        id: toTrimmedString(sc.id, `scene-${modId}`).slice(0, 80),
        label,
        title,
        body,
        ...(question ? { question } : {}),
        ...(observation ? { observation } : {}),
        map: {
          ...rawMap,
          layers: mapLayers,
          ...(focus ? { focus } : {}),
          ...(labels ? { labels } : {}),
        },
        ...(table ? { table } : {}),
      },
    };
  }

  if (kind === 'gis-lab') {
    if (ctx.layers.length === 0) {
      throw new CourseAuthoringError(
        `${prefix}.kind`,
        '课程尚未挂载 GeoJSON 图层，无法添加 gis-lab 实操关卡',
        '请先调用 attach_course_layer 绑定内置数据集或内联 GeoJSON 图层',
      );
    }
    const st = isPlainRecord(raw.stage)
      ? raw.stage
      : (typeof raw.title === 'string' || typeof raw.body === 'string' ? raw : null);
    if (!st) {
      throw new CourseAuthoringError(`${prefix}.stage`, 'gis-lab 缺少 stage 对象', '请把 title / body / steps / attributeQuery 放在 stage 对象内');
    }
    const title = toTrimmedString(st.title, `GIS 实操关卡 ${ctx.index + 1}`).slice(0, 100);
    const body = toTrimmedString(st.body, '进入本地 RustGIS 工作台，按步骤完成空间筛选与检查。').slice(0, 800);
    const stageLayers = Array.isArray(st.layers) && st.layers.length > 0
      ? st.layers
      : ctx.layers.map((l) => ({ id: l.id, visible: true }));
    const steps = Array.isArray(st.steps) && st.steps.length > 0
      ? st.steps.map((s) => toTrimmedString(s).slice(0, 800)).filter(Boolean).slice(0, 12)
      : ['打开按属性选择工具', '输入筛选条件并执行选择', '点击检查结果验证命中要素'];

    const stageOut: Record<string, unknown> = {
      ...st,
      title,
      body,
      steps,
      layers: stageLayers,
    };

    if (isPlainRecord(st.attributeQuery)) {
      const qLayerId = toTrimmedString(st.attributeQuery.layerId, ctx.layers[0].id);
      const targetSaved = ctx.layers.find((l) => l.id === qLayerId);
      if (!targetSaved) {
        throw new CourseAuthoringError(
          `${prefix}.stage.attributeQuery.layerId`,
          `SQL 判题引用了不存在的图层 "${qLayerId}"`,
          `可用图层 ID：${ctx.layers.map((l) => l.id).join(', ')}`,
        );
      }
      const where = toTrimmedString(st.attributeQuery.where);
      const existingIds = Array.isArray(st.attributeQuery.expectedFeatureIds)
        ? st.attributeQuery.expectedFeatureIds
        : [];
      if (where && existingIds.length === 0) {
        const built = buildSceneLayer(targetSaved);
        const matched = built.features
          .filter((f) => evaluateSimpleWhere(f.properties, where))
          .slice(0, 200)
          .map((f) => f.id);
        if (matched.length === 0) {
          const summary = summarizeLayerForAgent(targetSaved);
          throw new CourseAuthoringError(
            `${prefix}.stage.attributeQuery.where`,
            `SQL 条件 "${where}" 在图层 "${qLayerId}" 中命中 0 个要素`,
            `可用字段：${summary.fields.join(', ')}；样例属性：${JSON.stringify(summary.sampleProperties.slice(0, 2))}`,
          );
        }
        stageOut.attributeQuery = {
          layerId: qLayerId,
          where,
          expectedFeatureIds: matched,
        };
      }
    }

    return {
      kind: 'gis-lab',
      id: modId,
      stage: stageOut,
    };
  }

  throw new CourseAuthoringError(
    `${prefix}.kind`,
    `不支持的模块类型 "${kind}"`,
    '仅支持 interactive / map-scene / gis-lab',
  );
}

export function normalizeQuizItem(raw: unknown, index: number): Record<string, unknown> {
  const path = `quiz[${index}]`;
  if (!isPlainRecord(raw)) {
    throw new CourseAuthoringError(path, '自测题应为对象');
  }
  const rawChoices = Array.isArray(raw.choices) ? raw.choices : [];
  if (rawChoices.length < 2) {
    throw new CourseAuthoringError(`${path}.choices`, '自测题至少需要 2 个选项');
  }
  const letters = ['a', 'b', 'c', 'd', 'e'];
  const choices = rawChoices.slice(0, 5).map((c, ci) => {
    if (typeof c === 'string') {
      return { id: letters[ci] ?? `c${ci + 1}`, label: c.trim() || `选项 ${ci + 1}` };
    }
    if (!isPlainRecord(c)) throw new CourseAuthoringError(`${path}.choices[${ci}]`, '选项应为对象');
    return {
      id: toTrimmedString(c.id, letters[ci] ?? `c${ci + 1}`),
      label: toTrimmedString(c.label, `选项 ${ci + 1}`),
    };
  });

  const rawAnswer = toTrimmedString(raw.answer);
  let resolvedAnswer = choices[0].id;
  if (rawAnswer) {
    const exact = choices.find((c) => c.id === rawAnswer);
    const ciMatch = choices.find((c) => c.id.toLowerCase() === rawAnswer.toLowerCase());
    const labelMatch = choices.find((c) => c.label === rawAnswer);
    if (exact) resolvedAnswer = exact.id;
    else if (ciMatch) resolvedAnswer = ciMatch.id;
    else if (labelMatch) resolvedAnswer = labelMatch.id;
    else if (/^[0-4]$/.test(rawAnswer) && choices[Number(rawAnswer)]) resolvedAnswer = choices[Number(rawAnswer)].id;
    else resolvedAnswer = rawAnswer;
  }

  return {
    id: toTrimmedString(raw.id, `q-${index + 1}`),
    prompt: toTrimmedString(raw.prompt, '请结合本课内容作答：'),
    choices,
    answer: resolvedAnswer,
    explain: toTrimmedString(raw.explain, '请回顾对应章节的关键结论。'),
    ...(raw.chapterId !== undefined && toTrimmedString(raw.chapterId) ? { chapterId: toTrimmedString(raw.chapterId) } : {}),
  };
}

export function normalizeGlossaryItem(raw: unknown, index: number): { term: string; detail: string } {
  const path = `glossary[${index}]`;
  if (!isPlainRecord(raw)) {
    throw new CourseAuthoringError(path, '术语项应为对象');
  }
  const term = toTrimmedString(raw.term);
  const detail = toTrimmedString(raw.detail);
  if (!term || !detail) {
    throw new CourseAuthoringError(path, '术语需同时包含 term 与 detail');
  }
  return { term, detail };
}
