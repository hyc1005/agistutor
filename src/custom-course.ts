import type { RustProject } from './campus';

type Point = { x: number; y: number };
type Geometry = { type: 'Point' | 'Polyline' | 'Polygon'; shape: object; points: Point[] };
type Layer = { id: string; name: string; data: { type: 'FeatureCollection'; features: unknown[] } };
type Stage = {
  title: string; body: string; steps: string[];
  layers: { id: string; visible: boolean }[];
  view?: { center: [number, number]; metersPerPixel: number };
};
export type CustomCourse = { id: string; title: string; attribution: string; layers: Layer[]; stages: Stage[] };
const STORAGE = 'agistutor:custom-courses:v1';
export const MAX_PACKAGE = 2 * 1024 * 1024;
export const courseTemplate = {
  version: 1, title: '认识校园设施', attribution: '填写数据来源',
  layers: [{ id: 'sites', name: '校园设施', file: 'sites.geojson' }],
  stages: [
    { title: '显示设施图层', body: '在图层列表中显示校园设施。', hints: ['勾选校园设施左边的方框。'], layers: [{ id: 'sites', visible: false }] },
    { title: '查看设施位置', body: '放大地图，比较设施所在的位置。', layers: [{ id: 'sites', visible: true }] },
  ],
};

function record(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label}应为对象。`);
  return value as Record<string, unknown>;
}

function list(value: unknown, label: string, max = Infinity): unknown[] {
  if (!Array.isArray(value) || !value.length || value.length > max) throw new Error(`${label}需要至少一项，且不能超过允许的数量。`);
  return value;
}

function words(value: unknown, label: string, max = 800) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${label}需要填写文字，限 ${max} 字符。`);
  return value.trim();
}

function coordinate(value: unknown): Point {
  if (!Array.isArray(value) || typeof value[0] !== 'number' || typeof value[1] !== 'number'
    || !Number.isFinite(value[0]) || !Number.isFinite(value[1]) || Math.abs(value[0]) > 180 || Math.abs(value[1]) > 85.0511) {
    throw new Error('坐标应为 WGS84 的经度、纬度，且在 Web Mercator 可显示范围内。');
  }
  return { x: value[0], y: value[1] };
}

function geometry(value: unknown): Geometry {
  const { type, coordinates } = record(value, '要素几何');
  const line = (v: unknown) => {
    const points = list(v, '线坐标').map(coordinate);
    if (points.length < 2) throw new Error('线至少需要两个坐标。');
    return points;
  };
  const polygon = (v: unknown) => list(v, '面环').map(ring => {
    const points = line(ring), last = points.at(-1)!;
    if (points.length < 4 || points[0].x !== last.x || points[0].y !== last.y) throw new Error('面环需要至少四个坐标，且首尾闭合。');
    return points;
  });
  switch (type) {
    case 'Point': { const point = coordinate(coordinates); return { type: 'Point', shape: { Point: point }, points: [point] }; }
    case 'MultiPoint': { const points = list(coordinates, '点坐标').map(coordinate); return { type: 'Point', shape: { MultiPoint: points }, points }; }
    case 'LineString':
    case 'MultiLineString': {
      const lines = type === 'LineString' ? [line(coordinates)] : list(coordinates, '线坐标').map(line);
      return { type: 'Polyline', shape: { Line: lines }, points: lines.flat() };
    }
    case 'Polygon':
    case 'MultiPolygon': {
      const polygons = type === 'Polygon' ? [polygon(coordinates)] : list(coordinates, '面坐标').map(polygon);
      return { type: 'Polygon', shape: { Polygon: polygons }, points: polygons.flat(2) };
    }
    default: throw new Error('请选择点、线或面 GeoJSON，几何集合请先拆分。');
  }
}

function dataset(layer: Layer) {
  const features = layer.data.features.map(raw => {
    const feature = record(raw, 'GeoJSON 要素');
    if (feature.type !== 'Feature') throw new Error('GeoJSON 中存在无效要素。');
    return { geometry: geometry(feature.geometry), properties: record(feature.properties ?? {}, '要素属性') };
  });
  const type = features[0].geometry.type;
  if (features.some(item => item.geometry.type !== type)) throw new Error(`图层「${layer.name}」混合了点、线或面，请先拆成独立图层。`);
  const fields = [...new Set(features.flatMap(item => Object.keys(item.properties)))].map(name => ({
    name, ty: features.every(item => typeof item.properties[name] === 'number' && Number.isFinite(item.properties[name])) ? 'Double' : 'Text',
  }));
  return {
    points: features.flatMap(item => item.geometry.points),
    dataset: { name: layer.name, geometry_type: type, fields,
      features: features.map(({ geometry: item, properties }, index) => ({ id: index + 1, geometry: item.shape,
        attrs: fields.map(({ name, ty }) => {
          const value = properties[name];
          return ty === 'Double' ? { Float: value } : { Text: value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value) };
        }),
      })),
    },
  };
}

export function importCourse(raw: unknown, files: Map<string, unknown>): CustomCourse {
  const course = record(raw, '课程');
  if (course.version !== 1) throw new Error('课程配置的 version 必须为 1。');
  const layers = list(course.layers, '图层', 32).map(value => {
    const source = record(value, '图层');
    const id = words(source.id, '图层 ID', 80), name = words(source.name, '图层名称', 80);
    const data = record(source.data ?? files.get(String(source.file)), `图层「${name}」的 GeoJSON 数据`);
    if (data.type !== 'FeatureCollection' || data.crs != null) throw new Error(`图层「${name}」需要 WGS84 GeoJSON FeatureCollection。`);
    const layer: Layer = { id, name, data: { type: 'FeatureCollection', features: list(data.features, `图层「${name}」的要素`) } };
    dataset(layer);
    return layer;
  });
  for (const field of ['id', 'name'] as const) {
    if (new Set(layers.map(layer => layer[field])).size !== layers.length) throw new Error('图层 ID 和名称均须唯一。');
  }
  const stages = list(course.stages, '关卡', 30).map((value): Stage => {
    const stage = record(value, '关卡');
    const title = words(stage.title, '关卡标题', 100);
    const layerRefs = list(stage.layers, `「${title}」的图层`, 32).map(item => {
      const ref = record(item, '关卡图层');
      const id = words(ref.id, '关卡图层 ID', 80);
      if (!layers.some(layer => layer.id === id)) throw new Error(`「${title}」引用了未知图层 ${id}。`);
      if (ref.visible !== undefined && typeof ref.visible !== 'boolean') throw new Error('visible 应填 true 或 false。');
      return { id, visible: ref.visible !== false };
    });
    if (new Set(layerRefs.map(ref => ref.id)).size !== layerRefs.length) throw new Error(`「${title}」重复引用了同一图层。`);
    let view: Stage['view'];
    if (stage.view != null) {
      const { center, metersPerPixel } = record(stage.view, '初始地图视图');
      const { x, y } = coordinate(center);
      if (typeof metersPerPixel !== 'number' || metersPerPixel <= 0 || !Number.isFinite(metersPerPixel)) throw new Error('metersPerPixel 必须是正数。');
      view = { center: [x, y], metersPerPixel };
    }
    return { title, body: words(stage.body, '任务卡内容'), steps: stage.hints === undefined ? [] : list(stage.hints, '提示', 12).map(item => words(item, '提示')), layers: layerRefs, view };
  });
  return { id: crypto.randomUUID(), title: words(course.title, '课程标题', 100), attribution: typeof course.attribution === 'string' ? course.attribution.trim().slice(0, 300) : '', layers, stages };
}

export function customProject(course: CustomCourse, index: number): RustProject {
  const stage = course.stages[index];
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  const palette = [[194, 55, 83, 255], [87, 115, 193, 255], [144, 169, 145, 210]];
  const layers = stage.layers.map(({ id, visible }, i) => {
    const layer = course.layers.find(item => item.id === id)!;
    const source = dataset(layer);
    for (const point of source.points) {
      west = Math.min(west, point.x); east = Math.max(east, point.x);
      south = Math.min(south, point.y); north = Math.max(north, point.y);
    }
    const color = palette[i % palette.length];
    return { id: i + 1, name: layer.name, visible, transparency: 0, selection: [], dataset: source.dataset,
      renderer: { Single: { fill: color, stroke: color, stroke_width: 2, size: 8, marker: 'Circle' } },
      labels: { enabled: false, field: '', size: 12, color: [48, 44, 80, 255], halo: true, bold: false },
    };
  });
  const [longitude, latitude] = stage.view?.center ?? [(west + east) / 2, (south + north) / 2];
  const radians = Math.PI / 180;
  const projectY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * radians / 2)) * 6378137;
  const camera = {
    center: { x: longitude * radians * 6378137, y: projectY(latitude) },
    res: stage.view?.metersPerPixel ?? Math.max(1.4, (east - west) * 111319 / 460, (projectY(north) - projectY(south)) / 360),
    bearing: 0, pitch: 0,
  };
  const map = { name: stage.title, basemap: 'Paper', camera, graticule: false, next_layer_id: layers.length + 1, layers };
  return { format: 1, name: course.title, maps: [map], active_map: 0, gp_history: [] };
}

export function readCourses(): CustomCourse[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}

export function saveCourses(courses: CustomCourse[]) {
  localStorage.setItem(STORAGE, JSON.stringify(courses));
}
