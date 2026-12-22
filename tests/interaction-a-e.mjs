import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';
import { launch } from './helpers.mjs';

const shotDir = '.verification/handoff-a-e';
fs.mkdirSync(shotDir, { recursive: true });

const baseItems = [
  {
    kind: 'user',
    id: 'u1',
    text: '10 米空间分辨率是什么意思？',
    timing: { elapsedMs: 3200, status: 'done', model: 'fixture-model' },
  },
  {
    kind: 'assistant',
    id: 'a1',
    text: '## 空间分辨率\n\n**10 米分辨率**表示影像中一个像元对应地面 10 m × 10 m。\n\n```js\nconst area = 10 * 10;\n```',
    usage: { promptTokens: 420, completionTokens: 168, cachedTokens: 256, latencyMs: 3200 },
  },
  {
    kind: 'user',
    id: 'u2',
    text: '把图层改为蓝色',
    timing: { elapsedMs: 1800, status: 'done', model: 'fixture-model' },
  },
  {
    kind: 'tool',
    id: 't1',
    text: 'edit_layer_style',
    toolTrace: {
      callId: 'c1',
      name: 'edit_layer_style',
      args: { color: '#2563eb' },
      status: 'ok',
      startedAt: 1000,
      finishedAt: 1450,
      resultText: '已更新样式',
    },
  },
  {
    kind: 'assistant',
    id: 'a2',
    text: '已将图层颜色调整为蓝色。',
  },
];

const server = await createServer({
  server: { host: '127.0.0.1', hmr: false, watch: null },
  plugins: [
    {
      name: 'interaction-ae-fixture',
      enforce: 'pre',
      transform(code, id) {
        if (!id.endsWith('StudioPage.tsx')) return;
        return code
          .replace(
            'useState<ChatTimelineState>(INITIAL_CHAT_TIMELINE)',
            'useState<ChatTimelineState>(window.__AE_FIXTURE__ || INITIAL_CHAT_TIMELINE); window.__AE_SET_STATE__ = (next, live, startedAt) => { setTurnStartedAt(startedAt); setRunning(live); setTimeline(next); };',
          );
      },
    },
  ],
});
await server.listen();

const { browser, page, errors } = await launch({ width: 1440, height: 900 });
try {
  const base = server.resolvedUrls.local[0];
  let iframeLoads = 0;
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    if (url.includes('/rustgis/index.html')) {
      iframeLoads += 1;
      return route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><body style="margin:0;background:#e2e8f0;display:grid;place-items:center;height:100vh;font:14px sans-serif">RustGIS Canvas Stub</body></html>',
      });
    }
    return route.continue();
  });

  await page.addInitScript((items) => {
    window.__AE_FIXTURE__ = { items, liveStatus: null, activeAssistantId: null };
  }, baseItems);

  // ========================
  // 1. D — Studio Selection Explain & ReplyActionBar
  // ========================
  await page.goto(base + '#/studio', { waitUntil: 'domcontentloaded' });
  await page.locator('.agent-md pre').first().waitFor({ timeout: 15000 });

  const actionBars = page.locator('.reply-action-bar');
  assert.equal(await actionBars.count(), 2);

  // Pure Q&A reply (first) has Regenerate; tool-turn reply (second) must NOT have Regenerate.
  assert.equal(await actionBars.nth(0).getByRole('button', { name: '重新生成' }).count(), 1);
  assert.equal(await actionBars.nth(1).getByRole('button', { name: '重新生成' }).count(), 0);

  // More menu must have exact 4 items and NEVER "从此处继续提问".
  await actionBars.nth(0).getByRole('button', { name: '更多' }).click();
  const menuItems = await page.locator('.reply-more-menu [role="menuitem"]').allInnerTexts();
  assert.deepEqual(menuItems, ['复制 Markdown', '复制纯文本', '引用此回答', '查看本轮用量与耗时']);
  assert.ok(!menuItems.some((t) => t.includes('从此处继续提问')));

  // Usage card displays real token/duration metadata.
  await page.getByRole('menuitem', { name: '查看本轮用量与耗时' }).click();
  const metaText = await page.locator('.reply-meta-card').first().innerText();
  assert.match(metaText, /420.*168.*256/);
  assert.match(metaText, /3\.2 s/);

  // Quote this reply preserves user draft in textarea.
  const textarea = page.locator('.studio-composer textarea');
  await textarea.fill('这是我的原始草稿');
  await actionBars.nth(0).getByRole('button', { name: '更多' }).click();
  await page.getByRole('menuitem', { name: '引用此回答' }).click();
  assert.equal(await textarea.inputValue(), '这是我的原始草稿');
  await page.locator('.studio-ctx-chip', { hasText: '引用' }).waitFor({ timeout: 3000 });
  await page.getByRole('button', { name: '移除引用' }).click();
  assert.equal(await textarea.inputValue(), '这是我的原始草稿');

  // Selection in reply prose shows single "解释一下" button.
  await page.evaluate(() => {
    const p = document.querySelector('.studio-msg-assistant .agent-md-p');
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await page.locator('.selection-explain-btn').waitFor({ timeout: 3000 });
  assert.equal(await page.locator('.selection-explain-bar button').count(), 1);

  // Selection inside codeblock must NOT show "解释一下".
  await page.evaluate(() => {
    const pre = document.querySelector('.studio-msg-assistant .agent-md-pre code');
    const range = document.createRange();
    range.selectNodeContents(pre);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await page.waitForTimeout(120);
  assert.equal(await page.locator('.selection-explain-btn').count(), 0);

  // Cross-message selection must NOT show "解释一下".
  await page.evaluate(() => {
    const mds = document.querySelectorAll('.studio-msg-assistant .agent-md');
    const range = document.createRange();
    range.setStart(mds[0], 0);
    range.setEnd(mds[1], 1);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await page.waitForTimeout(120);
  assert.equal(await page.locator('.selection-explain-btn').count(), 0);
  await page.evaluate(() => window.getSelection()?.removeAllRanges());

  // ========================
  // 2. B — Unified Waiting States (<300ms skip, 3s/10s/30s hints, parallel tools, 1 active indicator)
  // ========================
  // Short wait (<300ms): does not render immediately, then appears after 300ms with precession curve.
  await page.evaluate(() => {
    window.__AE_SET_STATE__(
      { items: [{ kind: 'user', id: 'w1', text: '测试等待' }], liveStatus: '正在思考…', activeAssistantId: null },
      true,
      Date.now(),
    );
  });
  await page.waitForTimeout(60);
  assert.equal(await page.locator('.studio-progress').count(), 0, 'wait <300ms must be skipped');
  await page.locator('.studio-progress[data-curve="precession"]').waitFor({ timeout: 1000 });

  // 10s & 30s escalation hints driven by event timestamp.
  await page.evaluate(() => {
    window.__AE_SET_STATE__(
      { items: [{ kind: 'user', id: 'w1', text: '测试等待' }], liveStatus: '正在思考…', activeAssistantId: null },
      true,
      Date.now() - 12000,
    );
  });
  await page.locator('.studio-progress-hint', { hasText: '正在等待模型响应' }).waitFor({ timeout: 2000 });

  await page.evaluate(() => {
    window.__AE_SET_STATE__(
      { items: [{ kind: 'user', id: 'w1', text: '测试等待' }], liveStatus: '正在思考…', activeAssistantId: null },
      true,
      Date.now() - 32000,
    );
  });
  await page.locator('.studio-progress-hint', { hasText: '可随时点击停止' }).waitFor({ timeout: 2000 });

  // Parallel tools: chain summarizes count, and NO duplicate .studio-progress bar outside timeline.
  await page.evaluate(() => {
    const now = Date.now();
    window.__AE_SET_STATE__(
      {
        items: [
          { kind: 'user', id: 'w2', text: '并行操作' },
          { kind: 'tool', id: 'p1', text: 'inspect_layout', toolTrace: { callId: 'p1', name: 'inspect_layout', args: {}, status: 'running', startedAt: now - 2000 } },
          { kind: 'tool', id: 'p2', text: 'inspect_layer_data', toolTrace: { callId: 'p2', name: 'inspect_layer_data', args: {}, status: 'running', startedAt: now - 1500 } },
        ],
        liveStatus: '并行执行 2 项操作…',
        activeAssistantId: null,
      },
      true,
      now - 2500,
    );
  });
  await page.locator('.agent-chain-toggle', { hasText: '并行执行 2 项操作' }).waitFor({ timeout: 2000 });
  assert.equal(await page.locator('.studio-progress').count(), 0, 'no duplicate waiting bar when timeline chain is active');

  // Stop running & restore idle
  await page.evaluate((items) => {
    window.__AE_SET_STATE__({ items, liveStatus: null, activeAssistantId: null }, false, undefined);
  }, baseItems);

  // ========================
  // 3. E — Composer Auto-grow, IME Guard, Split-Pane Drag / Esc Cancel / Keyboard / Narrow Overlay
  // ========================
  const h0 = await textarea.evaluate((el) => el.getBoundingClientRect().height);
  await textarea.fill('第一行\n第二行\n第三行\n第四行\n第五行');
  const h1 = await textarea.evaluate((el) => el.getBoundingClientRect().height);
  assert.ok(h1 > h0, `textarea should auto-grow (${h0} -> ${h1})`);
  assert.ok(h1 <= 170, `textarea height should cap at 168px (got ${h1})`);

  // Open RustGIS canvas split-pane
  await page.getByRole('button', { name: /打开 RustGIS 画布/ }).click();
  await page.locator('.studio-split-resizer').waitFor({ timeout: 5000 });
  await page.waitForTimeout(250);
  assert.equal(iframeLoads, 1);

  const resizer = page.locator('.studio-split-resizer');
  const pane = page.locator('.studio-agent-pane');
  const wBefore = await pane.evaluate((el) => Math.round(el.getBoundingClientRect().width));

  // Keyboard resize
  await resizer.focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await resizer.getAttribute('aria-valuenow'), String(wBefore + 24));
  await page.waitForTimeout(280);
  const wAfterKey = await pane.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  assert.equal(wAfterKey, wBefore + 24);

  // Pointer drag + Esc cancel restores start width
  const box = await resizer.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + box.height / 2, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  const wAfterEsc = await pane.evaluate((el) => Math.round(el.getBoundingClientRect().width));
  assert.equal(wAfterEsc, wAfterKey, 'Esc during drag must restore start width');

  // Pointer drag & commit persists to localStorage
  const box2 = await resizer.boundingBox();
  await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
  await page.mouse.down();
  await page.mouse.move(box2.x + 80, box2.y + box2.height / 2, { steps: 5 });
  await page.mouse.up();
  const persistedW = Number(await page.evaluate(() => localStorage.getItem('agistutor.studio.agentWidth')));
  assert.ok(persistedW > wAfterKey, 'drag release should persist new width');
  await page.screenshot({ path: `${shotDir}/split-1440.png` });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  // 1024x768 check
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForTimeout(150);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  // 390x844 narrow overlay drawer check (canvas never reloaded)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  assert.ok(await page.locator('.studio-shell.is-narrow-overlay').count() === 1);
  await page.screenshot({ path: `${shotDir}/split-390-overlay.png` });
  await page.getByRole('button', { name: '看画布' }).click();
  await page.getByRole('button', { name: '打开助手' }).waitFor({ timeout: 3000 });
  await page.getByRole('button', { name: '打开助手' }).click();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  // Recover back to 1440x900
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  assert.equal(await page.locator('.studio-shell.is-narrow-overlay').count(), 0);
  assert.equal(iframeLoads, 1, 'RustGIS canvas iframe must NEVER reload during split drag or resize');

  // ========================
  // 4. D — Teaching page lesson prose selection shows single "解释一下" without sending
  // ========================
  await page.goto(base + '#/curriculum/earth', { waitUntil: 'domcontentloaded' });
  await page.locator('.chapter-readout p').first().waitFor({ timeout: 20000 });
  await page.evaluate(() => {
    const p = document.querySelector('.chapter-readout p');
    const range = document.createRange();
    range.selectNodeContents(p);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));
  });
  await page.locator('.selection-explain-btn').waitFor({ timeout: 4000 });
  assert.equal(await page.locator('.selection-explain-bar button').count(), 1);
  await page.screenshot({ path: `${shotDir}/teaching-select-explain.png` });

  assert.deepEqual(errors, []);
  console.log('Interaction A-E acceptance passed');
} finally {
  await browser.close();
  await server.close();
}
