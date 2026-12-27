import {createServer} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {launch} from './helpers.mjs';
import {cases} from './studio-cases.mjs';
import {verifyProject,inspectPixels} from './studio-evidence.mjs';
import {measure} from './studio-usage.mjs';
import {layoutReport} from '../src/agent/adapters/publication.ts';

const PER_CASE_LIMIT = 15;
const DEFAULT_TOTAL_LIMIT = 150;
const DEFAULT_ENDPOINT = 'https://opencode.ai/inference/go/v1/';
const DEFAULT_MODEL = 'deepseek-v4.1-flash';
const DEFAULT_DATA_DIR = 'C:\\Users\\48427\\Desktop\\新建文件夹 (2)';
const LEDGER_PATH = new URL('../.verification/studio-round3.sqlite', import.meta.url);

function parseArgs(argv) {
  const opts = {
    caseId: '',
    paid: false,
    dryRun: false,
    model: DEFAULT_MODEL,
    endpoint: DEFAULT_ENDPOINT,
    dataDir: DEFAULT_DATA_DIR,
    totalLimit: DEFAULT_TOTAL_LIMIT,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--paid') opts.paid = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--model') opts.model = argv[++i] ?? '';
    else if (a === '--endpoint') opts.endpoint = argv[++i] ?? '';
    else if (a === '--data-dir') opts.dataDir = argv[++i] ?? '';
    else if (a === '--total-limit') opts.totalLimit = Number(argv[++i]);
    else if (!a.startsWith('-') && !opts.caseId) opts.caseId = a;
    else throw Error('unknown arg: ' + a);
  }
  if (!opts.endpoint.endsWith('/')) opts.endpoint += '/';
  if (!Number.isInteger(opts.totalLimit) || opts.totalLimit < PER_CASE_LIMIT || opts.totalLimit > 500) {
    throw Error('invalid --total-limit (15..500)');
  }
  if (!opts.model || /(?:^|-)fast\b/i.test(opts.model)) {
    throw Error('model missing or -fast variant is forbidden: ' + opts.model);
  }
  return opts;
}

// Pure local Shapefile (.shp + .dbf, Point=1 / Polygon=5) to GeoJSON reader (data never leaves local machine).
async function readShapefileGeoJson(basePath) {
  const [shp, dbf] = await Promise.all([readFile(basePath + '.shp'), readFile(basePath + '.dbf')]);
  const numRecs = dbf.readUInt32LE(4);
  const headerLen = dbf.readUInt16LE(8);
  const recLen = dbf.readUInt16LE(10);
  const fields = [];
  for (let off = 32; off < headerLen - 1 && dbf[off] !== 0x0d; off += 32) {
    fields.push({
      name: dbf.subarray(off, off + 11).toString('ascii').replace(/\0.*$/, ''),
      type: String.fromCharCode(dbf[off + 11]),
      len: dbf[off + 16],
    });
  }
  const attrs = [];
  for (let i = 0; i < numRecs; i++) {
    let off = headerLen + i * recLen + 1;
    const props = {};
    for (const f of fields) {
      const raw = dbf.subarray(off, off + f.len).toString('utf8').trim();
      off += f.len;
      if (f.type === 'N' || f.type === 'F') props[f.name] = raw === '' ? null : Number(raw);
      else if (f.type === 'L') props[f.name] = /^[YyTt]$/.test(raw);
      else props[f.name] = raw || null;
    }
    attrs.push(props);
  }
  const features = [];
  let off = 100, idx = 0;
  while (off + 8 <= shp.length) {
    const contentLen = shp.readInt32BE(off + 4) * 2;
    const recStart = off + 8;
    const type = shp.readInt32LE(recStart);
    let geometry = null;
    if (type === 1) {
      geometry = { type: 'Point', coordinates: [shp.readDoubleLE(recStart + 4), shp.readDoubleLE(recStart + 12)] };
    } else if (type === 5) {
      const numParts = shp.readInt32LE(recStart + 36);
      const numPoints = shp.readInt32LE(recStart + 40);
      const parts = [];
      for (let p = 0; p < numParts; p++) parts.push(shp.readInt32LE(recStart + 44 + p * 4));
      const ptsStart = recStart + 44 + numParts * 4;
      const rings = [];
      for (let p = 0; p < numParts; p++) {
        const from = parts[p], to = p + 1 < numParts ? parts[p + 1] : numPoints;
        const ring = [];
        for (let k = from; k < to; k++) {
          ring.push([shp.readDoubleLE(ptsStart + k * 16), shp.readDoubleLE(ptsStart + k * 16 + 8)]);
        }
        rings.push(ring);
      }
      geometry = { type: 'Polygon', coordinates: rings };
    }
    if (geometry) features.push({ type: 'Feature', properties: attrs[idx] ?? {}, geometry });
    off = recStart + contentLen;
    idx++;
  }
  return { type: 'FeatureCollection', features };
}

function buildCases(dataDir) {
  return {
    edit: {
      setup: 'upload',
      geo: cases.edit.geo,
      prompts: cases.edit.prompts,
      pixelCheck: true,
      verify: (before, states) => verifyProject(before, states, cases.edit.target),
    },
    asia_gdp: {
      setup: 'sample',
      sample: 'countries',
      prompts: [
        '请基于当前已加载的世界国家图层（Countries），筛选亚洲国家，使用 gdp_md 字段制作一张亚洲主要国家 GDP 柱状图对比专题图（使用 layer.diagram 柱状图），完成出版排版并导出 PNG。',
      ],
      pixelCheck: false,
      verify: (_before, states) => {
        const end = states.at(-1);
        const layer = end.maps[0].layers.find(l => l.visible !== false);
        assert.ok(layer, 'visible layer required');
        assert.match(String(layer.definition_query ?? ''), /Asia/i, 'definition_query should filter Asia');
        const diag = layer.diagram;
        assert.ok(diag && /bar/i.test(String(diag.kind ?? '')), 'bar diagram must be configured');
        const cats = Array.isArray(diag.categories) ? diag.categories : Array.isArray(diag.fields) ? diag.fields : [];
        assert.ok(cats.some(c => (typeof c === 'string' ? c : c?.field) === 'gdp_md'), 'diagram must use gdp_md');
        assert.ok((end.layouts?.length ?? 0) >= 1, 'layout must be created');
        const layout = end.layouts.at(-1);
        const report = layoutReport(layout);
        assert.deepEqual(report.outside, [], 'no outside elements');
        assert.deepEqual(report.review, [], 'no overlapping content elements');
        assert.ok(report.boxes.some(b => b.kind === 'Legend'), 'legend required');
        return { report };
      },
    },
    nyc_thematic: {
      setup: 'nyc_shapefile',
      dataDir,
      prompts: [
        '请基于当前已加载的纽约公园图层（nyc_parks），先核对数值字段，按面积（acres）制作一张分级设色专题图（5 级自然断点），配上图例与合理标题，完成出版排版并导出 PNG。',
      ],
      pixelCheck: false,
      verify: (_before, states) => {
        const end = states.at(-1);
        const layer = end.maps[0].layers.find(l => l.visible !== false && l.renderer?.Graduated);
        assert.ok(layer, 'Graduated renderer must be applied');
        assert.equal(layer.renderer.Graduated.field, 'acres', 'Graduated field should be acres');
        assert.ok((end.layouts?.length ?? 0) >= 1, 'layout must be created');
        const layout = end.layouts.at(-1);
        const report = layoutReport(layout);
        assert.deepEqual(report.outside, [], 'no outside elements');
        assert.deepEqual(report.review, [], 'no overlapping content elements');
        assert.ok(report.boxes.some(b => b.kind === 'Legend'), 'legend required');
        return { report };
      },
    },
  };
}

function round3Ledger(path, totalLimit) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS cases(run_key TEXT PRIMARY KEY, run TEXT NOT NULL, model TEXT NOT NULL, case_id TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS requests(run_key TEXT, at INTEGER, kind TEXT);
  `);
  return {
    claim(runKey, run, modelId, caseId) {
      if (!runKey || !run) throw Error('invalid runKey');
      const usedForKey = db.prepare('SELECT count(*) AS n FROM requests WHERE run_key=?').get(runKey).n;
      if (usedForKey === 0) db.prepare('DELETE FROM cases WHERE run_key=?').run(runKey);
      db.prepare('INSERT INTO cases VALUES (?,?,?,?)').run(runKey, run, modelId, caseId);
    },
    reserve(runKey, run, kind) {
      if (!['main', 'retry', 'vision'].includes(kind)) throw Error('invalid kind');
      const { changes } = db.prepare(`INSERT INTO requests SELECT run_key,?,? FROM cases
        WHERE run_key=? AND run=? AND (SELECT count(*) FROM requests)<${totalLimit}
        AND (SELECT count(*) FROM requests WHERE run_key=?)<${PER_CASE_LIMIT}`).run(Date.now(), kind, runKey, run, runKey);
      if (!changes) throw Error('budget or ownership');
    },
    used() { return db.prepare('SELECT count(*) AS n FROM requests').get().n; },
    remaining(runKey) {
      return db.prepare(`SELECT max(0,min(${totalLimit}-count(*),${PER_CASE_LIMIT}-count(*) FILTER (WHERE run_key=?))) AS n FROM requests`).get(runKey).n;
    },
    close() { db.close(); },
  };
}

function validatePayload(payload, expectedModel) {
  if (payload.model !== expectedModel
    || !Array.isArray(payload.messages)
    || !payload.messages.every(m => m.content == null || typeof m.content === 'string')
    || /data:image|image_url|"coordinates"\s*:|FeatureCollection/i.test(JSON.stringify(payload.messages).replaceAll('\\', ''))) {
    throw Error('unapproved payload');
  }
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

const opts = parseArgs(process.argv.slice(2));
const round3Cases = buildCases(opts.dataDir);
if (!opts.caseId || !Object.hasOwn(round3Cases, opts.caseId) || (opts.paid === opts.dryRun)) {
  throw Error('usage: node tests/studio-eval-round3.mjs <edit|asia_gdp|nyc_thematic> (--paid | --dry-run) [--model <id>] [--endpoint <url>] [--data-dir <path>] [--total-limit <n>]');
}

const meta = await resolveModelMeta(opts.endpoint, opts.model);

if (opts.dryRun) {
  let nycCount = null;
  if (opts.caseId === 'nyc_thematic') {
    const geo = await readShapefileGeoJson(join(opts.dataDir, 'nyc_parks'));
    nycCount = geo.features.length;
    assert.ok(nycCount > 0, 'nyc_parks shapefile must contain features');
  }
  const memDb = round3Ledger(':memory:', opts.totalLimit);
  const rk = `${meta.id}:${opts.caseId}`;
  memDb.claim(rk, 'dry-run', meta.id, opts.caseId);
  assert.equal(memDb.remaining(rk), PER_CASE_LIMIT);
  memDb.reserve(rk, 'dry-run', 'main');
  assert.equal(memDb.used(), 1);
  memDb.close();
  console.log('Round 3 dry-run OK:', JSON.stringify({ caseId: opts.caseId, model: meta, endpoint: opts.endpoint, perCaseLimit: PER_CASE_LIMIT, totalLimit: opts.totalLimit, nycCount }));
  process.exit(0);
}

const secret = process.env.OPENCODE_GO_KEY || process.env.STUDIO_EVAL_API_KEY || '';
delete process.env.OPENCODE_GO_KEY;
delete process.env.STUDIO_EVAL_API_KEY;
if (!secret.trim()) throw Error('missing OPENCODE_GO_KEY (or STUDIO_EVAL_API_KEY) env var');

const session = 'ses_agistutor_r3_' + randomUUID().replaceAll('-', '');
async function paidCompletion(payload, reserve) {
  validatePayload(payload, meta.id);
  const body = JSON.stringify({ ...payload, stream: true, stream_options: { include_usage: true } });
  reserve();
  const res = await fetch(opts.endpoint + 'chat/completions', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
    headers: {
      authorization: 'Bearer ' + secret.trim(),
      'content-type': 'application/json',
      'x-opencode-session': session,
    },
    body,
  });
  if (!res.ok) throw Error('provider ' + res.status);
  return res.text();
}

const slug = meta.id.replace(/[^a-z0-9._-]+/gi, '_');
const runKey = `${meta.id}:${opts.caseId}`;
const root = '.verification/eval-r3-' + Date.now();
const dir = `${root}/${slug}__${opts.caseId}`;
await mkdir(dir, { recursive: true });
const db = round3Ledger(LEDGER_PATH, opts.totalLimit);
const server = await createServer({ server: { host: '127.0.0.1', port: 5353, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];

try {
  const spec = round3Cases[opts.caseId];
  const { browser, page } = await launch({ width: 1600, height: 1080 });
  const log = {
    runId: randomUUID(),
    id: opts.caseId,
    runKey,
    version: 3,
    dataVersion: 1,
    promptVersion: 7,
    paid: true,
    model: meta.canonical,
    modelId: meta.id,
    endpoint: opts.endpoint,
    mode: 'standard',
    purpose: 'presentation',
    vision: 'unassessed',
    turns: [],
    requests: [],
    artifacts: [],
    toolErrors: 0,
    stop: 'failure',
    evidenceVersion: 3,
  };
  try {
    db.claim(runKey, log.runId, meta.id, opts.caseId);
    await runCase(page, opts.caseId, runKey, spec, dir, log);
    log.stop = 'delivered';
    console.log(runKey, 'OK');
  } catch (e) {
    if (log.stop === 'failure') log.failure = e.code === 'ERR_ASSERTION' ? 'evidence' : e.name === 'TimeoutError' ? 'timeout' : 'execution';
    log.checkMsg = e.code === 'ERR_ASSERTION' ? e.message.slice(0, 140) : `${e.name}: ${String(e.message ?? '').slice(0, 120)}`;
    console.error(runKey, [log.stop, log.failure, log.checkMsg]);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await writeFile(dir + '/result.json', JSON.stringify(log, null, 2));
  }
} finally {
  console.log(root, 'paid', 'used=' + db.used() + '/' + opts.totalLimit);
  db.close();
  await server.close();
}

async function runCase(page, id, runKey, spec, dir, log) {
  const files = [], states = [];
  let turn = 0, start, fault, accepting = false;
  page.on('download', d => {
    if (!/\.png$/i.test(d.suggestedFilename())) return;
    const file = files.length + '.png', sent = start, submitted = turn;
    files.push(d.saveAs(dir + '/' + file).then(async () => {
      const bytes = await readFile(dir + '/' + file);
      const readable = await page.evaluate(async png => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + png;
        try { await img.decode(); return img.width > 0; } catch { return false; }
      }, bytes.toString('base64'));
      if (readable) log.artifacts.push({ file, turn: submitted, ms: Date.now() - sent });
    }));
  });
  await page.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(base + 'api/')) return route.abort();
    if (url.startsWith(base)) return route.continue();
    if (url !== opts.endpoint + 'chat/completions' || fault) return route.abort();
    if (!accepting || turn >= spec.prompts.length || route.request().method() !== 'POST') return route.abort();
    const at = Date.now();
    const reserve = () => {
      db.reserve(runKey, log.runId, 'main');
      log.requests.push({ turn, at, ms: null, usage: null });
    };
    try {
      const payload = route.request().postDataJSON();
      const body = await paidCompletion(payload, reserve);
      const record = log.requests.at(-1);
      record.ms = Date.now() - at;
      Object.assign(record, measure(payload, body));
      await writeFile(dir + '/result.json', JSON.stringify(log, null, 2));
      console.log(runKey, log.requests.length, record.ms + 'ms', record.usage, record.tools, 'rep=' + record.repeatedCalls);
      await page.evaluate(remaining => document.documentElement.dataset.studioRemainingRequests = String(remaining), db.remaining(runKey));
      await route.fulfill({ headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' }, body });
    } catch (e) {
      fault = e;
      log.stop = /budget/.test(e.message) ? 'budget' : 'transport';
      if (/^provider \d+$/.test(e.message)) log.http = Number(e.message.split(' ')[1]);
      console.error(log.stop, log.http ?? e.message);
      await route.abort();
    }
  });
  await page.addInitScript(() => {
    window.failed = 0;
    if (window === top) addEventListener('message', e => {
      if (e.origin === location.origin && e.data?.rustgis === 'result' && !e.data.ok) window.failed++;
      if (e.origin === location.origin && e.data?.rustgis === 'project') window.snap = JSON.parse(e.data.text);
    });
  });

  const button = name => page.getByRole('button', { name, exact: true });
  await page.goto(base + '#/studio');
  await page.evaluate(remaining => document.documentElement.dataset.studioRemainingRequests = String(remaining), db.remaining(runKey));
  await button('设置').click();
  await page.getByRole('button', { name: '添加服务' }).click();
  await page.locator('.agent-preset-chip').filter({ hasText: 'OpenCode Go' }).click();
  await page.locator('#pm-apikey').fill('session-only');
  const input = page.getByLabel('手动添加模型 ID');
  await input.fill(meta.id);
  await input.press('Enter');
  await page.locator('.agent-model-chip').filter({ has: page.getByText(meta.id, { exact: true }) }).first().click();
  await button('关闭').click();

  if (spec.setup === 'upload') {
    await page.locator('input[type=file]').setInputFiles({
      name: 'regions.geojson',
      mimeType: 'application/geo+json',
      buffer: Buffer.from(JSON.stringify(spec.geo)),
    });
    await page.waitForFunction(count => window.snap?.maps[0].layers.some(l => l.dataset.features.length === count), spec.geo.features.length, { timeout: 60000 });
    await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });
  } else if (spec.setup === 'nyc_shapefile') {
    const nycGeo = await readShapefileGeoJson(join(spec.dataDir, 'nyc_parks'));
    await page.locator('input[type=file]').setInputFiles({
      name: 'nyc_parks.geojson',
      mimeType: 'application/geo+json',
      buffer: Buffer.from(JSON.stringify(nycGeo)),
    });
    await page.waitForFunction(count => window.snap?.maps[0].layers.some(l => l.dataset.features.length === count), nycGeo.features.length, { timeout: 60000 });
    await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });
  } else if (spec.setup === 'sample') {
    await button('打开 RustGIS 画布').click();
    await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });
    await page.evaluate(async sampleName => {
      const iframe = document.querySelector('iframe.studio-iframe');
      iframe.contentWindow.postMessage({ rustgis: 'run', id: 'preload-sample', command: 'layer.addSample', params: { name: sampleName } }, location.origin);
    }, spec.sample);
    await page.waitForFunction(() => (window.snap?.maps?.[0]?.layers?.length ?? 0) > 0, null, { timeout: 60000 });
  }

  const before = await page.evaluate(() => window.snap);
  for (const prompt of spec.prompts) {
    await page.locator('.studio-composer textarea').fill(prompt);
    accepting = true;
    start = Date.now();
    await button('发送').click();
    await button('发送').waitFor({ timeout: 240000 });
    log.turns.push(Date.now() - start);
    accepting = false;
    log.reviewMs = (log.reviewMs ?? 0) + Number(await page.locator('.studio-composer').getAttribute('data-review-ms'));
    log.toolErrors = await page.evaluate(() => window.failed);
    if (fault) throw fault;
    if (!log.requests.some(r => r.turn === turn)) throw Error('model not reached');
    if (id === 'edit' && turn === 2) await page.waitForFunction(() => window.snap.maps[0].layers[0].labels.enabled, null, { timeout: 7500 });
    states.push(await page.evaluate(() => window.snap));
    const m = states.at(-1).maps[0], l = m.layers[0];
    (log.checkpoints ??= []).push({
      turn,
      layers: m.layers.length,
      layouts: states.at(-1).layouts?.length,
      projectionUnchanged: JSON.stringify(m.projection) === JSON.stringify(before.maps[0].projection),
      classCount: l?.renderer?.Unique?.classes?.length ?? l?.renderer?.Graduated?.classes?.length,
      labels: l?.labels?.enabled === true,
    });
    turn++;
  }
  await Promise.all(files);
  const audit = (await page.locator('.studio-composer').getAttribute('data-review-audit')) ?? '';
  log.localPreview = audit.includes('已检查本地预览');
  const evidence = spec.verify(before, states);
  assert.ok(log.artifacts.length, 'no readable PNG exported');
  const png = (await readFile(dir + '/' + (files.length - 1) + '.png')).toString('base64');
  assert.ok(png.startsWith('iVBORw0KGgo'));
  log.layout = { outside: evidence.report.outside.length, review: evidence.report.review.length, overMap: evidence.report.overMap.length };
  if (spec.pixelCheck) {
    const stats = await page.evaluate(inspectPixels, { ...evidence, png });
    log.pixels = stats;
    assert.ok(stats.coverage > 0.004 && stats.coverage < 0.25 && !stats.edge, 'pixel coverage/edge');
    assert.ok(Math.abs(stats.dx) < 0.1 && Math.abs(stats.dy) < 0.1, 'pixel centroid');
  }
}
