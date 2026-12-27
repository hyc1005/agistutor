import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWidgetAnchor,
  computeProjectionAreaRatio,
  DEFAULT_ANCHOR_FOLLOW_UP_TEXT,
  diffExplicitAdjustments,
  formatAnchoredUserInput,
  formatWidgetFollowUpPrompt,
  GIS_WIDGET_IDS,
  GIS_WIDGET_REGISTRY,
  serializeWidgetAnchor,
} from '../src/agent/gis-widgets/registry.ts';
import {
  canExposeGisWidgetTool,
  executeRenderGisWidget,
  RENDER_GIS_WIDGET_TOOL_DEF,
  RENDER_GIS_WIDGET_TOOL_NAME,
} from '../src/agent/gis-widgets/tool.ts';
import { isGisWidgetId, isGisWidgetInstance } from '../src/agent/gis-widgets/types.ts';
import { AgentCore } from '../src/agent/core.ts';
import {
  DirectLlmTransport,
  isToolsUnsupportedError,
  resetUnsupportedToolsCache,
} from '../src/agent/transports/direct-llm.ts';
import { actionLabel } from '../src/agent/studio-policy.ts';
import { StudioProgress } from '../src/agent/studio-progress.ts';
import { StudioWorkspaceAdapter } from '../src/studio/panel-registry.ts';
import { RustGisStudioAdapter } from '../src/agent/adapters/rustgis-studio-adapter.ts';
import { CoursePageAdapter } from '../src/agent/adapters/course-page-adapter.ts';
import {
  groupTimelineItems,
  INITIAL_CHAT_TIMELINE,
  reduceAgentEvent,
} from '../src/agent/ui/chat-stream-reducer.ts';
import { canSafelyRegenerate } from '../src/agent/ui/reply-actions.ts';
import { consumeStudioHandoff, setStudioHandoff } from '../src/agent/session-store.ts';
import { setDevReplyOverride } from '../src/agent/ui/reply-prefs.ts';
import {
  DEFAULT_GEOSTAT_SAMPLES,
  estimateIDW,
  sphericalSemivariogram,
} from '../src/geostat-math.ts';

test('GIS widget registry normalizes, clamps bounds, and computes exact ground truth', () => {
  // 1. projection_earth
  const earth = GIS_WIDGET_REGISTRY.projection_earth.validateAndNormalize({
    projection: 'Web-Mercator',
    lat: 120,
    lon: -999,
  });
  assert.deepEqual(earth, { projection: 'mercator', lat: 75, lon: -180 });

  const earth60 = GIS_WIDGET_REGISTRY.projection_earth.validateAndNormalize({
    projection: 'mercator',
    lat: 60,
  });
  assert.equal(Math.round(computeProjectionAreaRatio('mercator', 60) * 100) / 100, 4);
  const earthSummary = GIS_WIDGET_REGISTRY.projection_earth.computeGroundTruthSummary(earth60);
  assert.match(earthSummary, /4\.00x/);

  const equalEarth = GIS_WIDGET_REGISTRY.projection_earth.validateAndNormalize({
    projection: 'Equal-Earth',
    lat: 5,
  });
  assert.equal(equalEarth.projection, 'equal_earth');
  assert.equal(equalEarth.lat, 10);
  assert.equal(computeProjectionAreaRatio('equal_earth', 60), 1);

  // 2. projection_area_study
  const area = GIS_WIDGET_REGISTRY.projection_area_study.validateAndNormalize({
    mode: 'overlay',
    showMercatorScale: true,
  });
  assert.deepEqual(area, { mode: 'overlay', showMercatorScale: true });
  assert.match(
    GIS_WIDGET_REGISTRY.projection_area_study.computeGroundTruthSummary(area),
    /14\.0 倍/,
  );

  // 3. idw_surface
  const idw = GIS_WIDGET_REGISTRY.idw_surface.validateAndNormalize({
    power: 9.5,
    probeX: -10,
    probeY: 150,
    showWeights: true,
  });
  assert.deepEqual(idw, { power: 4, probeX: 0, probeY: 100, showWeights: true });
  const expectedIdw = estimateIDW(0, 100, DEFAULT_GEOSTAT_SAMPLES, 4).value.toFixed(2);
  assert.ok(
    GIS_WIDGET_REGISTRY.idw_surface.computeGroundTruthSummary(idw).includes(expectedIdw),
  );

  // 4. variogram_curve
  const vario = GIS_WIDGET_REGISTRY.variogram_curve.validateAndNormalize({
    range: 60,
    nugget: 0.9,
    sill: 5.0,
    distance: 200,
    showParams: true,
  });
  assert.equal(vario.range, 60);
  assert.equal(vario.nugget, 0.4);
  assert.equal(vario.sill, 1.6);
  assert.equal(vario.distance, 120);
  const expectedGamma = sphericalSemivariogram(120, {
    range: 60,
    nugget: 0.4,
    partialSill: 1.2,
  }).toFixed(3);
  const varioSummary = GIS_WIDGET_REGISTRY.variogram_curve.computeGroundTruthSummary(vario);
  assert.ok(varioSummary.includes(expectedGamma));
  assert.match(varioSummary, /已达到基台/);
});

test('executeRenderGisWidget degrades safely on unknown widgetId or invalid props', () => {
  const unknown = executeRenderGisWidget({ widgetId: 'nonexistent_widget' });
  assert.equal(unknown.ok, false);
  assert.equal(unknown.error, 'unknown_widget');

  const badProps = executeRenderGisWidget({ widgetId: 'idw_surface', props: ['bad'] });
  assert.equal(badProps.ok, false);
  assert.equal(badProps.error, 'invalid_props');

  const valid = executeRenderGisWidget(
    { widgetId: 'projection_earth', props: { projection: 'mercator', lat: 60 }, caption: '墨卡托变形' },
    'call_1',
  );
  assert.equal(valid.ok, true);
  assert.equal(isGisWidgetInstance(valid.data), true);
  assert.equal(valid.data.callId, 'call_1');
  assert.equal(valid.data.evidenceTier, 'local-authoritative');
});

test('AgentCore enforces max 1 widget per turn and resets counter on next turn', async () => {
  const adapter = new CoursePageAdapter();
  const toolResults = [];
  let turnPhase = 0;

  const agent = new AgentCore({
    adapter,
    onEvent: (ev) => {
      if (ev.type === 'tool_end') toolResults.push(ev.result);
    },
    transport: {
      id: 'mock',
      async completeTurn() {
        turnPhase += 1;
        if (turnPhase === 1) {
          // Two widget calls in the same turn
          return {
            content: '',
            toolCalls: [
              { id: 'w1', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'projection_earth', props: { lat: 60 } } },
              { id: 'w2', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'idw_surface', props: { power: 2 } } },
            ],
          };
        }
        if (turnPhase === 2) {
          return { content: '第一轮完成', toolCalls: [] };
        }
        if (turnPhase === 3) {
          // Next turn should allow 1 widget again
          return {
            content: '',
            toolCalls: [
              { id: 'w3', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'variogram_curve', props: { range: 50 } } },
            ],
          };
        }
        return { content: '第二轮完成', toolCalls: [] };
      },
    },
  });

  assert.equal(await agent.runTurn('墨卡托北纬60度面积变形多大？'), '第一轮完成');
  assert.equal(toolResults.length, 2);
  assert.equal(toolResults[0].ok, true);
  assert.equal(toolResults[0].data.callId, 'w1');
  assert.equal(toolResults[1].ok, false);
  assert.equal(toolResults[1].error, 'widget_limit_reached');

  assert.equal(await agent.runTurn('半变异函数变程是什么意思？'), '第二轮完成');
  assert.equal(toolResults.length, 3);
  assert.equal(toolResults[2].ok, true);
  assert.equal(toolResults[2].data.callId, 'w3');
});

test('DirectLlmTransport two-layer tools fallback: pre-gate tools===false and runtime 400/422 retry + cache', async () => {
  resetUnsupportedToolsCache();

  // Layer 1: pre-gate when tools === false
  const bodiesLayer1 = [];
  const transport1 = new DirectLlmTransport(
    () => ({
      provider: {
        id: 'p1',
        name: 'P1',
        preset: 'local-custom',
        protocol: 'openai-compatible',
        baseUrl: 'https://api.example.invalid/v1',
        apiKey: '',
        requiresApiKey: false,
        enabled: true,
        models: [{ id: 'chat-only', tools: false }],
      },
      modelId: 'chat-only',
    }),
    async (_url, init) => {
      bodiesLayer1.push(JSON.parse(String(init?.body ?? '{}')));
      return new Response('data: {"choices":[{"delta":{"content":"plain ok"}}]}\n\ndata: [DONE]\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    },
  );
  const res1 = await transport1.completeTurn({
    messages: [{ id: '1', role: 'user', content: 'hi', timestamp: 1 }],
    tools: [RENDER_GIS_WIDGET_TOOL_DEF],
    hostContext: { hostId: 't', summary: '', state: {}, fingerprint: '' },
  });
  assert.equal(res1.content, 'plain ok');
  assert.equal(bodiesLayer1.length, 1);
  assert.equal('tools' in bodiesLayer1[0], false);

  // Layer 2: runtime 400 tool-unsupported retry + session cache when tools === undefined
  const bodiesLayer2 = [];
  const transport2 = new DirectLlmTransport(
    () => ({
      provider: {
        id: 'p2',
        name: 'P2',
        preset: 'local-custom',
        protocol: 'openai-compatible',
        baseUrl: 'https://api.example.invalid/v1',
        apiKey: '',
        requiresApiKey: false,
        enabled: true,
        models: [{ id: 'unknown-caps' }],
      },
      modelId: 'unknown-caps',
    }),
    async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      bodiesLayer2.push(body);
      if (body.tools) {
        return new Response(JSON.stringify({ error: { message: 'This model does not support tools' } }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('data: {"choices":[{"delta":{"content":"retried ok"}}]}\n\ndata: [DONE]\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    },
  );
  const req2 = {
    messages: [{ id: '1', role: 'user', content: 'hi', timestamp: 1 }],
    tools: [RENDER_GIS_WIDGET_TOOL_DEF],
    hostContext: { hostId: 't', summary: '', state: {}, fingerprint: '' },
  };
  const res2 = await transport2.completeTurn(req2);
  assert.equal(res2.content, 'retried ok');
  assert.equal(bodiesLayer2.length, 2, 'first attempt with tools + silent retry without tools');
  assert.ok(Array.isArray(bodiesLayer2[0].tools));
  assert.equal('tools' in bodiesLayer2[1], false);

  // Second turn on same provider+model should use session cache and skip tools directly
  const res3 = await transport2.completeTurn(req2);
  assert.equal(res3.content, 'retried ok');
  assert.equal(bodiesLayer2.length, 3, 'cached model skips tools on first try');
  assert.equal('tools' in bodiesLayer2[2], false);

  // Helper check: unrelated 400 must not match
  assert.equal(isToolsUnsupportedError(400, 'Invalid API key'), false);
  assert.equal(isToolsUnsupportedError(422, 'function_calling is not supported by this model'), true);

  // Layer 2 (Anthropic protocol): runtime 400 tool-unsupported retry + session cache
  const bodiesAnthropic = [];
  const transportAnthropic = new DirectLlmTransport(
    () => ({
      provider: {
        id: 'p3-anth',
        name: 'Anthropic Proxy',
        preset: 'anthropic',
        protocol: 'anthropic',
        baseUrl: 'https://anthropic.example.invalid/v1',
        apiKey: 'sk-ant-test',
        requiresApiKey: true,
        enabled: true,
        models: [{ id: 'claude-no-tools' }],
      },
      modelId: 'claude-no-tools',
    }),
    async (_url, init) => {
      const body = JSON.parse(String(init?.body ?? '{}'));
      bodiesAnthropic.push(body);
      if (body.tools) {
        return new Response(JSON.stringify({ error: { message: 'tools are not supported by this endpoint' } }), {
          status: 400,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response(
        'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"anth ok"}}\n\n',
        {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        },
      );
    },
  );
  const anthRes1 = await transportAnthropic.completeTurn(req2);
  assert.equal(anthRes1.content, 'anth ok');
  assert.equal(bodiesAnthropic.length, 2);
  assert.ok(Array.isArray(bodiesAnthropic[0].tools));
  assert.equal('tools' in bodiesAnthropic[1], false);

  // Subsequent Anthropic turn uses cache and omits tools on first try
  const anthRes2 = await transportAnthropic.completeTurn(req2);
  assert.equal(anthRes2.content, 'anth ok');
  assert.equal(bodiesAnthropic.length, 3);
  assert.equal('tools' in bodiesAnthropic[2], false);

  resetUnsupportedToolsCache();
});

test('Timeline reducer, grouping, regeneration exemption, policy labels, progress, and handoff', async () => {
  assert.equal(actionLabel('render_gis_widget'), '生成交互图示');
  assert.equal(actionLabel('inspect_current_page'), '读取当前页面');

  // Reducer converts tool_end widget into standalone kind:'widget' without toolTrace
  const exec = executeRenderGisWidget({ widgetId: 'projection_earth', props: { lat: 60 } }, 'c_w1');
  let state = {
    ...INITIAL_CHAT_TIMELINE,
    items: [{ id: 'u1', kind: 'user', text: '墨卡托北纬60度变形多大？' }],
  };
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'c_w1', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'projection_earth' } },
    risk: 'safe',
  });
  assert.equal(state.liveStatus, '正在生成交互图示…');
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'c_w1', name: RENDER_GIS_WIDGET_TOOL_NAME, ...exec },
  });
  state = reduceAgentEvent(state, {
    type: 'assistant_message',
    message: { id: 'a1', role: 'assistant', content: '北纬 60° 面积变形比为 4.00x。', timestamp: 1 },
  });

  assert.equal(state.items[1].kind, 'widget');
  assert.equal(state.items[1].toolTrace, undefined);
  assert.equal(canSafelyRegenerate(state.items, 'a1'), true);

  const grouped = groupTimelineItems(state.items);
  assert.equal(grouped.some((e) => e.kind === 'chain'), false);
  assert.equal(grouped[1].kind, 'single');
  assert.equal(grouped[1].item.kind, 'widget');

  // Handoff deep-clones widget props and widgetAnchor
  const handoffAnchor = buildWidgetAnchor('c_w1', 'projection_earth', {
    projection: 'mercator',
    lat: 60,
    lon: -10,
  });
  const itemsWithAnchor = [
    { ...state.items[0], widgetAnchor: handoffAnchor },
    ...state.items.slice(1),
  ];
  setStudioHandoff({ items: itemsWithAnchor });
  const handed = consumeStudioHandoff();
  assert.ok(handed?.items[1].widget);
  handed.items[1].widget.props.lat = 30;
  assert.equal(state.items[1].widget.props.lat, 60);
  assert.ok(handed?.items[0].widgetAnchor);
  handed.items[0].widgetAnchor.props.lat = 15;
  assert.equal(handoffAnchor.props.lat, 60);

  // CoursePageAdapter & StudioWorkspaceAdapter both document <widget_anchor> rules
  assert.match(new CoursePageAdapter().systemPrompt, /<widget_anchor>/);
  assert.match(
    new StudioWorkspaceAdapter({
      getActivePanel: () => null,
      setActivePanel: () => {},
      getPanelAdapter: () => null,
    }).systemPrompt,
    /<widget_anchor>/,
  );

  // StudioProgress treats render_gis_widget as read-only
  const progress = new StudioProgress('换色', { hostId: 's', summary: '', fingerprint: 'v1', state: {} });
  progress.observe(
    { id: 'w1', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'projection_earth' } },
    { callId: 'w1', name: RENDER_GIS_WIDGET_TOOL_NAME, ...exec },
    'v1',
  );
  assert.equal(progress.receipt, '');

  // StudioWorkspaceAdapter exposes render_gis_widget without RustGIS panel; RustGisStudioAdapter does NOT
  const ws = new StudioWorkspaceAdapter({
    getActivePanel: () => null,
    setActivePanel: () => {},
    getPanelAdapter: () => null,
  });
  assert.equal(ws.listTools().some((t) => t.name === RENDER_GIS_WIDGET_TOOL_NAME), true);
  const wsRes = await ws.callTool(RENDER_GIS_WIDGET_TOOL_NAME, { widgetId: 'idw_surface', props: { power: 3 } });
  assert.equal(wsRes.ok, true);

  const rustAdapter = new RustGisStudioAdapter({
    getProjectSnapshot: () => ({ project: { maps: [{ layers: [] }] } }),
    runCommand: async () => ({}),
  });
  assert.equal(rustAdapter.listTools().some((t) => t.name === RENDER_GIS_WIDGET_TOOL_NAME), false);

  // Follow-up prompt carries anti-duplicate guidance
  const followUp = formatWidgetFollowUpPrompt('projection_earth', {
    projection: 'mercator',
    lat: 45,
    lon: -10,
  });
  assert.match(followUp, /2\.00x/);
  assert.match(followUp, /不要重复调用 render_gis_widget/);

  // gisBlocks preference toggle gates tool exposure
  setDevReplyOverride({ gisBlocks: false });
  assert.equal(canExposeGisWidgetTool(), false);
  assert.equal(ws.listTools().some((t) => t.name === RENDER_GIS_WIDGET_TOOL_NAME), false);
  setDevReplyOverride(null);
  assert.equal(canExposeGisWidgetTool(), true);
});

test('Phase 1 static gates: tool size budget, registry parity, idempotence, and explicit adjustment receipts', () => {
  // 1. Always-loaded tool schema size budget (both chars and UTF-8 bytes)
  const serializedTool = JSON.stringify(RENDER_GIS_WIDGET_TOOL_DEF);
  const utf8Bytes = Buffer.byteLength(serializedTool, 'utf8');
  assert.ok(
    serializedTool.length <= 820,
    `RENDER_GIS_WIDGET_TOOL_DEF exceeded 820 chars: ${serializedTool.length}`,
  );
  assert.ok(
    utf8Bytes <= 1150,
    `RENDER_GIS_WIDGET_TOOL_DEF exceeded 1150 UTF-8 bytes: ${utf8Bytes}`,
  );

  // 2. Registry / GIS_WIDGET_IDS / tool enum / type-guard 1:1 parity
  const registryKeys = Object.keys(GIS_WIDGET_REGISTRY);
  const toolEnum = RENDER_GIS_WIDGET_TOOL_DEF.parameters.properties.widgetId.enum;
  assert.deepEqual([...GIS_WIDGET_IDS], registryKeys);
  assert.deepEqual(toolEnum, [...GIS_WIDGET_IDS]);
  for (const id of GIS_WIDGET_IDS) {
    assert.equal(isGisWidgetId(id), true);
    assert.equal(GIS_WIDGET_REGISTRY[id].id, id);
    assert.ok(Object.keys(GIS_WIDGET_REGISTRY[id].propHints).length > 0);
  }

  // 3. Normalization idempotence & finite non-empty ground-truth invariants across extreme/invalid inputs
  const hostilePayloads = [
    undefined,
    {},
    { projection: 'robinson', lat: Number.NaN, lon: Number.POSITIVE_INFINITY },
    { mode: 'invalid', showMercatorScale: 'yes' },
    { power: -5, probeX: 999, probeY: 'bad', showWeights: 1 },
    { range: 0, nugget: 99, sill: -10, distance: -50, showParams: 'true' },
    { range: 999, nugget: -2, sill: Number.NaN, distance: 9999 },
  ];
  for (const id of GIS_WIDGET_IDS) {
    const spec = GIS_WIDGET_REGISTRY[id];
    for (const raw of hostilePayloads) {
      const once = spec.validateAndNormalize(raw);
      const twice = spec.validateAndNormalize(once);
      assert.deepEqual(twice, once, `${id} normalization must be idempotent`);
      const summary = spec.computeGroundTruthSummary(once);
      assert.ok(summary.trim().length > 0, `${id} summary must be non-empty`);
      assert.equal(/\b(?:NaN|Infinity|-Infinity)\b/.test(summary), false, `${id} summary has non-finite number: ${summary}`);
      for (const v of Object.values(once)) {
        if (typeof v === 'number') assert.ok(Number.isFinite(v), `${id} normalized prop must be finite`);
      }
    }
  }

  // 4. Explicit clipping receipt: reports clipped explicit args, silent on omitted defaults & valid aliases
  const clipped = executeRenderGisWidget(
    { widgetId: 'projection_earth', props: { projection: 'mercator', lat: 120, lon: -999 } },
    'call_clip',
  );
  assert.equal(clipped.ok, true);
  assert.match(clipped.content, /\[参数已规范化\]/);
  assert.match(clipped.content, /lat: 120→75/);
  assert.match(clipped.content, /lon: -999→-180/);

  const validAliasAndDefaults = executeRenderGisWidget(
    { widgetId: 'projection_earth', props: { projection: 'Web-Mercator', lat: 60 } },
    'call_clean',
  );
  assert.equal(validAliasAndDefaults.ok, true);
  assert.doesNotMatch(validAliasAndDefaults.content, /\[参数已规范化\]/);

  const unknownProj = diffExplicitAdjustments(
    'projection_earth',
    { projection: 'robinson' },
    GIS_WIDGET_REGISTRY.projection_earth.validateAndNormalize({ projection: 'robinson' }),
  );
  assert.equal(unknownProj.length, 1);
  assert.equal(unknownProj[0].field, 'projection');
  assert.equal(unknownProj[0].to, 'mercator');

  // 5. WidgetAnchor serialization always produces valid JSON and safely truncates truth <= 220 chars
  for (const id of GIS_WIDGET_IDS) {
    const spec = GIS_WIDGET_REGISTRY[id];
    const defaults = spec.validateAndNormalize(undefined);
    const anchor = buildWidgetAnchor(`c_${id}`, id, defaults);
    assert.ok(anchor.label.trim().length > 0);
    assert.ok(Array.from(anchor.truth).length <= 220);
    const json = serializeWidgetAnchor(anchor);
    const parsed = JSON.parse(json);
    assert.equal(parsed.widgetId, id);
    assert.equal(parsed.callId, `c_${id}`);
    assert.deepEqual(parsed.props, defaults);
    const wrapped = formatAnchoredUserInput('', anchor);
    assert.ok(wrapped.startsWith('<widget_anchor>'));
    assert.ok(wrapped.includes(DEFAULT_ANCHOR_FOLLOW_UP_TEXT));
  }
});

test('Phase 1 DeepSeek/Ollama duplicate call_0 across turns never collides or overwrites earlier cards/tools', () => {
  const exec1 = executeRenderGisWidget({ widgetId: 'projection_earth', props: { lat: 60 } }, 'call_0');
  const exec2 = executeRenderGisWidget({ widgetId: 'idw_surface', props: { power: 3 } }, 'call_0');

  let state = {
    ...INITIAL_CHAT_TIMELINE,
    items: [{ id: 'u1', kind: 'user', text: 'turn 1' }],
  };
  // Turn 1: tool + widget both using call_0
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: 'inspect_current_page', args: {} },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: 'inspect_current_page', ok: true, content: 'page-1' },
  });
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'projection_earth' } },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: RENDER_GIS_WIDGET_TOOL_NAME, ...exec1 },
  });

  // Turn 2: model reuses call_0 again!
  state = {
    ...state,
    items: [...state.items, { id: 'u2', kind: 'user', text: 'turn 2' }],
  };
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: 'inspect_current_page', args: {} },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: 'inspect_current_page', ok: true, content: 'page-2' },
  });
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: RENDER_GIS_WIDGET_TOOL_NAME, args: { widgetId: 'idw_surface' } },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: RENDER_GIS_WIDGET_TOOL_NAME, ...exec2 },
  });

  const ids = state.items.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length, `All item IDs must be unique, got: ${ids.join(', ')}`);

  const tools = state.items.filter((i) => i.kind === 'tool');
  assert.equal(tools.length, 2);
  assert.equal(tools[0].toolTrace?.resultText, 'page-1');
  assert.equal(tools[1].toolTrace?.resultText, 'page-2');

  const widgets = state.items.filter((i) => i.kind === 'widget');
  assert.equal(widgets.length, 2);
  assert.equal(widgets[0].widget?.widgetId, 'projection_earth');
  assert.equal(widgets[1].widget?.widgetId, 'idw_surface');
  assert.notEqual(widgets[0].widget?.callId, widgets[1].widget?.callId);
});
