import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { expect } from '@playwright/test';
import { createServer } from 'vite';
import { launch } from '../tests/helpers.mjs';

const OUT_DIR = path.resolve('ppt-assets/02_IntelligentUI_改造前后对比');
await mkdir(OUT_DIR, { recursive: true });

const server = await createServer({
  server: { host: '127.0.0.1', hmr: false, watch: null },
});
await server.listen();
const { browser, page } = await launch({ width: 1440, height: 900 });

try {
  const base = server.resolvedUrls.local[0];
  let mockQueue = [];

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.includes('/mock/chat/completions')) {
      const next = mockQueue.shift();
      return route.fulfill({
        json: next ?? { choices: [{ message: { content: '默认模拟回复。' } }] },
      });
    }
    if (url.startsWith(base)) return route.continue();
    return route.abort();
  });

  function queueTextOnly(text) {
    mockQueue.push({ choices: [{ message: { content: text } }] });
  }

  function queueWidgetTurn(callId, widgetId, props, caption, finalReply) {
    mockQueue.push({
      choices: [
        {
          message: {
            content: '',
            tool_calls: [
              {
                id: callId,
                type: 'function',
                function: {
                  name: 'render_gis_widget',
                  arguments: JSON.stringify({ widgetId, props, caption }),
                },
              },
            ],
          },
        },
      ],
    });
    mockQueue.push({ choices: [{ message: { content: finalReply } }] });
  }

  async function configureMockProvider(gisBlocksEnabled = true) {
    await page.evaluate(async (enabled) => {
      const { updateProviderState, createProviderFromPreset } = await import(
        '/src/agent/providers/registry.ts'
      );
      const { updateReplyPreferences } = await import('/src/agent/ui/reply-prefs.ts');
      updateReplyPreferences({ gisBlocks: enabled });
      const profile = createProviderFromPreset('openai', 'mock');
      updateProviderState(() => ({
        providers: [
          {
            ...profile,
            baseUrl: location.origin + '/mock',
            requiresApiKey: false,
            enabled: true,
            models: [{ id: 'gpt-4o', tools: true }],
          },
        ],
        activeProviderId: 'mock',
        activeModelId: 'gpt-4o',
      }));
    }, gisBlocksEnabled);
  }

  // 1. BEFORE: Pure text reply in teaching sidebar (gisBlocks disabled)
  await page.goto(base + '#/curriculum/earth', { waitUntil: 'domcontentloaded' });
  await page.locator('.teaching-launch').waitFor({ timeout: 15000 });
  await configureMockProvider(false);
  await page.locator('.teaching-launch').click();
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();

  queueTextOnly(
    '墨卡托投影（EPSG:3857）是等角圆柱投影，在高纬度地区会产生显著的面积放大。\n\n在北纬 60° 处，局部面积放大倍率为 sec²(60°) = 4.00 倍；而在赤道附近几乎无变形（1.00 倍）。\n\n因此，如果要进行跨纬度的面积统计，建议切换为 Equal Earth 等面积投影。',
  );
  await page.locator('.compact-agent-composer textarea').fill('墨卡托投影在北纬60度面积变形有多大？');
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  await expect(page.locator('.compact-agent-drawer')).toContainText('4.00 倍', { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT_DIR, '01-Before-纯文本回复-教学侧栏.png') });

  // 2. AFTER: Intelligent UI in teaching sidebar (projection_earth + EPSG badge)
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('.teaching-launch').waitFor({ timeout: 15000 });
  await configureMockProvider(true);
  await page.locator('.teaching-launch').click();
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();

  queueWidgetTurn(
    'ppt_earth_1',
    'projection_earth',
    { projection: 'mercator', lat: 60 },
    '拖动纬度滑块可实时对比墨卡托与 Equal Earth 局部面积倍率',
    '在墨卡托投影（EPSG:3857）中，北纬 60° 处的局部面积变形倍率为 **4.00 倍**（公式 $$k^2 = \\sec^2(\\varphi)$$），而在赤道处为 1.00 倍。\n\n你可以在上方交互图示中切换 **Equal Earth**，观察面积倍率如何回归 1.00 倍，也可以拖动纬度滑块实时验证。',
  );
  await page.locator('.compact-agent-composer textarea').fill('墨卡托投影在北纬60度面积变形有多大？');
  await page.locator('.compact-agent-composer button[type="submit"]').click();

  const earthCard = page.locator('.gis-widget-card[data-widget-id="projection_earth"]').first();
  await expect(earthCard).toBeVisible({ timeout: 15000 });
  await expect(earthCard).toContainText('4.00 倍', { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT_DIR, '02-After-地球与投影交互组件-教学侧栏.png') });

  // 3. AFTER: Zoom Modal view
  await earthCard.getByRole('button', { name: '放大原图' }).click();
  await expect(page.locator('.gis-widget-modal')).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '03-After-地球与投影-放大原图弹窗.png') });
  await page.keyboard.press('Escape');
  await expect(page.locator('.gis-widget-modal')).toBeHidden();

  // 4. AFTER: Dark theme in teaching sidebar
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT_DIR, '07-After-暗色模式-教学侧栏.png') });
  await page.evaluate(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  // 5. AFTER: Studio wide view (760px)
  async function captureStudioWidget(fileName, question, callId, widgetId, props, caption, reply) {
    await page.evaluate(() => localStorage.clear());
    await page.goto(base + '#/studio', { waitUntil: 'domcontentloaded' });
    await page.locator('.studio-composer textarea').waitFor({ timeout: 15000 });
    await configureMockProvider(true);

    queueWidgetTurn(callId, widgetId, props, caption, reply);
    await page.locator('.studio-composer textarea').fill(question);
    await page.getByRole('button', { name: '发送', exact: true }).click();
    const card = page.locator(`.gis-widget-card[data-widget-id="${widgetId}"]`).first();
    await expect(card).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT_DIR, fileName) });
  }

  await captureStudioWidget(
    '04-After-格陵兰与非洲面积对比-Studio.png',
    '为什么格陵兰岛在墨卡托地图上看起来和非洲差不多大？',
    'ppt_area_1',
    'projection_area_study',
    { mode: 'side_by_side', showMercatorScale: true },
    '真实球面面积下非洲约是格陵兰的 14.0 倍',
    '非洲真实球面面积约为格陵兰岛的 **14.0 倍**（格陵兰仅占非洲面积的约 7.1%）。墨卡托投影在高纬度的面积夸大让格陵兰在视觉上被放大了约 14 倍，导致两者在常见网页底图（EPSG:3857）上看起来近乎等大。',
  );

  await captureStudioWidget(
    '05-After-IDW空间插值与权重表-Studio.png',
    'IDW反距离权重插值中，幂次 p=3 和默认 p=2 有什么区别？',
    'ppt_idw_1',
    'idw_surface',
    { power: 3, probeX: 52, probeY: 48, showWeights: true },
    '拖动幂次与探针位置，观察近邻样点权重占比变化',
    '当幂次从 p=2 提高到 **p=3** 时，距离衰减更陡峭，最近样点的权重显著提高，插值曲面在采样点周围呈现更明显的局部“牛眼”高低值特征。你可以在上方曲面直接拖动探针或调整幂次，下方权重表会实时同步更新。',
  );

  await captureStudioWidget(
    '06-After-半变异函数模型-Studio.png',
    '请帮我直观展示球状半变异函数中变程、块金值与基台的关系。',
    'ppt_vario_1',
    'variogram_curve',
    { range: 60, nugget: 0.15, sill: 1.0, distance: 30, showParams: true },
    '拖动变程与滞后距，观察半变异值趋近基台的过程',
    '球状半变异函数在滞后距达到 **变程（range = 60）** 时趋于平稳并达到 **基台（sill = 1.00）**；原点右侧的截距为 **块金值（nugget = 0.15）**，反映微尺度变异或观测误差。拖动上方滑块即可实时观察曲线形态变化。',
  );

  console.log('PPT comparison screenshots generated successfully in:', OUT_DIR);
} finally {
  await browser.close();
  await server.close();
}
