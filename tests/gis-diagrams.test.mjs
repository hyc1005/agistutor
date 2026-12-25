import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGIS_DIAGRAM_CSP,
  assembleGisDocument,
  MINERAL_SVG_RAMPS,
} from '../src/agent/gis-diagrams/assemble-gis-document.ts';
import {
  getGisDiagramGuidelines,
  GIS_DIAGRAM_MODULE_GUIDELINES,
} from '../src/agent/gis-diagrams/guidelines.ts';
import {
  MAX_DIAGRAM_HTML_BYTES,
  sanitizeDiagramHtml,
} from '../src/agent/gis-diagrams/sanitize.ts';
import {
  executeGetGisDiagramGuide,
  executeRenderGisDiagram,
  GET_GIS_DIAGRAM_GUIDE_TOOL_DEF,
  GET_GIS_DIAGRAM_GUIDE_TOOL_NAME,
  RENDER_GIS_DIAGRAM_TOOL_DEF,
  RENDER_GIS_DIAGRAM_TOOL_NAME,
} from '../src/agent/gis-diagrams/tool.ts';
import {
  GIS_DIAGRAM_MODULES,
  isGisDiagramInstance,
} from '../src/agent/gis-diagrams/types.ts';
import { RENDER_GIS_WIDGET_TOOL_NAME } from '../src/agent/gis-widgets/tool.ts';
import { AgentCore } from '../src/agent/core.ts';
import { CoursePageAdapter } from '../src/agent/adapters/course-page-adapter.ts';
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

test('L2 diagram tool schema stays within size budget and modules align 1:1', () => {
  const serialized = JSON.stringify(RENDER_GIS_DIAGRAM_TOOL_DEF);
  const utf8Bytes = Buffer.byteLength(serialized, 'utf8');
  assert.ok(serialized.length <= 780, `RENDER_GIS_DIAGRAM_TOOL_DEF exceeded 780 chars: ${serialized.length}`);
  assert.ok(utf8Bytes <= 1100, `RENDER_GIS_DIAGRAM_TOOL_DEF exceeded 1100 bytes: ${utf8Bytes}`);

  const guideEnum = GET_GIS_DIAGRAM_GUIDE_TOOL_DEF.parameters.properties.modules.items.enum;
  assert.deepEqual(guideEnum, [...GIS_DIAGRAM_MODULES]);
  assert.deepEqual(Object.keys(GIS_DIAGRAM_MODULE_GUIDELINES), [...GIS_DIAGRAM_MODULES]);

  const guideRes = executeGetGisDiagramGuide({ modules: ['algorithm', 'algorithm', 'unknown'] });
  assert.equal(guideRes.ok, true);
  assert.match(guideRes.content, /AGISTutor GIS 动态示意规范/);
  assert.match(guideRes.content, /GIS 数据结构与算法步骤/);
  assert.ok(getGisDiagramGuidelines(GIS_DIAGRAM_MODULES).length < 8000);
});

test('sanitizeDiagramHtml enforces fail-closed security matrix and safe rewrites', () => {
  const blockedCases = [
    ['external_script', '<div>ok</div><script src="https://evil.example/a.js"></script>'],
    ['nested_frame', '<iframe src="https://evil.example"></iframe>'],
    ['external_link_tag', '<link rel="stylesheet" href="https://evil.example/a.css"><div>x</div>'],
    ['meta_refresh', '<meta http-equiv="refresh" content="0;url=https://evil.example"><div>x</div>'],
    ['javascript_uri', '<a href="javascript:alert(1)">click</a>'],
    ['dynamic_code_eval', '<script>eval("1+1")</script>'],
    ['dynamic_code_eval', '<script>new Function("return 1")()</script>'],
    ['host_storage_access', '<script>localStorage.getItem("k")</script>'],
    ['host_storage_access', '<script>console.log(document.cookie)</script>'],
    ['unbalanced_script', '<script>const x = 1;'],
    ['unbalanced_script', '</script><script>const x = 1;</script>'],
    ['empty_html', '   '],
  ];

  for (const [expectedCode, html] of blockedCases) {
    const res = sanitizeDiagramHtml(html);
    assert.equal(res.ok, false, `Expected ${expectedCode} to be blocked for: ${html}`);
    assert.equal(res.error, expectedCode);
  }

  // Size limit enforcement (> 24 KB)
  const huge = `<div>${'a'.repeat(MAX_DIAGRAM_HTML_BYTES + 10)}</div>`;
  const hugeRes = sanitizeDiagramHtml(huge);
  assert.equal(hugeRes.ok, false);
  assert.equal(hugeRes.error, 'diagram_too_large');

  // Outer document wrapper stripping + position: fixed rewrite
  const wrapped = `<!doctype html><html><head><style>.box{position:fixed;top:0}</style></head><body><div class="box">D8</div></body></html>`;
  const cleanRes = sanitizeDiagramHtml(wrapped);
  assert.equal(cleanRes.ok, true);
  assert.doesNotMatch(cleanRes.html, /<!doctype|<html|<body/i);
  assert.match(cleanRes.html, /<style>\.box\{position: absolute;top:0\}<\/style>/);
  assert.equal(cleanRes.warnings.length, 1);
});

test('assembleGisDocument injects strict offline CSP, 6 mineral ramps, theme vars, and bridgeToken', () => {
  const docLight = assembleGisDocument('<svg class="c-teal"><rect width="20" height="20"/></svg>', { isDark: false }, 'tok_123');
  assert.ok(docLight.includes(AGIS_DIAGRAM_CSP));
  assert.ok(docLight.includes('"tok_123"'));
  assert.ok(docLight.includes('window.askTutor'));
  assert.ok(docLight.includes('<html lang="zh-CN">'));
  for (const ramp of Object.keys(MINERAL_SVG_RAMPS)) {
    assert.ok(docLight.includes(`svg .c-${ramp}`), `Missing mineral ramp .c-${ramp}`);
  }

  const docDark = assembleGisDocument('<div>ok</div>', { isDark: true, vars: { '--accent': '#14b8a6' } }, 'tok_dark');
  assert.ok(docDark.includes('<html lang="zh-CN" data-theme="dark">'));
  assert.ok(docDark.includes('--accent: #14b8a6;'));
});

test('AgentCore enforces joint 1-visual-per-turn cap across L1 render_gis_widget and L2 render_gis_diagram', async () => {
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
              { id: 'c0', name: GET_GIS_DIAGRAM_GUIDE_TOOL_NAME, args: { modules: ['algorithm'] } },
              {
                id: 'c1',
                name: RENDER_GIS_DIAGRAM_TOOL_NAME,
                args: {
                  title: 'D8 单流向步骤',
                  summary: '演示填洼、8邻域坡降、流向编码与汇流累积四步过程。',
                  module: 'algorithm',
                  html: '<svg viewBox="0 0 200 60"><rect class="c-teal" x="10" y="10" width="80" height="30"/></svg>',
                },
              },
              {
                id: 'c2',
                name: RENDER_GIS_WIDGET_TOOL_NAME,
                args: { widgetId: 'projection_earth', props: { lat: 60 } },
              },
            ],
          };
        }
        return { content: 'D8 算法四步流程已展示。', toolCalls: [] };
      },
    },
  });

  assert.equal(await agent.runTurn('讲一下 D8 算法步骤'), 'D8 算法四步流程已展示。');
  assert.equal(toolResults.length, 3);
  assert.equal(toolResults[0].ok, true);
  assert.equal(toolResults[1].ok, true);
  assert.equal(isGisDiagramInstance(toolResults[1].data), true);
  assert.equal(toolResults[2].ok, false);
  assert.equal(toolResults[2].error, 'widget_limit_reached');
});

test('Timeline reducer, handoff, regeneration, labels, StudioWorkspaceAdapter, and DeepSeek call_0 uniqueness for L2 diagrams', async () => {
  assert.equal(actionLabel(RENDER_GIS_DIAGRAM_TOOL_NAME), '绘制教学示意');
  assert.equal(actionLabel(GET_GIS_DIAGRAM_GUIDE_TOOL_NAME), '读取图示规范');

  const exec1 = executeRenderGisDiagram(
    {
      title: '九交模型示意',
      summary: '展示两个多边形内部、边界、外部相交关系。',
      module: 'topology',
      html: '<div>A ∩ B</div>',
      groundedTerms: ['拓扑关系'],
    },
    'call_0',
  );
  const exec2 = executeRenderGisDiagram(
    {
      title: '四叉树剖分',
      summary: '递归四等分空间网格示意。',
      module: 'algorithm',
      html: '<div>Quadtree</div>',
    },
    'call_0',
  );
  assert.equal(exec1.ok, true);
  assert.equal(exec2.ok, true);

  let state = {
    ...INITIAL_CHAT_TIMELINE,
    items: [{ id: 'u1', kind: 'user', text: '九交模型是什么？' }],
  };
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: RENDER_GIS_DIAGRAM_TOOL_NAME, args: {} },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: RENDER_GIS_DIAGRAM_TOOL_NAME, ...exec1 },
  });
  state = reduceAgentEvent(state, {
    type: 'assistant_message',
    message: { id: 'a1', role: 'assistant', content: '九交模型通过 3x3 矩阵描述空间关系。', timestamp: 1 },
  });

  // Second turn reuses call_0
  state = { ...state, items: [...state.items, { id: 'u2', kind: 'user', text: '再看四叉树' }] };
  state = reduceAgentEvent(state, {
    type: 'tool_start',
    call: { id: 'call_0', name: RENDER_GIS_DIAGRAM_TOOL_NAME, args: {} },
    risk: 'safe',
  });
  state = reduceAgentEvent(state, {
    type: 'tool_end',
    result: { callId: 'call_0', name: RENDER_GIS_DIAGRAM_TOOL_NAME, ...exec2 },
  });

  const diagrams = state.items.filter((i) => i.kind === 'diagram');
  assert.equal(diagrams.length, 2);
  assert.notEqual(diagrams[0].id, diagrams[1].id);
  assert.notEqual(diagrams[0].diagram?.callId, diagrams[1].diagram?.callId);
  assert.equal(canSafelyRegenerate(state.items, 'a1'), true);

  const grouped = groupTimelineItems(state.items);
  assert.equal(grouped.some((e) => e.kind === 'chain'), false);

  // Handoff deep-clones groundedTerms
  setStudioHandoff({ items: state.items });
  const handed = consumeStudioHandoff();
  assert.deepEqual(handed?.items[1].diagram?.groundedTerms, ['拓扑关系']);
  handed.items[1].diagram.groundedTerms.push('mutated');
  assert.deepEqual(state.items[1].diagram?.groundedTerms, ['拓扑关系']);

  // StudioProgress treats L2 tools as read-only
  const progress = new StudioProgress('画个示意', { hostId: 's', summary: '', fingerprint: 'v1', state: {} });
  progress.observe(
    { id: 'd1', name: RENDER_GIS_DIAGRAM_TOOL_NAME, args: {} },
    { callId: 'd1', name: RENDER_GIS_DIAGRAM_TOOL_NAME, ...exec1 },
    'v1',
  );
  assert.equal(progress.receipt, '');

  // StudioWorkspaceAdapter exposes both L2 tools and executes them
  const ws = new StudioWorkspaceAdapter({
    getActivePanel: () => null,
    setActivePanel: () => {},
    getPanelAdapter: () => null,
  });
  assert.equal(ws.listTools().some((t) => t.name === RENDER_GIS_DIAGRAM_TOOL_NAME), true);
  assert.equal(ws.listTools().some((t) => t.name === GET_GIS_DIAGRAM_GUIDE_TOOL_NAME), true);
  const wsGuide = await ws.callTool(GET_GIS_DIAGRAM_GUIDE_TOOL_NAME, { modules: ['concept'] });
  assert.equal(wsGuide.ok, true);
  const wsDiag = await ws.callTool(RENDER_GIS_DIAGRAM_TOOL_NAME, {
    title: 'NDVI 流程',
    summary: '展示近红外与红光波段计算 NDVI 的流程。',
    html: '<div>(NIR-Red)/(NIR+Red)</div>',
  });
  assert.equal(wsDiag.ok, true);
});
