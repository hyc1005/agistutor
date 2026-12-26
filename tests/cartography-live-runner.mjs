import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'vite';
import { chromium } from '@playwright/test';
import { getCartographyCase, createEmptyRunRecord } from './cartography-cases.mjs';
import { verifyCartographyCase } from './cartography-checks.mjs';
import { appendTraceJsonl, classifyRunFailure, summarizePngBytes } from './cartography-trace.mjs';
import { aggregateRuns, formatMarkdownReport, loadJsonl } from './cartography-report.mjs';

function parseArgs(argv) {
  const opts = {
    cases: ['A', 'E'],
    variants: ['baseline', 'guided'],
    models: ['deepseek-v4.1-flash'],
    runs: 1,
    out: '.verification/cartography-b06/trace.jsonl',
    pngDir: '.verification/cartography-b06/png',
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--cases' && v) { opts.cases = v.split(',').map(s => s.trim().toUpperCase()); i++; }
    else if (k === '--variants' && v) { opts.variants = v.split(',').map(s => s.trim()); i++; }
    else if (k === '--models' && v) { opts.models = v.split(',').map(s => s.trim()); i++; }
    else if (k === '--runs' && v) { opts.runs = Math.max(1, Number(v) || 1); i++; }
    else if (k === '--out' && v) { opts.out = v; i++; }
    else if (k === '--png-dir' && v) { opts.pngDir = v; i++; }
  }
  return opts;
}

const apiKey = process.env.OPENCODE_API_KEY;
if (!apiKey) {
  console.error('Missing OPENCODE_API_KEY environment variable.');
  process.exit(1);
}

const opts = parseArgs(process.argv.slice(2));
fs.mkdirSync(path.dirname(opts.out), { recursive: true });
fs.mkdirSync(opts.pngDir, { recursive: true });

const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
await server.listen();
const baseUrl = server.resolvedUrls.local[0];
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-webgl'],
});

async function runOne({ model, caseDef, variant, runIndex }) {
  const sessionId = `${caseDef.id}-${variant}-${model.replace(/[^a-z0-9]/gi, '')}-r${runIndex}-${Date.now()}`;
  const rec = createEmptyRunRecord({ caseId: caseDef.id, variant, model, runIndex, sessionId });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1080 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  const toolCalls = [];
  let latestSnapshot = null;
  let downloadedPng = null;
  let requestCount = 0;
  let lastActivityAt = Date.now();

  page.on('pageerror', err => errors.push(`pageerror: ${err.message}`));
  page.on('request', req => {
    if (req.url().includes('/api/llm-proxy') && req.method() === 'POST') {
      requestCount++;
      lastActivityAt = Date.now();
    }
  });
  page.on('response', res => {
    if (res.url().includes('/api/llm-proxy')) {
      lastActivityAt = Date.now();
      if (res.status() >= 400) errors.push(`HTTP ${res.status()} from llm-proxy`);
    }
  });

  const downloadPromise = page.waitForEvent('download', { timeout: 420000 }).catch(() => null);

  try {
    await page.addInitScript(() => {
      window.__cartoCommands = [];
      window.__cartoSnapshot = null;
      window.addEventListener('message', e => {
        if (e.data?.rustgis === 'run' && e.data?.command) {
          window.__cartoCommands.push({
            name: e.data.command,
            params: e.data.params ?? {},
          });
        }
        if (e.data?.rustgis === 'project' && e.data.text) {
          try { window.__cartoSnapshot = JSON.parse(e.data.text); } catch {}
        }
      });
    });

    await page.goto(`${baseUrl}#/studio`, { waitUntil: 'domcontentloaded', timeout: 60000 });

    // Configure OpenCode Go provider & model cleanly via registry (mirrors Settings modal state)
    await page.evaluate(async ({ key, modelId }) => {
      const reg = await import('/src/agent/providers/registry.ts');
      const state = reg.getProviderState();
      let oc = state.providers.find(p => p.preset === 'opencode-go');
      const nextProviders = [...state.providers];
      if (!oc) {
        oc = reg.createProviderFromPreset('opencode-go');
        nextProviders.push(oc);
      }
      const models = oc.models.some(m => m.id === modelId)
        ? oc.models
        : [{ id: modelId, label: modelId }, ...oc.models];
      const updated = {
        ...oc,
        enabled: true,
        apiKey: key,
        rememberApiKey: false,
        models,
        selectedModelIds: Array.from(new Set([modelId, ...(oc.selectedModelIds ?? [])])),
      };
      const idx = nextProviders.findIndex(p => p.id === oc.id);
      nextProviders[idx] = updated;
      reg.updateProviderState(() => ({
        providers: nextProviders,
        activeProviderId: updated.id,
        activeModelId: modelId,
      }));
    }, { key: apiKey, modelId: model });
    await page.waitForTimeout(300);

    // Open RustGIS WASM engine
    await page.getByRole('button', { name: '打开 RustGIS 画布', exact: true }).click();
    await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });

    // Upload case GeoJSON files in order if required
    if (caseDef.initialState.source === 'upload' && caseDef.initialState.files.length > 0) {
      const fileInput = page.locator('.studio-composer input[type="file"], input[type="file"]').first();
      for (const rel of caseDef.initialState.files) {
        const abs = path.resolve(rel);
        await fileInput.setInputFiles(abs);
        await page.waitForTimeout(800);
      }
    }

    // Submit prompt
    const prompt = caseDef.variants[variant];
    await page.locator('.studio-composer textarea').fill(prompt);
    await page.getByRole('button', { name: '发送', exact: true }).click();

    // Wait until turn finishes with idle timeout (90s without proxy activity) and 420s total cap
    await page.waitForTimeout(2000);
    lastActivityAt = Date.now();
    const startedWaitAt = Date.now();
    const idleTimeoutMs = 90_000;
    const maxTotalMs = 420_000;
    const sendBtn = page.getByRole('button', { name: '发送', exact: true });
    while (true) {
      if (await sendBtn.isVisible().catch(() => false)) break;
      const now = Date.now();
      if (now - lastActivityAt > idleTimeoutMs) {
        throw new Error(`Idle timeout exceeded (${idleTimeoutMs}ms without LLM activity)`);
      }
      if (now - startedWaitAt > maxTotalMs) {
        throw new Error(`Total turn timeout exceeded (${maxTotalMs}ms)`);
      }
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(1000);

    // Collect passive snapshot & commands
    const state = await page.evaluate(() => ({
      snapshot: window.__cartoSnapshot,
      commands: window.__cartoCommands || [],
      assistantText: (Array.from(document.querySelectorAll('.studio-msg-assistant')).at(-1)?.textContent || '').slice(0, 800),
      noticeText: (Array.from(document.querySelectorAll('.studio-pause, .agent-trace-bundle.is-error')).map(el => el.textContent).join('\n')).slice(0, 600),
    }));
    latestSnapshot = state.snapshot;
    for (const c of state.commands) {
      toolCalls.push({ name: c.name, args: c.params, status: 'ok' });
    }
    if (state.noticeText) errors.push(state.noticeText);

    // Check downloaded PNG
    const dl = await Promise.race([downloadPromise, new Promise(r => setTimeout(() => r(null), 3000))]);
    if (dl) {
      const dlPath = await dl.path();
      if (dlPath && fs.existsSync(dlPath)) {
        const buf = fs.readFileSync(dlPath);
        downloadedPng = summarizePngBytes(buf);
        const outPng = path.join(opts.pngDir, `${sessionId}.png`);
        fs.writeFileSync(outPng, buf);
      }
    }

    const layout = latestSnapshot?.layouts?.at(-1) ?? null;
    const check = verifyCartographyCase(caseDef, latestSnapshot, layout, {
      png: downloadedPng,
      extraText: state.assistantText,
    });

    rec.finishedAt = new Date().toISOString();
    rec.requests = requestCount;
    rec.toolCalls = toolCalls;
    rec.warnings = check.warnings;
    rec.pass = check.pass;
    rec.hardFailures = check.hardFailures;
    rec.png = downloadedPng;
    rec.metrics = check.metrics;
    rec.errors = errors;
    rec.failureKind = classifyRunFailure(rec);
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
    rec.finishedAt = new Date().toISOString();
    rec.requests = requestCount;
    rec.toolCalls = toolCalls;
    rec.errors = errors;
    rec.failureKind = classifyRunFailure(rec);
  } finally {
    await context.close();
  }

  appendTraceJsonl(opts.out, rec);
  console.log(`[${rec.caseId}/${rec.variant}/${rec.model}#${rec.runIndex}] pass=${rec.pass} kind=${rec.failureKind} req=${rec.requests} png=${rec.png ? `${rec.png.width}x${rec.png.height}` : 'none'} hard=${rec.hardFailures.map(f => f.code).join(',') || 'none'}`);
  return rec;
}

try {
  for (const model of opts.models) {
    for (const caseId of opts.cases) {
      const caseDef = getCartographyCase(caseId);
      for (const variant of opts.variants) {
        for (let r = 1; r <= opts.runs; r++) {
          await runOne({ model, caseDef, variant, runIndex: r });
        }
      }
    }
  }
  const all = loadJsonl(opts.out);
  console.log('\n' + formatMarkdownReport(aggregateRuns(all)));
} finally {
  await browser.close();
  await server.close();
}
