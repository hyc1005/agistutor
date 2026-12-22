import { createServer } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { launch } from './helpers.mjs';

const DEFAULT_LIMIT = 10;
const DEFAULT_ENDPOINT = 'https://opencode.ai/inference/go/v1/';
const DEFAULT_MODEL = 'deepseek-v4.1-flash';
const LEDGER_PATH = new URL('../.verification/teaching-eval-r1.sqlite', import.meta.url);

function parseArgs(argv) {
  const opts = {
    paid: false,
    dryRun: false,
    allowImage: false,
    model: DEFAULT_MODEL,
    endpoint: DEFAULT_ENDPOINT,
    limit: DEFAULT_LIMIT,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--paid') opts.paid = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--allow-image') opts.allowImage = true;
    else if (a === '--model') opts.model = argv[++i] ?? '';
    else if (a === '--endpoint') opts.endpoint = argv[++i] ?? '';
    else if (a === '--limit') opts.limit = Number(argv[++i]);
    else throw Error('unknown arg: ' + a);
  }
  if (!opts.endpoint.endsWith('/')) opts.endpoint += '/';
  if (!Number.isInteger(opts.limit) || opts.limit < 1 || opts.limit > 20) {
    throw Error('invalid --limit (1..20)');
  }
  if (!opts.model || /(?:^|-)fast\b/i.test(opts.model)) {
    throw Error('model missing or -fast variant is forbidden: ' + opts.model);
  }
  if (opts.paid === opts.dryRun) {
    throw Error('usage: node tests/teaching-eval-real.mjs (--paid [--allow-image] | --dry-run) [--model <id>] [--endpoint <url>] [--limit <n>]');
  }
  return opts;
}

function openLedger(filePath, limit) {
  const db = new DatabaseSync(filePath);
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY AUTOINCREMENT, run_id TEXT, at INTEGER, case_id TEXT, kind TEXT);`);
  return {
    reserve(runId, caseId, kind) {
      if (!['text', 'vision'].includes(kind)) throw Error('invalid kind');
      const { changes } = db.prepare(
        `INSERT INTO requests(run_id, at, case_id, kind)
         SELECT ?, ?, ?, ? WHERE (SELECT count(*) FROM requests) < ${limit}`,
      ).run(runId, Date.now(), caseId, kind);
      if (!changes) throw Error(`budget exhausted (${limit} requests max)`);
    },
    used() {
      return db.prepare('SELECT count(*) AS n FROM requests').get().n;
    },
    close() {
      db.close();
    },
  };
}

async function resolveModelMeta(endpoint, modelId) {
  const res = await fetch(endpoint + 'models', { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Error('models catalog HTTP ' + res.status);
  const body = await res.json();
  const list = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
  const matches = list.filter(m => m?.id === modelId);
  if (matches.length !== 1) throw Error('model not found uniquely in catalog: ' + modelId);
  if (/\bfast\b/i.test(String(matches[0].name ?? '')) || /(?:^|-)fast\b/i.test(modelId)) {
    throw Error('fast model forbidden: ' + modelId);
  }
  return {
    id: matches[0].id,
    canonical: matches[0].canonical_id || matches[0].id,
    name: matches[0].name || matches[0].id,
  };
}

function parseSseUsageAndText(sseText) {
  let content = '';
  let usage = null;
  for (const line of sseText.split(/\r?\n/)) {
    if (!line.startsWith('data:')) continue;
    const raw = line.slice(5).trim();
    if (!raw || raw === '[DONE]') continue;
    try {
      const obj = JSON.parse(raw);
      const delta = obj.choices?.[0]?.delta?.content;
      if (typeof delta === 'string') content += delta;
      const msg = obj.choices?.[0]?.message?.content;
      if (!delta && typeof msg === 'string') content += msg;
      if (obj.usage) usage = obj.usage;
    } catch { /* ignore partial */ }
  }
  return { content: content.trim(), usage };
}

const opts = parseArgs(process.argv.slice(2));
const runId = randomUUID();

if (opts.dryRun) {
  const memDb = openLedger(':memory:', opts.limit);
  memDb.reserve(runId, 'concept_quote', 'text');
  memDb.reserve(runId, 'specimen_vision', 'vision');
  assert.equal(memDb.used(), 2);
  memDb.close();
  console.log('Teaching eval dry-run OK:', JSON.stringify({ model: opts.model, endpoint: opts.endpoint, limit: opts.limit, allowImage: opts.allowImage }));
  process.exit(0);
}

const secret = process.env.OPENCODE_GO_KEY || process.env.STUDIO_EVAL_API_KEY || '';
delete process.env.OPENCODE_GO_KEY;
delete process.env.STUDIO_EVAL_API_KEY;
if (!secret.trim()) throw Error('missing OPENCODE_GO_KEY (or STUDIO_EVAL_API_KEY) env var');

const meta = await resolveModelMeta(opts.endpoint, opts.model);
const db = openLedger(LEDGER_PATH, opts.limit);
const session = 'ses_agistutor_teach_' + randomUUID().replaceAll('-', '');
const outDir = `.verification/teaching-eval-${Date.now()}`;
await mkdir(outDir, { recursive: true });

const server = await createServer({ server: { host: '127.0.0.1', port: 5361, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');

const { browser, page, errors } = await launch({ width: 1440, height: 900 });
const records = [];
let activeCase = 'init';

try {
  await page.route('**/*', async route => {
    const req = route.request();
    const url = req.url();
    if (url.includes('/rustgis/index.html')) {
      return route.fulfill({
        contentType: 'text/html',
        body: '<script>setTimeout(()=>parent.postMessage({rustgis:"ready"},location.origin),120)</script>',
      });
    }
    if (url.startsWith(base + '/proxy-eval/chat/completions')) {
      const payload = req.postDataJSON();
      const rawStr = JSON.stringify(payload.messages ?? []);
      const hasImage = /data:image\/|image_url/i.test(rawStr);
      if (hasImage && !opts.allowImage) {
        return route.fulfill({ status: 403, json: { error: { message: 'image not authorized' } } });
      }
      if (payload.model !== meta.id) {
        return route.fulfill({ status: 400, json: { error: { message: 'unexpected model ' + payload.model } } });
      }
      db.reserve(runId, activeCase, hasImage ? 'vision' : 'text');
      const started = performance.now();
      const res = await fetch(opts.endpoint + 'chat/completions', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(90000),
        headers: {
          authorization: 'Bearer ' + secret.trim(),
          'content-type': 'application/json',
          'x-opencode-session': session,
        },
        body: JSON.stringify({ ...payload, stream: true, stream_options: { include_usage: true } }),
      });
      const text = await res.text();
      const elapsedSec = Number(((performance.now() - started) / 1000).toFixed(2));
      if (!res.ok) {
        records.push({ caseId: activeCase, hasImage, status: res.status, elapsedSec, error: text.slice(0, 200) });
        return route.fulfill({ status: res.status, contentType: 'application/json', body: text });
      }
      const parsed = parseSseUsageAndText(text);
      const u = parsed.usage ?? {};
      const promptTokens = u.prompt_tokens ?? 0;
      const cachedTokens = u.prompt_tokens_details?.cached_tokens ?? u.cached_tokens ?? 0;
      const completionTokens = u.completion_tokens ?? 0;
      records.push({
        caseId: activeCase,
        hasImage,
        elapsedSec,
        promptTokens,
        cachedTokens,
        completionTokens,
        hasQuote: rawStr.includes('"quote"'),
        hasLab: rawStr.includes('"lab"'),
        hasVisualCues: rawStr.includes('"visualCues"'),
        leakedLabSecrets: /expectedFeatureIds|initialProject|geometry_type/.test(rawStr),
        replyPreview: parsed.content.slice(0, 260),
        replyChars: parsed.content.length,
      });
      return route.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', body: text });
    }
    if (url.startsWith(base)) return route.continue();
    return route.abort();
  });

  // Configure provider pointing to local eval proxy
  await page.goto(base + '/#/curriculum/earth', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('.teaching-launch').waitFor({ timeout: 20000 });
  await page.locator('.chapter-readout p').first().waitFor({ timeout: 20000 });
  await page.evaluate(async ({ modelId }) => {
    const { updateProviderState, createProviderFromPreset } = await import('/src/agent/providers/registry.ts');
    const profile = createProviderFromPreset('openai', 'eval-opencode-go');
    updateProviderState(() => ({
      providers: [{
        ...profile,
        id: 'eval-opencode-go',
        name: 'OpenCode Go (Eval)',
        baseUrl: location.origin + '/proxy-eval',
        requiresApiKey: false,
        enabled: true,
      }],
      activeProviderId: 'eval-opencode-go',
      activeModelId: modelId,
    }));
  }, { modelId: meta.id });

  const waitReplyCount = async (expectedMsg, expectedReq) => {
    for (let i = 0; i < 600; i++) {
      const n = await page.locator('.studio-msg-assistant').count();
      const running = await page.locator('.compact-agent-composer button:has-text("停止")').count();
      if (n >= expectedMsg && records.length >= expectedReq && running === 0) return;
      await page.waitForTimeout(150);
    }
    throw Error(`timeout waiting for ${expectedMsg} replies / ${expectedReq} requests (got ${records.length})`);
  };

  // Case 1: Concept explanation + selection quote on Earth chapter
  activeCase = '1_concept_quote';
  await page.evaluate(() => {
    const p = document.querySelector('.chapter-readout p');
    if (!p) throw Error('Missing .chapter-readout p');
    const range = document.createRange();
    range.selectNodeContents(p);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.getByRole('button', { name: '引用到助教' }).click({ timeout: 15000 });
  await page.locator('.compact-agent-composer textarea').fill('请结合我引用的这段解释一下核心原因，先给我一个直观要点即可');
  await page.getByText('发送', { exact: true }).click();
  await waitReplyCount(1, 1);

  // Case 2: Specimen text-only with visualCues vs optional single-shot vision + follow-up
  activeCase = '2a_specimen_visual_cues_text';
  await page.evaluate(async () => {
    const { specimens } = await import('/src/earth-specimens.ts');
    const { setAgentActiveMedia } = await import('/src/agent-context.ts');
    setAgentActiveMedia({ ...specimens.basalt, kind: 'specimen', zoomed: false });
  });
  const clearQuote = page.getByText('移除引用');
  if (await clearQuote.count()) await clearQuote.click();
  await page.locator('.compact-agent-composer textarea').fill('这块玄武岩表面为什么有这些小孔？肉眼能看到明显矿物晶体吗？');
  await page.getByText('发送', { exact: true }).click();
  await waitReplyCount(2, 2);

  if (opts.allowImage) {
    activeCase = '2b_specimen_single_vision';
    const useImgBtn = page.getByRole('button', { name: '使用这张图识别' });
    await useImgBtn.waitFor({ timeout: 15000 });
    await useImgBtn.click();
    const confirmBtn = page.getByRole('button', { name: '确认发送一次' });
    try {
      await confirmBtn.waitFor({ timeout: 15000 });
    } catch (e) {
      const ctxText = await page.locator('.compact-agent-context').innerText().catch(() => '');
      throw Error(`confirm button missing; context="${ctxText}" (${e.message})`);
    }
    await confirmBtn.click();
    await waitReplyCount(3, 3);

    activeCase = '2c_specimen_followup_no_image';
    await page.locator('.compact-agent-composer textarea').fill('那它和辉长岩在外观和冷却环境上怎么区分？');
    await page.getByText('发送', { exact: true }).click();
    await waitReplyCount(4, 4);
  }

  // Case 3: Lab progressive guidance (read-only)
  activeCase = '3_lab_progressive';
  await page.evaluate(() => { location.hash = '#/lab/building-area'; });
  await page.waitForFunction(() => window.__AGIS_AGENT_CONTEXT__?.lab?.status === 'ready', undefined, { timeout: 15000 });
  await page.locator('.teaching-launch').click({ timeout: 15000 });
  await page.locator('.compact-agent-composer textarea').fill('这一步我该怎么开始操作？');
  await page.getByText('发送', { exact: true }).click();
  await waitReplyCount(1, opts.allowImage ? 5 : 3);
} finally {
  const summary = {
    runId,
    model: meta,
    endpoint: opts.endpoint,
    allowImage: opts.allowImage,
    usedRequests: db.used(),
    limit: opts.limit,
    pageErrors: errors,
    records,
  };
  await writeFile(`${outDir}/summary.json`, JSON.stringify(summary, null, 2), 'utf8').catch(() => {});
  console.log('Teaching Real-Model Eval Summary:\n' + JSON.stringify(summary, null, 2));
  db.close();
  await browser.close();
  await server.close();
}
