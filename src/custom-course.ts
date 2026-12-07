import type { CustomCourseBadge } from './achievements';
import type { Geometry, Position } from 'geojson';
import type { LessonScene, SavedLayer, SceneLayer } from './scene-types';
import {
  buildSceneLayer, findFeature, geometryPoints, idKey, listValue, recordValue, savedLayerOf, wordsValue,
} from './scene-data.ts';
import { checkSceneRefs, parseScenes } from './scene-config.ts';

/** Structured attribute query configured by an author on one practical stage. */
export type AttributeQuery = {
  layerId: string;
  where: string;
  expectedFeatureIds: (string | number)[];
};

export type Stage = {
  title: string; body: string; steps: string[];
  layers: { id: string; visible: boolean }[];
  view?: { center: [number, number]; metersPerPixel: number };
  reviewSceneId?: string;
  attributeQuery?: AttributeQuery;
};

export type CourseLayer = { id: string; name: string; data?: unknown; file?: string; colorSlot?: number };

export function stabilizeColorSlots<T extends CourseLayer>(layers: T[]): T[] {
  return layers.map((layer, index) => ({ ...layer, colorSlot: layer.colorSlot ?? index }));
}

/** Structured course used by the editor. Layer data may still live in a file. */
export type CourseConfig = {
  title: string;
  attribution: string;
  layers: CourseLayer[];
  scenes: LessonScene[];
  stages: Stage[];
  /** Optional guest verification seal awarded when a learner completes this custom course. */
  badge?: CustomCourseBadge;
};

/** Persisted course: normalized layers, scenes and stages. */
export type CustomCourse = {
  id: string;
  title: string;
  attribution: string;
  layers: SavedLayer[];
  scenes: LessonScene[];
  stages: Stage[];
  badge?: CustomCourseBadge;
};

const STORAGE = 'agistutor:custom-courses:v1';
export const MAX_PACKAGE = 2 * 1024 * 1024;
const MAX_LAYERS = 32;
const MAX_STAGES = 30;
export const MAX_QUERY_OBJECTS = 200;
export const MAX_QUERY_TEXT = 2000;
export const MAX_COLOR_SLOT = 999;

type RustFeature = { id: number; geometry: Record<string, unknown>; attrs: unknown[] };
type Dataset = {
  points: Position[];
  dataset: {
    name: string; geometry_type: string; fields: { name: string; ty: string }[];
    features: RustFeature[];
  };
};
type Run = { tool: string; ok: boolean; params?: Record<string, unknown>; outputs?: string[] };

export type RustLayer = {
  id: number; name: string; visible: boolean;
  selection?: number[];
  dataset: { geometry_type: string; fields?: { name: string; ty?: string }[]; features: unknown[] };
};
export type RustProject = {
  format: number; name: string; active_map: number;
  maps: { layers: RustLayer[] }[];
  gp_history: Run[];
};

const coord = ([x, y]: Position) => ({ x, y });

function rustGeometry(geometry: Geometry): Record<string, unknown> {
  switch (geometry.type) {
    case 'Point': return { Point: coord(geometry.coordinates) };
    case 'MultiPoint': return { MultiPoint: geometry.coordinates.map(coord) };
    case 'LineString': return { Line: [geometry.coordinates.map(coord)] };
    case 'MultiLineString': return { Line: geometry.coordinates.map((line) => line.map(coord)) };
    case 'Polygon': return { Polygon: [geometry.coordinates.map((ring) => ring.map(coord))] };
    case 'MultiPolygon': return { Polygon: geometry.coordinates.map((polygon) => polygon.map((ring) => ring.map(coord))) };
    default: throw new Error('当前教学工程暂不支持该几何类型。');
  }
}

/** Convert one saved layer into the RustGIS dataset and its point cloud. */
export function rustDataset(layer: SavedLayer): Dataset {
  const scene = buildSceneLayer(layer);
  return {
    points: scene.features.flatMap((feature) => geometryPoints(feature.geometry)),
    dataset: {
      name: scene.name,
      geometry_type: scene.geometry,
      fields: scene.fields.map((field) => ({ name: field.name, ty: field.type })),
      features: scene.features.map((feature, index) => ({
        id: index + 1,
        geometry: rustGeometry(feature.geometry),
        attrs: scene.fields.map((field) => {
          const value = feature.properties[field.name];
          return field.type === 'Double' && typeof value === 'number' && Number.isFinite(value)
            ? { Float: value }
            : { Text: value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value) };
        }),
      })),
    },
  };
}

function record(value: unknown, label: string): Record<string, unknown> {
  return recordValue(value, label);
}

function list(value: unknown, label: string, max = Infinity): unknown[] {
  return listValue(value, label, max);
}

function words(value: unknown, label: string, max = 800) {
  return wordsValue(value, label, max);
}

function readView(value: unknown): Stage['view'] {
  const { center, metersPerPixel } = record(value, '初始地图视图');
  const source = list(center, '视图中心', 2);
  if (source.length !== 2 || typeof source[0] !== 'number' || typeof source[1] !== 'number'
    || !Number.isFinite(source[0]) || !Number.isFinite(source[1]) || Math.abs(source[0]) > 180 || Math.abs(source[1]) > 85.0511) {
    throw new Error('视图中心应为 WGS84 的经度、纬度。');
  }
  if (typeof metersPerPixel !== 'number' || metersPerPixel <= 0 || !Number.isFinite(metersPerPixel)) throw new Error('metersPerPixel 必须是正数。');
  return { center: [source[0], source[1]], metersPerPixel };
}

function readColorSlot(value: unknown, label: string): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > MAX_COLOR_SLOT) {
    throw new Error(`${label}的颜色槽位应为 0–${MAX_COLOR_SLOT} 的整数。`);
  }
  return value as number;
}

function readAttributeQuery(value: unknown, stageTitle: string, stageLayerIds: Set<string>): AttributeQuery {
  const source = record(value, `「${stageTitle}」的查询设置`);
  const layerId = wordsValue(source.layerId, `「${stageTitle}」的查询图层 ID`, 80);
  if (!stageLayerIds.has(layerId)) throw new Error(`「${stageTitle}」的查询图层 ${layerId} 不在本关图层中。`);
  if (typeof source.where !== 'string') throw new Error(`「${stageTitle}」的查询条件应为文本。`);
  const where = source.where.trim();
  if (!where) throw new Error(`「${stageTitle}」的查询条件不能为空。`);
  if (where.length > MAX_QUERY_TEXT) throw new Error(`「${stageTitle}」的查询条件最多 ${MAX_QUERY_TEXT} 个字符。`);
  const sourceList = source.expectedFeatureIds;
  if (!Array.isArray(sourceList)) throw new Error(`「${stageTitle}」的预期对象应为数组。`);
  if (!sourceList.length) throw new Error(`「${stageTitle}」至少需要选择 1 个预期对象。`);
  const raw = listValue(sourceList, `「${stageTitle}」的预期对象`, MAX_QUERY_OBJECTS);
  const expectedFeatureIds = raw.map((item) => {
    if (typeof item === 'string' && item.trim() !== '' && item.length <= 200) return item;
    if (typeof item === 'number' && Number.isFinite(item)) return item;
    throw new Error(`「${stageTitle}」的预期对象 ID 应为字符串或数字。`);
  });
  if (new Set(expectedFeatureIds.map(idKey)).size !== expectedFeatureIds.length) {
    throw new Error(`「${stageTitle}」的预期对象重复。`);
  }
  return { layerId, where, expectedFeatureIds };
}

// Structure only: external files and embedded geography are not needed to render tasks.
export function validateCourseConfig(raw: unknown): CourseConfig {
  const course = record(raw, '课程');
  if (course.version !== 1) throw new Error('课程配置的 version 必须为 1。');
  const title = words(course.title, '课程标题', 100);
  const layers = list(course.layers, '图层', MAX_LAYERS).map((value) => {
    const source = record(value, '图层');
    const id = words(source.id, '图层 ID', 80), name = words(source.name, '图层名称', 80);
    const colorSlot = readColorSlot(source.colorSlot, `图层「${name}」`);
    const base = { id, name, ...(colorSlot === undefined ? {} : { colorSlot }) };
    return source.data != null ? { ...base, data: source.data } : { ...base, file: words(source.file, `图层「${name}」的文件名`, 255) };
  });
  for (const field of ['id', 'name'] as const) {
    if (new Set(layers.map((layer) => layer[field])).size !== layers.length) throw new Error('图层 ID 和名称均须唯一。');
  }
  const layerIds = new Set(layers.map((layer) => layer.id));
  const scenes = parseScenes(course.scenes, layerIds);
  const stageList = list(course.stages, '关卡', MAX_STAGES).map((value): Stage => {
    const stage = record(value, '关卡');
    const stageTitle = words(stage.title, '关卡标题', 100);
    const layerRefs = list(stage.layers, `「${stageTitle}」的图层`, MAX_LAYERS).map((item) => {
      const ref = record(item, '关卡图层');
      const id = words(ref.id, '关卡图层 ID', 80);
      if (!layerIds.has(id)) throw new Error(`「${stageTitle}」引用了未知图层 ${id}。`);
      if (ref.visible !== undefined && typeof ref.visible !== 'boolean') throw new Error('visible 应填 true 或 false。');
      return { id, visible: ref.visible !== false };
    });
    if (new Set(layerRefs.map((ref) => ref.id)).size !== layerRefs.length) throw new Error(`「${stageTitle}」重复引用了同一图层。`);
    const view = stage.view == null ? undefined : readView(stage.view);
    const hints = stage.hints === undefined || (Array.isArray(stage.hints) && !stage.hints.length) ? [] : list(stage.hints, '提示', 12);
    const reviewSceneId = stage.reviewSceneId === undefined ? undefined : words(stage.reviewSceneId, '返回讲解场景 ID', 80);
    if (reviewSceneId && !scenes.some((scene) => scene.id === reviewSceneId)) throw new Error(`「${stageTitle}」的返回讲解场景 ${reviewSceneId} 不存在。`);
    const attributeQuery = stage.attributeQuery === undefined
      ? undefined
      : readAttributeQuery(stage.attributeQuery, stageTitle, new Set(layerRefs.map((ref) => ref.id)));
    return {
      title: stageTitle, body: words(stage.body, '任务卡内容'),
      steps: hints.map((item) => words(item, '提示')), layers: layerRefs,
      ...(view ? { view } : {}), ...(reviewSceneId ? { reviewSceneId } : {}),
      ...(attributeQuery ? { attributeQuery } : {}),
    };
  });
  return { title, attribution: typeof course.attribution === 'string' ? course.attribution.trim().slice(0, 300) : '', layers, scenes, stages: stageList };
}

function problemMessage(problem: unknown) {
  return problem instanceof Error ? problem.message : '地理数据无效。';
}

/** Structured config → course package JSON (`steps` is stored as `hints`). */
export function courseConfigToJson(config: CourseConfig) {
  return {
    version: 1,
    title: config.title,
    attribution: config.attribution,
    layers: config.layers.map((layer) => ({
      id: layer.id, name: layer.name,
      ...(layer.colorSlot === undefined ? {} : { colorSlot: layer.colorSlot }),
      ...(layer.data !== undefined ? { data: layer.data } : { file: layer.file }),
    })),
    scenes: config.scenes,
    stages: config.stages.map((stage) => ({
      title: stage.title,
      body: stage.body,
      hints: stage.steps,
      layers: stage.layers,
      ...(stage.view ? { view: stage.view } : {}),
      ...(stage.reviewSceneId ? { reviewSceneId: stage.reviewSceneId } : {}),
      ...(stage.attributeQuery ? { attributeQuery: stage.attributeQuery } : {}),
    })),
  };
}

export type ResolvedCourse = {
  layers: Map<string, SceneLayer>;
  missingFiles: string[];
  dataErrors: string[];
  refErrors: string[];
};

/** Read the data behind a structured config without allocating an id. */
export function resolveCourseData(config: CourseConfig, files: Map<string, unknown>): ResolvedCourse {
  const missingFiles: string[] = [];
  const dataErrors: string[] = [];
  const layers = new Map<string, SceneLayer>();
  for (const source of config.layers) {
    let data = source.data;
    if (data == null) {
      const file = source.file!;
      if (!files.has(file)) { missingFiles.push(file); continue; }
      data = files.get(file);
    }
    try { layers.set(source.id, buildSceneLayer({ id: source.id, name: source.name, data })); }
    catch (problem) { dataErrors.push(`图层「${source.name}」：${problemMessage(problem)}`); }
  }
  const complete = layers.size === config.layers.length;
  const refErrors = complete ? checkSceneRefs(config.scenes, [...layers.values()]) : [];
  return { layers, missingFiles, dataErrors, refErrors };
}

export function validatePackageSize(config: string, files: readonly { size: number }[]) {
  if (new Blob([config]).size + files.reduce((size, file) => size + file.size, 0) > MAX_PACKAGE) {
    throw new Error('课程配置和地理数据合计不能超过 2 MiB。');
  }
}

export function importCourse(raw: unknown, files: Map<string, unknown>): CustomCourse {
  const config = validateCourseConfig(raw);
  const { layers, missingFiles, dataErrors, refErrors } = resolveCourseData(config, files);
  if (missingFiles.length) throw new Error(`缺少地理数据文件：${missingFiles.join('、')}。`);
  if (dataErrors.length) throw new Error(dataErrors[0]);
  if (refErrors.length) throw new Error(refErrors[0]);
  for (const stage of config.stages) {
    const query = stage.attributeQuery;
    if (!query) continue;
    const layer = layers.get(query.layerId);
    if (!layer || query.expectedFeatureIds.some((id) => !findFeature(layer, id))) {
      throw new Error(`「${stage.title}」的预期对象不在查询图层中。`);
    }
  }
  // Complete structure and GeoJSON validation must finish before allocating an ID.
  return {
    title: config.title,
    attribution: config.attribution,
    scenes: config.scenes,
    stages: config.stages,
    layers: config.layers.map((source, index) => ({
      ...savedLayerOf(layers.get(source.id)!),
      colorSlot: source.colorSlot ?? index,
    })),
    id: crypto.randomUUID(),
  };
}

/** Render-time layers for a saved course. */
export function courseSceneLayers(course: CustomCourse): SceneLayer[] {
  return course.layers.map((layer) => buildSceneLayer(layer));
}

export const MAPPING_VERSION = 1;

/** Local metadata key bound to one stage project; cleared together with it. */
export function stageMappingKey(projectKey: string) {
  return `${projectKey}:mapping`;
}

export type StageLayerMapping = {
  courseLayerId: string;
  runtimeLayerId: number;
  /** Runtime feature ID minus one indexes into this list of normalized GeoJSON IDs. */
  featureIds: (string | number)[];
};

/** Creation-time identity of one stage project: course layers, runtime IDs and features. */
export type StageMapping = {
  version: typeof MAPPING_VERSION;
  courseId: string;
  stageIndex: number;
  layers: StageLayerMapping[];
};

/**
 * Build the one mapping shared by project creation and result checking.
 * Runtime layer IDs come from the course layer order, never from `stage.layers`
 * order or from the reversed drawing list.
 */
export function stageMapping(course: CustomCourse, index: number): StageMapping {
  const stage = course.stages[index];
  if (!stage) throw new Error('关卡不存在。');
  const included = new Set(stage.layers.map((ref) => ref.id));
  const layers: StageLayerMapping[] = [];
  course.layers.forEach((layer, position) => {
    if (!included.has(layer.id)) return;
    const features = buildSceneLayer(layer).features;
    layers.push({ courseLayerId: layer.id, runtimeLayerId: position + 1, featureIds: features.map((feature) => feature.id) });
  });
  return { version: MAPPING_VERSION, courseId: course.id, stageIndex: index, layers };
}

export function customProject(course: CustomCourse, index: number, mapping = stageMapping(course, index)): RustProject {
  const stage = course.stages[index];
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  const palette = [[194, 55, 83, 255], [87, 115, 193, 255], [144, 169, 145, 210]];
  const byId = new Map(mapping.layers.map((entry) => [entry.courseLayerId, entry]));
  const layers = course.layers.flatMap((layer, position) => {
    const identity = byId.get(layer.id);
    const ref = stage.layers.find((item) => item.id === layer.id);
    if (!identity || !ref) return [];
    const source = rustDataset(layer);
    for (const [x, y] of source.points) {
      west = Math.min(west, x); east = Math.max(east, x);
      south = Math.min(south, y); north = Math.max(north, y);
    }
    // 颜色槽位随图层保存，重排层序不会改变同一图层的颜色。
    const slot = layer.colorSlot ?? position;
    const color = palette[slot % palette.length];
    // RustGIS 也按单一颜色描边；相邻面同色时看不出边界，因此面用更深一档的轮廓。
    const stroke = source.dataset.geometry_type === 'Polygon'
      ? [Math.round(color[0] * 0.62), Math.round(color[1] * 0.62), Math.round(color[2] * 0.62), 255]
      : color;
    return [{
      id: identity.runtimeLayerId, name: layer.name, visible: ref.visible, transparency: 0, selection: [], dataset: source.dataset,
      renderer: { Single: { fill: color, stroke, stroke_width: 2, size: 8, marker: 'Circle' } },
      labels: { enabled: false, field: '', size: 12, color: [48, 44, 80, 255], halo: true, bold: false },
    }];
  // RustGIS 的图层列表第一项绘制在最上层，课程配置沿用 MapLibre 的第一项在最下层。
  // 这里已经按课程图层顺序（首项在底）生成，再反转，使两边的叠放一致。
  }).reverse();
  const [longitude, latitude] = stage.view?.center ?? [(west + east) / 2, (south + north) / 2];
  const radians = Math.PI / 180;
  const projectY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * radians / 2)) * 6378137;
  const camera = {
    center: { x: longitude * radians * 6378137, y: projectY(latitude) },
    res: stage.view?.metersPerPixel ?? Math.max(1.4, (east - west) * 111319 / 460, (projectY(north) - projectY(south)) / 360),
    bearing: 0, pitch: 0,
  };
  const nextLayerId = mapping.layers.reduce((max, entry) => Math.max(max, entry.runtimeLayerId), 0) + 1;
  const map = { name: stage.title, basemap: 'Paper', camera, graticule: false, next_layer_id: nextLayerId, layers };
  return { format: 1, name: course.title, maps: [map], active_map: 0, gp_history: [] };
}

export function readCourses(): CustomCourse[] {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.flatMap((raw) => {
      try {
        const course = record(raw, '课程');
        if (typeof course.id !== 'string' || typeof course.title !== 'string' || !Array.isArray(course.layers) || !Array.isArray(course.stages)) return [];
        const layers = course.layers as SavedLayer[];
        const layerIds = new Set(layers.map((layer) => layer.id));
        const scenes = (() => {
          try { return parseScenes(course.scenes, layerIds); } catch { return []; }
        })();
        return [{ id: course.id, title: course.title, attribution: String(course.attribution ?? ''), layers, scenes, stages: course.stages as Stage[] }];
      } catch { return []; }
    });
  } catch { return []; }
}

export function saveCourses(courses: CustomCourse[]) {
  localStorage.setItem(STORAGE, JSON.stringify(courses));
}

/** True when a saved course has a usable teaching table in any scene. */
export function courseHasTable(scenes: readonly LessonScene[]) {
  return scenes.some((scene) => !!scene.table);
}
