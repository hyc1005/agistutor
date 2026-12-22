import test from 'node:test';
import assert from 'node:assert/strict';
import { visualTurn, recipient } from '../src/agent/teaching-vision.ts';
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
