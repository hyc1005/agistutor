import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentCore } from '../src/agent/core.ts';
import {
  DirectLlmTransport,
  parseAnthropicSseStream,
  parseOpenAiSseStream,
} from '../src/agent/transports/direct-llm.ts';
import {
  INITIAL_CHAT_TIMELINE,
  reduceAgentEvent,
} from '../src/agent/ui/chat-stream-reducer.ts';
import {
  buildFileFingerprint,
  findDuplicateRustGisLayer,
  isSpatialFile,
  normalizeLayerKey,
} from '../src/agent/attachments.ts';
import { aggregateSessionUsage, deriveSessionTitle } from '../src/agent/history-store.ts';
import {
  findOverlaps,
  getTemplateRects,
  PUBLICATION_LAYOUT_TEMPLATES,
} from '../src/agent/adapters/cartographic-layout.ts';

function createMockAdapter(overrides = {}) {
  let fp = 'v1';
  const calls = [];
  return {
    calls,
    setFingerprint(next) {
      fp = next;
    },
    adapter: {
      id: 'mock-host',
      systemPrompt: 'You are a test GIS agent.',
      async getContext() {
        return {
          hostId: 'mock-host',
          summary: `{"state":"${fp}"}`,
          state: { state: fp },
          fingerprint: fp,
        };
      },
      listTools() {
        return [
          {
            name: 'echo_tool',
            description: 'Echoes input',
            parameters: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'] },
            risk: 'safe',
          },
          {
            name: 'danger_tool',
            description: 'Needs confirmation',
            parameters: { type: 'object', properties: {} },
            risk: 'confirm',
          },
        ];
      },
      async callTool(name, args) {
        calls.push({ name, args });
        if (overrides.callTool) return overrides.callTool(name, args);
        return { ok: true, content: JSON.stringify({ echoed: args.value ?? null }) };
      },
    },
  };
}

test('AgentCore executes multi-turn tool_calls and deduplicates host_context', async () => {
  const { adapter, calls, setFingerprint } = createMockAdapter();
  const getContext = adapter.getContext;
  let reads = 0;
  adapter.getContext = () => { reads++; return getContext(); };
  const requests = [];
  let turn = 0;

  const transport = {
    id: 'mock-llm',
    async completeTurn(req) {
      requests.push(req);
      turn += 1;
      if (turn === 1) {
        return {
          content: '',
          toolCalls: [{ id: 'c1', name: 'echo_tool', args: { value: 'hello' } }],
        };
      }
      return { content: 'Done: hello', toolCalls: [] };
    },
  };

  const agent = new AgentCore({ adapter, transport });
  const out1 = await agent.runTurn('Run echo');
  assert.equal(out1, 'Done: hello');
  assert.equal(reads, 2, 'read once at start and refresh after tool execution');
  assert.equal(calls.length, 1);
  assert.ok(requests[0].messages[1].content.includes('<host_context host="mock-host">'));

  // Second turn with unchanged fingerprint should not re-inject <host_context>
  turn = 1;
  const out2 = await agent.runTurn('Say hi');
  assert.equal(out2, 'Done: hello');
  const lastUserMsg = requests[2].messages.filter((m) => m.role === 'user').pop();
  assert.equal(lastUserMsg.content, 'Say hi');

  // Changing fingerprint re-injects <host_context>
  setFingerprint('v2');
  turn = 1;
  await agent.runTurn('Check again');
  const newestUserMsg = requests[3].messages.filter((m) => m.role === 'user').pop();
  assert.ok(newestUserMsg.content.includes('{"state":"v2"}'));
});

test('AgentCore circuit-breaks after 3 identical tool failures', async () => {
  const { adapter } = createMockAdapter({
    callTool() {
      return { ok: false, content: 'boom', error: 'boom' };
    },
  });

  const transport = {
    id: 'mock-llm',
    async completeTurn() {
      return {
        content: '',
        toolCalls: [{ id: `c_${Math.random()}`, name: 'echo_tool', args: { value: 'x' } }],
      };
    },
  };

  const agent = new AgentCore({ adapter, transport, maxSteps: 10, sameFailureLimit: 3 });
  const result = await agent.runTurn('Keep failing');
  assert.ok(result.includes('连续失败 3 次'));
});

test('AgentCore respects confirmTool rejection for confirm-risk tools', async () => {
  const { adapter, calls } = createMockAdapter();
  let turn = 0;
  const transport = {
    id: 'mock-llm',
    async completeTurn() {
      turn += 1;
      if (turn === 1) {
        return { content: '', toolCalls: [{ id: 'c1', name: 'danger_tool', args: {} }] };
      }
      return { content: 'Understood, cancelled.', toolCalls: [] };
    },
  };

  const agent = new AgentCore({
    adapter,
    transport,
    confirmTool: async () => false,
  });
  const reply = await agent.runTurn('Do dangerous thing');
  assert.equal(reply, 'Understood, cancelled.');
  assert.equal(calls.length, 0);
});

function makeSseStream(chunks) {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(c));
      }
      controller.close();
    },
  });
}

test('parseOpenAiSseStream streams text, reasoning, and chunked tool_calls', async () => {
  const deltas = [];
  const stream = makeSseStream([
    'data: {"choices":[{"delta":{"reasoning_content":"先检查投影"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"推荐 "}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"Equal Earth"}}]}\n\n',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"tc_1","function":{"name":"map.set_pro","arguments":"{\\"code\\":"}}]}}]}\n\n',
    'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"function":{"name":"jection","arguments":"\\"EPSG:8857\\"}"}}]}}]}\n\n',
    'data: [DONE]\n\n',
  ]);

  const res = await parseOpenAiSseStream(stream, (d) => deltas.push(d));
  assert.equal(res.content, '推荐 Equal Earth');
  assert.equal(res.reasoning, '先检查投影');
  assert.equal(deltas.length, 3);
  assert.deepEqual(res.toolCalls, [
    { id: 'tc_1', name: 'map.set_projection', args: { code: 'EPSG:8857' } },
  ]);
});

test('parseAnthropicSseStream streams thinking, text, and tool_use JSON deltas', async () => {
  const deltas = [];
  const stream = makeSseStream([
    'event: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"thinking","thinking":""}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"thinking_delta","thinking":"分析中"}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":1,"delta":{"type":"text_delta","text":"结果如下"}}\n\n',
    'event: content_block_start\ndata: {"type":"content_block_start","index":2,"content_block":{"type":"tool_use","id":"tu_1","name":"map.zoom"}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","index":2,"delta":{"type":"input_json_delta","partial_json":"{\\"level\\":5}"}}\n\n',
  ]);

  const res = await parseAnthropicSseStream(stream, (d) => deltas.push(d));
  assert.equal(res.reasoning, '分析中');
  assert.equal(res.content, '结果如下');
  assert.deepEqual(res.toolCalls, [{ id: 'tu_1', name: 'map.zoom', args: { level: 5 } }]);
  assert.equal(deltas.length, 2);
});

test('DirectLlmTransport streams SSE and emits assistant_delta through AgentCore', async () => {
  const { adapter } = createMockAdapter();
  const sseBody = makeSseStream([
    'data: {"choices":[{"delta":{"content":"你好，"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"GIS 世界"}}]}\n\n',
    'data: [DONE]\n\n',
  ]);

  const transport = new DirectLlmTransport(
    () => ({
      provider: {
        id: 'local',
        name: 'Local',
        preset: 'local-ollama',
        protocol: 'openai-compatible',
        baseUrl: 'http://127.0.0.1:11434/v1',
        apiKey: '',
        requiresApiKey: false,
        enabled: true,
        models: [{ id: 'qwen2.5:7b' }],
      },
      modelId: 'qwen2.5:7b',
    }),
    async () =>
      new Response(sseBody, {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      }),
  );

  let state = INITIAL_CHAT_TIMELINE;
  let deltaCount = 0;

  const agent = new AgentCore({
    adapter,
    transport,
    onEvent: (ev) => {
      if (ev.type === 'assistant_delta') deltaCount += 1;
      state = reduceAgentEvent(state, ev);
    },
  });

  const final = await agent.runTurn('Hi');
  assert.equal(final, '你好，GIS 世界');
  assert.equal(deltaCount, 2);
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].kind, 'assistant');
  assert.equal(state.items[0].text, '你好，GIS 世界');
  assert.equal(state.items[0].streaming, false);
  assert.equal(state.liveStatus, null);
});

test('attachments classify spatial vs doc files and prevent duplicate RustGIS uploads', () => {
  assert.equal(isSpatialFile('parcels.geojson'), true);
  assert.equal(isSpatialFile('data.json', '{"type":"FeatureCollection","features":[]}'), true);
  assert.equal(isSpatialFile('pts.csv', 'id,lon,lat,name\n1,116.4,39.9,BJ'), true);
  assert.equal(isSpatialFile('stats.csv', 'year,population\n2025,1400'), false);
  assert.equal(isSpatialFile('notes.md', '# Report'), false);

  const fp = buildFileFingerprint('landuse.geojson', 120, '{"type":"FeatureCollection"}');
  assert.equal(
    findDuplicateRustGisLayer('landuse.geojson', fp, ['landuse'], []),
    'landuse',
  );
  assert.equal(
    findDuplicateRustGisLayer('renamed.geojson', fp, ['landuse'], [
      { fileName: 'landuse.geojson', layerKey: normalizeLayerKey('landuse.geojson'), fingerprint: fp },
    ]),
    'landuse.geojson',
  );
  assert.equal(findDuplicateRustGisLayer('new.geojson', fp, ['countries'], []), null);
});

test('history helpers derive title and aggregate cached token usage', () => {
  const items = [
    { id: '1', kind: 'user', text: '帮我制作一张中国人口密度分级设色专题图并导出 A4 横版' },
    {
      id: '2',
      kind: 'assistant',
      text: '好的',
      usage: { promptTokens: 1000, completionTokens: 200, cachedTokens: 700, latencyMs: 1200 },
    },
  ];
  assert.ok(deriveSessionTitle(items).endsWith('…'));
  assert.deepEqual(aggregateSessionUsage(items), {
    promptTokens: 1000,
    completionTokens: 200,
    cachedTokens: 700,
  });

  // P0-2: aggregateSessionUsage must include silentUsage on user turns
  const withSilent = [
    {
      id: 'u1',
      kind: 'user',
      text: '换色',
      silentUsage: [{ promptTokens: 500, completionTokens: 50, cachedTokens: 400 }],
    },
    ...items,
  ];
  assert.deepEqual(aggregateSessionUsage(withSilent), {
    promptTokens: 1500,
    completionTokens: 250,
    cachedTokens: 1100,
  });
});

test('P0-2: DirectLlmTransport includes stream_options.include_usage for OpenAI streaming', async () => {
  let sentBody;
  const transport = new DirectLlmTransport(
    () => ({
      provider: {
        id: 'openai-like',
        name: 'OpenAI Like',
        preset: 'deepseek',
        protocol: 'openai-compatible',
        baseUrl: 'https://api.example.invalid/v1',
        apiKey: 'sk-test',
        requiresApiKey: true,
        enabled: true,
        models: [{ id: 'demo-model' }],
      },
      modelId: 'demo-model',
    }),
    async (_url, init) => {
      sentBody = JSON.parse(String(init?.body ?? '{}'));
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    },
  );
  await transport.completeTurn({
    messages: [{ id: '1', role: 'user', content: 'hi', timestamp: 1 }],
    tools: [],
    hostContext: { hostId: 'test', summary: '', state: {}, fingerprint: '' },
  });
  assert.deepEqual(sentBody.stream_options, { include_usage: true });
});

test('publication A4 landscape templates have zero overlapping elements and safe margins', () => {
  for (const [id, spec] of Object.entries(PUBLICATION_LAYOUT_TEMPLATES)) {
    const rects = getTemplateRects(spec);
    assert.deepEqual(findOverlaps(rects), [], `template ${id} must have zero overlaps`);
    for (const r of rects) {
      assert.ok(r.x >= 8 && r.y >= 8, `${id}.${r.id} respects top/left margin`);
      assert.ok(
        r.x + r.w <= spec.page.widthMm - 8 && r.y + r.h <= spec.page.heightMm - 8,
        `${id}.${r.id} stays within A4 page bounds`,
      );
    }
  }
});
