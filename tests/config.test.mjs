import test from 'node:test';
import assert from 'node:assert/strict';
import { courseConfigToJson, importCourse, MAX_PACKAGE, resolveCourseData, validateCourseConfig } from '../src/custom-course.ts';
import { sampleCourse } from '../src/editor-sample.ts';
import {
  EARTH_SHOWCASE_ID,
  earthShowcaseConfig,
  earthShowcasePackageJson,
  findBuiltinShowcaseCourse,
} from '../src/earth-custom-showcase.ts';
import {
  EARTH_WORKBENCH_SHOWCASE_ID,
  earthWorkbenchShowcase,
  findBuiltinWorkbenchShowcase,
} from '../src/earth-workbench-showcase.ts';
import { isWorkbenchCourseJson, validateWorkbenchCourse } from '../src/workbench-course.ts';

const legacy = {
  version: 1,
  title: '旧课程',
  attribution: '旧数据',
  layers: [{
    id: 'sites', name: '设施',
    data: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: { name: '教学楼' }, geometry: { type: 'Point', coordinates: [116.3, 39.9] } }],
    },
  }],
  stages: [
    { title: '显示设施', body: '在图层列表中显示设施。', hints: ['勾选设施图层。'], layers: [{ id: 'sites', visible: false }] },
  ],
};

const clone = (value) => JSON.parse(JSON.stringify(value));

test('旧课程没有 scenes 时继续有效，hints 转换为 steps', () => {
  const config = validateCourseConfig(legacy);
  assert.deepEqual(config.scenes, []);
  assert.equal(config.stages.length, 1);
  assert.deepEqual(config.stages[0].steps, ['勾选设施图层。']);
  assert.equal(config.stages[0].reviewSceneId, undefined);
  assert.equal(config.layers[0].file, undefined);
});

test('带场景的课程可以往返读取且内容一致', () => {
  const config = validateCourseConfig(sampleCourse);
  assert.equal(config.scenes.length, 2);
  assert.equal(config.stages.length, 2);
  const roundTrip = JSON.parse(JSON.stringify(courseConfigToJson(config)));
  assert.deepEqual(validateCourseConfig(roundTrip), config);
  assert.deepEqual(roundTrip.stages.map((stage) => stage.hints), config.stages.map((stage) => stage.steps));
  assert.equal(roundTrip.stages[0].steps, undefined);
});

test('课程配置解析后不分配课程 ID', () => {
  const config = validateCourseConfig(sampleCourse);
  assert.equal('id' in config, false);
  assert.equal('id' in resolveCourseData(config, new Map()), false);
});

test('场景 ID 重复、未知图层、非法范围、未知返回场景都被拒绝', () => {
  const base = validateCourseConfig(sampleCourse);
  const duplicate = clone(base);
  duplicate.scenes[1].id = duplicate.scenes[0].id;
  assert.throws(() => validateCourseConfig({ version: 1, ...duplicate }), /重复/);

  const unknownLayer = clone(base);
  unknownLayer.scenes[0].map.layers[0].id = 'missing';
  assert.throws(() => validateCourseConfig({ version: 1, ...unknownLayer }), /未知图层/);

  const badBounds = clone(base);
  badBounds.scenes[1].map.bounds = [[116.5, 39.9], [116.4, 40.0]];
  assert.throws(() => validateCourseConfig({ version: 1, ...badBounds }), /西边界/);

  const unknownReview = clone(base);
  unknownReview.stages[0].reviewSceneId = 'nope';
  assert.throws(() => validateCourseConfig({ version: 1, ...unknownReview }), /返回讲解场景/);

  const emptyTitle = clone(base);
  emptyTitle.scenes[0].title = '   ';
  assert.throws(() => validateCourseConfig({ version: 1, ...emptyTitle }), /标题/);

  const badTransition = clone(base);
  badTransition.scenes[0].transition = 'fast';
  assert.throws(() => validateCourseConfig({ version: 1, ...badTransition }), /transition/);
});

test('场景数量上限为 30', () => {
  const base = validateCourseConfig(sampleCourse);
  const many = clone(base);
  many.scenes = Array.from({ length: 31 }, (_, index) => ({ ...clone(base.scenes[0]), id: `scene-${index}` }));
  assert.throws(() => validateCourseConfig({ version: 1, ...many }), /最多 30/);
});

test('导入会规范化要素 ID，重复读取结果一致', () => {
  const first = importCourse(legacy, new Map());
  assert.equal(first.layers[0].data.features[0].id, 'auto-1');
  assert.ok(first.id);
  const second = importCourse(legacy, new Map());
  assert.equal(second.layers[0].data.features[0].id, 'auto-1');
  assert.notEqual(first.id, second.id);
});

test('缺少数据文件时导入失败并报告文件名', () => {
  const external = clone(legacy);
  delete external.layers[0].data;
  external.layers[0].file = 'sites.geojson';
  const resolved = resolveCourseData(validateCourseConfig(external), new Map());
  assert.deepEqual(resolved.missingFiles, ['sites.geojson']);
  assert.throws(() => importCourse(external, new Map()), /缺少地理数据文件/);
  const imported = importCourse(external, new Map([['sites.geojson', legacy.layers[0].data]]));
  assert.equal(imported.layers.length, 1);
});

test('文件数据错误按图层列出，不分配 ID', () => {
  const broken = clone(legacy);
  broken.layers[0].data.features[0].geometry.type = 'GeometryCollection';
  const config = validateCourseConfig(broken);
  const resolved = resolveCourseData(config, new Map());
  assert.equal(resolved.layers.size, 0);
  assert.match(resolved.dataErrors[0], /图层「设施」/);
});

test('场景引用不存在的要素会被报告', () => {
  const config = validateCourseConfig(sampleCourse);
  config.scenes[1].map.focus = [{ layerId: 'example-buildings', featureId: 'nope' }];
  config.scenes[1].table = { layerId: 'example-buildings', featureIds: ['nope'], fields: ['name'] };
  const resolved = resolveCourseData(config, new Map());
  assert.ok(resolved.refErrors.some((message) => message.includes('重点对象')));
  assert.ok(resolved.refErrors.some((message) => message.includes('教学表格记录')));
  assert.throws(() => importCourse(courseConfigToJson(config), new Map()), /不存在/);
});

test('地概官方示范样板通过完整校验、往返一致且 SQL 预期对象精确匹配', () => {
  const config = validateCourseConfig(earthShowcaseConfig);
  assert.equal(config.layers.length, 3);
  assert.equal(config.scenes.length, 4);
  assert.equal(config.stages.length, 2);

  const jsonText = earthShowcasePackageJson();
  assert.ok(Buffer.byteLength(jsonText, 'utf8') < MAX_PACKAGE);
  const roundTrip = validateCourseConfig(JSON.parse(jsonText));
  assert.deepEqual(roundTrip, config);

  const imported = importCourse(JSON.parse(jsonText), new Map());
  assert.equal(imported.layers.length, 3);

  const builtin = findBuiltinShowcaseCourse(EARTH_SHOWCASE_ID);
  assert.ok(builtin);
  assert.equal(builtin.id, EARTH_SHOWCASE_ID);
  assert.equal(findBuiltinShowcaseCourse('non-existent'), null);

  // 校验第 2 关 SQL 条件 depth_km >= 300 与预期对象完全一致
  const quakesLayer = earthShowcaseConfig.layers.find((layer) => layer.id === 'major-quakes');
  assert.ok(quakesLayer);
  const deepIds = quakesLayer.data.features
    .filter((feature) => feature.properties.depth_km >= 300)
    .map((feature) => feature.id)
    .sort();
  const expectedIds = [...(config.stages[1].attributeQuery?.expectedFeatureIds ?? [])].sort();
  assert.deepEqual(expectedIds, deepIds);
  assert.equal(expectedIds.length, 6);
});

test('地概标准工作台样板（v2）覆盖分段按钮、滑条、下拉框与自测，且校验往返一致', () => {
  assert.equal(isWorkbenchCourseJson(earthWorkbenchShowcase), true);
  assert.equal(isWorkbenchCourseJson(earthShowcaseConfig), false);

  const validated = validateWorkbenchCourse(earthWorkbenchShowcase);
  assert.equal(validated.chapters.length, 4);
  assert.deepEqual(
    validated.chapters.map((c) => c.control.kind),
    ['buttons', 'slider', 'select', 'buttons'],
  );
  assert.equal(validated.quiz.length, 3);
  assert.equal(validated.glossary.length, 4);

  const roundTrip = validateWorkbenchCourse(JSON.parse(JSON.stringify(validated)));
  assert.deepEqual(roundTrip, validated);
  assert.equal(findBuiltinWorkbenchShowcase(EARTH_WORKBENCH_SHOWCASE_ID)?.id, EARTH_WORKBENCH_SHOWCASE_ID);
  assert.equal(findBuiltinWorkbenchShowcase('missing'), null);
});
