import test from 'node:test';
import assert from 'node:assert/strict';
import { visualTurn, recipient } from '../src/agent/teaching-vision.ts';
import { describeFailure, failureKind } from '../src/agent/diagnostics.ts';
import { createProviderFromPreset } from '../src/agent/providers/registry.ts';

const selection = {provider:{...createProviderFromPreset('openai'), requiresApiKey:false, baseUrl:'https://mock.invalid'},modelId:'gpt-4o'};
const attachment = {kind:'image',dataUrl:'data:image/jpeg;base64,ZmFrZQ=='};
const request = {messages:[{role:'user',content:'old-private'},{role:'user',content:'new'}],hostContext:{summary:'chapter'}};

test('one shot visual transport does not retain attachments or expose previous turns', async () => {
  const sent = [];
  const turn = visualTurn(attachment,()=>true,async (_,init) => {
    sent.push(init);
    return Response.json({choices:[{message:{content:'ok'}}]});
  },selection);
  await turn.completeTurn(request);
  await assert.rejects(turn.completeTurn(request));
  assert.equal(sent.length,1);
  assert.equal(sent[0].redirect,'error');
  assert.match(sent[0].body,/image_url/);
  assert.doesNotMatch(sent[0].body,/old-private/);
  assert.ok(!JSON.stringify(request).includes('image'));
});

test('unsupported, changed, cancelled and failed image requests cannot retry', async () => {
  assert.equal(recipient({...selection,modelId:'unknown'}),null);
  assert.ok(recipient({...selection,modelId:'deepseek-v4.1-flash'}),'deepseek-v4.1-flash should be recognized as vision-capable');
  let count = 0;
  const fail = async () => { count++; throw new TypeError('Failed to fetch'); };
  await assert.rejects(visualTurn(attachment,()=>false,fail,selection).completeTurn(request));
  assert.equal(count,0);
  const turn = visualTurn(attachment,()=>true,fail,selection);
  await assert.rejects(turn.completeTurn(request));
  await assert.rejects(turn.completeTurn(request));
  assert.equal(count,1);
});

test('visualTurn allows one same-origin proxy fallback on browser CORS failure and diagnostics classifies CORS', async () => {
  const prevWindow = globalThis.window;
  globalThis.window = { location: { protocol: 'http:' } };
  try {
    const urls = [];
    const turn = visualTurn(attachment, () => true, async (url) => {
      urls.push(String(url));
      if (url !== '/api/llm-proxy') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ choices: [{ message: { content: 'proxy-ok' } }] }), {
        status: 200,
        headers: { 'content-type': 'application/json', 'x-agis-proxy': '1' },
      });
    }, selection);
    const res = await turn.completeTurn(request);
    assert.equal(res.content, 'proxy-ok');
    assert.deepEqual(urls, ['https://mock.invalid/chat/completions', '/api/llm-proxy']);
    await assert.rejects(turn.completeTurn(request));
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
  assert.equal(failureKind('无法连接 https://opencode.ai/inference/go/v1/chat/completions（浏览器跨域 CORS 拦截）'), 'cors');
  assert.match(describeFailure('浏览器跨域 CORS 拦截', false), /CORS/);
});
