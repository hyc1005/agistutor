import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';
import { launch } from './helpers.mjs';

const shotDir = '.verification/gis-blocks';
fs.mkdirSync(shotDir, { recursive: true });

const server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1440, height: 960 });

try {
  const base = server.resolvedUrls.local[0];
  // Strictly offline: block any external network request
  await page.route('**/*', (route) =>
    route.request().url().startsWith(base) ? route.continue() : route.abort(),
  );

  await page.goto(`${base}#/studio`, { waitUntil: 'domcontentloaded' });
  const trigger = page.getByRole('button', { name: '回复动效调试' });
  await trigger.waitFor({ timeout: 15000 });
  await trigger.click();

  const lab = page.getByRole('dialog', { name: '回复动效调试' });
  await lab.waitFor({ timeout: 5000 });

  async function chooseSample(name) {
    await lab.getByRole('button',{name:'示例内容'}).click();
    await lab.getByRole('option',{name,exact:true}).click();
  }
  const button = (name) => lab.getByRole('button', { name, exact: true });

  // 1. Verify strict fallback & repeat-restraint on EPSG sample (unknown EPSG:99999 & code blocks stay plain)
  await chooseSample('专业组件（EPSG）');
  await button('专注预览').click();
  await button('看全文').click();
  await lab.locator('[aria-busy="false"]').waitFor({ timeout: 5000 });
  assert.equal(await lab.locator('.gis-epsg-badge', { hasText: '99999' }).count(), 0, 'Unknown EPSG stays plain text');
  assert.equal(await lab.locator('.agent-md-inline-code .gis-epsg-badge').count(), 0, 'Inline code stays plain');
  assert.equal(await lab.locator('.agent-md-codeblock .gis-epsg-badge').count(), 0, 'Fenced code stays plain');
  // Repeated EPSG:4326 and EPSG:3857 should appear as badges only once each (repeats stay plain text)
  assert.equal(await lab.locator('.gis-epsg-badge', { hasText: 'EPSG:4326' }).count(), 1);
  assert.equal(await lab.locator('.gis-epsg-badge', { hasText: 'EPSG:3857' }).count(), 1);

  // 2. Verify streaming fallback on clean multi-component showcase
  await chooseSample('专业组件综合对比（EPSG + 经纬度 + 公式 + 表格）');
  await lab.locator('[aria-busy="true"]').waitFor({ timeout: 5000 });
  assert.equal(await lab.locator('.gis-epsg-badge').count(), 0, 'Inline GIS badges must not render while streaming');
  assert.equal(await lab.locator('.gis-block-formula').count(), 0, 'Formula block must not render while streaming');
  assert.equal(await lab.locator('.gis-block-table').count(), 0, 'Enhanced table must not render while streaming');

  // Exercise every playback phase including the incomplete display formula.
  await lab.locator('[aria-busy="false"]').waitFor({ timeout: 30000 });

  // Verify 4 unique EPSG badges + 1 coords badge + code block unexecuted hint
  assert.equal(await lab.locator('.gis-epsg-badge:not(.gis-coords-badge)').count(), 4, 'Only first occurrence of each EPSG code gets a badge');
  assert.equal(await lab.locator('.gis-coords-badge').count(), 1, 'Geographic coordinate pair gets inline trigger');
  assert.ok((await lab.locator('.agent-md-codehint').first().innerText()).includes('未执行'));
  assert.ok((await lab.locator('.gis-math-inline').count()) >= 3, 'Inline formulas rendered');
  assert.equal(await lab.locator('.gis-block-formula').count(), 1, 'Display formula block rendered');
  assert.equal(await lab.locator('.gis-block-table').count(), 1, 'Enhanced data table rendered');

  // 3. Verify compact formula variable strip (default 5 visible + "其余 4 项" toggle) & click-to-explain detail (d_i)
  const moreVarsBtn = lab.locator('.gis-formula-var-more');
  await moreVarsBtn.waitFor({ timeout: 3000 });
  assert.ok((await moreVarsBtn.innerText()).includes('其余'));
  const diBtn = lab.locator('.gis-formula-var-btn', { hasText: '样本距离' });
  await diBtn.waitFor({ timeout: 3000 });
  await diBtn.click();
  const varDetail = lab.locator('.gis-formula-var-detail');
  await varDetail.waitFor({ timeout: 3000 });
  assert.ok((await varDetail.innerText()).includes('dᵢ = 0'));

  // 4. Verify sort button only appears on numeric columns (2 numeric columns) & verdict dots render
  assert.equal(await lab.locator('.gis-table-sort-btn').count(), 2, 'Only numeric columns get sort buttons');
  assert.equal(await lab.locator('.gis-verdict-dot').count(), 5, 'Conclusion column renders semantic verdict dots');
  const sortAreaBtn = lab.locator('.gis-table-sort-btn', { hasText: '平面算得面积（km²）' });
  await sortAreaBtn.click();
  const firstRowText = await lab.locator('.gis-data-table tbody tr').first().innerText();
  const lastRowText = await lab.locator('.gis-data-table tbody tr').last().innerText();
  assert.ok(firstRowText.includes('400.00'), 'Descending numeric sort puts largest distorted area first');
  assert.ok(lastRowText.includes('EPSG:4326'), 'Missing degree-unit area stays at the bottom');

  // Capture 1: Clean flat overview with formula variable detail open & sorted table
  await lab.screenshot({ path: `${shotDir}/compare-overview-light.png` });

  // Capture 2: EPSG:4527 expanded BELOW the paragraph (never splitting the sentence!)
  await lab.locator('.gis-epsg-badge', { hasText: 'EPSG:4527' }).first().click();
  const card = lab.locator('.gis-epsg-card');
  await card.waitFor({ timeout: 3000 });
  assert.equal(await lab.locator('p .gis-epsg-card').count(), 0, 'Expanded EPSG card must mount outside <p>, not split sentences');
  assert.equal(await card.locator('.gis-epsg-svg').count(), 1);
  assert.ok((await card.innerText()).includes('中央经线 117°E'));
  await lab.screenshot({ path: `${shotDir}/compare-epsg-zone-light.png` });

  // Capture 2b: Geographic coordinates card expanded below paragraph
  await lab.locator('.gis-coords-badge').first().click();
  const coordsCard = lab.locator('.gis-coords-card');
  await coordsCard.waitFor({ timeout: 3000 });
  const coordsText = await coordsCard.innerText();
  assert.ok(coordsText.includes('39°54′15.1″N'));
  assert.ok(coordsText.includes('[116.4074, 39.9042]'));
  await lab.screenshot({ path: `${shotDir}/compare-coords-light.png` });

  // Capture 3: Dark mode overview with EPSG:3857 distortion schematic + formula variable strip
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await lab.locator('.gis-epsg-badge', { hasText: 'EPSG:3857' }).first().click();
  await card.waitFor({ timeout: 3000 });
  assert.ok((await card.innerText()).includes('4× 放大'));
  await lab.screenshot({ path: `${shotDir}/compare-wide-dark.png` });

  // Verify Esc closes only the EPSG card
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'hidden', timeout: 3000 });
  assert.equal(await lab.isVisible(), true);

  // Capture 4: Narrow sidebar (366px) light mode
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'light';
  });
  await button('工作台宽度').click();
  await button('看全文').click();
  await lab.locator('.gis-epsg-badge', { hasText: 'EPSG:4527' }).first().click();
  await card.waitFor({ timeout: 3000 });
  const previewOverflow = await lab
    .locator('.reply-lab-preview .studio-msg')
    .evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  assert.equal(previewOverflow, false, 'Narrow sidebar must not overflow horizontally');
  await lab.screenshot({ path: `${shotDir}/compare-narrow-light.png` });

  // Capture 5: 390px mobile viewport verification (formula vars + 5-col scrollable table + EPSG card)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press('Escape');
  await card.waitFor({ state: 'hidden', timeout: 3000 });
  const mobileDialogOverflow = await lab.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  assert.equal(mobileDialogOverflow, false, '390px mobile dialog must not overflow horizontally');
  await page.screenshot({ path: `${shotDir}/compare-mobile-light.png` });

  assert.deepEqual(errors, [], `Unexpected console/page errors: ${errors.join('; ')}`);
  console.log('PASS: Refined flat GIS blocks verification & screenshots saved to', shotDir);
} finally {
  await browser.close();
  await server.close();
}
