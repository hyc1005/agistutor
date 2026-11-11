import {
  coordinateValue, displayName, findFeature, formatValue, hasDisplayableValue, listValue, recordValue, wordsValue,
} from './scene-data.ts';
import type { Bounds, FeatureRef, LessonScene, SceneLayer } from './scene-types';

export const MAX_SCENES = 30;
const MAX_FOCUS = 60;
const MAX_LABELS = 30;

function parseBounds(value: unknown): Bounds {
  if (!Array.isArray(value) || value.length !== 2) throw new Error('地图范围应为 [[西, 南], [东, 北]]。');
  const [west, south] = coordinateValue(value[0]);
  const [east, north] = coordinateValue(value[1]);
  if (west >= east) throw new Error('地图范围需要西边界小于东边界。');
  if (south >= north) throw new Error('地图范围需要南边界小于北边界。');
  return [[west, south], [east, north]];
}

function parseRef(value: unknown, layerIds: Set<string>, label: string): FeatureRef {
  const ref = recordValue(value, label);
  const layerId = wordsValue(ref.layerId, `${label}的图层 ID`, 80);
  if (!layerIds.has(layerId)) throw new Error(`${label}引用了未知图层 ${layerId}。`);
  const featureId = ref.featureId;
  if (!((typeof featureId === 'string' && featureId.trim() !== '') || (typeof featureId === 'number' && Number.isFinite(featureId)))) {
    throw new Error(`${label}的 featureId 应为字符串或数字。`);
  }
  return { layerId, featureId };
}

function parseRefList(value: unknown, layerIds: Set<string>, label: string, max: number): FeatureRef[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error(`${label}应为数组。`);
  if (value.length > max) throw new Error(`${label}最多 ${max} 项。`);
  const refs = value.map((item) => parseRef(item, layerIds, label));
  const keys = refs.map((ref) => `${ref.layerId}\u0000${typeof ref.featureId}:${String(ref.featureId)}`);
  if (new Set(keys).size !== keys.length) throw new Error(`${label}重复引用了同一要素。`);
  return refs;
}

/** Parse and validate the optional `scenes` array of a course package. */
export function parseScenes(value: unknown, layerIds: Set<string>): LessonScene[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error('scenes 应为数组。');
  if (!value.length) return [];
  if (value.length > MAX_SCENES) throw new Error(`讲解场景最多 ${MAX_SCENES} 个。`);
  const ids = new Set<string>();
  return value.map((raw, index) => {
    const scene = recordValue(raw, '讲解场景');
    const id = wordsValue(scene.id, `第 ${index + 1} 个场景的 id`, 80);
    if (ids.has(id)) throw new Error(`讲解场景 ID ${id} 重复。`);
    ids.add(id);
    const label = wordsValue(scene.label, `场景 ${id} 的导航短标题`, 60);
    const title = wordsValue(scene.title, `场景 ${id} 的标题`, 120);
    const body = wordsValue(scene.body, `场景 ${id} 的正文`, 1600);
    const question = scene.question === undefined ? undefined : wordsValue(scene.question, `场景 ${id} 的学习问题`, 300);
    const observation = scene.observation === undefined ? undefined : wordsValue(scene.observation, `场景 ${id} 的观察提示`, 600);
    const map = recordValue(scene.map, `场景 ${label} 的地图配置`);
    const bounds = map.bounds === undefined ? undefined : parseBounds(map.bounds);
    const layerRefs = listValue(map.layers, `场景「${label}」的图层`, 32).map((item) => {
      const ref = recordValue(item, '场景图层');
      const layerId = wordsValue(ref.id, '场景图层 ID', 80);
      if (!layerIds.has(layerId)) throw new Error(`场景「${label}」引用了未知图层 ${layerId}。`);
      if (ref.visible !== undefined && typeof ref.visible !== 'boolean') throw new Error('visible 应填 true 或 false。');
      return { id: layerId, visible: ref.visible !== false };
    });
    if (new Set(layerRefs.map((ref) => ref.id)).size !== layerRefs.length) throw new Error(`场景「${label}」重复引用了同一图层。`);
    const focus = parseRefList(map.focus, layerIds, `场景「${label}」的重点对象`, MAX_FOCUS);
    const labels = map.labels === undefined ? [] : (() => {
      if (!Array.isArray(map.labels)) throw new Error(`场景「${label}」的标注应为数组。`);
      if (map.labels.length > MAX_LABELS) throw new Error(`场景「${label}」的标注最多 ${MAX_LABELS} 个。`);
      return map.labels.map((item) => {
        const source = recordValue(item, '标注');
        return { feature: parseRef(source.feature, layerIds, `场景「${label}」的标注`), field: wordsValue(source.field, `场景「${label}」的标注字段`, 80) };
      });
    })();
    if (map.fillPattern !== undefined && map.fillPattern !== 'solid' && map.fillPattern !== 'hatch') throw new Error('fillPattern 只能是 solid 或 hatch。');
    let table: LessonScene['table'];
    if (scene.table != null) {
      const source = recordValue(scene.table, `场景「${label}」的教学表格`);
      const layerId = wordsValue(source.layerId, '教学表格图层 ID', 80);
      if (!layerIds.has(layerId)) throw new Error(`场景「${label}」的教学表格引用了未知图层 ${layerId}。`);
      const featureIds = listValue(source.featureIds, '教学表格记录', 200).map((item) => {
        if (!((typeof item === 'string' && item.trim() !== '') || (typeof item === 'number' && Number.isFinite(item)))) throw new Error('教学表格的记录 ID 应为字符串或数字。');
        return item;
      });
      const fields = Array.isArray(source.fields) ? source.fields.map((item) => wordsValue(item, '教学表格字段', 80)) : [];
      const pendingFields = source.pendingFields === undefined ? [] : listValue(source.pendingFields, '待计算列', 8).map((item) => {
        const pending = recordValue(item, '待计算列');
        return { name: wordsValue(pending.name, '待计算列的字段名', 80), label: wordsValue(pending.label, '待计算列的展示名', 40) };
      });
      table = { layerId, featureIds, fields, ...(pendingFields.length ? { pendingFields } : {}) };
    }
    if (scene.transition !== undefined && scene.transition !== 'smooth' && scene.transition !== 'instant') throw new Error('transition 只能是 smooth 或 instant。');
    return {
      id, label, title, body,
      ...(question ? { question } : {}),
      ...(observation ? { observation } : {}),
      map: {
        ...(bounds ? { bounds } : {}),
        layers: layerRefs,
        ...(focus.length ? { focus } : {}),
        ...(labels.length ? { labels } : {}),
        ...(map.fillPattern ? { fillPattern: map.fillPattern as 'solid' | 'hatch' } : {}),
      },
      ...(table ? { table } : {}),
      ...(scene.transition ? { transition: scene.transition as 'smooth' | 'instant' } : {}),
    };
  });
}

/**
 * Feature-level reference checks. Structural checks already ran; this needs the
 * real layer data, so it runs after the GeoJSON has been read.
 */
export function checkSceneRefs(scenes: readonly LessonScene[], layers: readonly SceneLayer[]): string[] {
  const errors: string[] = [];
  const byId = new Map(layers.map((layer) => [layer.id, layer]));
  for (const scene of scenes) {
    for (const ref of scene.map.focus ?? []) {
      const layer = byId.get(ref.layerId);
      if (!layer) { errors.push(`场景「${scene.label}」的重点对象引用了不存在的图层 ${ref.layerId}。`); continue; }
      if (!findFeature(layer, ref.featureId)) errors.push(`场景「${scene.label}」的重点对象 ${ref.featureId} 在图层「${layer.name}」中不存在。`);
    }
    for (const item of scene.map.labels ?? []) {
      const layer = byId.get(item.feature.layerId);
      if (!layer) { errors.push(`场景「${scene.label}」的标注引用了不存在的图层 ${item.feature.layerId}。`); continue; }
      const feature = findFeature(layer, item.feature.featureId);
      if (!feature) { errors.push(`场景「${scene.label}」的标注要素 ${item.feature.featureId} 在图层「${layer.name}」中不存在。`); continue; }
      if (!hasDisplayableValue(feature, item.field)) errors.push(`场景「${scene.label}」的标注字段 ${item.field} 在要素 ${displayName(feature)} 上没有可展示的值。`);
    }
    const table = scene.table;
    if (table) {
      const layer = byId.get(table.layerId);
      if (!layer) { errors.push(`场景「${scene.label}」的教学表格引用了不存在的图层 ${table.layerId}。`); continue; }
      for (const id of table.featureIds) {
        if (!findFeature(layer, id)) errors.push(`场景「${scene.label}」的教学表格记录 ${id} 在图层「${layer.name}」中不存在。`);
      }
    }
  }
  return errors;
}

/** First N table rows as readable text, used by the editor summary. */
export function tablePreview(scene: LessonScene, layer: SceneLayer) {
  const table = scene.table;
  if (!table) return [];
  const fields = [...table.fields, ...(table.pendingFields ?? []).map((field) => field.name)];
  return table.featureIds.flatMap((id) => {
    const feature = findFeature(layer, id);
    return feature ? [fields.map((field) => formatValue(feature.properties[field])).join(' · ')] : [];
  });
}
