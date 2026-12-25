import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentCore } from '../src/agent/core.ts';
import {
  DirectLlmTransport,
  parseAnthropicSseStream,
  parseOpenAiSseStream,
} from '../src/agent/transports/direct-llm.ts';
import {
  groupTimelineItems,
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

test('timeline alternates phases, keeps final citations visible and isolates turns', () => {
  const thought = (id, reasoning, text='') => ({id,kind:'assistant',reasoning,text});
  const tool = id => ({id,kind:'tool',text:'inspect',toolTrace:{name:'inspect_layout',status:'ok'}});
  const answer = {...thought('final','核对结果','正文'),citations:['来源']};
  const items = [
    {id:'u',kind:'user',text:'问题',timing:{elapsedMs:12400,status:'done'}},
    thought('a','规划'),thought('b','补充'),tool('1'),tool('2'),
    thought('c','整理','进度'),tool('3'),answer,
    {id:'v',kind:'user',text:'追问'}, {...thought('d','检查'),streaming:true},
  ];
  const before = structuredClone(items);
  const [,chain,body,,live] = groupTimelineItems(items,true);
  assert.deepEqual(chain.phases.map(p=>p.kind==='thought'?p.text:p.items.length),
    ['规划\n\n补充',2,'整理\n\n进度',1,'核对结果']);
  assert.equal(chain.active,false);
  assert.equal(chain.elapsedMs,12400);
  assert.equal(body.item,answer);
  assert.equal(live.phases[0].active,true);
  assert.deepEqual(items,before);
});

test('stream reasoning ends at first answer token and interrupted calls settle', () => {
  let state=reduceAgentEvent(INITIAL_CHAT_TIMELINE,{type:'assistant_delta',step:1,reasoningDelta:'规划'},100);
  state=reduceAgentEvent(state,{type:'assistant_delta',step:1,textDelta:'答'},480);
  state=reduceAgentEvent(state,{type:'assistant_message',message:{id:'a',content:'答'}},600);
  const [chain,body]=groupTimelineItems(state.items);
  assert.equal(chain.phases[0].finishedAt-chain.phases[0].startedAt,380);
  assert.equal(body.item.text,'答');
  state=reduceAgentEvent(state,{type:'tool_start',call:{id:'1',name:'inspect_layout',args:{}}},700);
  state=reduceAgentEvent(state,{type:'paused',reason:'aborted'},900);
  assert.equal(state.items.at(-1).toolTrace.finishedAt,900);
  assert.equal(state.items.at(-1).toolTrace.status,'error');
});

test('plain answers and standalone error notices need no chain', () => {
  const items=[{kind:'assistant',id:'a',text:'正文'},{kind:'tool',id:'e',text:'失败',isError:true}];
  assert.deepEqual(groupTimelineItems(items),items.map(item=>({kind:'single',item})));
});

import {nextOffset,previewMarkdown,finishMs,defaultStreamSpeed} from '../src/agent/ui/stream-text.ts';
import {
  REPLY_PREF_DEFAULTS,
  sanitizeReplyPreferences,
} from '../src/agent/ui/reply-prefs.ts';
import {
  canSafelyRegenerate,
  markdownToPlainText,
} from '../src/agent/ui/reply-actions.ts';

test('stream pacing preserves glyphs, punctuation and English words, catches up after bursts',()=>{
  assert.equal(defaultStreamSpeed, 80);
  for(const unit of ['好！','👩‍💻','é','Resolution,']) {
    assert.equal(nextOffset(unit+' 后文',0,12),unit.length);
  }
  const text='地理'.repeat(500);
  const slowStep = nextOffset(text, 0, 40, undefined, 20);
  const fastStep = nextOffset(text, 0, 40, undefined, 160);
  assert.ok(fastStep >= slowStep);
  let offset=nextOffset(text,0,40);
  assert.ok(offset>1 && offset<text.length);
  for(let left=finishMs;left>0;left-=40) offset=nextOffset(text,offset,40,left);
  assert.equal(offset,text.length);
});

test('formal reply preferences enforce user defaults, bounds and version isolation', () => {
  assert.deepEqual(REPLY_PREF_DEFAULTS, {
    motion: true,
    gisBlocks: true,
    speed: 80,
    size: 15,
    leading: 1.45,
    fade: 190,
    blur: 1.2,
    rise: 5.5,
    heading: 240,
  });
  // Out-of-range or wrong-type fields fall back cleanly to defaults
  const sanitized = sanitizeReplyPreferences({
    version: 1,
    motion: false,
    speed: 999,
    size: 17,
    leading: 'bad',
    fade: -10,
    blur: 2.5,
    rise: 5.5,
    heading: 300,
  });
  assert.equal(sanitized.motion, false);
  assert.equal(sanitized.speed, 80);
  assert.equal(sanitized.size, 17);
  assert.equal(sanitized.leading, 1.45);
  assert.equal(sanitized.fade, 190);
  assert.equal(sanitized.blur, 2.5);
  assert.equal(sanitized.heading, 300);
  // Unknown version resets to defaults
  assert.deepEqual(sanitizeReplyPreferences({ version: 99, size: 20 }), REPLY_PREF_DEFAULTS);
});

test('reply action helpers differentiate plain text vs markdown and gate safe regeneration', () => {
  const md = '## 标题\n\n这是 **加粗** 与 `EPSG:4326` 的 [链接](https://example.com)。\n\n| A | B |\n| --- | --- |\n| 1 | 2 |';
  const plain = markdownToPlainText(md);
  assert.notEqual(plain, md);
  assert.ok(plain.includes('标题'));
  assert.ok(plain.includes('加粗'));
  assert.ok(plain.includes('EPSG:4326'));
  assert.ok(plain.includes('链接'));
  assert.ok(!plain.includes('**'));
  assert.ok(!plain.includes('https://example.com'));

  const pureItems = [
    { id: 'u1', kind: 'user', text: '什么是投影？' },
    { id: 'a1', kind: 'assistant', text: '地图投影是将椭球面映射到平面的方法。' },
  ];
  assert.equal(canSafelyRegenerate(pureItems, 'a1'), true);
  assert.equal(canSafelyRegenerate(pureItems, 'a1', true), false);

  const toolItems = [
    { id: 'u1', kind: 'user', text: '换色' },
    { id: 't1', kind: 'tool', text: 'edit_layer_style', toolTrace: { callId: '1', name: 'edit_layer_style', args: {}, status: 'ok', startedAt: 1 } },
    { id: 'a1', kind: 'assistant', text: '已修改颜色' },
  ];
  assert.equal(canSafelyRegenerate(toolItems, 'a1'), false);

  const attItems = [
    { id: 'u1', kind: 'user', text: '分析附件', attachmentNames: ['a.png'] },
    { id: 'a1', kind: 'assistant', text: '分析完成' },
  ];
  assert.equal(canSafelyRegenerate(attItems, 'a1'), false);
});

test('stream preview repairs only unfinished Markdown and preserves data',()=>{
  assert.equal(previewMarkdown('先看 **图例'),'先看 **图例**');
  assert.equal(previewMarkdown('先看 **'),'先看 ');
  assert.equal(previewMarkdown('读取 `EPSG:4326'),'读取 `EPSG:4326`');
  assert.equal(previewMarkdown('3.14，1,000.25 m²'),'3.14，1,000.25 m²');
  assert.equal(previewMarkdown('```js\nx = 2 * 3;\ny='),'```js\nx = 2 * 3;');
  assert.equal(previewMarkdown('|名称|数值|\n|---|---|\n|甲|1'),'|名称|数值|\n|---|---|');
});

test('the final assistant message keeps its live React key while adopting the canonical ID',()=>{
  const state=reduceAgentEvent(INITIAL_CHAT_TIMELINE,{type:'assistant_delta',step:1,textDelta:'中'});
  const final=reduceAgentEvent(state,{type:'assistant_message',message:{id:'canonical',content:'中文'}});
  assert.equal(final.items[0].id,'canonical');
  assert.equal(final.items[0].streamKey,state.items[0].id);
});

import { computeInputGazeTarget } from '../src/agent/ui/geobot-gaze.ts';

test('AgisGeoBot input gaze tracks horizontal typing, CJK width, newlines, and clamps safely', () => {
  const host = { left: 200, top: 100, width: 92, height: 92 };
  const input = { left: 80, top: 420, width: 320, height: 88 };

  // Zero-sized rect degrades cleanly to neutral gaze
  assert.deepEqual(computeInputGazeTarget({ left: 0, top: 0, width: 0, height: 0 }, input, 'hello', 5), { x: 0, y: 0 });

  // Horizontal progression as text grows from left to right
  const g0 = computeInputGazeTarget(host, input, '', 0);
  const gShort = computeInputGazeTarget(host, input, 'GIS', 3);
  const gCjk = computeInputGazeTarget(host, input, '中国地图投影与坐标系', 10);
  assert.ok(gShort.x > g0.x, `expected short text x (${gShort.x}) > start (${g0.x})`);
  assert.ok(gCjk.x > gShort.x, `expected CJK text x (${gCjk.x}) > short (${gShort.x})`);
  assert.ok(g0.y > 0 && gCjk.y > 0, 'input below host produces downward gaze');

  // Multiline text shifts vertical gaze downward
  const gLine1 = computeInputGazeTarget(host, input, '第一行', 3);
  const gLine3 = computeInputGazeTarget(host, input, '第一行\n第二行\n第三行', 11);
  assert.ok(gLine3.y >= gLine1.y, `expected line 3 y (${gLine3.y}) >= line 1 y (${gLine1.y})`);

  // Extreme positions clamp strictly to [-1, 1]
  const farRight = computeInputGazeTarget(host, { left: 5000, top: 5000, width: 300, height: 80 }, 'abc', 3);
  assert.equal(farRight.x, 1);
  assert.equal(farRight.y, 1);
});
