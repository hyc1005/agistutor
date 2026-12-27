import {createServer} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {launch} from './helpers.mjs';
import {measure} from './studio-usage.mjs';
import {layoutReport} from '../src/agent/adapters/publication.ts';

const PER_RUN_LIMIT = 20;
const TOTAL_LIMIT = 60;
const DEFAULT_ENDPOINT = 'https://opencode.ai/inference/go/v1/';
const DEFAULT_MODEL = 'deepseek-v4.1-flash';
const LEDGER_PATH = new URL('../.verification/studio-round3-vision.sqlite', import.meta.url);

function parseArgs(argv) {
  const opts = {
    mode: '',
    paid: false,
    model: DEFAULT_MODEL,
    visionModel: DEFAULT_MODEL,
    endpoint: DEFAULT_ENDPOINT,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--paid') opts.paid = true;
    else if (a === '--model') opts.model = argv[++i] ?? '';
    else if (a === '--vision-model') opts.visionModel = argv[++i] ?? '';
    else if (a === '--endpoint') opts.endpoint = argv[++i] ?? '';
    else if (!a.startsWith('-') && !opts.mode) opts.mode = a;
    else throw Error('unknown arg: ' + a);
  }
  if (!['standard', 'refine'].includes(opts.mode) || !opts.paid) {
    throw Error('usage: node tests/studio-eval-vision.mjs <standard|refine> --paid [--model <id>] [--vision-model <id>] [--endpoint <url>]');
  }
  if (!opts.endpoint.endsWith('/')) opts.endpoint += '/';
  for (const m of [opts.model, opts.visionModel]) {
    if (!m || /(?:^|-)fast\b/i.test(m)) throw Error('invalid or -fast model forbidden: ' + m);
  }
  return opts;
}

function visionLedger(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS runs(run_key TEXT PRIMARY KEY, run TEXT NOT NULL, mode TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS requests(run_key TEXT, at INTEGER, kind TEXT);
  `);
  return {
    claim(runKey, run, mode) {
      const usedForKey = db.prepare('SELECT count(*) AS n FROM requests WHERE run_key=?').get(runKey).n;
      if (usedForKey === 0) db.prepare('DELETE FROM runs WHERE run_key=?').run(runKey);
      db.prepare('INSERT INTO runs VALUES (?,?,?)').run(runKey, run, mode);
    },
    reserve(runKey, run, kind) {
      if (!['main', 'vision'].includes(kind)) throw Error('invalid kind');
      const { changes } = db.prepare(`INSERT INTO requests SELECT run_key,?,? FROM runs
        WHERE run_key=? AND run=? AND (SELECT count(*) FROM requests)<${TOTAL_LIMIT}
        AND (SELECT count(*) FROM requests WHERE run_key=?)<${PER_RUN_LIMIT}`).run(Date.now(), kind, runKey, run, runKey);
      if (!changes) throw Error('budget or ownership');
    },
    used() { return db.prepare('SELECT count(*) AS n FROM requests').get().n; },
    remaining(runKey) {
      return db.prepare(`SELECT max(0,min(${TOTAL_LIMIT}-count(*),${PER_RUN_LIMIT}-count(*) FILTER (WHERE run_key=?))) AS n FROM requests`).get(runKey).n;
    },
    close() { db.close(); },
  };
}

async function verifyVisionModel(endpoint, modelId) {
  const res = await fetch(endpoint + 'models', { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw Error('models catalog HTTP ' + res.status);
  const body = await res.json();
  const list = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
  const hit = list.find(m => m?.id === modelId);
  if (!hit) throw Error('model not found: ' + modelId);
  const inputs = hit.modalities?.input ?? [];
  if (!inputs.some(m => /^image\//i.test(String(m)))) {
    throw Error('model does not declare image input modality: ' + modelId);
  }
  return { id: hit.id, canonical: hit.canonical_id || hit.id, name: hit.name || hit.id };
}

function extractImageDataUrl(payload) {
  for (const m of payload.messages ?? []) {
    if (!Array.isArray(m.content)) continue;
    for (const part of m.content) {
      const url = part?.image_url?.url;
      if (typeof url === 'string' && url.startsWith('data:image/png;base64,')) return url;
    }
  }
  return null;
}

function extractAssistantTextFromSse(sseText) {
  let out = '';
  for (const line of sseText.split('\n')) {
    if (!line.startsWith('data: ')) continue;
    const raw = line.slice(6).trim();
    if (!raw || raw === '[DONE]') continue;
    try {
      const parsed = JSON.parse(raw);
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string') out += delta;
    } catch { /* ignore partial lines */ }
  }
  return out;
}

const opts = parseArgs(process.argv.slice(2));
const mainMeta = await verifyVisionModel(opts.endpoint, opts.model);
const visionMeta = await verifyVisionModel(opts.endpoint, opts.visionModel);

const secret = process.env.OPENCODE_GO_KEY || process.env.STUDIO_EVAL_API_KEY || '';
delete process.env.OPENCODE_GO_KEY;
delete process.env.STUDIO_EVAL_API_KEY;
if (!secret.trim()) throw Error('missing OPENCODE_GO_KEY');

const session = 'ses_agistutor_vis_' + randomUUID().replaceAll('-', '');
const runKey = `${opts.mode}:${mainMeta.id}:${visionMeta.id}:v2`;
const root = '.verification/eval-vision-' + Date.now();
const dir = `${root}/${opts.mode}__asia_gdp`;
await mkdir(dir, { recursive: true });
const db = visionLedger(LEDGER_PATH);
const server = await createServer({ server: { host: '127.0.0.1', port: 5354, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];

const log = {
  runId: randomUUID(),
  id: 'asia_gdp_vision_' + opts.mode,
  runKey,
  version: 3,
  promptVersion: 7,
  paid: true,
  model: mainMeta.canonical,
  visionModel: visionMeta.canonical,
  mode: opts.mode,
  purpose: 'presentation',
  vision: 'assessed',
  turns: [],
  requests: [],
  visionReviews: [],
  layoutPatches: [],
  artifacts: [],
  toolErrors: 0,
  stop: 'failure',
};

try {
  db.claim(runKey, log.runId, opts.mode);
  const { browser, page } = await launch({ width: 1600, height: 1080 });
  const files = [];
  let fault = null, accepting = false, start = 0, previewCount = 0;

  page.on('download', d => {
    if (!/\.png$/i.test(d.suggestedFilename())) return;
    const file = files.length === 0 ? 'revised.png' : `revised-${files.length}.png`;
    files.push(d.saveAs(dir + '/' + file).then(async () => {
      const bytes = await readFile(dir + '/' + file);
      const readable = await page.evaluate(async png => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + png;
        try { await img.decode(); return img.width > 0; } catch { return false; }
      }, bytes.toString('base64'));
      if (readable) log.artifacts.push({ file, turn: 0, ms: Date.now() - start });
    }));
  });

  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(base + 'api/')) return route.abort();
    if (url.startsWith(base)) return route.continue();
    if (url !== opts.endpoint + 'chat/completions' || fault) return route.abort();
    if (!accepting || route.request().method() !== 'POST') return route.abort();

    const at = Date.now();
    try {
      const payload = route.request().postDataJSON();
      const imageUrl = extractImageDataUrl(payload);
      const isVision = Boolean(imageUrl);
      const expectedModel = isVision ? visionMeta.id : mainMeta.id;
      if (payload.model !== expectedModel) throw Error('unexpected model: ' + payload.model);
      // Never leak raw GeoJSON/coordinates to either main or vision model.
      const textOnly = JSON.stringify(payload.messages).replace(/data:image\/png;base64,[A-Za-z0-9+/=]+/g, '<image>');
      if (/"coordinates"\s*:|FeatureCollection/i.test(textOnly.replaceAll('\\', ''))) {
        throw Error('raw geometry forbidden');
      }
      if (isVision) {
        previewCount++;
        const previewName = previewCount === 1 ? 'draft.png' : `preview-${previewCount}.png`;
        await writeFile(dir + '/' + previewName, Buffer.from(imageUrl.slice('data:image/png;base64,'.length), 'base64'));
      }

      db.reserve(runKey, log.runId, isVision ? 'vision' : 'main');
      const reqRecord = { turn: 0, at, kind: isVision ? 'vision' : 'main', ms: null, usage: null };
      log.requests.push(reqRecord);

      const reqBody = JSON.stringify({
        ...payload,
        ...(isVision ? { reasoning_effort: 'low' } : {}),
        stream: true,
        stream_options: { include_usage: true },
      });
      const res = await fetch(opts.endpoint + 'chat/completions', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(120000),
        headers: {
          authorization: 'Bearer ' + secret.trim(),
          'content-type': 'application/json',
          'x-opencode-session': session,
        },
        body: reqBody,
      });
      if (!res.ok) throw Error('provider ' + res.status);
      const body = await res.text();
      reqRecord.ms = Date.now() - at;
      Object.assign(reqRecord, measure(payload, body));

      if (isVision) {
        const note = extractAssistantTextFromSse(body).trim();
        log.visionReviews.push({
          pass: previewCount,
          previewFile: previewCount === 1 ? 'draft.png' : `preview-${previewCount}.png`,
          ms: reqRecord.ms,
          usage: reqRecord.usage,
          suggestion: note.slice(0, 800),
        });
        console.log(`[vision #${previewCount}]`, reqRecord.ms + 'ms', reqRecord.usage, note.slice(0, 140).replace(/\s+/g, ' '));
      } else {
        console.log(`[main #${log.requests.length}]`, reqRecord.ms + 'ms', reqRecord.usage, reqRecord.tools, 'rep=' + reqRecord.repeatedCalls);
      }

      await writeFile(dir + '/result.json', JSON.stringify(log, null, 2));
      await page.evaluate(remaining => document.documentElement.dataset.studioRemainingRequests = String(remaining), db.remaining(runKey));
      await route.fulfill({ headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' }, body });
    } catch (e) {
      fault = e;
      log.stop = /budget/.test(e.message) ? 'budget' : 'transport';
      console.error(log.stop, e.message);
      await route.abort();
    }
  });

  await page.addInitScript(() => {
    window.failed = 0;
    window.layoutUpdates = [];
    if (window === top) addEventListener('message', e => {
      if (e.origin === location.origin && e.data?.rustgis === 'result' && !e.data.ok) window.failed++;
      if (e.origin === location.origin && e.data?.rustgis === 'project') window.snap = JSON.parse(e.data.text);
    });
  });

  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(base + '#/studio');
  await page.evaluate(remaining => document.documentElement.dataset.studioRemainingRequests = String(remaining), db.remaining(runKey));

  // Configure OpenCode Go + work mode + multimodal vision reviewer + explicit consent
  await button('设置').click();
  await page.getByRole('button', { name: '添加服务' }).click();
  await page.locator('.agent-preset-chip').filter({ hasText: 'OpenCode Go' }).click();
  await page.locator('#pm-apikey').fill('session-only');
  const input = page.getByLabel('手动添加模型 ID');
  await input.fill(mainMeta.id);
  await input.press('Enter');
  await page.locator('.agent-model-chip').filter({ has: page.getByText(mainMeta.id, { exact: true }) }).first().click();

  // Select work mode (standard or refine)
  await page.getByRole('button', { name: '工作模式', exact: true }).click();
  await page.getByRole('option', { name: opts.mode === 'refine' ? /精修/ : /标准/ }).click();

  // Select vision review model & grant explicit consent
  await page.getByRole('button', { name: '视觉模型', exact: true }).click();
  await page.getByRole('option', { name: new RegExp(visionMeta.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) }).first().click();
  await page.locator('.studio-modal-review-check input[type="checkbox"]').check();
  await button('关闭').click();

  // Load built-in public sample (countries) — never local private data
  await button('打开 RustGIS 画布').click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });
  await page.evaluate(() => {
    const iframe = document.querySelector('iframe.studio-iframe');
    iframe.contentWindow.postMessage({ rustgis: 'run', id: 'preload-sample', command: 'layer.addSample', params: { name: 'countries' } }, location.origin);
  });
  await page.waitForFunction(() => (window.snap?.maps?.[0]?.layers?.length ?? 0) > 0, null, { timeout: 60000 });

  const prompt = '请基于当前已加载的世界国家图层（Countries），筛选亚洲国家，使用 gdp_md 字段制作一张亚洲主要国家 GDP 柱状图对比专题图（使用 layer.diagram 柱状图，不需要定位小图，设 locator: "none"），完成出版排版并根据视觉审校建议进行局部版面微调后导出 PNG。';
  await page.locator('.studio-composer textarea').fill(prompt);
  accepting = true;
  start = Date.now();
  await button('发送').click();
  await button('发送').waitFor({ timeout: 300000 });
  log.turns.push(Date.now() - start);
  accepting = false;
  log.reviewMs = Number(await page.locator('.studio-composer').getAttribute('data-review-ms'));
  log.reviewAudit = (await page.locator('.studio-composer').getAttribute('data-review-audit')) ?? '';
  log.toolErrors = await page.evaluate(() => window.failed);
  if (fault) throw fault;

  await Promise.all(files);
  const endSnap = await page.evaluate(() => window.snap);
  const layout = endSnap?.layouts?.at(-1);
  assert.ok(layout, 'layout must exist');
  const report = layoutReport(layout);
  log.layout = { outside: report.outside.length, review: report.review.length, overMap: report.overMap.length, elements: layout.elements?.length ?? 0 };
  assert.ok(log.visionReviews.length >= 1, 'at least 1 real vision review pass required');
  assert.ok(log.artifacts.length >= 1, 'readable revised PNG required');

  log.stop = 'delivered';
  console.log(runKey, 'OK', { visionPasses: log.visionReviews.length, reviewMs: log.reviewMs, layout: log.layout, dir });
  await browser.close();
} catch (e) {
  log.failure = e.code === 'ERR_ASSERTION' ? 'evidence' : e.name;
  log.checkMsg = String(e.message ?? '').slice(0, 160);
  console.error(runKey, [log.stop, log.failure, log.checkMsg]);
  process.exitCode = 1;
} finally {
  await writeFile(dir + '/result.json', JSON.stringify(log, null, 2));
  console.log(root, 'vision-paid', 'used=' + db.used() + '/' + TOTAL_LIMIT);
  db.close();
  await server.close();
}
