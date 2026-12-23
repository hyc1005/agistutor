import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createServer } from 'vite';
import { launch } from './helpers.mjs';

if (!process.env.AGIS_LOCAL_KB_DIR) {
  console.error('AGIS_LOCAL_KB_DIR must point to the private knowledge-base kb/ directory');
  process.exit(2);
}
const shotDir = '.verification/p2-kb';
fs.mkdirSync(shotDir, { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1440, height: 960 });

try {
  const base = server.resolvedUrls.local[0];
  await page.route('**/*', (route) =>
    route.request().url().startsWith(base) ? route.continue() : route.abort(),
  );
  await page.goto(base + '#/studio', { waitUntil: 'domcontentloaded' });

  const api = await page.evaluate(async () => {
    const good = await fetch('/api/local-kb/glossary.v1.json');
    const relations = await fetch('/api/local-kb/relations.v1.json');
    const relationsJson = await relations.json();
    const denied = await fetch('/api/local-kb/package.json');
    const text = await good.text();
    return {
      good: good.status, relStatus: relations.status, relCount: relationsJson.relations?.length,
      denied: denied.status, bytes: text.length, hasDEM: text.includes('term-dem'),
    };
  });
  assert.equal(api.good, 200, 'dev-only KB endpoint should serve glossary JSON');
  assert.equal(api.relStatus, 200, 'dev-only KB endpoint should serve relations JSON');
  assert.equal(api.relCount, 29, 'browser should receive all 29 relations');
  assert.equal(api.denied, 404, 'dev-only KB endpoint must allowlist filenames only');
  assert.ok(api.bytes > 10000 && api.hasDEM, 'served glossary must be the real local KB');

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

  // Positive sample: four first-occurrence glossary triggers and one source marker.
  await chooseSample('知识库术语与引用（本地）');
  await button('看全文').click();
  await lab.locator('[aria-busy="false"]').waitFor({ timeout: 10000 });
  await lab.locator('.gis-glossary-badge').first().waitFor({ timeout: 5000 });
  const badgeTexts = await lab.locator('.gis-glossary-badge').allInnerTexts();
  assert.deepEqual(badgeTexts, ['数字高程模型', '坡度', '坡向', 'D8 流向']);
  assert.equal(await lab.locator('.gis-citation-badge').count(), 1);
  assert.equal(await lab.locator('.gis-citation-repeat').count(), 0);

  const demBadge = lab.locator('.gis-glossary-badge', { hasText: '数字高程模型' }).first();
  await demBadge.click();
  const glossaryCard = lab.locator('.gis-glossary-card');
  await glossaryCard.waitFor({ timeout: 3000 });
  assert.equal(await lab.locator('p .gis-glossary-card').count(), 0, 'expanded glossary card must live below the paragraph');
  const glossaryText = await glossaryCard.innerText();
  assert.ok(glossaryText.includes('用规则格网记录地表高程的栅格数据'));
  assert.ok(glossaryText.includes('易混提示'));
  assert.ok(glossaryText.includes('AGISTutor 互动地理信息课程'));
  assert.equal(await glossaryCard.locator('a.gis-citation-link').getAttribute('href'), '#/curriculum/web3d');
  assert.ok(glossaryText.includes('后续术语'));
  assert.deepEqual(await glossaryCard.locator('.gis-glossary-rel-chip').allInnerTexts(), ['坡度', '坡向']);
  await lab.screenshot({ path: shotDir + '/glossary-card-light.png' });

  const citationBadge = lab.locator('.gis-citation-badge').first();
  await citationBadge.click();
  const citationCard = lab.locator('.gis-citation-card');
  await citationCard.waitFor({ timeout: 3000 });
  const citationText = await citationCard.innerText();
  assert.ok(citationText.includes('引用来源'));
  assert.ok(citationText.includes('三维地理信息系统'));
  assert.ok(citationText.includes('课程概览'));
  assert.equal(await citationCard.locator('a.gis-citation-link').getAttribute('href'), '#/curriculum/web3d');
  assert.equal(await glossaryCard.count(), 0, 'opening a citation card should replace the previous active card');
  await page.screenshot({ path: shotDir + '/citation-card-light.png' });
  await page.keyboard.press('Escape');
  await citationCard.waitFor({ state: 'detached' });

  // Unknown citation and guard-negative terms must remain plain text.
  await chooseSample('知识库 guard 反例（本地）');
  await button('看全文').click();
  await lab.locator('[aria-busy="false"]').waitFor({ timeout: 10000 });
  await page.waitForTimeout(300);
  assert.equal(await lab.locator('.gis-glossary-badge').count(), 0, 'guard-negative sample must not produce glossary badges');
  assert.equal(await lab.locator('.gis-citation-badge').count(), 0, 'unknown citation marker must not render a citation badge');
  assert.ok((await lab.innerText()).includes('[[cite:cite-unknown]]'), 'unknown marker must remain literal');

  // Dark mode and narrow viewport smoke checks on the positive card.
  await chooseSample('知识库术语与引用（本地）');
  await button('看全文').click();
  await lab.locator('[aria-busy="false"]').waitFor({ timeout: 10000 });
  await lab.locator('.gis-glossary-badge').first().click();
  await lab.locator('.gis-glossary-card').waitFor({ timeout: 3000 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; });
  await lab.locator('.gis-glossary-card').waitFor({ timeout: 3000 });
  await lab.screenshot({ path: shotDir + '/glossary-card-dark.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await lab.locator('.gis-glossary-card').evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  assert.equal(overflow, false, '390px viewport must not overflow glossary card');
  await page.screenshot({ path: shotDir + '/glossary-card-mobile.png' });
  await page.keyboard.press('Escape');
  await lab.locator('.gis-glossary-card').waitFor({ state: 'detached' });

  // Incoming prerequisite and confusable relations are grouped differently.
  await lab.locator('.gis-glossary-badge', { hasText: '坡向' }).click();
  const aspectCard = lab.locator('.gis-glossary-card');
  await aspectCard.waitFor({ timeout: 3000 });
  const aspectLabels = await aspectCard.locator('.gis-glossary-rel-label').allInnerTexts();
  assert.ok(aspectLabels.includes('前置知识'), 'aspect card should show its prerequisite group');
  assert.ok(aspectLabels.includes('易混概念'), 'aspect card should show its confusable group');
  const aspectText = await aspectCard.innerText();
  assert.ok(aspectText.includes('数字高程模型'));
  assert.ok(aspectText.includes('坡度'));
  await page.keyboard.press('Escape');

  // A guard token may live outside a bold segment; block-level plain context should still let it match.
  await chooseSample('自定义');
  await lab.getByLabel('自定义 Markdown').fill('**地图投影**会产生等角变形。');
  await button('看全文').click();
  await lab.locator('[aria-busy="false"]').waitFor({ timeout: 10000 });
  await lab.locator('strong .gis-glossary-badge').waitFor({ timeout: 5000 });
  assert.deepEqual(await lab.locator('.gis-glossary-badge').allInnerTexts(), ['地图投影']);

  assert.deepEqual(errors, [], 'unexpected page errors: ' + errors.join('; '));
  console.log('PASS: local KB glossary/citation browser verification; screenshots in ' + shotDir);
} finally {
  await browser.close();
  await server.close();
}
