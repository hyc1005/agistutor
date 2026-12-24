import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { createServer } from 'vite';
import { launch, report } from './helpers.mjs';

const server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1280, height: 860 });

try {
  const base = server.resolvedUrls.local[0];
  let llmRequests = [];
  let mockQueue = [];

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.includes('/mock/chat/completions')) {
      const body = req.postDataJSON();
      llmRequests.push(body);
      const next = mockQueue.shift();
      if (!next) {
        return route.fulfill({
          json: { choices: [{ message: { content: '默认模拟回复。' } }] },
        });
      }
      return route.fulfill({ json: next });
    }
    if (url.startsWith(base)) return route.continue();
    return route.abort();
  });

  function queueWidgetTurn(callId, widgetId, props, finalReply) {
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
                  arguments: JSON.stringify({ widgetId, props }),
                },
              },
            ],
          },
        },
      ],
    });
    mockQueue.push({
      choices: [{ message: { content: finalReply } }],
    });
  }

  // ---------------------------------------------------------------------------
  // 1. Teaching sidebar (366px width) on #/curriculum/earth (light & dark theme)
  // ---------------------------------------------------------------------------
  await page.goto(base + '#/curriculum/earth', { waitUntil: 'domcontentloaded' });
  await page.locator('.teaching-launch').waitFor({ timeout: 15000 });
  await page.evaluate(async () => {
    const { updateProviderState, createProviderFromPreset } = await import('/src/agent/providers/registry.ts');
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
  });

  await page.locator('.teaching-launch').click();
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();

  // Turn 1: projection_earth
  queueWidgetTurn(
    'call_earth_1',
    'projection_earth',
    { projection: 'mercator', lat: 60 },
    '墨卡托北纬 60° 局部面积变形比为 4.00x。',
  );
  await page.locator('.compact-agent-composer textarea').fill('墨卡托北纬60度面积变形多大？');
  await page.locator('.compact-agent-composer button[type="submit"]').click();

  const earthCard = page.locator('.gis-widget-card[data-widget-id="projection_earth"]').first();
  await expect(earthCard).toBeVisible({ timeout: 15000 });
  await expect(earthCard).toContainText('4.00 倍', { timeout: 15000 });

  // Verify no double-scroll trap and no horizontal overflow in 366px sidebar
  const earthLayout = await earthCard.evaluate((el) => {
    const island = el.querySelector('.gis-widget-island.vl');
    const islandStyle = island ? getComputedStyle(island) : null;
    const btn = el.querySelector('.gis-widget-head .gis-widget-btn');
    const btnStyle = btn ? getComputedStyle(btn) : null;
    return {
      cardOverflowX: el.scrollWidth - el.clientWidth,
      islandMaxHeight: islandStyle?.maxHeight,
      islandOverflowY: islandStyle?.overflowY,
      btnBg: btnStyle?.backgroundColor,
    };
  });
  assert.ok(earthLayout.cardOverflowX <= 2, `projection_earth overflowed horizontally: ${earthLayout.cardOverflowX}`);
  assert.equal(earthLayout.islandMaxHeight, 'none');
  assert.equal(earthLayout.islandOverflowY, 'visible');
  assert.notEqual(earthLayout.btnBg, 'rgba(0, 0, 0, 0)', '.gis-widget-btn should not be wiped out by .vl button');

  // Open standalone Zoom Modal, adjust slider inside modal, close with Esc without closing drawer
  await earthCard.getByRole('button', { name: '放大原图' }).click();
  const modal = page.locator('.gis-widget-modal');
  await expect(modal).toBeVisible();
  const modalSlider = modal.locator('[role="slider"]').first();
  await modalSlider.focus();
  for (let i = 0; i < 15; i += 1) {
    await page.keyboard.press('ArrowLeft');
  }
  await expect(modal).toContainText('2.00 倍');

  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();
  // Inline card must sync with the updated 45° value from zoom modal
  await expect(earthCard).toContainText('2.00 倍');

  // Follow-up button sends updated ground truth (2.00x) and anti-duplicate guidance
  mockQueue.push({ choices: [{ message: { content: '北纬 45° 变形比降为 2.00x。' } }] });
  const reqCountBeforeFollowUp = llmRequests.length;
  await earthCard.getByRole('button', { name: '带当前参数追问' }).click();
  await expect.poll(() => llmRequests.length).toBeGreaterThan(reqCountBeforeFollowUp);
  const followUpPayload = JSON.stringify(llmRequests.at(-1));
  assert.match(followUpPayload, /2\.00x/);
  assert.match(followUpPayload, /不要重复调用 render_gis_widget/);

  // Reset button restores initial 60° (4.00 倍)
  await earthCard.getByRole('button', { name: '复位' }).click();
  await expect(earthCard).toContainText('4.00 倍');

  // Turn 2: idw_surface with showWeights=true in 366px sidebar (must stack vertically without overflow)
  queueWidgetTurn(
    'call_idw_2',
    'idw_surface',
    { power: 2.5, probeX: 43, probeY: 44, showWeights: true },
    'IDW 幂次 2.5 的插值结果已展示。',
  );
  await page.locator('.compact-agent-composer textarea').fill('展示 IDW 插值权重');
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  const idwCard = page.locator('.gis-widget-card[data-widget-id="idw_surface"]').first();
  await expect(idwCard).toBeVisible({ timeout: 15000 });
  await expect(idwCard.locator('table')).toBeVisible();
  const idwOverflow = await idwCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(idwOverflow <= 2, `idw_surface with table overflowed 366px sidebar: ${idwOverflow}`);

  // Turn 3: variogram_curve with showParams=true -> oldest widget (earthCard) should auto-collapse!
  queueWidgetTurn(
    'call_vario_3',
    'variogram_curve',
    { range: 50, nugget: 0.2, sill: 1.0, distance: 25, showParams: true },
    '半变异函数曲线已展示。',
  );
  await page.locator('.compact-agent-composer textarea').fill('展示半变异函数曲线');
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  const varioCard = page.locator('.gis-widget-card[data-widget-id="variogram_curve"]').first();
  await expect(varioCard).toBeVisible({ timeout: 15000 });
  const varioOverflow = await varioCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(varioOverflow <= 2, `variogram_curve with params overflowed 366px sidebar: ${varioOverflow}`);

  // Long-session collapse protection: oldest of 3 widgets is collapsed; clicking reactivate mounts it
  await expect(earthCard.locator('.gis-widget-collapsed')).toBeVisible();
  await earthCard.getByRole('button', { name: '重新激活交互图示' }).click();
  await expect(earthCard.locator('.gis-widget-island')).toBeVisible();

  // Dark theme check in sidebar
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const darkBtnBg = await earthCard
    .locator('.gis-widget-head .gis-widget-btn')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.notEqual(darkBtnBg, 'rgba(0, 0, 0, 0)', 'Dark theme .gis-widget-btn must remain styled');
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

  // ---------------------------------------------------------------------------
  // 2. Studio page (#/studio, 760px column): projection_area_study, gisBlocks=false degradation, reload persistence
  // ---------------------------------------------------------------------------
  await page.goto(base + '#/studio', { waitUntil: 'domcontentloaded' });
  const studioInput = page.locator('.studio-composer textarea');
  await studioInput.waitFor({ timeout: 15000 });

  queueWidgetTurn(
    'call_area_4',
    'projection_area_study',
    { mode: 'side_by_side', showMercatorScale: false },
    '非洲真实面积约是格陵兰岛的 14.0 倍。',
  );
  await studioInput.fill('格陵兰岛和非洲面积对比');
  await page.locator('button.studio-send-btn').click();

  const areaCard = page.locator('.gis-widget-card[data-widget-id="projection_area_study"]').first();
  await expect(areaCard).toBeVisible({ timeout: 15000 });
  await expect(areaCard).toContainText('格陵兰岛', { timeout: 15000 });

  // Switch to overlay mode (ephemeral change)
  await areaCard.getByRole('button', { name: '轮廓叠加' }).click();
  await expect(areaCard.getByRole('button', { name: '轮廓叠加' })).toHaveAttribute('aria-pressed', 'true');

  // Toggle gisBlocks=false -> graceful text summary degradation
  await page.evaluate(async () => {
    const { setDevReplyOverride } = await import('/src/agent/ui/reply-prefs.ts');
    setDevReplyOverride({ gisBlocks: false });
  });
  await expect(page.locator('.gis-widget-degraded')).toBeVisible();
  await expect(page.locator('.gis-widget-degraded')).toContainText('已关闭交互图示 · 文本摘要');

  // Re-enable gisBlocks
  await page.evaluate(async () => {
    const { setDevReplyOverride } = await import('/src/agent/ui/reply-prefs.ts');
    setDevReplyOverride(null);
  });
  await expect(areaCard).toBeVisible();

  // Reload page and open saved history session -> restores initial LLM props (side_by_side, NOT ephemeral overlay)
  await page.reload({ waitUntil: 'domcontentloaded' });
  await studioInput.waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /历史|History/ }).click();
  await page.locator('.studio-history-item-btn').first().click();
  const restoredAreaCard = page.locator('.gis-widget-card[data-widget-id="projection_area_study"]').first();
  await expect(restoredAreaCard).toBeVisible({ timeout: 15000 });
  await expect(restoredAreaCard.getByRole('button', { name: '并排对比' })).toHaveAttribute('aria-pressed', 'true');

  console.log('GIS Widgets Browser E2E PASSED (all 4 widgets, 366px sidebar + 760px studio, zoom sync, collapse, degradation, reload)');
} finally {
  await browser.close();
  await server.close();
}

report(errors);
