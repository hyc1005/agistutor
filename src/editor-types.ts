import { courseConfigToJson, MAX_QUERY_OBJECTS, MAX_QUERY_TEXT, validateCourseConfig, type CourseConfig, type Stage } from './custom-course.ts';
import { findFeature } from './scene-data.ts';
import type { LessonScene, SceneLayer } from './scene-types';

export type Upload = { data: unknown; size: number };
export type Draft = { config: CourseConfig; uploads: Map<string, Upload> };
export type Resolved = {
  map: Map<string, SceneLayer>;
  list: SceneLayer[];
  missing: string[];
  errors: string[];
  refErrors: string[];
};
export type Problem = { category: string; message: string; step: number; sceneId?: string; stageIndex?: number };

export const STEP_TITLES = ['数据', '概念讲解', '实操关卡', '检查与保存'] as const;

export function serialize(config: CourseConfig) {
  return JSON.stringify(courseConfigToJson(config), null, 2);
}

export function emptyConfig(): CourseConfig {
  return { title: '', attribution: '', layers: [], scenes: [], stages: [] };
}

export function maxSuffix(ids: readonly string[], prefix: string) {
  let max = 0;
  for (const id of ids) {
    const match = new RegExp(`^${prefix}-(\\d+)$`).exec(id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return max;
}

/** Layer references, described as the screens that would break if removed. */
export function referencedBy(config: CourseConfig, layerId: string) {
  const refs: string[] = [];
  for (const scene of config.scenes) {
    if (scene.map.layers.some((ref) => ref.id === layerId)) refs.push(`讲解「${scene.label || scene.title || scene.id}」`);
    if (scene.table?.layerId === layerId) refs.push(`讲解「${scene.label || scene.title || scene.id}」的教学表格`);
    if (scene.map.focus?.some((ref) => ref.layerId === layerId)) refs.push(`讲解「${scene.label || scene.title || scene.id}」的重点对象`);
    if (scene.map.labels?.some((label) => label.feature.layerId === layerId)) refs.push(`讲解「${scene.label || scene.title || scene.id}」的标注`);
  }
  for (const stage of config.stages) {
    if (stage.layers.some((ref) => ref.id === layerId)) refs.push(`实操「${stage.title || '未命名关卡'}」`);
    if (stage.attributeQuery?.layerId === layerId) refs.push(`实操「${stage.title || '未命名关卡'}」的查询图层`);
  }
  return refs;
}

export function directToLab(config: CourseConfig) {
  return config.scenes.length === 0;
}

export function emptyStage(layers: CourseConfig['layers']): Stage {
  return { title: '', body: '', steps: [], layers: layers.map((layer) => ({ id: layer.id, visible: true })) };
}

export function emptyScene(layers: CourseConfig['layers'], id: string): LessonScene {
  return {
    id, label: '', title: '', body: '',
    map: { layers: layers.map((layer) => ({ id: layer.id, visible: true })) },
    transition: 'smooth',
  };
}

export function collectProblems(draft: Draft, resolved: Resolved, packageError: string): Problem[] {
  const { config } = draft;
  const problems: Problem[] = [];
  if (!config.title.trim()) problems.push({ category: '基本信息', message: '请填写课程名称。', step: 0 });
  if (!config.layers.length) problems.push({ category: '地理数据', message: '至少需要上传一份点、线或面 GeoJSON。', step: 0 });
  for (const file of resolved.missing) problems.push({ category: '地理数据', message: `缺少数据文件：${file}。`, step: 0 });
  for (const message of resolved.errors) problems.push({ category: '地理数据', message, step: 0 });

  if (!directToLab(config)) {
    if (!config.scenes.length) problems.push({ category: '讲解内容', message: '尚未添加讲解步骤。', step: 1 });
    for (const scene of config.scenes) {
      for (const [field, label] of [['label', '导航短标题'], ['title', '标题'], ['body', '正文']] as const) {
        if (!String(scene[field] ?? '').trim()) problems.push({ category: '讲解内容', message: `场景 ${scene.id} 缺少${label}。`, step: 1, sceneId: scene.id });
      }
      if (!scene.map.layers.length) problems.push({ category: '讲解内容', message: `场景「${scene.label || scene.id}」没有勾选任何图层。`, step: 1, sceneId: scene.id });
    }
  }
  if (resolved.refErrors.length) {
    for (const message of resolved.refErrors) problems.push({ category: '地图引用', message, step: 1 });
  }

  if (!config.stages.length) problems.push({ category: '实操任务', message: '至少需要一个实操关卡。', step: 2 });
  config.stages.forEach((stage, index) => {
    if (!stage.title.trim()) problems.push({ category: '实操任务', message: `第 ${index + 1} 关缺少任务标题。`, step: 2, stageIndex: index });
    if (!stage.body.trim()) problems.push({ category: '实操任务', message: `第 ${index + 1} 关缺少任务正文。`, step: 2, stageIndex: index });
    if (!stage.layers.length) problems.push({ category: '初始状态', message: `第 ${index + 1} 关没有包含任何图层。`, step: 2, stageIndex: index });
    else if (!stage.layers.some((ref) => ref.visible)) problems.push({ category: '初始状态', message: `第 ${index + 1} 关的图层全部初始隐藏，学生看不到任何内容。`, step: 2, stageIndex: index });
    const query = stage.attributeQuery;
    if (query) {
      const label = `第 ${index + 1} 关`;
      const layer = config.layers.find((item) => item.id === query.layerId);
      if (!stage.layers.some((ref) => ref.id === query.layerId)) {
        problems.push({ category: '查询检查', message: `${label}的查询图层不在本关图层中。`, step: 2, stageIndex: index });
      } else if (!layer) {
        problems.push({ category: '查询检查', message: `${label}的查询图层已不存在。`, step: 2, stageIndex: index });
      }
      if (!query.where.trim()) problems.push({ category: '查询检查', message: `${label}还没有填写 SQL 条件。`, step: 2, stageIndex: index });
      else if (query.where.length > MAX_QUERY_TEXT) problems.push({ category: '查询检查', message: `${label}的 SQL 条件超过 ${MAX_QUERY_TEXT} 个字符。`, step: 2, stageIndex: index });
      if (!query.expectedFeatureIds.length) {
        problems.push({ category: '查询检查', message: `${label}至少需要选择 1 个预期对象。`, step: 2, stageIndex: index });
      } else if (query.expectedFeatureIds.length > MAX_QUERY_OBJECTS) {
        problems.push({ category: '查询检查', message: `${label}的预期对象最多 ${MAX_QUERY_OBJECTS} 个。`, step: 2, stageIndex: index });
      } else if (new Set(query.expectedFeatureIds.map((id) => `${typeof id}:${id}`)).size !== query.expectedFeatureIds.length) {
        problems.push({ category: '查询检查', message: `${label}的预期对象有重复。`, step: 2, stageIndex: index });
      } else if (layer) {
        const resolvedLayer = resolved.map.get(query.layerId);
        if (resolvedLayer) {
          const missing = query.expectedFeatureIds.filter((id) => !findFeature(resolvedLayer, id));
          if (missing.length) {
            problems.push({ category: '查询检查', message: `${label}的预期对象 ${missing.map(String).join('、')} 不在图层「${layer.name}」中。`, step: 2, stageIndex: index });
          }
        }
      }
    }
  });

  try { validateCourseConfig(courseConfigToJson(config)); }
  catch (error) {
    const message = error instanceof Error ? error.message : '课程结构无效。';
    const already = problems.some((problem) => problem.message === message);
    if (!already) {
      const step = /场景/.test(message) ? 1 : /关卡|提示|metersPerPixel|visible/.test(message) ? 2 : /图层/.test(message) ? 0 : 0;
      problems.push({ category: '结构检查', message, step });
    }
  }
  if (packageError) problems.push({ category: '包大小', message: packageError, step: 3 });
  return problems;
}

export function sceneWithLayerRefs(scene: LessonScene, layerIds: readonly string[]): LessonScene {
  const keep = new Set(layerIds);
  return {
    ...scene,
    map: {
      ...scene.map,
      layers: scene.map.layers.filter((ref) => keep.has(ref.id)),
      focus: scene.map.focus?.filter((ref) => keep.has(ref.layerId)),
      labels: scene.map.labels?.filter((label) => keep.has(label.feature.layerId)),
    },
    ...(scene.table && keep.has(scene.table.layerId) ? {} : { table: undefined }),
  };
}
