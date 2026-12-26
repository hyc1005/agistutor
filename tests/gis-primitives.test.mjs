import test from 'node:test';
import assert from 'node:assert/strict';
import {
  diffExplicitPrimitiveAdjustments,
  GIS_PRIMITIVE_IDS,
  GIS_PRIMITIVE_REGISTRY,
} from '../src/agent/gis-primitives/registry.ts';
import { GIS_PRIMITIVE_GUIDES } from '../src/agent/gis-primitives/guides.ts';
import {
  executeGetGisPrimitiveGuide,
  executeRenderGisPrimitive,
  GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF,
  GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME,
  RENDER_GIS_PRIMITIVE_TOOL_DEF,
  RENDER_GIS_PRIMITIVE_TOOL_NAME,
} from '../src/agent/gis-primitives/tool.ts';
import {
  isGisPrimitiveId,
  isGisPrimitiveInstance,
} from '../src/agent/gis-primitives/types.ts';
import {
  formatKbToolHints,
  groundVisualTerms,
} from '../src/agent/gis-primitives/kb-grounding.ts';
import {
  computeD8Preset,
  computeFocalKernel,
  computeHornSlopeAspect,
  computeMapAlgebra,
} from '../src/agent/gis-primitives/math/raster.ts';
import {
  computeSpatialSqlFilter,
  computeVectorOverlay,
  DE9IM_SPECS,
} from '../src/agent/gis-primitives/math/geometry.ts';
import {
  computeSpectralIndex,
  SPECTRAL_TARGETS,
  synthesizeBandColor,
} from '../src/agent/gis-primitives/math/spectral.ts';
import {
  computeGnssDop,
  computeLevelingTraverse,
  computePrecisionAccuracy,
  DEFAULT_LEVELING_STATIONS,
} from '../src/agent/gis-primitives/math/survey-gnss.ts';
import {
  CHOROPLETH_DATASETS,
  classifyValues,
} from '../src/agent/gis-primitives/math/choropleth.ts';
import {
  generateDijkstraSteps,
  generateQuadtreeSteps,
  generateRtreeSteps,
} from '../src/agent/gis-primitives/math/structures.ts';
import {
  computeTerrainProfileLos,
  DEFAULT_TERRAIN_ELEVATIONS,
} from '../src/agent/gis-primitives/math/profile.ts';
import { parseLocalKb } from '../src/agent/gis-blocks/local-kb.ts';
import { RENDER_GIS_WIDGET_TOOL_NAME } from '../src/agent/gis-widgets/tool.ts';
import { RENDER_GIS_DIAGRAM_TOOL_NAME } from '../src/agent/gis-diagrams/tool.ts';
import { AgentCore } from '../src/agent/core.ts';
import { CoursePageAdapter } from '../src/agent/adapters/course-page-adapter.ts';
import { RustGisStudioAdapter } from '../src/agent/adapters/rustgis-studio-adapter.ts';
import { StudioWorkspaceAdapter } from '../src/studio/panel-registry.ts';
import { actionLabel } from '../src/agent/studio-policy.ts';
import { StudioProgress } from '../src/agent/studio-progress.ts';
import {
  groupTimelineItems,
  INITIAL_CHAT_TIMELINE,
  reduceAgentEvent,
} from '../src/agent/ui/chat-stream-reducer.ts';
import { canSafelyRegenerate } from '../src/agent/ui/reply-actions.ts';
import { consumeStudioHandoff, setStudioHandoff } from '../src/agent/session-store.ts';
import { setDevReplyOverride } from '../src/agent/ui/reply-prefs.ts';

test('L1.5 tool schema size budgets and 1:1 registry/guide parity', () => {
  const mainSerialized = JSON.stringify(RENDER_GIS_PRIMITIVE_TOOL_DEF);
  const mainBytes = Buffer.byteLength(mainSerialized, 'utf8');
  assert.ok(mainSerialized.length <= 820, `RENDER_GIS_PRIMITIVE_TOOL_DEF chars=${mainSerialized.length}`);
  assert.ok(mainBytes <= 1150, `RENDER_GIS_PRIMITIVE_TOOL_DEF bytes=${mainBytes}`);

  const guideSerialized = JSON.stringify(GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF);
  const guideBytes = Buffer.byteLength(guideSerialized, 'utf8');
  assert.ok(guideSerialized.length <= 450, `GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF chars=${guideSerialized.length}`);
  assert.ok(guideBytes <= 650, `GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF bytes=${guideBytes}`);

  assert.equal(GIS_PRIMITIVE_IDS.length, 8);
  assert.deepEqual(Object.keys(GIS_PRIMITIVE_REGISTRY), [...GIS_PRIMITIVE_IDS]);
  assert.deepEqual(Object.keys(GIS_PRIMITIVE_GUIDES), [...GIS_PRIMITIVE_IDS]);
  assert.deepEqual(RENDER_GIS_PRIMITIVE_TOOL_DEF.parameters.properties.primitiveId.enum, [...GIS_PRIMITIVE_IDS]);
  assert.deepEqual(GET_GIS_PRIMITIVE_GUIDE_TOOL_DEF.parameters.properties.primitiveId.enum, [...GIS_PRIMITIVE_IDS]);

  for (const id of GIS_PRIMITIVE_IDS) {
    assert.equal(isGisPrimitiveId(id), true);
    const guideRes = executeGetGisPrimitiveGuide({ primitiveId: id });
    assert.equal(guideRes.ok, true);
    assert.ok(guideRes.content.includes(id));
    assert.ok(guideRes.content.length <= 1000, `Guide for ${id} should stay compact: ${guideRes.content.length}`);
  }
  assert.equal(executeGetGisPrimitiveGuide({ primitiveId: 'nope' }).ok, false);
});

test('All 8 primitives pass normalization idempotence, finite summary invariants, and explicit adjustment receipts', () => {
  const hostilePayloads = [
    undefined,
    {},
    { mode: 'bad', cellSize: -999, riverThreshold: Number.NaN, focusRow: 99, weightA: 5 },
    { overlayOp: 'nope', bufferRadius: 999, queryX: -50, sqlStage: 'invalid' },
    { targets: ['unknown_target'], customRed: -1, customNir: 99, redChannel: 'bad' },
    { startElev: Number.POSITIVE_INFINITY, satAngles: [10], rangeSigmaM: -3, spreadSigma: 999 },
    { dataset: 'bad', method: 'bad', classes: 99, customValues: [1, Number.NaN] },
    { step: -10, quadCapacity: 99, blockFastEdge: 'yes' },
    { elevations: [1, 2], observerIdx: 99, targetIdx: 99, observerHeightM: -20 },
    { mode: 'pipeline', activeStep: 999, items: [], steps: [] },
  ];

  for (const id of GIS_PRIMITIVE_IDS) {
    const spec = GIS_PRIMITIVE_REGISTRY[id];
    for (const raw of hostilePayloads) {
      const once = spec.validateAndNormalize(raw);
      const twice = spec.validateAndNormalize(once);
      assert.deepEqual(twice, once, `${id} normalization must be idempotent`);
      const summary = spec.computeGroundTruthSummary(once);
      assert.ok(summary.trim().length > 0, `${id} summary must be non-empty`);
      assert.equal(/\b(?:NaN|Infinity|-Infinity)\b/.test(summary), false, `${id} non-finite summary: ${summary}`);
    }
  }

  // Explicit clipping receipt reports out-of-range explicit values, silent on defaults
  const clipped = executeRenderGisPrimitive(
    { primitiveId: 'choropleth_classifier', props: { classes: 99, method: 'jenks' } },
    'c_clip',
    null,
  );
  assert.equal(clipped.ok, true);
  assert.match(clipped.content, /\[参数已规范化\]/);
  assert.match(clipped.content, /classes: 99→7/);

  const clean = executeRenderGisPrimitive(
    { primitiveId: 'choropleth_classifier', props: { classes: 5, method: 'jenks' } },
    'c_clean',
    null,
  );
  assert.equal(clean.ok, true);
  assert.doesNotMatch(clean.content, /\[参数已规范化\]/);
  assert.equal(isGisPrimitiveInstance(clean.data), true);
  assert.equal(diffExplicitPrimitiveAdjustments('choropleth_classifier', { classes: 5 }, clean.data.props).length, 0);
});

test('Exact local GIS math operators produce verified numerical ground truth', () => {
  // 1. Raster: D8, Horn slope/aspect, focal kernel, map algebra
  const { grid, d8 } = computeD8Preset('confluence');
  assert.ok(d8.maxAcc >= 10);
  const slope = computeHornSlopeAspect(grid, 30);
  assert.ok(slope[3][3].slopeDeg > 0 && Number.isFinite(slope[3][3].slopeDeg));
  const flatSlope = computeHornSlopeAspect(computeD8Preset('flat').grid, 30);
  assert.equal(flatSlope[3][3].slopeDeg, 0);
  assert.equal(flatSlope[3][3].aspectDeg, -1);
  const meanKern = computeFocalKernel(grid, 'mean', 3, 3);
  assert.ok(Number.isFinite(meanKern.focusOutput));
  const alg = computeMapAlgebra(grid, 'ndvi_grid', 0.5, 110);
  assert.ok(alg.minOut >= -1 && alg.maxOut <= 1);

  // 2. Spatial geometry: area conservation, DE-9IM, PostGIS BBox false positive detection
  const inter = computeVectorOverlay('intersection', 16);
  const uni = computeVectorOverlay('union', 16);
  const diff = computeVectorOverlay('difference', 16);
  assert.equal(uni.resultArea, inter.areaA + inter.areaB - inter.resultArea);
  assert.equal(diff.resultArea, inter.areaA - inter.resultArea);
  const buf = computeVectorOverlay('buffer', 10);
  assert.ok(Math.abs(buf.resultArea - Math.PI * 100) < 1e-6);
  assert.equal(DE9IM_SPECS.touches.predicates.ST_Touches, true);
  assert.equal(DE9IM_SPECS.disjoint.predicates.ST_Intersects, false);
  // Default query box (46,44) size 26 hits L-building F1's BBox [14..62,14..62] without touching its exact L-arms!
  const sql = computeSpatialSqlFilter(46, 44, 26, 'ST_Intersects', 10);
  const f1 = sql.rows.find((r) => r.feature.id === 'F1');
  assert.ok(f1);
  assert.equal(f1.bboxHit, true);
  assert.equal(f1.exactHit, false);
  assert.equal(f1.falsePositive, true);
  assert.ok(sql.falsePositives >= 1);

  // 3. Spectral: NDVI physics & standard false-color red-dominance for healthy vegetation
  const vegNdvi = computeSpectralIndex('NDVI', SPECTRAL_TARGETS.healthy_veg.bands);
  const waterNdvi = computeSpectralIndex('NDVI', SPECTRAL_TARGETS.clear_water.bands);
  assert.ok(vegNdvi > 0.7, `healthy veg NDVI expected > 0.7, got ${vegNdvi}`);
  assert.ok(waterNdvi < 0, `clear water NDVI expected < 0, got ${waterNdvi}`);
  const falseColorHex = synthesizeBandColor('healthy_veg', 'nir', 'red', 'green');
  const rByte = parseInt(falseColorHex.slice(1, 3), 16);
  const gByte = parseInt(falseColorHex.slice(3, 5), 16);
  assert.ok(rByte > gByte * 2, `Standard false color must render healthy veg red-dominant: ${falseColorHex}`);

  // 4. Survey & GNSS: leveling closure conservation, DOP monotonicity, RMSE identity
  const lv = computeLevelingTraverse(45.2, 45.8, false, DEFAULT_LEVELING_STATIONS);
  const sumCorr = lv.rows.reduce((a, r) => a + r.correctionMm, 0);
  assert.ok(Math.abs(sumCorr + lv.closureMm) < 0.15, `Corrections must cancel closure: sum=${sumCorr}, f_h=${lv.closureMm}`);
  assert.ok(Math.abs(lv.rows[lv.rows.length - 1].adjustedEndElev - 45.8) < 1e-3);
  const goodDop = computeGnssDop([25, 115, 215, 305], 2);
  const badDop = computeGnssDop([30, 50, 70, 90], 2);
  assert.ok(goodDop.gdop < badDop.gdop, `Uniform constellation GDOP (${goodDop.gdop}) must beat clustered (${badDop.gdop})`);
  const collinearDop = computeGnssDop([0, 0, 0], 2);
  assert.equal(collinearDop.illConditioned, true);
  assert.ok(Number.isFinite(collinearDop.gdop));
  const pa = computePrecisionAccuracy(12, -5, 6);
  assert.ok(Math.abs(pa.rmse ** 2 - (pa.meanBias ** 2 + pa.stdDev ** 2)) < 1e-6);

  // 5. Choropleth: Fisher-Jenks optimality & count conservation
  const vals = CHOROPLETH_DATASETS.skewed_income.values;
  const jenks = classifyValues(vals, 'jenks', 5);
  const eqInt = classifyValues(vals, 'equal_interval', 5);
  assert.equal(jenks.counts.reduce((a, b) => a + b, 0), vals.length);
  assert.ok(jenks.gvf >= 0 && jenks.gvf <= 1);
  assert.ok(jenks.gvf >= eqInt.gvf - 1e-9, `Jenks GVF (${jenks.gvf}) must be >= Equal Interval (${eqInt.gvf})`);

  // 6. Spatial structures: Quadtree, R-Tree, Dijkstra shortest path optimality
  const qt = generateQuadtreeSteps(1);
  assert.ok(qt.steps.length === 8 && qt.steps.at(-1).boxes.length > 5);
  const rt = generateRtreeSteps();
  assert.ok(rt.at(-1).pruned.includes('N2'));
  const dOpen = generateDijkstraSteps(false).at(-1);
  const dBlocked = generateDijkstraSteps(true).at(-1);
  assert.equal(dOpen.shortestCost, 325);
  assert.equal(dBlocked.shortestCost, 345);
  assert.ok(dOpen.shortestCost > dOpen.straightDist);

  // 7. Terrain profile LOS: blocked at low tower, visible when tower raised
  const losLow = computeTerrainProfileLos(DEFAULT_TERRAIN_ELEVATIONS, 100, 0, 10, 5);
  const losHigh = computeTerrainProfileLos(DEFAULT_TERRAIN_ELEVATIONS, 100, 0, 10, 80);
  assert.equal(losLow.visible, false);
  assert.ok(losLow.blockingIdx !== null);
  const losTall = computeTerrainProfileLos([100, 110, 135, 115, 100], 100, 0, 4, 75);
  assert.equal(losTall.visible, true);
  assert.ok(losHigh.minClearanceM > losLow.minClearanceM);
});

test('Dev-only local KB grounding is strictly fail-closed and never leaks unverified terms or private excerpts', () => {
  // 1. Fail-closed when snapshot is null
  assert.equal(
    groundVisualTerms({ title: '空间索引', summary: '测试', explicitTerms: ['空间索引'] }, null),
    null,
  );
  assert.equal(formatKbToolHints(null), '');

  // 2. Build valid test KB with one local-private source + one verified relation
  const kb = parseLocalKb(
    {
      schema_version: '1.0',
      generated_at: '2026-12-25T00:00:00Z',
      entries: [
        {
          id: 'term-spatial-index',
          term: '空间索引',
          en: 'Spatial Index',
          aliases: ['GiST'],
          domain: 'gis-core',
          shortDef: '基于要素外包框加速空间检索的数据结构。',
          pitfall: '外包框命中不等于精确几何满足条件。',
          contextGuard: { requireAny: ['查询', '外包框', '检索'], excludeIfInCode: true },
          source: { citationId: 'cite-priv' },
          verified: true,
        },
        {
          id: 'term-spatial-query',
          term: '空间查询',
          en: 'Spatial Query',
          aliases: [],
          domain: 'gis-core',
          shortDef: '利用位置或拓扑关系筛选空间对象。',
          pitfall: null,
          contextGuard: null,
          source: { citationId: 'cite-priv' },
          verified: true,
        },
      ],
    },
    {
      schema_version: '1.0',
      generated_at: '2026-12-25T00:00:00Z',
      sources: [
        {
          source_id: 'src-priv',
          title: 'PostGIS 空间索引指南',
          author: 'Test',
          edition: '1',
          year: 2026,
          url: null,
          isbn: null,
          license: 'local-private',
          license_url: null,
          visibility: 'local-private',
          attribution: null,
          source_tier: 'courseware',
        },
      ],
      citations: [
        {
          citation_id: 'cite-priv',
          source_id: 'src-priv',
          chapter: '第6章',
          section: '索引',
          locator: { kind: 'course', courseId: 'database' },
          excerpt: 'SECRET_PRIVATE_EXCERPT_MUST_NEVER_LEAK',
          excerpt_mode: 'reference-only',
          status: 'verified',
        },
      ],
    },
    {
      schema_version: '1.0',
      generated_at: '2026-12-25T00:00:00Z',
      relations: [
        {
          id: 'rel-1',
          from: 'term-spatial-index',
          to: 'term-spatial-query',
          type: 'confusable',
          citationId: 'cite-priv',
          note: '索引加速查询但不等价于查询。',
        },
      ],
    },
  );
  assert.ok(kb);

  const grounded = groundVisualTerms(
    {
      title: 'PostGIS 两阶段过滤',
      summary: '外包框粗筛后执行精确空间查询',
      explicitTerms: ['空间索引', '未审核编造词'],
    },
    kb,
  );
  assert.ok(grounded);
  assert.equal(grounded.terms.some((t) => t.term === '空间索引'), true);
  assert.equal(grounded.terms.some((t) => t.term === '未审核编造词'), false);
  assert.equal(grounded.pitfalls.length, 1);
  assert.equal(grounded.relations.length, 1);
  assert.equal(grounded.relations[0].type, 'confusable');

  const toolHints = formatKbToolHints(grounded);
  assert.match(toolHints, /\[本地KB核验要点\]/);
  assert.doesNotMatch(toolHints, /SECRET_PRIVATE_EXCERPT_MUST_NEVER_LEAK/);
  assert.equal(JSON.stringify(grounded).includes('SECRET_PRIVATE_EXCERPT_MUST_NEVER_LEAK'), false);
});

test('Three-tier joint visual limit, call_0 uniqueness, handoff deep-clone, and Studio PR 4 isolation', async () => {
  assert.equal(actionLabel(RENDER_GIS_PRIMITIVE_TOOL_NAME), '生成 GIS 原语图解');
  assert.equal(actionLabel(GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME), '查询原语规范');

  // Joint 1-visual-per-turn cap across L1.5 + L1 + L2
  const adapter = new CoursePageAdapter();
  const toolResults = [];
  let step = 0;
  const agent = new AgentCore({
    adapter,
    onEvent: (ev) => {
      if (ev.type === 'tool_end') toolResults.push(ev.result);
    },
    transport: {
      id: 'mock',
      async completeTurn() {
        step += 1;
        if (step === 1) {
          return {
            content: '',
            toolCalls: [
              { id: 'g0', name: GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME, args: { primitiveId: 'spectral_band_lab' } },
              { id: 'p1', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, args: { primitiveId: 'spectral_band_lab' } },
              { id: 'w2', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'projection_earth' } },
              {
                id: 'd3',
                name: RENDER_GIS_DIAGRAM_TOOL_NAME,
                args: { title: 't', summary: 's', html: '<div>x</div>' },
              },
            ],
          };
        }
        return { content: '光谱讲解完成。', toolCalls: [] };
      },
    },
  });
  assert.equal(await agent.runTurn('讲讲遥感 NDVI'), '光谱讲解完成。');
  assert.equal(toolResults[0].ok, true);
  assert.equal(toolResults[1].ok, true);
  assert.equal(toolResults[2].error, 'widget_limit_reached');
  assert.equal(toolResults[3].error, 'widget_limit_reached');

  // DeepSeek call_0 reuse across turns + handoff deep-clone
  const ex1 = executeRenderGisPrimitive({ primitiveId: 'concept_flow_card' }, 'call_0', null);
  const ex2 = executeRenderGisPrimitive({ primitiveId: 'raster_grid_inspector' }, 'call_0', null);
  let state = { ...INITIAL_CHAT_TIMELINE, items: [{ id: 'u1', kind: 'user', text: 't1' }] };
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, args: {} },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, ...ex1 },
  });
  state = reduceAgentEvent(state, {
    type: 'assistant_message',
    message: { id: 'a1', role: 'assistant', content: 'ok', timestamp: 1 },
  });
  state = { ...state, items: [...state.items, { id: 'u2', kind: 'user', text: 't2' }] };
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, args: {} },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, ...ex2 },
  });

  const prims = state.items.filter((i) => i.kind === 'primitive');
  assert.equal(prims.length, 2);
  assert.notEqual(prims[0].id, prims[1].id);
  assert.notEqual(prims[0].primitive?.callId, prims[1].primitive?.callId);
  assert.equal(canSafelyRegenerate(state.items, 'a1'), true);
  assert.equal(groupTimelineItems(state.items).some((e) => e.kind === 'chain'), false);

  setStudioHandoff({ items: state.items });
  const handed = consumeStudioHandoff();
  handed.items[1].primitive.props.topic = 'mutated';
  assert.notEqual(state.items[1].primitive.props.topic, 'mutated');

  // StudioProgress treats L1.5 as read-only
  const progress = new StudioProgress('换色', { hostId: 's', summary: '', fingerprint: 'v1', state: {} });
  progress.observe(
    { id: 'p1', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, args: {} },
    { callId: 'p1', name: RENDER_GIS_PRIMITIVE_TOOL_NAME, ...ex1 },
    'v1',
  );
  assert.equal(progress.receipt, '');

  // Studio PR 4 boundary: StudioWorkspaceAdapter exposes L1.5, RustGisStudioAdapter does NOT
  const ws = new StudioWorkspaceAdapter({
    getActivePanel: () => null,
    setActivePanel: () => {},
    getPanelAdapter: () => null,
  });
  assert.equal(ws.listTools().some((t) => t.name === RENDER_GIS_PRIMITIVE_TOOL_NAME), true);
  assert.equal(ws.listTools().some((t) => t.name === GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME), true);

  const rustAdapter = new RustGisStudioAdapter({
    getProjectSnapshot: () => ({ project: { maps: [{ layers: [] }] } }),
    runCommand: async () => ({}),
  });
  assert.equal(rustAdapter.listTools().some((t) => t.name === RENDER_GIS_PRIMITIVE_TOOL_NAME), false);
  assert.equal(rustAdapter.listTools().some((t) => t.name === GET_GIS_PRIMITIVE_GUIDE_TOOL_NAME), false);

  // gisBlocks toggle disables L1.5 exposure
  setDevReplyOverride({ gisBlocks: false });
  assert.equal(ws.listTools().some((t) => t.name === RENDER_GIS_PRIMITIVE_TOOL_NAME), false);
  setDevReplyOverride(null);
});

test('concept_flow_card single-mode isolation and discipline-adaptive rows with legacy fallback', () => {
  const spec = GIS_PRIMITIVE_REGISTRY.concept_flow_card;

  // 1. Compare-only payload: steps must stay empty (no unrelated NDVI default pipeline) and rows preserved
  const rocks = spec.validateAndNormalize({
    mode: 'compare',
    topic: '生物碎屑石灰岩 vs 大理岩',
    items: [
      {
        name: '生物碎屑石灰岩',
        badge: '沉积岩',
        rows: [
          { label: '成因环境', value: '浅海碳酸盐沉积固结' },
          { label: '结构构造', value: '可见生物碎屑与层理' },
          { label: '判别要点', value: '稀盐酸剧烈起泡' },
        ],
      },
      {
        name: '大理岩',
        badge: '变质岩',
        rows: [
          { label: '成因环境', value: '石灰岩受热/区域变质重结晶' },
          { label: '结构构造', value: '等粒变晶结构、块状构造' },
          { label: '判别要点', value: '糖粒状断口、稀盐酸起泡' },
          { label: '额外第4行', value: '常用于建筑石材' },
          { label: '超出第5行应截断', value: '不应保留' },
        ],
      },
    ],
  });
  assert.equal(rocks.mode, 'compare');
  assert.equal(rocks.steps.length, 0, 'Compare-only call must not populate unrelated default pipeline steps');
  assert.equal(rocks.items.length, 2);
  assert.equal(rocks.items[0].rows[0].label, '成因环境');
  assert.equal(rocks.items[1].rows.length, 4, 'rows must cap at 4 entries');
  assert.deepEqual(spec.validateAndNormalize(rocks), rocks, 'Compare-only normalization must be idempotent');
  const rockSummary = spec.computeGroundTruthSummary(rocks);
  assert.match(rockSummary, /成因环境/);
  assert.doesNotMatch(rockSummary, /适用场景与关键限制/);

  // 2. Pipeline-only payload: items stay empty, omitted topic stays empty (no 'GIS / 遥感处理流水线'), adaptive rows preserved
  const pipeOnly = spec.validateAndNormalize({
    mode: 'pipeline',
    steps: [
      {
        title: '1. 湿热沼泽繁盛',
        summary: '高大石松类高速固碳',
        rows: [
          { label: '环境条件', value: '低纬度湿热沼泽' },
          { label: '关键过程', value: '植物快速生长与大量落叶' },
          { label: '阶段结果', value: '丰富有机质来源' },
        ],
      },
      {
        title: '2. 缺氧堆积泥炭',
        rows: [
          { label: '环境条件', value: '滞水缺氧沼泽底床' },
          { label: '关键过程', value: '细菌分解受抑、遗体埋藏' },
          { label: '阶段结果', value: '形成巨厚泥炭层' },
        ],
      },
    ],
  });
  assert.equal(pipeOnly.mode, 'pipeline');
  assert.equal(pipeOnly.topic, '', 'Omitted pipeline topic must stay empty instead of GIS / 遥感处理流水线');
  assert.equal(pipeOnly.items.length, 0, 'Pipeline-only call must not populate unrelated default compare items');
  assert.equal(pipeOnly.steps.length, 2);
  assert.equal(pipeOnly.steps[0].summary, '高大石松类高速固碳');
  assert.equal(pipeOnly.steps[0].rows[0].label, '环境条件');
  assert.ok(pipeOnly.steps[1].summary && pipeOnly.steps[1].summary.length <= 24);
  assert.deepEqual(spec.validateAndNormalize(pipeOnly), pipeOnly, 'Pipeline-only normalization must be idempotent');
  const pipeSummary = spec.computeGroundTruthSummary(pipeOnly);
  assert.doesNotMatch(pipeSummary, /GIS \/ 遥感处理流水线|算子/);

  // 2b. Legacy pipeline input/operator/output fallback normalizes into rows without '算子' jargon
  const legacyPipe = spec.validateAndNormalize({
    mode: 'pipeline',
    topic: '地形坡度提取流程',
    steps: [
      { title: '1. 读取 DEM', input: 'GeoTIFF', operator: '栅格解码', output: '高程矩阵' },
      { title: '2. 计算坡度', input: '高程矩阵', operator: 'Horn 3×3 差分', output: '坡度栅格' },
    ],
  });
  assert.deepEqual(
    legacyPipe.steps[0].rows.map((r) => r.label),
    ['前置条件', '关键过程', '阶段结果'],
  );
  assert.deepEqual(spec.validateAndNormalize(legacyPipe), legacyPipe, 'Legacy pipeline fallback must be idempotent');

  // 3. Dual-mode payload keeps both sides so mode-switch tabs can render
  const dual = spec.validateAndNormalize({
    mode: 'compare',
    items: rocks.items,
    steps: pipeOnly.steps,
  });
  assert.equal(dual.items.length, 2);
  assert.equal(dual.steps.length, 2);

  // 4. Legacy essence/useCase/limitation fallback still normalizes cleanly into rows
  const legacy = spec.validateAndNormalize({
    mode: 'compare',
    items: [
      {
        name: '矢量模型',
        essence: '点线面坐标串表达离散要素',
        useCase: '管网拓扑与边界精度要求高',
        limitation: '复杂叠置计算代价较高',
      },
      {
        name: '栅格模型',
        essence: '规则像元矩阵表达连续场',
        useCase: '地形坡度与遥感波段运算',
        limitation: '受像元分辨率限制',
      },
    ],
  });
  assert.equal(legacy.steps.length, 0);
  assert.deepEqual(
    legacy.items[0].rows.map((r) => r.label),
    ['核心本质', '典型适用', '边界与易错'],
  );
  assert.deepEqual(spec.validateAndNormalize(legacy), legacy, 'Legacy fallback normalization must be idempotent');

  // 5. Guide reflects rows schema and stays within size budget
  assert.match(GIS_PRIMITIVE_GUIDES.concept_flow_card, /rows/);
});

test('Stepper summaries use the same one-based frame number as the controls', () => {
  const spec = GIS_PRIMITIVE_REGISTRY.spatial_structure_stepper;
  for (const mode of ['dijkstra', 'quadtree', 'rtree', 'bfs_dfs', 'linear_heap']) {
    const first = spec.validateAndNormalize({ mode, step: 0 });
    const last = spec.validateAndNormalize({ mode, step: 999 });
    const count = last.step + 1;
    assert.ok(spec.computeGroundTruthSummary(first).includes(`步 1/${count}`));
    assert.ok(spec.computeGroundTruthSummary(last).includes(`步 ${count}/${count}`));
  }
});
