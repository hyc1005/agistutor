import test from 'node:test';
import assert from 'node:assert/strict';
import { createProviderFromPreset } from '../src/agent/providers/registry.ts';
import {
  buildProviderHeaders,
  parseModelsPayload,
  resolveModelsEndpoint,
  testProviderConnection,
} from '../src/agent/providers/client.ts';

test('keyless local Ollama provider sends no Authorization header and resolves /models', () => {
  const ollama = createProviderFromPreset('local-ollama', 'ollama');
  assert.equal(ollama.requiresApiKey, false);
  assert.equal(resolveModelsEndpoint(ollama), 'http://127.0.0.1:11434/v1/models');
  assert.deepEqual(buildProviderHeaders(ollama), {});
});

test('OpenCode Go preset separates modelsUrl and baseUrl', () => {
  const go = createProviderFromPreset('opencode-go', 'go');
  assert.equal(go.baseUrl, 'https://opencode.ai/inference/go/v1');
  assert.equal(resolveModelsEndpoint(go), 'https://opencode.ai/inference/go/v1/models');
  go.apiKey = 'oc_sk_test';
  assert.equal(buildProviderHeaders(go).authorization, 'Bearer oc_sk_test');
});

test('parseModelsPayload parses OpenAI data list and deduplicates IDs', () => {
  const models = parseModelsPayload({
    data: [
      { id: 'qwen2.5:14b', owned_by: 'ollama' },
      { id: 'qwen2.5:14b', owned_by: 'ollama' },
      { id: 'llama3.3', display_name: 'Llama 3.3' },
    ],
  });
  assert.deepEqual(models, [
    { id: 'qwen2.5:14b', label: 'qwen2.5:14b', ownedBy: 'ollama' },
    { id: 'llama3.3', label: 'Llama 3.3', ownedBy: undefined },
  ]);
});

test('testProviderConnection reports success, auth failure, and CORS/network errors', async () => {
  const ollama = createProviderFromPreset('local-ollama', 'ollama');
  const ok = await testProviderConnection(ollama, undefined, async () =>
    new Response(JSON.stringify({ data: [{ id: 'qwen2.5:7b' }] }), { status: 200 }),
  );
  assert.equal(ok.ok, true);
  assert.equal(ok.modelCount, 1);
  assert.ok(ok.latencyMs >= 1);

  const go = createProviderFromPreset('opencode-go', 'go');
  const missingKey = await testProviderConnection(go, undefined, async () => new Response('{}', { status: 200 }));
  assert.equal(missingKey.ok, false);
  assert.equal(missingKey.errorKind, 'auth');

  go.apiKey = 'oc_sk_bad';
  const unauth = await testProviderConnection(go, undefined, async () => new Response('nope', { status: 401 }));
  assert.equal(unauth.ok, false);
  assert.equal(unauth.errorKind, 'auth');

  const cors = await testProviderConnection(ollama, undefined, async () => {
    throw new TypeError('Failed to fetch');
  });
  assert.equal(cors.ok, false);
  assert.equal(cors.errorKind, 'cors');

  // Local Vite proxy 502 with x-agis-proxy header must surface HTTP 502 instead of misreporting CORS
  const prevWin = globalThis.window;
  globalThis.window = { location: { protocol: 'http:' } };
  try {
    let calls = 0;
    const proxy502 = await testProviderConnection(go, undefined, async (url) => {
      calls++;
      if (String(url) !== '/api/llm-proxy') throw new TypeError('Failed to fetch');
      return new Response(JSON.stringify({ error: 'fetch failed · ETIMEDOUT' }), {
        status: 502,
        headers: { 'x-agis-proxy': 'vite-dev', 'content-type': 'application/json' },
      });
    });
    assert.equal(calls, 2);
    assert.equal(proxy502.ok, false);
    assert.equal(proxy502.viaProxy, true);
    assert.equal(proxy502.errorKind, 'http');
    assert.match(proxy502.message, /HTTP 502/);
  } finally {
    globalThis.window = prevWin;
  }
});
