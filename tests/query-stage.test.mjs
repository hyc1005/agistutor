import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkQuerySelection,
} from '../src/query-check.ts';
import {
  courseConfigToJson, courseSceneLayers, customProject, importCourse, stabilizeColorSlots, stageMapping, validateCourseConfig,
} from '../src/custom-course.ts';
import { collectProblems, referencedBy } from '../src/editor-types.ts';

const zones = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'zone-west', properties: { name: '西侧片区' }, geometry: { type: 'Polygon', coordinates: [[[120, 30], [120.001, 30], [120.001, 30.001], [120, 30.001], [120, 30]]] } },
    { type: 'Feature', id: 'zone-east', properties: { name: '东侧片区' }, geometry: { type: 'Polygon', coordinates: [[[120.001, 30], [120.002, 30], [120.002, 30.001], [120.001, 30.001], [120.001, 30]]] } },
  ],
};
const routes = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'route-1', properties: { name: '路线一' }, geometry: { type: 'LineString', coordinates: [[120, 30], [120.002, 30.001]] } },
  ],
};
const sites = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'site-1', properties: { name: '西入口', issue: '完好', priority: 1 }, geometry: { type: 'Point', coordinates: [120.0002, 30.0002] } },
    { type: 'Feature', id: 'site-2', properties: { name: '观景平台', issue: '护栏松动', priority: 3 }, geometry: { type: 'Point', coordinates: [120.0008, 30.0006] } },
    { type: 'Feature', properties: { name: '自动编号点', issue: '巡查', priority: 2 }, geometry: { type: 'Point', coordinates: [120.0014, 30.0004] } },
  ],
};

function config(overrides = {}) {
  return {
    version: 1,
    title: '查询验收',
    layers: [
      { id: 'zones', name: '管理片区', data: zones },
      { id: 'routes', name: '巡检路线', data: routes },
      { id: 'sites', name: '巡检点', data: sites },
    ],
    stages: [
      { title: '看片区', body: '打开片区。', hints: [], layers: [{ id: 'zones', visible: true }] },
      {
        title: '按属性查询优先巡检点', body: '运行条件。', hints: [],
        layers: [{ id: 'sites', visible: true }, { id: 'zones', visible: false }],
        attributeQuery: { layerId: 'sites', where: 'priority = 3', expectedFeatureIds: ['site-2'] },
      },
    ],
    ...overrides,
  };
}

function courseOf(overrides) {
  const parsed = validateCourseConfig(config(overrides));
  return importCourse(courseConfigToJson(parsed), new Map());
}

function projectOf(course, index) {
  return JSON.parse(JSON.stringify(customProject(course, index)));
}

function select(project, runtimeLayerId, indexes) {
  const layer = project.maps[0].layers.find((item) => item.id === runtimeLayerId);
  layer.selection = indexes;
  return project;
}

test('映射按课程图层顺序分配运行时 ID，不受关卡勾选顺序影响', () => {
  const course = courseOf();
  const mapping = stageMapping(course, 1);
  assert.deepEqual(mapping.layers.map((entry) => entry.courseLayerId), ['zones', 'sites']);
  // 课程顺序里 zones 是第 1 个、sites 是第 3 个；关卡数组顺序相反也不影响 ID。
  assert.equal(mapping.layers[0].runtimeLayerId, 1);
  assert.equal(mapping.layers[1].runtimeLayerId, 3);
  assert.deepEqual(mapping.layers[0].featureIds, ['zone-west', 'zone-east']);
  // 缺失 ID 的要素在规范化阶段获得确定性的 auto-N。
  assert.deepEqual(mapping.layers[1].featureIds, ['site-1', 'site-2', 'auto-3']);
});

test('工程按课程顺序反向排列，并使用映射中的图层 ID', () => {
  const course = courseOf();
  const project = projectOf(course, 1);
  const layers = project.maps[0].layers;
  assert.deepEqual(layers.map((layer) => layer.id), [3, 1]);
  assert.deepEqual(layers.map((layer) => layer.name), ['巡检点', '管理片区']);
  assert.equal(project.maps[0].next_layer_id, 4);
});

test('颜色槽位随图层保存，重排课程顺序不改变颜色', () => {
  const course = courseOf();
  const before = projectOf(course, 1).maps[0].layers.map((layer) => [layer.name, layer.renderer.Single.fill]);
  const stored = validateCourseConfig(courseConfigToJson(course));
  stored.layers = [stored.layers[1], stored.layers[2], stored.layers[0]];
  const reordered = importCourse(courseConfigToJson(stored), new Map());
  const after = projectOf(reordered, 1).maps[0].layers.map((layer) => [layer.name, layer.renderer.Single.fill]);
  assert.deepEqual(new Map(after), new Map(before));
});

test('旧课程图层移动前补齐颜色槽位', () => {
  const legacy = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const fixed = stabilizeColorSlots(legacy);
  fixed.reverse();
  assert.deepEqual(fixed.map((layer) => [layer.id, layer.colorSlot]), [['b', 1], ['a', 0]]);
  assert.equal(legacy[0].colorSlot, undefined);
});

test('选中预期对象通过，零选、少选、多选、同数量错选都不通过', () => {
  const course = courseOf();
  const mapping = stageMapping(course, 1);
  const query = { ...course.stages[1].attributeQuery, expectedFeatureIds: ['site-1', 'site-2'] };
  const base = projectOf(course, 1);

  assert.deepEqual(checkQuerySelection(query, select(base, 3, [0, 1]), mapping), { status: 'ok' });
  assert.deepEqual(checkQuerySelection(query, select(base, 3, []), mapping), { status: 'empty' });
  assert.deepEqual(checkQuerySelection(query, select(base, 3, [1]), mapping), { status: 'count-mismatch', actual: 1, expected: 2 });
  assert.deepEqual(checkQuerySelection(query, select(base, 3, [0, 1, 2]), mapping), { status: 'count-mismatch', actual: 3, expected: 2 });
  assert.deepEqual(checkQuerySelection(query, select(base, 3, [0, 2]), mapping), { status: 'wrong-features' });
});

test('数字与字符串 ID 严格区分', () => {
  const numeric = {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', id: 1, properties: { name: '一号' }, geometry: { type: 'Point', coordinates: [120, 30] } }],
  };
  const course = courseOf({
    layers: [{ id: 'sites', name: '巡检点', data: numeric }],
    stages: [{ title: '一关', body: '正文', hints: [], layers: [{ id: 'sites', visible: true }] }],
  });
  const mapping = stageMapping(course, 0);
  const query = { layerId: 'sites', where: 'name = 1', expectedFeatureIds: ['1'] };
  assert.deepEqual(checkQuerySelection(query, select(projectOf(course, 0), 1, [0]), mapping), { status: 'wrong-features' });
  assert.deepEqual(checkQuerySelection({ ...query, expectedFeatureIds: [1] }, select(projectOf(course, 0), 1, [0]), mapping), { status: 'ok' });
});

test('非法索引、重复索引、未知要素与旧工程映射均不通过', () => {
  const course = courseOf();
  const mapping = stageMapping(course, 1);
  const query = course.stages[1].attributeQuery;
  const base = projectOf(course, 1);

  assert.deepEqual(checkQuerySelection(query, select(base, 3, [3]), mapping), { status: 'invalid-snapshot', reason: 'selection' });
  assert.deepEqual(checkQuerySelection(query, select(base, 3, [0, 0]), mapping), { status: 'invalid-snapshot', reason: 'selection' });
  assert.deepEqual(checkQuerySelection(query, select(base, 3, [-1]), mapping), { status: 'invalid-snapshot', reason: 'selection' });
  assert.deepEqual(checkQuerySelection(query, base, null), { status: 'unknown-mapping' });
  assert.deepEqual(checkQuerySelection({ ...query, layerId: 'routes' }, select(base, 3, [1]), mapping), { status: 'missing-layer' });
});

test('快照要素数量或 ID 与创建时不一致时拒绝确认', () => {
  const course = courseOf();
  const mapping = stageMapping(course, 1);
  const query = course.stages[1].attributeQuery;
  const removed = projectOf(course, 1);
  removed.maps[0].layers.find((layer) => layer.id === 3).dataset.features.pop();
  assert.deepEqual(checkQuerySelection(query, select(removed, 3, [1]), mapping), { status: 'invalid-snapshot', reason: 'layer' });

  const renamed = projectOf(course, 1);
  renamed.maps[0].layers.find((layer) => layer.id === 3).dataset.features[1].id = 9;
  assert.deepEqual(checkQuerySelection(query, select(renamed, 3, [1]), mapping), { status: 'invalid-snapshot', reason: 'feature' });
});

test('要素在快照中重排后仍按运行时 ID 识别选择', () => {
  const course = courseOf();
  const mapping = stageMapping(course, 1);
  const project = projectOf(course, 1);
  const layer = project.maps[0].layers.find((item) => item.id === 3);
  layer.dataset.features.reverse();
  layer.selection = [1];
  assert.deepEqual(checkQuerySelection(course.stages[1].attributeQuery, project, mapping), { status: 'ok' });
  layer.dataset.features[0].id = layer.dataset.features[1].id;
  assert.deepEqual(checkQuerySelection(course.stages[1].attributeQuery, project, mapping), { status: 'invalid-snapshot', reason: 'feature' });
});

test('导入时拒绝不存在的查询对象', () => {
  const broken = config();
  broken.stages[1].attributeQuery.expectedFeatureIds = ['missing'];
  assert.throws(() => importCourse(broken, new Map()), /预期对象不在查询图层中/);
});

test('配置校验拒绝空条件、空预期、重复预期和跨关图层', () => {
  assert.throws(() => validateCourseConfig(config({ stages: [{ ...config().stages[1], attributeQuery: { layerId: 'sites', where: '   ', expectedFeatureIds: ['site-2'] } }] })), /查询条件不能为空/);
  assert.throws(() => validateCourseConfig(config({ stages: [{ ...config().stages[1], attributeQuery: { layerId: 'sites', where: 'priority = 3', expectedFeatureIds: [] } }] })), /至少需要选择 1 个预期对象/);
  assert.throws(() => validateCourseConfig(config({ stages: [{ ...config().stages[1], attributeQuery: { layerId: 'sites', where: 'priority = 3', expectedFeatureIds: ['site-2', 'site-2'] } }] })), /预期对象重复/);
  assert.throws(() => validateCourseConfig(config({ stages: [{ ...config().stages[1], attributeQuery: { layerId: 'routes', where: 'priority = 3', expectedFeatureIds: ['route-1'] } }] })), /不在本关图层中/);
});

test('关卡图层数组顺序变化不影响映射与检查', () => {
  const course = courseOf();
  const original = stageMapping(course, 1);
  const reordered = { ...course, stages: course.stages.map((stage, index) => (index === 1 ? { ...stage, layers: [...stage.layers].reverse() } : stage)) };
  const mapping = stageMapping(reordered, 1);
  assert.deepEqual(mapping.layers.map((entry) => [entry.courseLayerId, entry.runtimeLayerId]), [['zones', 1], ['sites', 3]]);
  assert.deepEqual(mapping.layers.map((entry) => entry.featureIds), original.layers.map((entry) => entry.featureIds));
  assert.deepEqual(checkQuerySelection(course.stages[1].attributeQuery, select(projectOf(reordered, 1), 3, [1]), mapping), { status: 'ok' });
});

test('属性字段顺序变化不影响基于对象身份的检查', () => {
  const reorderedSites = {
    type: 'FeatureCollection',
    features: sites.features.map((feature) => ({
      ...feature,
      properties: Object.fromEntries(Object.entries(feature.properties).reverse()),
    })),
  };
  const course = courseOf({
    layers: [{ id: 'zones', name: '管理片区', data: zones }, { id: 'sites', name: '巡检点', data: reorderedSites }],
    stages: [{ title: '查询', body: '运行条件。', hints: [], layers: [{ id: 'sites', visible: true }], attributeQuery: { layerId: 'sites', where: 'priority = 3', expectedFeatureIds: ['site-2'] } }],
  });
  const mapping = stageMapping(course, 0);
  const query = { layerId: 'sites', where: 'priority = 3', expectedFeatureIds: ['site-2'] };
  assert.deepEqual(checkQuerySelection(query, select(projectOf(course, 0), 2, [1]), mapping), { status: 'ok' });
});

test('删除图层时能看到查询关卡引用，保存前报告失效引用', () => {
  const course = courseOf();
  const config = { title: course.title, attribution: course.attribution, layers: course.layers, scenes: course.scenes, stages: course.stages };
  assert.match(referencedBy(config, 'sites').join('、'), /查询图层/);

  const layers = courseSceneLayers(course);
  const resolved = { map: new Map(layers.map((layer) => [layer.id, layer])), list: layers, missing: [], errors: [], refErrors: [] };
  const broken = {
    ...config,
    stages: config.stages.map((stage) => (stage.attributeQuery
      ? { ...stage, attributeQuery: { ...stage.attributeQuery, expectedFeatureIds: ['site-9'] } }
      : stage)),
  };
  const messages = collectProblems({ config: broken, uploads: new Map() }, resolved, '');
  assert.ok(messages.some((problem) => problem.message.includes('site-9') && problem.stageIndex === 1));

  const emptyWhere = {
    ...config,
    stages: config.stages.map((stage) => (stage.attributeQuery ? { ...stage, attributeQuery: { ...stage.attributeQuery, where: ' ' } } : stage)),
  };
  assert.ok(collectProblems({ config: emptyWhere, uploads: new Map() }, resolved, '').some((problem) => problem.message.includes('还没有填写 SQL 条件')));
});

test('JSON 往返保留查询配置与颜色槽位，旧关卡仍可读取', () => {
  const course = courseOf();
  const parsed = validateCourseConfig(courseConfigToJson({ ...course, layers: course.layers.map((layer, index) => ({ ...layer, colorSlot: 7 + index })) }));
  assert.equal(parsed.stages[1].attributeQuery.where, 'priority = 3');
  assert.deepEqual(parsed.stages[1].attributeQuery.expectedFeatureIds, ['site-2']);
  assert.deepEqual(parsed.layers.map((layer) => layer.colorSlot), [7, 8, 9]);
  assert.equal(parsed.stages[0].attributeQuery, undefined);

  const imported = importCourse(courseConfigToJson(parsed), new Map());
  assert.deepEqual(imported.layers.map((layer) => layer.colorSlot), [7, 8, 9]);
  // 没有颜色槽位的旧课程按课程顺序补足，不影响旧工程读取。
  const legacy = importCourse(courseConfigToJson(validateCourseConfig(config())), new Map());
  assert.deepEqual(legacy.layers.map((layer) => layer.colorSlot), [0, 1, 2]);
});
