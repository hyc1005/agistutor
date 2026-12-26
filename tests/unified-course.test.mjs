import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cloneUnifiedCourse,
  createUnifiedTemplate,
  evaluateSimpleWhere,
  migrateV1ToUnified,
  migrateV2ToUnified,
  parseAnyCoursePackage,
  unifiedCourseFromStudioRecipe,
  unifiedToLabCourse,
  validateUnifiedCourse,
} from '../src/unified-course.ts';
import { getEarthUnifiedShowcase, EARTH_UNIFIED_SHOWCASE_ID } from '../src/earth-unified-showcase.ts';
import { earthWorkbenchShowcase } from '../src/earth-workbench-showcase.ts';
import { earthShowcaseConfig } from '../src/earth-custom-showcase.ts';
import { importCourse } from '../src/custom-course.ts';

test('Unified Course v3 templates validate cleanly', () => {
  for (const tpl of ['blank', 'concept-quiz', 'map-lab']) {
    const draft = createUnifiedTemplate(tpl);
    const validated = validateUnifiedCourse(draft, draft.id);
    assert.equal(validated.schemaVersion, 3);
    assert.equal(validated.kind, 'unified-course');
    assert.ok(validated.modules.length >= 1);
  }
});

test('Official Earth Unified Showcase validates and combines interactive + map + SQL lab + quiz', () => {
  const showcase = getEarthUnifiedShowcase();
  const validated = validateUnifiedCourse(showcase, EARTH_UNIFIED_SHOWCASE_ID);
  assert.equal(validated.id, EARTH_UNIFIED_SHOWCASE_ID);
  assert.ok(validated.layers.length >= 2);
  const kinds = new Set(validated.modules.map((m) => m.kind));
  assert.ok(kinds.has('interactive'));
  assert.ok(kinds.has('map-scene'));
  assert.ok(kinds.has('gis-lab'));
  assert.ok(validated.quiz.length >= 2);
  assert.ok(validated.glossary.length >= 2);

  const labCourse = unifiedToLabCourse(validated);
  assert.ok(labCourse.stages.length >= 1);
  assert.ok(labCourse.stages[0].attributeQuery);
});

test('parseAnyCoursePackage upgrades v1 GeoJSON, v2 Workbench, v3 Unified, and Studio recipes', () => {
  // v3
  const v3 = createUnifiedTemplate('concept-quiz');
  const parsedV3 = parseAnyCoursePackage(v3, true);
  assert.equal(parsedV3.sourceFormat, 'v3');
  assert.notEqual(parsedV3.course.id, v3.id);

  // v2 workbench
  const parsedV2 = parseAnyCoursePackage(earthWorkbenchShowcase, true);
  assert.equal(parsedV2.sourceFormat, 'v2');
  assert.equal(parsedV2.course.schemaVersion, 3);
  assert.equal(parsedV2.course.modules.length, earthWorkbenchShowcase.chapters.length);

  // v1 GeoJSON
  const parsedV1 = parseAnyCoursePackage(earthShowcaseConfig, true);
  assert.equal(parsedV1.sourceFormat, 'v1');
  assert.equal(parsedV1.course.schemaVersion, 3);
  assert.ok(parsedV1.course.layers.length >= 2);
  assert.ok(parsedV1.course.modules.some((m) => m.kind === 'map-scene'));
  assert.ok(parsedV1.course.modules.some((m) => m.kind === 'gis-lab'));

  // Studio recipe
  const recipe = {
    id: 'rcp_test',
    title: '校园绿地缓冲区分析',
    prompt: '为校园绿地建立 300 米缓冲区并统计覆盖范围',
    createdAt: Date.now(),
    layerNames: ['校园绿地', '教学楼'],
    steps: [
      { title: '筛选绿地要素', kind: 'query', commands: ['selection.byAttribute'], sqlWhere: "type = 'park'", summary: '筛选公园绿地' },
      { title: '生成 300m 缓冲区', kind: 'analysis', commands: ['gp.run'], summary: '生成服务半径' },
    ],
    replayPrompt: '复演提示',
  };
  const parsedRecipe = parseAnyCoursePackage(recipe, true);
  assert.equal(parsedRecipe.sourceFormat, 'studio-recipe');
  assert.equal(parsedRecipe.course.modules.length, 1);
  assert.equal(parsedRecipe.course.modules[0].kind, 'interactive');
  assert.equal(parsedRecipe.course.quiz.length, 1);
});

test('Migration helpers preserve course identity and cloneUnifiedCourse isolates mutations', () => {
  const v1 = importCourse(earthShowcaseConfig, new Map());
  const fromV1 = migrateV1ToUnified(v1, false);
  assert.equal(fromV1.id, v1.id);

  const fromV2 = migrateV2ToUnified(earthWorkbenchShowcase, false);
  assert.equal(fromV2.id, earthWorkbenchShowcase.id);

  const fromRecipe = unifiedCourseFromStudioRecipe({
    title: '测试配方',
    prompt: '测试问题',
    layerNames: ['图层 A'],
    steps: [{ title: '第一步', kind: 'query', commands: ['layer.info'], summary: '检查图层' }],
  });
  const copy = cloneUnifiedCourse(fromRecipe, true);
  assert.notEqual(copy.id, fromRecipe.id);
  assert.match(copy.title, /（副本）$/);
  copy.modules[0].code = '99';
  assert.equal(fromRecipe.modules[0].code, '01');
});

test('evaluateSimpleWhere matches numeric, string, LIKE, AND/OR predicates safely', () => {
  assert.equal(evaluateSimpleWhere({ depth_km: 420, mag: 6.5 }, 'depth_km >= 300'), true);
  assert.equal(evaluateSimpleWhere({ depth_km: 40, mag: 6.5 }, 'depth_km >= 300'), false);
  assert.equal(evaluateSimpleWhere({ type: 'park', score: 85 }, "type = 'park' AND score >= 80"), true);
  assert.equal(evaluateSimpleWhere({ type: 'road', score: 95 }, "type = 'park' OR score > 90"), true);
  assert.equal(evaluateSimpleWhere({ name: '西太平洋俯冲带' }, "name LIKE '%俯冲%'"), true);
  assert.equal(evaluateSimpleWhere({ name: '大洋中脊' }, "name LIKE '%俯冲%'"), false);
});
