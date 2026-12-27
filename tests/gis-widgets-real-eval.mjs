/**
 * Real-LLM evaluation & prompt-tuning harness for `render_gis_widget`.
 *
 * Usage (PowerShell):
 *   $env:DEEPSEEK_API_KEY="sk-..."
 *   node tests/gis-widgets-real-eval.mjs --endpoint https://api.deepseek.com/v1 --model deepseek-chat
 *
 * Or with OpenAI / OpenCode / custom compatible endpoint:
 *   $env:OPENAI_API_KEY="sk-..."
 *   node tests/gis-widgets-real-eval.mjs --endpoint https://api.openai.com/v1 --model gpt-4o-mini
 *
 * Outputs:
 *   - JSON report: .verification/gis-widgets-real-eval.json
 *   - Screenshots: ppt-assets/02_IntelligentUI_改造前后对比/real-model/*.png
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect } from '@playwright/test';
import { createServer } from 'vite';
import { launch } from './helpers.mjs';

function parseArgs(argv) {
  const opts = {
    endpoint: process.env.AGIS_BASE_URL || 'https://api.deepseek.com/v1',
    model: process.env.AGIS_MODEL || 'deepseek-chat',
    protocol: 'openai',
    outDir: path.resolve('ppt-assets/02_IntelligentUI_改造前后对比/real-model'),
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--endpoint') opts.endpoint = argv[++i];
    else if (argv[i] === '--model') opts.model = argv[++i];
    else if (argv[i] === '--protocol') opts.protocol = argv[++i];
    else if (argv[i] === '--out') opts.outDir = path.resolve(argv[++i]);
  }
  return opts;
}

const apiKey =
  process.env.DEEPSEEK_API_KEY ||
  process.env.OPENAI_API_KEY ||
  process.env.OPENCODE_GO_KEY ||
  process.env.STUDIO_EVAL_API_KEY ||
  process.env.AGIS_API_KEY ||
  '';

if (!apiKey) {
  console.error(
    'Missing API key. Set one of DEEPSEEK_API_KEY, OPENAI_API_KEY, OPENCODE_GO_KEY, STUDIO_EVAL_API_KEY, or AGIS_API_KEY and retry.',
  );
  process.exit(1);
}

const opts = parseArgs(process.argv.slice(2));
await mkdir(opts.outDir, { recursive: true });
await mkdir('.verification', { recursive: true });

const CASES = [
  {
    id: 'pos-earth',
    prompt: '墨卡托投影在北纬60度处的局部面积变形有多大？和 Equal Earth 有什么区别？',
    expectWidget: 'projection_earth',
    screenshot: 'real-01-projection-earth.png',
  },
  {
    id: 'pos-area',
    prompt: '为什么格陵兰岛在墨卡托地图上看起来几乎和非洲一样大？实际差多少？',
    expectWidget: 'projection_area_study',
    screenshot: 'real-02-area-study.png',
  },
  {
    id: 'pos-idw',
    prompt: 'IDW 反距离权重插值里，把幂次调到 3 会对局部高低值和权重产生什么影响？',
    expectWidget: 'idw_surface',
    screenshot: 'real-03-idw-surface.png',
  },
  {
    id: 'pos-variogram',
    prompt: '球状半变异函数的变程、块金值和基台分别代表什么？请结合曲线说明。',
    expectWidget: 'variogram_curve',
    screenshot: 'real-04-variogram-curve.png',
  },
  {
    id: 'neg-concept',
    prompt: '一句话解释什么是 GeoJSON？',
    expectWidget: null,
    screenshot: 'real-05-restraint-geojson.png',
  },
  {
    id: 'neg-steps',
    prompt: '在 QGIS 里怎么把 Shapefile 导出成 GeoJSON？简述步骤。',
    expectWidget: null,
    screenshot: 'real-06-restraint-qgis.png',
  },
];

const server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1440, height: 900 });
const results = [];

try {
  const base = server.resolvedUrls.local[0];
  for (const c of CASES) {
    await page.goto(base + '#/studio', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('.studio-composer textarea').waitFor({ timeout: 15000 });

    await page.evaluate(
      async ({ endpoint, model, protocol, key }) => {
        const { updateProviderState, createProviderFromPreset } = await import(
          '/src/agent/providers/registry.ts'
        );
        const { updateReplyPreferences } = await import('/src/agent/ui/reply-prefs.ts');
        updateReplyPreferences({ gisBlocks: true });
        const profile = createProviderFromPreset(protocol === 'anthropic' ? 'anthropic' : 'openai', 'real-eval');
        updateProviderState(() => ({
          providers: [
            {
              ...profile,
              baseUrl: endpoint,
              apiKey: key,
              requiresApiKey: true,
              enabled: true,
              models: [{ id: model, tools: true }],
            },
          ],
          activeProviderId: 'real-eval',
          activeModelId: model,
        }));
      },
      { endpoint: opts.endpoint, model: opts.model, protocol: opts.protocol, key: apiKey },
    );

    const t0 = Date.now();
    await page.locator('.studio-composer textarea').fill(c.prompt);
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await page.getByRole('button', { name: '发送', exact: true }).waitFor({ timeout: 120000 });
    await page.waitForTimeout(800);

    const mountedWidgets = await page
      .locator('.gis-widget-card')
      .evaluateAll((els) => els.map((e) => e.getAttribute('data-widget-id')));
    const replyText = (await page.locator('.studio-msg-assistant').allTextContents()).at(-1) ?? '';

    const passed =
      c.expectWidget === null
        ? mountedWidgets.length === 0
        : mountedWidgets.length === 1 && mountedWidgets[0] === c.expectWidget;

    await page.screenshot({ path: path.join(opts.outDir, c.screenshot) });

    const entry = {
      id: c.id,
      prompt: c.prompt,
      expectWidget: c.expectWidget,
      actualWidgets: mountedWidgets,
      passed,
      elapsedMs: Date.now() - t0,
      replyPreview: replyText.slice(0, 220),
    };
    results.push(entry);
    console.log(`[${passed ? 'PASS' : 'MISS'}] ${c.id} -> actual=${JSON.stringify(mountedWidgets)} (${entry.elapsedMs}ms)`);

    // On first positive case, also verify follow-up button does not duplicate the widget
    if (c.id === 'pos-earth' && passed) {
      const followBtn = page.locator('.gis-widget-card').first().getByRole('button', { name: '带当前参数追问' });
      if (await followBtn.isVisible()) {
        await followBtn.click();
        await page.getByRole('button', { name: '发送', exact: true }).waitFor({ timeout: 120000 });
        await page.waitForTimeout(600);
        const afterCount = await page.locator('.gis-widget-card').count();
        const followPass = afterCount === 1;
        results.push({
          id: 'followup-anti-dup',
          expectWidget: 'no_new_widget',
          actualWidgets: afterCount,
          passed: followPass,
        });
        console.log(`[${followPass ? 'PASS' : 'MISS'}] followup-anti-dup -> totalCards=${afterCount}`);
      }
    }
  }

  await writeFile(
    '.verification/gis-widgets-real-eval.json',
    JSON.stringify({ endpoint: opts.endpoint, model: opts.model, errors, results }, null, 2),
  );
  const passCount = results.filter((r) => r.passed).length;
  console.log(`\nReal-model eval summary: ${passCount}/${results.length} passed. Report: .verification/gis-widgets-real-eval.json`);
} finally {
  await browser.close();
  await server.close();
}
