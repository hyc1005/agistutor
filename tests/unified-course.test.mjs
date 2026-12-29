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
import { insertSnippetIntoCourseJson } from '../src/course-authoring/snippets.ts';
import { courseReadiness, flattenCoursePages } from '../src/unified-course-wizard.ts';
import {
  addBarItem,
  addFormulaBand,
  addFormulaParam,
  addMatrixColumn,
  addMatrixRow,
  addTimelineStep,
  clampSceneBounds,
  clearSceneFocus,
  formatBoundsSummary,
  isEditableVisual,
  MAX_BAR_ITEMS,
  MAX_FORMULA_BANDS,
  MAX_FORMULA_PARAMS,
  MAX_MATRIX_COLUMNS,
  MAX_MATRIX_ROWS,
  MAX_SCENE_FOCUS,
  MAX_TIMELINE_STEPS,
  moveArrayItem,
  normalizeFormulaParamRange,
  previewFormulaEvaluation,
  removeBarItem,
  removeFormulaBand,
  removeFormulaParam,
  removeMatrixColumn,
  removeMatrixRow,
  removeSceneFocus,
  removeTimelineStep,
  resolveFocusChipLabel,
  summarizeEditableVisual,
  toggleSceneFocus,
} from '../src/unified-course-visual-helpers.ts';

test('flattenCoursePages and courseReadiness build linear wizard pages and readiness checks', () => {
  const showcase = getEarthUnifiedShowcase();
  const pages = flattenCoursePages(showcase);
  assert.equal(pages[0].kind, 'cover');
  assert.equal(pages[pages.length - 2].kind, 'extras');
  assert.equal(pages[pages.length - 1].kind, 'publish');
  assert.equal(pages.length, showcase.modules.length + 3);

  const readiness = courseReadiness(showcase);
  assert.equal(readiness.totalModules, showcase.modules.length);
  assert.equal(readiness.doneModules, showcase.modules.length);
  assert.ok(readiness.checks.some((c) => c.id.startsWith('sql:') && c.ok));
});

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

test('Unified Course v3 validates compare-matrix, profile-chart, and formula.bands primitives', () => {
  const validated = validateUnifiedCourse({
    schemaVersion: 3,
    kind: 'unified-course',
    title: '新原语校验测试',
    layers: [],
    modules: [
      {
        kind: 'interactive',
        id: 'm1',
        chapter: {
          id: 'm1',
          title: '对照与曲线',
          question: '如何对比投影与地形剖面？',
          states: [
            {
              id: 's1',
              title: '对照矩阵',
              conclusion: '不同投影各有侧重。',
              visual: {
                kind: 'compare-matrix',
                columns: [{ id: 'a', label: '面积' }, { id: 'b', label: '角度' }],
                rows: [{ id: 'r1', label: 'Albers', values: { a: '保真', b: '略变形' }, highlight: true }],
              },
            },
            {
              id: 's2',
              title: '高程剖面',
              conclusion: '山谷到山脊高程递增。',
              visual: {
                kind: 'profile-chart',
                xLabel: '距离',
                yLabel: '高程',
                yUnit: 'm',
                series: [{ id: 'elev', label: '海拔', points: [{ x: '0km', y: 120 }, { x: '2km', y: 450 }] }],
                bands: [{ label: '林线区', min: 300, max: 420 }],
              },
            },
          ],
        },
      },
    ],
    quiz: [],
    glossary: [],
  });
  assert.equal(validated.modules.length, 1);
  assert.equal(validated.modules[0].kind, 'interactive');
  assert.equal(validated.modules[0].chapter.states[0].visual.kind, 'compare-matrix');
  assert.equal(validated.modules[0].chapter.states[1].visual.kind, 'profile-chart');
});

test('insertSnippetIntoCourseJson appends valid primitives, map/lab modules, and quiz safely', () => {
  let json = JSON.stringify(createUnifiedTemplate('map-lab'), null, 2);
  for (const kind of ['geo-sketch', 'formula', 'compare-matrix', 'profile-chart', 'timeline', 'bars', 'map-scene', 'gis-lab', 'quiz']) {
    const res = insertSnippetIntoCourseJson(json, kind);
    assert.equal(res.ok, true, `${kind}: ${res.ok ? '' : res.error}`);
    json = res.json;
  }
  const validated = validateUnifiedCourse(JSON.parse(json));
  assert.equal(validated.modules.length, 10); // 2 initial + 8 inserted modules
  assert.equal(validated.quiz.length, 1);

  // Broken JSON fails gracefully without throwing
  const broken = insertSnippetIntoCourseJson('{ bad json', 'formula');
  assert.equal(broken.ok, false);
});

test('Visual primitive data helpers enforce schema bounds and round-trip validateUnifiedCourse', () => {
  // 1. Bars: 1..8 bounds, unique labels, moveArrayItem
  let bars = { kind: 'bars', unit: '%', items: [{ label: '核心区', value: 86, accent: true }] };
  assert.equal(isEditableVisual(bars), true);
  assert.equal(removeBarItem(bars, 0).items.length, 1); // cannot remove below min=1
  for (let i = 0; i < 10; i++) bars = addBarItem(bars);
  assert.equal(bars.items.length, MAX_BAR_ITEMS);
  assert.equal(new Set(bars.items.map((b) => b.label)).size, MAX_BAR_ITEMS);
  const reorderedBars = { ...bars, items: moveArrayItem(bars.items, 0, 2) };
  assert.equal(reorderedBars.items[2].label, '核心区');
  assert.match(summarizeEditableVisual(bars).summary, /8 项 · %/);

  // 2. Formula: 1..3 params, 0..6 bands, live evaluation & range normalization
  let formula = {
    kind: 'formula',
    expression: '(nir - red) / (nir + red)',
    resultLabel: 'NDVI',
    minResult: -1,
    maxResult: 1,
    params: [
      { id: 'p1', name: 'nir', label: '近红外', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.65 },
      { id: 'p2', name: 'red', label: '红光', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.15 },
    ],
    bands: [
      { max: 0.2, label: '裸土', tone: 'warn' },
      { max: 1, label: '植被', tone: 'good' },
    ],
  };
  const liveOk = previewFormulaEvaluation(formula);
  assert.equal(liveOk.ok, true);
  if (liveOk.ok) {
    assert.equal(liveOk.formatted, '0.625');
    assert.equal(liveOk.band?.label, '植被');
  }
  const liveBad = previewFormulaEvaluation({ ...formula, expression: '(nir +' });
  assert.equal(liveBad.ok, false);

  for (let i = 0; i < 5; i++) formula = addFormulaParam(formula);
  assert.equal(formula.params.length, MAX_FORMULA_PARAMS);
  formula = removeFormulaParam(formula, 2);
  formula = removeFormulaParam(formula, 1);
  formula = removeFormulaParam(formula, 0); // min=1 preserved
  assert.equal(formula.params.length, 1);

  const normalizedRange = normalizeFormulaParamRange({
    id: 'p1',
    name: 'x',
    label: 'X',
    min: 50,
    max: 10,
    step: 0,
    defaultValue: 200,
  });
  assert.ok(normalizedRange.max > normalizedRange.min);
  assert.ok(normalizedRange.step > 0);
  assert.ok(normalizedRange.defaultValue >= normalizedRange.min && normalizedRange.defaultValue <= normalizedRange.max);

  for (let i = 0; i < 8; i++) formula = addFormulaBand(formula);
  assert.equal(formula.bands?.length, MAX_FORMULA_BANDS);
  while (formula.bands && formula.bands.length > 0) {
    formula = removeFormulaBand(formula, 0);
  }
  assert.equal(formula.bands, undefined);

  // 3. Timeline: 1..8 steps
  let timeline = {
    kind: 'timeline',
    steps: [{ id: 's1', tag: '阶段 01', title: '起点', detail: '说明' }],
  };
  assert.equal(removeTimelineStep(timeline, 0).steps.length, 1);
  for (let i = 0; i < 10; i++) {
    const added = addTimelineStep(timeline);
    if (added) timeline = added.next;
  }
  assert.equal(timeline.steps.length, MAX_TIMELINE_STEPS);
  assert.equal(summarizeEditableVisual(timeline).summary, '8 步');

  // 4. Compare-matrix: 2..6 columns, 1..8 rows, cell sync on col add/remove
  let matrix = {
    kind: 'compare-matrix',
    columns: [{ id: 'c1', label: '面积' }, { id: 'c2', label: '角度' }],
    rows: [{ id: 'r1', label: 'Albers', values: { c1: '保真', c2: '略变形' } }],
  };
  assert.equal(removeMatrixColumn(matrix, 0).columns.length, 2); // min=2
  assert.equal(removeMatrixRow(matrix, 0).rows.length, 1); // min=1
  matrix = addMatrixColumn(matrix);
  assert.equal(matrix.columns.length, 3);
  const addedColId = matrix.columns[2].id;
  assert.equal(matrix.rows[0].values[addedColId], '—');

  const addedRow = addMatrixRow(matrix);
  assert.ok(addedRow);
  matrix = addedRow.next;
  assert.equal(matrix.rows.length, 2);
  assert.equal(matrix.rows[1].values[addedColId], '—');

  matrix = removeMatrixColumn(matrix, 2);
  assert.equal(matrix.columns.length, 2);
  assert.equal(Object.hasOwn(matrix.rows[0].values, addedColId), false);

  for (let i = 0; i < 10; i++) matrix = addMatrixColumn(matrix);
  for (let i = 0; i < 10; i++) {
    const res = addMatrixRow(matrix);
    if (res) matrix = res.next;
  }
  assert.equal(matrix.columns.length, MAX_MATRIX_COLUMNS);
  assert.equal(matrix.rows.length, MAX_MATRIX_ROWS);
  assert.equal(summarizeEditableVisual(matrix).summary, '6 列 × 8 行');

  // Full schema validation round-trip on all 4 mutated visuals
  const validated = validateUnifiedCourse({
    schemaVersion: 3,
    kind: 'unified-course',
    title: '原语表单往返校验',
    layers: [],
    modules: [
      {
        kind: 'interactive',
        id: 'm-all',
        chapter: {
          id: 'm-all',
          title: '四原语合集',
          question: '四类折叠表单产出的数据能否全部通过严格校验？',
          states: [
            { id: 'st-bars', title: '柱状', conclusion: '有效', metrics: [], visual: reorderedBars },
            { id: 'st-formula', title: '公式', conclusion: '有效', metrics: [], visual: formula },
            { id: 'st-timeline', title: '时间轴', conclusion: '有效', metrics: [], visual: timeline },
            { id: 'st-matrix', title: '矩阵', conclusion: '有效', metrics: [], visual: matrix },
          ],
        },
      },
    ],
    quiz: [],
    glossary: [],
  });
  assert.equal(validated.modules[0].kind, 'interactive');
  assert.equal(validated.modules[0].chapter.states.length, 4);
});

test('Map-scene camera bounds clamping, focus toggle & validateUnifiedCourse round-trip', () => {
  // Clamp out-of-range Web Mercator viewport bounds safely
  const clamped = clampSceneBounds([[-210.1234567, -89.9], [195.9876543, 88.2]]);
  assert.deepEqual(clamped, [[-179.999, -85], [179.999, 85]]);
  assert.equal(clampSceneBounds([[10, 20], [10, 30]]), null); // degenerate west >= east
  assert.equal(clampSceneBounds([[10, 40], [20, 30]]), null); // degenerate south >= north
  assert.equal(formatBoundsSummary(undefined), '自动适配可见图层范围');
  assert.match(formatBoundsSummary([[116.3, 39.8], [116.5, 40.0]]), /E.*N/);

  // Focus toggling preserves number vs string IDs and cleans up orphaned labels
  const baseCourse = createUnifiedTemplate('map-lab');
  const mapMod = baseCourse.modules.find((m) => m.kind === 'map-scene');
  assert.ok(mapMod && mapMod.kind === 'map-scene');
  const layerId = baseCourse.layers[0].id;
  const feat0 = baseCourse.layers[0].data.features[0];
  const feat1 = baseCourse.layers[0].data.features[1];
  const ref0 = { layerId, featureId: feat0.id ?? 0 };
  const ref1 = { layerId, featureId: feat1.id ?? 1 };

  let scene = { ...mapMod.scene, map: { ...mapMod.scene.map, bounds: clamped, focus: [ref0], labels: [{ feature: ref0, field: 'name' }] } };
  const added = toggleSceneFocus(scene, ref1);
  assert.equal(added.action, 'added');
  assert.equal(added.next.map.focus?.length, 2);

  // Removing ref0 also removes its label
  const removed = toggleSceneFocus(added.next, ref0);
  assert.equal(removed.action, 'removed');
  assert.equal(removed.next.map.focus?.length, 1);
  assert.equal(removed.next.map.labels, undefined);

  // Resolve human-readable chip label
  const chipLabel = resolveFocusChipLabel(baseCourse.layers, ref1);
  assert.ok(chipLabel.includes(baseCourse.layers[0].name));

  // Clear and removeSceneFocus idempotency
  const cleared = clearSceneFocus(removed.next);
  assert.equal(cleared.map.focus, undefined);
  assert.equal(removeSceneFocus(cleared, ref1).map.focus, undefined);

  // Enforce MAX_SCENE_FOCUS cap
  let fullScene = cleared;
  for (let i = 0; i < MAX_SCENE_FOCUS; i++) {
    fullScene = toggleSceneFocus(fullScene, { layerId, featureId: `f-${i}` }).next;
  }
  assert.equal(toggleSceneFocus(fullScene, { layerId, featureId: 'overflow' }).action, 'full');

  // Full validateUnifiedCourse round-trip with recorded bounds & focus
  const nextCourse = {
    ...baseCourse,
    modules: baseCourse.modules.map((m) => (m.id === mapMod.id ? { ...mapMod, scene: added.next } : m)),
  };
  const validated = validateUnifiedCourse(nextCourse, nextCourse.id);
  const vMap = validated.modules.find((m) => m.id === mapMod.id);
  assert.ok(vMap && vMap.kind === 'map-scene');
  assert.deepEqual(vMap.scene.map.bounds, clamped);
  assert.equal(vMap.scene.map.focus?.length, 2);
});
