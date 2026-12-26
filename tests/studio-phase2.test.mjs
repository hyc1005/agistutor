import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzePreviewCoverage,
  planPublicationSelfCheck,
  StudioReview,
} from '../src/agent/studio-review.ts';
import {
  buildRecipeFromTurn,
  deleteStudioRecipe,
  saveStudioRecipe,
} from '../src/agent/recipe-store.ts';
import { buildSpatialSteps } from '../src/agent/studio-progress.ts';
import { consumeStudioHandoff, inferMapCardFromTurn, setStudioHandoff } from '../src/agent/session-store.ts';

test('planPublicationSelfCheck generates deterministic fixes for selection & locator occlusion', () => {
  const layout = {
    id: 1,
    name: 'Asia GDP',
    width: 297,
    height: 210,
    elements: [
      { id: 1, visible: true, x: 10, y: 20, w: 200, h: 170, kind: { MapFrame: { scale: 15000000 } } },
      { id: 2, name: 'Locator', visible: true, x: 220, y: 20, w: 65, h: 55, kind: { MapFrame: { scale: 80000000 } } },
    ],
  };
  const layers = [
    { name: 'world_locator', visible: true, renderer: { Single: {} } },
    {
      name: 'gdp_by_country',
      visible: true,
      selection: [1, 4],
      renderer: { Unique: { field: 'gdp_md', classes: [['gdp_md', {}]], other_label: '<all other values>' } },
    },
  ];
  const check = planPublicationSelfCheck(layout, layers, { english: false });
  assert.ok(check.warnings.includes('active_selection_visible'));
  assert.ok(check.warnings.includes('locator_over_thematic'));
  assert.ok(check.warnings.includes('raw_field_name_in_legend'));
  assert.equal(check.fixes.length, 2);
  assert.equal(check.fixes[0].command, 'select.clear');
  assert.equal(check.fixes[1].command, 'layer.move');
  assert.equal(check.fixes[1].params.layer, 'world_locator');
  assert.ok(check.notes.some((n) => n.includes('原始字段名')));
  assert.ok(check.notes.some((n) => n.includes('<all other values>')));
});

test('analyzePreviewCoverage flags tiny blank canvas and accepts balanced map subject', () => {
  const w = 100, h = 100;
  // All white -> < 4% subject
  const blank = new Uint8ClampedArray(w * h * 4).fill(255);
  const blankRes = analyzePreviewCoverage(blank, w, h);
  assert.equal(blankRes.subjectRatio, 0);
  assert.ok(blankRes.warning && blankRes.warning.includes('<4%'));

  // Balanced 35% dark teal subject in center
  const balanced = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 30; y < 70; y++) {
    for (let x = 30; x < 70; x++) {
      const i = (y * w + x) * 4;
      balanced[i] = 15;
      balanced[i + 1] = 118;
      balanced[i + 2] = 110;
    }
  }
  const okRes = analyzePreviewCoverage(balanced, w, h);
  assert.ok(okRes.subjectRatio > 0.2 && okRes.subjectRatio < 0.6);
  assert.equal(okRes.warning, undefined);
});

test('buildRecipeFromTurn serializes spatial steps into deterministic replayable recipe', () => {
  const now = Date.now();
  const steps = buildSpatialSteps([
    {
      id: 't1',
      toolTrace: {
        callId: 'c1',
        name: 'apply_thematic_map',
        args: { layer: 'Countries', field: 'gdp_md', classes: 5, method: 'naturalBreaks', ramp: 'YlGnBu' },
        status: 'ok',
        commands: ['layer.symbology'],
        startedAt: now,
        finishedAt: now + 100,
      },
    },
    {
      id: 't2',
      toolTrace: {
        callId: 'c2',
        name: 'run_rustgis_command',
        args: { command: 'layer.definitionQuery', params: { layer: 'Countries', where: "continent = 'Asia'" } },
        status: 'ok',
        commands: ['layer.definitionQuery'],
        startedAt: now + 100,
        finishedAt: now + 180,
      },
    },
  ]);

  const recipe = buildRecipeFromTurn({
    prompt: '按 GDP 分 5 级设色并筛选亚洲国家',
    steps,
    layerNames: ['Countries'],
  });
  assert.ok(recipe);
  assert.equal(recipe.steps.length, 2);
  assert.equal(recipe.steps[1].sqlWhere, "continent = 'Asia'");
  assert.match(recipe.replayPrompt, /目标图层：Countries/);
  assert.match(recipe.replayPrompt, /continent = 'Asia'/);

  const list1 = saveStudioRecipe([], recipe);
  assert.equal(list1.length, 1);
  const list2 = deleteStudioRecipe(list1, recipe.id);
  assert.equal(list2.length, 0);
});

test('inferMapCardFromTurn and Studio handoff protocol preserve mapSpec without raw geometry', () => {
  const spec = inferMapCardFromTurn(
    '想做一张亚洲人口密度分级设色专题图，用什么投影和色带？',
    '建议使用 Equal Earth 等积投影与 OrRd 5 级分位数分级设色。',
  );
  assert.ok(spec);
  assert.equal(spec.sampleName, 'countries');
  assert.equal(spec.metricField, 'pop_est');
  assert.equal(spec.ramp, 'OrRd');
  assert.equal(spec.method, 'quantile');
  assert.equal(spec.where, "continent = 'Asia'");

  assert.equal(inferMapCardFromTurn('什么是矢量和栅格？', '矢量用点线面，栅格用像元。'), null);
  assert.equal(
    inferMapCardFromTurn(
      '为什么等积投影不能同时等角？',
      'Equal Earth 等积投影保持面积不变，但会产生局部角度畸变，这是高斯绝妙定理的必然结果。',
    ),
    null,
  );
  assert.equal(
    inferMapCardFromTurn(
      '什么是分位数？',
      '分位数法将数据按排序位置均分为若干组，常用于统计分析。',
    ),
    null,
  );

  setStudioHandoff({ items: [], openPanel: 'rustgis', mapSpec: spec });
  const consumed = consumeStudioHandoff();
  assert.ok(consumed?.mapSpec);
  assert.equal(consumed.mapSpec.metricField, 'pop_est');
  assert.equal(consumeStudioHandoff(), null);
});

test('StudioReview.inspect integrates coverageAnalyzer warning in standard mode and skips in quick mode', async () => {
  const report = {
    name: 'Layout1',
    width: 297,
    height: 210,
    boxes: [{ id: 1, kind: 'MapFrame', x: 10, y: 10, w: 200, h: 170 }],
    outside: [],
    review: [],
  };
  const snap = () => ({ raw: '{"v":1}', epoch: 1, confirmed: true, project: null });

  const review = new StudioReview();
  review.coverageAnalyzer = async () => ({
    subjectRatio: 0.01,
    warning: '主图有效要素占比偏低（<4%），建议核对缩放范围或图层可见性',
  });

  review.begin('standard', new AbortController().signal);
  const stdRes = await review.inspect(report, snap, async () => 'data:image/png;base64,AA==');
  assert.match(stdRes, /本地像素复核/);
  assert.match(stdRes, /<4%/);
  assert.equal(review.reviewing, true);

  review.begin('quick', new AbortController().signal);
  const quickRes = await review.inspect(report, snap, async () => 'data:image/png;base64,AA==');
  assert.doesNotMatch(quickRes, /本地像素复核/);
  assert.equal(review.reviewing, false);
});
