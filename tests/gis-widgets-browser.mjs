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

  function queueDiagramTurn(callId, args, finalReply) {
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
                  name: 'render_gis_diagram',
                  arguments: JSON.stringify(args),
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

  // The course route publishes chapter context after its lazy modules load.
  // Opening before that remounts TeachingSession and discards the first interaction.
  await page.waitForLoadState('networkidle');
  await page.evaluate(()=>document.fonts.ready);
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

  // Accepting a hint and manually submitting sends updated ground truth (2.00x) with hidden <widget_anchor> and clean user bubble
  mockQueue.push({ choices: [{ message: { content: '北纬 45° 变形比降为 2.00x。' } }] });
  const reqCountBeforeFollowUp = llmRequests.length;
  const hint=page.locator('.gis-suggest');
  await expect(hint).toBeVisible();
  await hint.click();
  assert.equal(llmRequests.length,reqCountBeforeFollowUp);
  await expect(page.locator('.compact-agent-composer textarea')).toHaveValue(/投影变形/);
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  await expect.poll(() => llmRequests.length).toBeGreaterThan(reqCountBeforeFollowUp);
  const followUpPayload = JSON.stringify(llmRequests.at(-1));
  assert.match(followUpPayload, /<widget_anchor>/);
  assert.match(followUpPayload, /2\.00x/);
  assert.match(followUpPayload, /为什么这里的投影变形会变化/); assert.match(followUpPayload, /不要重复调用 render_gis_widget/);
  const latestUserBubbleText = await page.locator('.compact-agent-messages .studio-msg-user').last().innerText();
  assert.equal(latestUserBubbleText.includes('<widget_anchor>'), false, 'User bubble must never expose raw <widget_anchor> XML');

  // Pin anchor chip -> custom follow-up -> derive new immutable card while keeping old card untouched (45° / 2.00 倍)
  await earthCard.getByRole('button', { name: '引用参数' }).click();
  const anchorChip = page.locator('.gis-widget-anchor-chip');
  await expect(anchorChip).toBeVisible();
  await expect(anchorChip).toContainText('45°N');

  queueWidgetTurn(
    'call_earth_derived',
    'projection_earth',
    { projection: 'equal_earth', lat: 45 },
    'Equal Earth 北纬 45° 局部面积变形比恒为 1.00x。',
  );
  const reqCountBeforeDerived = llmRequests.length;
  await page.locator('.compact-agent-composer textarea').fill('换成 Equal Earth 投影对比一下');
  await page.locator('.compact-agent-composer button[type="submit"]').click();
  await expect(anchorChip).toHaveCount(0);
  await expect.poll(() => llmRequests.length).toBeGreaterThan(reqCountBeforeDerived);
  const derivedReq = llmRequests[reqCountBeforeDerived];
  const derivedUserContent = String(derivedReq.messages.at(-1)?.content ?? '');
  const anchorMatch = derivedUserContent.match(/<widget_anchor>([\s\S]*?)<\/widget_anchor>/);
  assert.ok(anchorMatch, 'Derived request must include <widget_anchor> block');
  const parsedAnchor = JSON.parse(anchorMatch[1]);
  assert.equal(parsedAnchor.widgetId, 'projection_earth');
  assert.equal(parsedAnchor.props.lat, 45);
  assert.match(parsedAnchor.truth, /2\.00x/);

  const derivedUserBubble = page.locator('.compact-agent-messages .studio-msg-user').last();
  await expect(derivedUserBubble).toContainText('换成 Equal Earth 投影对比一下');
  await expect(derivedUserBubble).toContainText('墨卡托 · 45°N');
  assert.equal((await derivedUserBubble.innerText()).includes('<widget_anchor>'), false);

  const earthCards = page.locator('.gis-widget-card[data-widget-id="projection_earth"]');
  await expect(earthCards).toHaveCount(2, { timeout: 15000 });
  const derivedEarthCard = earthCards.nth(1);
  await expect(derivedEarthCard).toContainText('1.00 倍', { timeout: 15000 });
  // Immutable invariant: original card keeps user's 45° (2.00 倍) untouched
  await expect(earthCard).toContainText('2.00 倍');

  // Reset button restores initial 60° (4.00 倍) on the original card only
  await earthCard.getByRole('button', { name: '复位' }).click();
  await expect(earthCard).toContainText('4.00 倍');
  await expect(derivedEarthCard).toContainText('1.00 倍');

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

  const tickSize = await idwCard.locator('.vl-ticks span').first().evaluate(t=>parseFloat(getComputedStyle(t).fontSize));
  assert.ok(tickSize >= 13, 'IDW legend must remain readable');
  for (const legacy of [idwCard, varioCard]) {
    const sizes = await legacy.locator('.vl svg text').evaluateAll(labels => labels.map(t =>
      parseFloat(getComputedStyle(t).fontSize) * Math.hypot(t.getScreenCTM().c, t.getScreenCTM().d)));
    assert.ok(sizes.length > 0 && Math.min(...sizes) >= 13, 'Legacy plot text must be readable: ' + sizes);
  }

  // Long-session collapse protection: at most 2 active islands before manual reactivate
  const activeIslandsCount = await page.locator('.compact-agent-messages .gis-widget-island').count();
  assert.ok(activeIslandsCount <= 2, `Expected <= 2 active widget islands, got ${activeIslandsCount}`);
  await expect(earthCard.locator('.gis-widget-collapsed')).toBeVisible();
  await earthCard.getByRole('button', { name: '重新激活交互图示' }).click();
  await expect(earthCard.locator('.gis-widget-island')).toBeVisible();

  // Dark theme check in 366px sidebar (styling + zero horizontal overflow)
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const darkBtnBg = await earthCard
    .locator('.gis-widget-head .gis-widget-btn')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.notEqual(darkBtnBg, 'rgba(0, 0, 0, 0)', 'Dark theme .gis-widget-btn must remain styled');
  const darkSidebarOverflow = await varioCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(darkSidebarOverflow <= 2, `Dark theme 366px card overflowed horizontally: ${darkSidebarOverflow}`);
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

  // Adaptive IDW: the provider reuses call_0 and sends no observations on follow-up.
  async function idwTurn(question, props, reply) {
    queueWidgetTurn('call_0', 'idw_surface', props, reply);
    await page.locator('.compact-agent-composer textarea').fill(question);
    await page.locator('.compact-agent-composer button[type="submit"]').click();
    await expect(page.getByText(reply, {exact:true}).last()).toBeVisible({timeout:15000});
    await expect(page.locator('.compact-agent-composer button[type="submit"]')).toBeVisible();
  }
  await idwTurn('等距四点怎样手算？',{},'手算示例已就绪。');
  const hand = page.locator('.idw-lesson[data-focus="hand"]');
  await expect(hand.locator('output')).toContainText('25.00%');
  const radius = await hand.locator('svg line').evaluateAll(lines => lines.map(l=>l.getTotalLength()));
  assert.equal(radius.length,4);
  assert.equal(new Set(radius).size,1);
  await hand.getByRole('slider',{name:'S1 含水量'}).press('ArrowRight');
  await expect(hand.locator('output')).toContainText('25.25%');
  await idwTurn('刚才的幂指数增大到 4 呢？',{power:4},'沿用样点对比。');
  const power = page.locator('.idw-lesson[data-focus="power"]');
  await expect(power.locator('output')).toContainText('25.25%');
  await expect(power).toContainText('参考 p = 2');
  const countBeforeRepeat = await page.locator('[data-widget-id="idw_surface"]').count();
  await idwTurn('继续解释', {inherit:true}, '复用上图。');
  await expect(page.locator('[data-widget-id="idw_surface"]')).toHaveCount(countBeforeRepeat);
  await power.getByRole('button',{name:'把探针移开 10 m'}).click();
  await expect(power.locator('output')).not.toContainText('25.25%');
  await expect(hand.locator('output')).toContainText('25.25%');
  await power.locator('..').locator('..').getByRole('button',{name:'复位'}).click();
  await expect(power.locator('output')).toContainText('25.25%');

  // ---------------------------------------------------------------------------
  await idwTurn('为什么有牛眼效应？',{},'中心样点对照。');
  const bull = page.locator('.idw-lesson[data-focus="bullseye"]');
  await expect(bull.locator('output')).toContainText('29.91%');
  await expect(bull).toContainText('39.8%');
  await expect(bull.locator('svg g path')).toHaveCount(2);
  await bull.getByRole('button',{name:'移除中心样点'}).click();
  await expect(bull.locator('output')).toContainText('10.00%');
  await expect(bull.locator('svg g path')).toHaveCount(0);
  await bull.getByRole('button',{name:'恢复中心样点'}).click();
  await expect(bull.locator('svg g path')).toHaveCount(2);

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

  // Switch to overlay mode (ephemeral change) & verify Studio anchor chip + light/dark zero overflow
  await areaCard.getByRole('button', { name: '轮廓叠加' }).click();
  await expect(areaCard.getByRole('button', { name: '轮廓叠加' })).toHaveAttribute('aria-pressed', 'true');
  const studioLightOverflow = await areaCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(studioLightOverflow <= 2, `Studio light card overflowed horizontally: ${studioLightOverflow}`);

  await areaCard.getByRole('button', { name: '引用参数' }).click();
  const studioAnchorChip = page.locator('.studio-context-strip .studio-ctx-chip', { hasText: '引用图示' });
  await expect(studioAnchorChip).toBeVisible();
  await expect(studioAnchorChip).toContainText('等积叠加');

  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const studioDarkOverflow = await areaCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(studioDarkOverflow <= 2, `Studio dark card overflowed horizontally: ${studioDarkOverflow}`);
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

  await studioAnchorChip.getByRole('button', { name: '移除图示引用' }).click();
  await expect(studioAnchorChip).toHaveCount(0);

  // L2 Sandboxed GIS Diagram in Studio: strict sandbox="allow-scripts", auto-height, live dark theme push, safe askTutor fill (no auto-send)
  queueDiagramTurn(
    'call_diag_1',
    {
      title: 'D8 单流向算法步骤',
      summary: '点击任一步骤节点可填入输入框继续追问。',
      module: 'algorithm',
      html: `<div style="display:flex;gap:8px;flex-wrap:wrap;padding:8px 0">
        <button type="button" class="primary" onclick="window.askTutor('为什么 D8 算法第一步要先填洼？', '填洼')">① 填洼</button>
        <button type="button" onclick="window.askTutor('8 邻域最大坡降怎么算？', '坡降')">② 8 邻域坡降</button>
      </div>
      <svg viewBox="0 0 320 120" style="width:100%;height:auto;display:block">
        <g class="c-teal"><rect x="8" y="16" width="90" height="44" rx="6"/><text class="th" x="53" y="43" text-anchor="middle">① 填洼</text></g>
        <g class="c-cobalt"><rect x="118" y="16" width="90" height="44" rx="6"/><text class="th" x="163" y="43" text-anchor="middle">② 流向码</text></g>
      </svg>`,
    },
    'D8 算法四步原理示意已展示，点击节点可继续追问。',
  );
  await studioInput.fill('画一下 D8 单流向算法步骤示意');
  await page.locator('button.studio-send-btn').click();

  const diagramCard = page.locator('.gis-diagram-card').first();
  await expect(diagramCard).toBeVisible({ timeout: 15000 });
  await expect(diagramCard).toContainText('教学示意');

  const diagramIframe = diagramCard.locator('iframe.gis-diagram-iframe');
  await expect(diagramIframe).toBeVisible();
  assert.equal(await diagramIframe.getAttribute('sandbox'), 'allow-scripts', 'L2 iframe must strictly isolate without allow-same-origin');
  assert.equal(await diagramIframe.getAttribute('referrerpolicy'), 'no-referrer');

  const diagramMetricsLight = await diagramCard.evaluate((el) => {
    const iframe = el.querySelector('iframe.gis-diagram-iframe');
    return {
      overflowX: el.scrollWidth - el.clientWidth,
      iframeHeight: iframe ? Math.round(iframe.getBoundingClientRect().height) : 0,
    };
  });
  assert.ok(diagramMetricsLight.overflowX <= 2, `L2 diagram card overflowed light Studio: ${diagramMetricsLight.overflowX}`);
  assert.ok(diagramMetricsLight.iframeHeight >= 120, `L2 iframe should auto-size >= 120px, got ${diagramMetricsLight.iframeHeight}`);

  // Live dark-mode push into sandboxed iframe without reloading
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  const frameLoc = diagramCard.frameLocator('iframe.gis-diagram-iframe');
  await expect(frameLoc.locator('html')).toHaveAttribute('data-theme', 'dark', { timeout: 5000 });
  const diagramOverflowDark = await diagramCard.evaluate((el) => el.scrollWidth - el.clientWidth);
  assert.ok(diagramOverflowDark <= 2, `L2 diagram card overflowed dark Studio: ${diagramOverflowDark}`);
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

  const labelSize = await frameLoc.locator('svg .th').first().evaluate((t) =>
    parseFloat(getComputedStyle(t).fontSize) * t.getScreenCTM().a,
  );
  assert.ok(labelSize >= 13, `L2 label rendered at ${labelSize}px`);
  await expect(frameLoc.locator('html')).not.toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('D8 算法四步原理示意已展示，点击节点可继续追问。', { exact: true }).first()).toBeVisible();
  await expect(diagramIframe).toHaveClass(/is-ready/);
  // The host transcript can continue scrolling after the frame has settled internally.
  // Require stable host coordinates before sending a single real pointer click.
  const askNode = frameLoc.getByRole('button', { name: '① 填洼' });
  await diagramIframe.evaluate((frame) => frame.scrollIntoView({ block: 'center', behavior: 'instant' }));
  let previousY;
  let stableSamples = 0;
  await expect.poll(async () => {
    const box = await askNode.boundingBox();
    stableSamples = box && previousY === box.y ? stableSamples + 1 : 0;
    previousY = box?.y;
    return stableSamples;
  }, { intervals: [80] }).toBeGreaterThanOrEqual(3);
  // Wait for the assistant turn to finish (running=false) before clicking askTutor inside the iframe
  await expect(page.locator('button.studio-send-btn')).toBeVisible({ timeout: 15000 });

  // Clicking a node calls window.askTutor -> fills composer textarea WITHOUT firing an LLM request (quota safe!)
  const reqCountBeforeDiagramClick = llmRequests.length;
  await askNode.click();
  await expect(studioInput).toHaveValue('为什么 D8 算法第一步要先填洼？', { timeout: 5000 });
  assert.equal(llmRequests.length, reqCountBeforeDiagramClick, 'window.askTutor must NOT auto-send LLM requests');
  await studioInput.fill('');

  // Toggle read-only source view & back
  await diagramCard.getByRole('button', { name: '查看源码' }).click();
  await expect(diagramCard.locator('pre.gis-diagram-source')).toBeVisible();
  await diagramCard.getByRole('button', { name: '返回图示' }).click();
  await expect(diagramIframe).toBeVisible();

  // Toggle gisBlocks=false -> graceful text summary degradation (both L1 widget and L2 diagram degrade!)
  await page.evaluate(async () => {
    const { setDevReplyOverride } = await import('/src/agent/ui/reply-prefs.ts');
    setDevReplyOverride({ gisBlocks: false });
  });
  await expect(page.locator('.gis-widget-degraded')).toHaveCount(2);
  await expect(page.locator('.gis-widget-degraded').first()).toContainText('已关闭交互图示 · 文本摘要');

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
