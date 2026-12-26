import {createServer} from 'vite';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {launch} from './helpers.mjs';
import {cases} from './studio-cases.mjs';
import {verifyProject,inspectPixels,matchesLegend} from './studio-evidence.mjs';
import {authorize,paidCompletion,model,endpoint,canonical} from './studio-budget.mjs';
import {measure} from './studio-usage.mjs';
import {layoutReport} from '../src/agent/adapters/publication.ts';

const PER_CASE_LIMIT = 12;
const TOTAL_LIMIT = 24;

const box = (x, y, w = 2, h = 2) => [[[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]]];
const holdoutGeo = {
  type: 'FeatureCollection',
  features: [
    ['鄱阳湖流域', box(115.6, 28.4, 1.8, 1.8)],
    ['洞庭湖流域', box(111.5, 28.5, 2.2, 2.0)],
    ['太湖流域', box(119.5, 30.6, 1.8, 1.5)],
  ].map(([name, ...parts]) => ({
    type: 'Feature',
    properties: { basin: name },
    geometry: { type: 'MultiPolygon', coordinates: parts },
  })),
};

const round2Cases = {
  edit: {
    ...cases.edit,
    verify: (before, states) => verifyProject(before, states, cases.edit.target),
  },
  holdout_poyang: {
    geo: holdoutGeo,
    target: '鄱阳湖流域',
    prompts: ['请用上传的数据做一张突出鄱阳湖流域及周边的区位图，配上图例和全域定位小图，导出 PNG。'],
    verify: (before, states) => {
      const end = states.at(-1);
      const { projection, layers } = before.maps[0];
      for (const state of states) {
        const m = state.maps[0];
        assert.deepEqual(m.projection, projection, 'projection');
        assert.deepEqual(m.layers.map(l => [l.name, l.dataset]), layers.map(l => [l.name, l.dataset]), 'source');
      }
      const layer = end.maps[0].layers[0];
      const unique = layer.renderer.Unique;
      assert.equal(unique?.classes.length, 1, 'single target class');
      const [[key, style]] = unique.classes;
      assert.equal(key, '鄱阳湖流域', 'target');
      assert.equal(unique.field, 'basin', 'classification field');
      assert.notEqual(layer.visible, false, 'target layer hidden');
      assert.notDeepEqual(style.fill, unique.other.fill);
      assert.ok(matchesLegend(unique.class_labels?.[key] ?? key, '鄱阳湖流域'), 'legend target');
      assert.ok(unique.other_label && unique.other_label !== '鄱阳湖流域', 'other category must be distinct');
      assert.equal(end.layouts.length, 1);
      const layout = end.layouts[0];
      const report = layoutReport(layout);
      assert.deepEqual(report.outside, []);
      assert.deepEqual(report.review, []);
      assert.ok(report.boxes.some(b => b.kind === 'Legend'));
      const frames = layout.elements.filter(e => e.visible !== false && e.kind.MapFrame).sort((a, b) => b.w * b.h - a.w * a.h);
      assert.equal(frames.length, 2);
      const [main, inset] = frames.map(e => e.kind.MapFrame);
      assert.ok(inset.scale > main.scale);
      const { x, y } = main.center;
      assert.ok(Math.abs(x - 116.5) < 0.6 && Math.abs(y - 29.3) < 0.6, 'focus');
      return { report, frame: frames[0], rgb: style.fill.slice(0, 3) };
    },
  },
};

function round2Ledger(path) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=5000;
    PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS cases(id TEXT PRIMARY KEY, run TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS requests(id TEXT, at INTEGER, kind TEXT);
  `);
  return {
    claim(id, run) {
      if (!Object.hasOwn(round2Cases, id) || !run) throw Error('invalid case');
      db.prepare('INSERT INTO cases VALUES (?,?)').run(id, run);
    },
    reserve(id, run, kind) {
      if (!['main', 'retry', 'vision'].includes(kind)) throw Error('invalid kind');
      const { changes } = db.prepare(`INSERT INTO requests SELECT id,?,? FROM cases
        WHERE id=? AND run=? AND (SELECT count(*) FROM requests)<${TOTAL_LIMIT}
        AND (SELECT count(*) FROM requests WHERE id=?)<${PER_CASE_LIMIT}`).run(Date.now(), kind, id, run, id);
      if (!changes) throw Error('budget or ownership');
    },
    used() { return db.prepare('SELECT count(*) AS n FROM requests').get().n; },
    remaining(id) {
      return db.prepare(`SELECT max(0,min(${TOTAL_LIMIT}-count(*),${PER_CASE_LIMIT}-count(*) FILTER (WHERE id=?))) AS n FROM requests`).get(id).n;
    },
    close() { db.close(); },
  };
}

const caseArg = process.argv[2];
if (!caseArg || !Object.hasOwn(round2Cases, caseArg) || process.argv[3] !== '--paid') {
  throw Error('usage: node tests/studio-eval-round2.mjs <edit|holdout_poyang> --paid');
}

await authorize();
const root = '.verification/eval-r2-' + Date.now();
await mkdir(root, { recursive: true });
const db = round2Ledger(new URL('../.verification/studio-round2.sqlite', import.meta.url));
const server = await createServer({ server: { host: '127.0.0.1', port: 5349, hmr: false, watch: null } });
await server.listen();
const base = server.resolvedUrls.local[0];

try {
  const spec = round2Cases[caseArg];
  const dir = root + '/' + caseArg;
  await mkdir(dir, { recursive: true });
  const { browser, page } = await launch({ width: 1600, height: 1080 });
  const log = {
    runId: randomUUID(), id: caseArg, version: 2, dataVersion: 1, promptVersion: 6,
    paid: true, model: canonical, mode: 'standard', purpose: 'presentation', vision: 'unassessed',
    turns: [], requests: [], artifacts: [], toolErrors: 0, stop: 'failure', evidenceVersion: 2,
  };
  try {
    db.claim(caseArg, log.runId);
    await run(page, caseArg, spec, dir, log);
    log.stop = 'delivered';
    console.log(caseArg, 'OK');
  } catch (e) {
    if (log.stop === 'failure') log.failure = e.code === 'ERR_ASSERTION' ? 'evidence' : e.name === 'TimeoutError' ? 'timeout' : 'execution';
    log.checkMsg = e.code === 'ERR_ASSERTION' ? e.message.slice(0, 120) : e.name;
    console.error(caseArg, [log.stop, log.failure, log.checkMsg]);
    process.exitCode = 1;
  } finally {
    await browser.close();
    await writeFile(dir + '/result.json', JSON.stringify(log, null, 2));
  }
} finally {
  console.log(root, 'paid', 'used=' + db.used() + '/' + TOTAL_LIMIT);
  db.close();
  await server.close();
}

async function run(page, id, { geo, prompts, verify }, dir, log) {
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
    if (url !== endpoint + 'chat/completions' || fault) return route.abort();
    if (!accepting || turn >= prompts.length || route.request().method() !== 'POST') return route.abort();
    const at = Date.now();
    const reserve = () => {
      db.reserve(id, log.runId, 'main');
      log.requests.push({ turn, at, ms: null, usage: null });
    };
    try {
      const payload = route.request().postDataJSON();
      const body = await paidCompletion(payload, reserve);
      const record = log.requests.at(-1);
      record.ms = Date.now() - at;
      Object.assign(record, measure(payload, body));
      await writeFile(dir + '/result.json', JSON.stringify(log, null, 2));
      console.log(id, log.requests.length, record.ms + 'ms', record.usage, record.tools, 'rep=' + record.repeatedCalls);
      await page.evaluate(remaining => document.documentElement.dataset.studioRemainingRequests = String(remaining), db.remaining(id));
      await route.fulfill({ headers: { 'access-control-allow-origin': '*', 'content-type': 'text/event-stream' }, body });
    } catch (e) {
      fault = e;
      log.stop = /budget/.test(e.message) ? 'budget' : 'transport';
      if (/^provider \d+$/.test(e.message)) log.http = Number(e.message.split(' ')[1]);
      console.error(log.stop, log.http ?? 'blocked');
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
  await page.evaluate(remaining => document.documentElement.dataset.studioRemainingRequests = String(remaining), db.remaining(id));
  await button('模型管理').click();
  await page.locator('.agent-provider-item').filter({ hasText: 'OpenCode Go' }).click();
  await page.locator('#pm-apikey').fill('session-only');
  const input = page.getByLabel('手动添加模型 ID');
  await input.fill(model);
  await input.press('Enter');
  await page.locator('.agent-model-chip').filter({ has: page.getByText(model, { exact: true }) }).first().click();
  await button('关闭').click();
  await page.locator('input[type=file]').setInputFiles({ name: 'regions.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(geo)) });
  await page.waitForFunction(count => window.snap?.maps[0].layers.some(l => l.dataset.features.length === count), geo.features.length, { timeout: 60000 });
  await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });
  const before = await page.evaluate(() => window.snap);
  for (const prompt of prompts) {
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
      turn, layers: m.layers.length, layouts: states.at(-1).layouts?.length,
      projectionUnchanged: JSON.stringify(m.projection) === JSON.stringify(before.maps[0].projection),
      classCount: l?.renderer?.Unique?.classes?.length, labels: l?.labels?.enabled === true,
    });
    turn++;
  }
  await Promise.all(files);
  const audit = (await page.locator('.studio-composer').getAttribute('data-review-audit')) ?? '';
  log.localPreview = audit.includes('已检查本地预览');
  const evidence = verify(before, states);
  assert.ok(log.artifacts.length, 'no readable PNG exported');
  const png = (await readFile(dir + '/' + (files.length - 1) + '.png')).toString('base64');
  assert.ok(png.startsWith('iVBORw0KGgo'));
  const stats = await page.evaluate(inspectPixels, { ...evidence, png });
  log.pixels = stats;
  log.layout = { outside: evidence.report.outside.length, review: evidence.report.review.length, overMap: evidence.report.overMap.length };
  assert.ok(stats.coverage > 0.004 && stats.coverage < 0.25 && !stats.edge, 'pixel coverage/edge');
  assert.ok(Math.abs(stats.dx) < 0.1 && Math.abs(stats.dy) < 0.1, 'pixel centroid');
}
