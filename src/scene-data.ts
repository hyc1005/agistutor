import type { Geometry, Position } from 'geojson';
import type {
  Bounds, FeatureRef, GeometryKind, LegendItem, LessonScene, SavedLayer, SceneCamera, SceneFeature,
  SceneField, SceneLayer, SceneTableModel,
} from './scene-types';

/** Web Mercator world circumference in metres at the equator. */
export const EARTH_CIRCUMFERENCE = 40075016.68557849;
/** MapLibre's world is 512 px wide at zoom 0. */
export const TILE_SIZE = 512;
const MAX_LAT = 85.0511;
const DEFAULT_FIELD_LIMIT = 800;

const BASE_PALETTE = ['#9aa98f', '#a3b0c4', '#c8b79c', '#b3a4b9', '#c98f7a', '#7fa3a0'];

function darken(hex: string, strength = 0.38) {
  const value = hex.replace('#', '');
  const parts = [0, 2, 4].map((offset) => Math.round(Number.parseInt(value.slice(offset, offset + 2), 16) * (1 - strength)));
  return `#${parts.map((part) => part.toString(16).padStart(2, '0')).join('')}`;
}

export function layerColor(layer: SceneLayer, index: number) {
  if (layer.color) return layer.color;
  const fill = BASE_PALETTE[index % BASE_PALETTE.length];
  // 相邻面共用一条边：同色描边会让两个片区看起来是一整块，因此面用更深一档的轮廓色。
  return { fill, stroke: layer.geometry === 'Polygon' ? darken(fill) : fill };
}

export function recordValue(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}应为对象。`);
  return value as Record<string, unknown>;
}

export function listValue(value: unknown, label: string, max = Infinity): unknown[] {
  if (!Array.isArray(value) || !value.length || value.length > max) throw new Error(`${label}需要至少一项，且不能超过允许的数量。`);
  return value;
}

export function wordsValue(value: unknown, label: string, max = DEFAULT_FIELD_LIMIT) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${label}需要填写文字，限 ${max} 字符。`);
  return value.trim();
}

export function coordinateValue(value: unknown): Position {
  if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number'
    || !Number.isFinite(value[0]) || !Number.isFinite(value[1]) || Math.abs(value[0]) > 180 || Math.abs(value[1]) > MAX_LAT) {
    throw new Error('坐标应为 WGS84 的经度、纬度，且在 Web Mercator 可显示范围内。');
  }
  return [value[0], value[1]];
}

function lineCoordinates(value: unknown): Position[] {
  const points = listValue(value, '线坐标').map(coordinateValue);
  if (points.length < 2) throw new Error('线至少需要两个坐标。');
  return points;
}

function ringCoordinates(value: unknown): Position[] {
  const points = lineCoordinates(value);
  const last = points.at(-1)!;
  if (points.length < 4 || points[0][0] !== last[0] || points[0][1] !== last[1]) throw new Error('面环需要至少四个坐标，且首尾闭合。');
  return points;
}

/** Validate one GeoJSON geometry and keep its original shape for MapLibre. */
export function parseGeometry(value: unknown): { kind: GeometryKind; geometry: Geometry } {
  const source = recordValue(value, '要素几何');
  switch (source.type) {
    case 'Point': return { kind: 'Point', geometry: { type: 'Point', coordinates: coordinateValue(source.coordinates) } };
    case 'MultiPoint': return { kind: 'Point', geometry: { type: 'MultiPoint', coordinates: listValue(source.coordinates, '点坐标').map(coordinateValue) } };
    case 'LineString': return { kind: 'Polyline', geometry: { type: 'LineString', coordinates: lineCoordinates(source.coordinates) } };
    case 'MultiLineString':
      return { kind: 'Polyline', geometry: { type: 'MultiLineString', coordinates: listValue(source.coordinates, '线坐标').map(lineCoordinates) } };
    case 'Polygon': return { kind: 'Polygon', geometry: { type: 'Polygon', coordinates: listValue(source.coordinates, '面环').map(ringCoordinates) } };
    case 'MultiPolygon':
      return { kind: 'Polygon', geometry: { type: 'MultiPolygon', coordinates: listValue(source.coordinates, '面坐标').map((polygon) => listValue(polygon, '面环').map(ringCoordinates)) } };
    default: throw new Error('请选择点、线或面 GeoJSON，几何集合请先拆分。');
  }
}

export function idKey(id: string | number) {
  return `${typeof id}:${String(id)}`;
}

function validId(value: unknown): value is string | number {
  return (typeof value === 'string' && value.trim() !== '') || (typeof value === 'number' && Number.isFinite(value));
}

/**
 * Normalize one layer: keep existing feature ids (and their type), generate
 * deterministic `auto-<n>` ids for the rest, reject duplicate ids. The input
 * object is never mutated; the returned layer owns copies.
 */
export function buildSceneLayer(source: {
  id: string; name: string; data: unknown; color?: { fill: string; stroke?: string };
}): SceneLayer {
  const data = recordValue(source.data, `图层「${source.name}」的 GeoJSON 数据`);
  if (data.type !== 'FeatureCollection' || data.crs != null) throw new Error(`图层「${source.name}」需要 WGS84 GeoJSON FeatureCollection。`);
  const parsed = listValue(data.features, `图层「${source.name}」的要素`).map((raw) => {
    const feature = recordValue(raw, 'GeoJSON 要素');
    if (feature.type !== 'Feature') throw new Error('GeoJSON 中存在无效要素。');
    if (feature.geometry == null) throw new Error(`图层「${source.name}」中有要素缺少几何。`);
    const { kind, geometry } = parseGeometry(feature.geometry);
    return { raw: feature, kind, geometry, properties: recordValue(feature.properties ?? {}, '要素属性') };
  });
  const kind = parsed[0].kind;
  if (parsed.some((item) => item.kind !== kind)) throw new Error(`图层「${source.name}」混合了点、线或面，请先拆成独立图层。`);

  // Detect duplicates among the ids that already exist before generating any.
  const used = new Map<string, string | number>();
  for (const item of parsed) {
    const rawId = item.raw.id;
    if (!validId(rawId)) continue;
    const key = idKey(rawId);
    if (used.has(key)) throw new Error(`图层「${source.name}」的要素 ID ${String(rawId)} 重复，请先修正数据。`);
    used.set(key, rawId);
  }

  const features: SceneFeature[] = parsed.map((item, index) => {
    let id = validId(item.raw.id) ? item.raw.id : undefined;
    if (id === undefined) {
      let counter = index + 1;
      let candidate = `auto-${counter}`;
      while (used.has(idKey(candidate))) { counter += 1; candidate = `auto-${counter}`; }
      used.set(idKey(candidate), candidate);
      id = candidate;
    }
    return { id, kind: item.kind, geometry: item.geometry, properties: item.properties };
  });

  return { id: source.id, name: source.name, geometry: kind, fields: layerFields(features), features, color: source.color };
}

function layerFields(features: SceneFeature[]): SceneField[] {
  const names = [...new Set(features.flatMap((feature) => Object.keys(feature.properties)))];
  return names.map((name) => ({
    name,
    type: features.every((feature) => typeof feature.properties[name] === 'number' && Number.isFinite(feature.properties[name])) ? 'Double' : 'Text',
  }));
}

/** Persist a normalized layer. Generated ids travel with the course. */
export function savedLayerOf(layer: SceneLayer): SavedLayer {
  return {
    id: layer.id,
    name: layer.name,
    data: {
      type: 'FeatureCollection',
      features: layer.features.map((feature) => ({
        type: 'Feature' as const,
        id: feature.id,
        properties: { ...feature.properties },
        geometry: feature.geometry,
      })),
    },
  };
}

export function findFeature(layer: SceneLayer, id: string | number) {
  return layer.features.find((feature) => idKey(feature.id) === idKey(id)) ?? null;
}

export function refKey(ref: FeatureRef) {
  return `${ref.layerId}\u0000${idKey(ref.featureId)}`;
}

export function resolveRef(layers: readonly SceneLayer[], ref: FeatureRef) {
  const layer = layers.find((item) => item.id === ref.layerId);
  const feature = layer ? findFeature(layer, ref.featureId) : null;
  return layer && feature ? { layer, feature } : null;
}

export function displayName(feature: SceneFeature) {
  const name = feature.properties.name;
  if (typeof name === 'string' && name.trim()) return name.trim();
  if (typeof name === 'number' && Number.isFinite(name)) return String(name);
  return String(feature.id);
}

export function formatValue(value: unknown): string {
  if (value == null) return '—';
  if (typeof value === 'string') return value.trim() ? value : '—';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '—';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') {
    try { return JSON.stringify(value); } catch { return '—'; }
  }
  return String(value);
}

export function hasDisplayableValue(feature: SceneFeature, field: string) {
  return formatValue(feature.properties[field]) !== '—';
}

function exteriorRing(geometry: Geometry): Position[] | null {
  if (geometry.type === 'Polygon') return geometry.coordinates[0] ?? null;
  if (geometry.type === 'MultiPolygon') return geometry.coordinates[0]?.[0] ?? null;
  return null;
}

/** Polygon → northernmost exterior vertex; line → middle vertex; point → itself. */
export function labelAnchor(feature: SceneFeature): [number, number] | null {
  const { geometry } = feature;
  if (geometry.type === 'Point') return [geometry.coordinates[0], geometry.coordinates[1]];
  if (geometry.type === 'MultiPoint') {
    const first = geometry.coordinates[0];
    return first ? [first[0], first[1]] : null;
  }
  if (geometry.type === 'LineString') {
    const point = geometry.coordinates[Math.floor(geometry.coordinates.length / 2)];
    return point ? [point[0], point[1]] : null;
  }
  if (geometry.type === 'MultiLineString') {
    const line = geometry.coordinates[0];
    const point = line?.[Math.floor(line.length / 2)];
    return point ? [point[0], point[1]] : null;
  }
  const ring = exteriorRing(geometry);
  if (!ring?.length) return null;
  const north = ring.reduce((best, point) => (point[1] > best[1] ? point : best));
  return [north[0], north[1]];
}

export function geometryPoints(geometry: Geometry): Position[] {
  switch (geometry.type) {
    case 'Point': return [geometry.coordinates];
    case 'MultiPoint': return geometry.coordinates;
    case 'LineString': return geometry.coordinates;
    case 'MultiLineString': return geometry.coordinates.flat();
    case 'Polygon': return geometry.coordinates.flat();
    case 'MultiPolygon': return geometry.coordinates.flat(2);
    default: return [];
  }
}

export function bboxOfFeatures(features: readonly SceneFeature[]): Bounds | null {
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const feature of features) {
    for (const [x, y] of geometryPoints(feature.geometry)) {
      west = Math.min(west, x); east = Math.max(east, x);
      south = Math.min(south, y); north = Math.max(north, y);
    }
  }
  return Number.isFinite(west) ? [[west, south], [east, north]] : null;
}

export function bboxOfLayers(layers: readonly SceneLayer[]): Bounds | null {
  const features = layers.flatMap((layer) => layer.features);
  return bboxOfFeatures(features);
}

export function sceneLayerRefs(scene: LessonScene) {
  return scene.map.layers.map((ref) => ref.id);
}

/** Scene bounds default to every referenced layer, hidden ones included. */
export function sceneCameraOf(scene: LessonScene, layers: readonly SceneLayer[]): SceneCamera | null {
  if (scene.map.bounds) return { kind: 'bounds', bounds: scene.map.bounds };
  const referenced = sceneLayerRefs(scene);
  const listed = layers.filter((layer) => referenced.includes(layer.id));
  const bounds = bboxOfLayers(listed.length ? listed : layers);
  return bounds ? { kind: 'bounds', bounds } : null;
}

export function visibleLayerIds(scene: LessonScene) {
  return scene.map.layers.filter((ref) => ref.visible).map((ref) => ref.id);
}

/** Legend derived from what the scene actually shows. */
export function deriveLegend(scene: LessonScene, layers: readonly SceneLayer[]): LegendItem[] {
  const items: LegendItem[] = [];
  for (const ref of scene.map.layers) {
    if (!ref.visible) continue;
    const layer = layers.find((item) => item.id === ref.id);
    if (!layer) continue;
    items.push({
      tone: layer.geometry === 'Polygon' ? 'polygon' : layer.geometry === 'Polyline' ? 'line' : 'point',
      label: layer.name,
      color: layerColor(layer, layers.indexOf(layer)).fill,
    });
  }
  if (scene.map.focus?.length) items.push({ tone: 'focus', label: '重点对象' });
  if (scene.map.fillPattern === 'hatch') items.push({ tone: 'hatch', label: '重点面纹理' });
  if (scene.table) items.push({ tone: 'selection', label: '表格选中的记录' });
  return items;
}

export function tableModel(scene: LessonScene, layers: readonly SceneLayer[]): SceneTableModel | null {
  const table = scene.table;
  if (!table) return null;
  const layer = layers.find((item) => item.id === table.layerId);
  if (!layer) return null;
  const columns = [
    { key: '__name', label: '记录', pending: false },
    ...table.fields.map((field) => ({ key: `field:${field}`, label: field, pending: false })),
    ...(table.pendingFields ?? []).map((field) => ({ key: `pending:${field.name}`, label: field.label, pending: true })),
  ];
  const rows = table.featureIds.flatMap((id) => {
    const feature = findFeature(layer, id);
    if (!feature) return [];
    const values: Record<string, string> = { __name: displayName(feature) };
    for (const field of table.fields) values[`field:${field}`] = formatValue(feature.properties[field]);
    for (const field of table.pendingFields ?? []) values[`pending:${field.name}`] = '待计算';
    return [{ ref: { layerId: layer.id, featureId: id }, title: displayName(feature), values }];
  });
  return { columns, rows };
}

/** Zoom on a 512 px world → Web Mercator metres per pixel (RustGIS `res`). */
export function zoomToRes(zoom: number) {
  return EARTH_CIRCUMFERENCE / (TILE_SIZE * 2 ** zoom);
}

export function resToZoom(res: number) {
  return Math.log2(EARTH_CIRCUMFERENCE / (TILE_SIZE * res));
}

export function boundsCenter(bounds: Bounds): [number, number] {
  return [(bounds[0][0] + bounds[1][0]) / 2, (bounds[0][1] + bounds[1][1]) / 2];
}

export function scaleBounds(bounds: Bounds, factor: number): Bounds {
  const [x, y] = boundsCenter(bounds);
  const halfX = ((bounds[1][0] - bounds[0][0]) / 2) * factor;
  const halfY = ((bounds[1][1] - bounds[0][1]) / 2) * factor;
  return [[x - halfX, y - halfY], [x + halfX, y + halfY]];
}

export function boundsKey(bounds: Bounds) {
  return bounds.map((corner) => corner.map((value) => value.toFixed(8)).join(',')).join(';');
}

export function cameraKey(camera: SceneCamera | null | undefined) {
  if (!camera) return 'none';
  return camera.kind === 'bounds'
    ? `bounds:${boundsKey(camera.bounds)}`
    : `view:${camera.center.map((value) => value.toFixed(8)).join(',')}@${camera.zoom.toFixed(6)}`;
}

/** Web Mercator projection into an SVG box; used by the fallback map. */
export function svgProject(bounds: Bounds, position: Position | [number, number], width: number, height: number) {
  const [[west, south], [east, north]] = bounds;
  const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  const top = mercator(north), bottom = mercator(south);
  const spanX = east - west || 1e-9;
  const spanY = top - bottom || 1e-9;
  const x = ((position[0] - west) / spanX) * width;
  const y = ((top - mercator(position[1])) / spanY) * height;
  return [x, y] as [number, number];
}
