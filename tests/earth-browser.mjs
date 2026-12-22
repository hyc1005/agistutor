import { expect } from '@playwright/test';
import { launch, base, report } from './helpers.mjs';

const { browser, page, errors } = await launch({ width: 1440, height: 900 });
const click = text => page.getByText(text, { exact: true }).first().click();
const rail = page.locator('.studio-canvas');
const slider = page.getByRole('slider').first();
const snap = async name => {
  await expect(rail.locator('canvas')).toHaveCount(1);
  await page.waitForTimeout(350);
  const theme = await page.evaluate(() => document.documentElement.dataset.theme);
  await page.screenshot({ path: `.verification/earth-${theme}-${name}.png` });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
};

try {
  await page.goto(base + '/#/curriculum/earth');
  await expect(rail).toBeVisible();
  await snap('motion');
  // Pause motion for reproducible stills and check the static interaction paths.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const theme of ['light', 'dark']) {
    await page.reload();
    await expect(rail).toBeVisible();
    await page.evaluate(mode => document.documentElement.dataset.theme = mode, theme);
    await snap('water');
    await slider.press('Home');
    await expect(rail).toContainText('3,100');
    await snap('low');
    await slider.press('End');
    await expect(rail).toContainText('5,100');
    await snap('high');
    await click('生物圈');
    await expect(rail.locator('.earth-process')).toContainText('叶片蒸腾');
    await click('大气圈');
    await expect(rail.locator('.earth-process')).toContainText('抬升降水');
    await click('水圈');
    await expect(page.locator('.earth-water-bar')).toContainText('淡水 2.5%');
    await click('岩石圈表层');
    await expect(rail.locator('.earth-process')).toContainText('地下水补给');
    await snap('ground');
    await click('地球内部圈层');
    await snap('core');
    await click('古登堡面');
    await expect(page.locator('.earth-evidence')).toContainText('横波无法穿过液态外核');
    await snap('boundary');
    await click('岩浆与三大岩转化');
    await snap('magma');
    const sample = i => page.locator('.geo-flow button').nth(i).click();
    await page.locator('.geo-flow g[role=button]').first().press('Enter');
    await expect(page.locator('.geo-history')).toHaveText('岩浆 → 岩浆岩');
    await snap('igneous');
    await expect(page.locator('.specimen-preview-thumb img')).toHaveAttribute('src', /basalt-320\.webp$/);
    // Verify SpecimenPreview lightbox opens, reports Agent context, toggles 2x zoom, and clears on Escape
    await page.locator('.specimen-preview-card').click();
    await expect(page.locator('.specimen-lightbox-panel')).toBeVisible();
    await expect.poll(() => page.locator('.specimen-lightbox-stage img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    const ctxOpen = await page.evaluate(() => window.__AGIS_AGENT_CONTEXT__);
    expect(ctxOpen?.courseId).toBe('earth');
    expect(ctxOpen?.chapterId).toBe('rocks');
    expect(ctxOpen?.activeMedia?.id).toBe('rock-basalt');
    expect(ctxOpen?.activeMedia?.zoomed).toBe(false);
    await click('放大纹理 2×');
    const ctxZoomed = await page.evaluate(() => window.__AGIS_AGENT_CONTEXT__);
    expect(ctxZoomed?.activeMedia?.zoomed).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.specimen-lightbox-panel')).toHaveCount(0);
    const ctxClosed = await page.evaluate(() => window.__AGIS_AGENT_CONTEXT__);
    expect(ctxClosed?.activeMedia).toBeNull();
    await sample(4);
    await expect(rail.locator('.studio-mission')).toHaveClass(/is-done/);
    await snap('direct');
    await sample(0);
    await expect(page.locator('.geo-history')).toContainText('变质岩 → 岩浆');
    await sample(1);
    await sample(2);
    await snap('sediment');
    await sample(3);
    await snap('limestone');
    await sample(4);
    await snap('marble');
    await click('板块俯冲与动力');
    await snap('globe');
    const filters = page.locator('.earth-filters summary');
    await expect(page.getByText('汇聚俯冲带', { exact: true })).toBeHidden();
    await filters.click();
    await click('汇聚俯冲带');
    await expect(filters).toContainText('已调整');
    await expect(rail.locator('.studio-mission')).not.toHaveClass(/is-done/);
    await snap('convergent');
    await click('隐藏边界线');
    await expect(page.getByText('显示边界线')).toBeVisible();
    await snap('noborders');
    await click('安第斯俯冲');
    await snap('arc');
    await slider.press('Home');
    await snap('trench');
    await slider.press('End');
    await snap('andes');
    await click('喜马拉雅碰撞');
    await snap('today');
    await slider.press('Home');
    await snap('70Ma');
    for (const [value, ma] of [[36,50],[55,35],[81,15]]) {
      let count = value - Number(await slider.getAttribute('aria-valuenow'));
      while (count >= 5) { await slider.press('PageUp'); count -= 5; }
      while (count-- > 0) await slider.press('ArrowRight');
      await expect(rail.locator('.geo-meter')).toContainText(String(ma));
      await snap(ma + 'Ma');
    }
  }
  // Verify desktop chapter-switching height stability (<= 2px drift) & right-column zero overflow across chapters 01-05
  const measureLayout = () => page.evaluate(() => {
    const canvasEl = document.querySelector('.studio-canvas');
    const sideEl = document.querySelector('.studio-side');
    const readoutEl = document.querySelector('.chapter-readout');
    return {
      canvas: Math.round(canvasEl?.getBoundingClientRect().height ?? 0),
      side: Math.round(sideEl?.getBoundingClientRect().height ?? 0),
      sideOverflow: sideEl ? Math.round(sideEl.scrollHeight - sideEl.clientHeight) : 0,
      readoutOverflow: readoutEl ? Math.round(readoutEl.scrollHeight - readoutEl.clientHeight) : 0,
    };
  });
  const layouts = [];
  for (const label of ['地球外部圈层', '地球内部圈层', '岩浆与三大岩转化', '板块俯冲与动力', '地质年代']) {
    await click(label);
    await page.waitForTimeout(220);
    layouts.push({ label, ...(await measureLayout()) });
  }
  const canvasH = layouts.map(h => h.canvas);
  const sideH = layouts.map(h => h.side);
  expect(Math.max(...canvasH) - Math.min(...canvasH)).toBeLessThanOrEqual(2);
  expect(Math.max(...sideH) - Math.min(...sideH)).toBeLessThanOrEqual(2);
  for (const item of layouts) {
    expect(item.sideOverflow, `${item.label} .studio-side overflow`).toBeLessThanOrEqual(2);
    expect(item.readoutOverflow, `${item.label} .chapter-readout overflow`).toBeLessThanOrEqual(2);
  }

  // Verify extension visual plates media height parity (<= 2px) & >= 13px actual rendered font size (HTML + scaled SVG)
  const plateAudit = await page.evaluate(() => {
    const mediaHeights = [...document.querySelectorAll('.editorial-plate-media')].map(el =>
      Math.round(el.getBoundingClientRect().height),
    );
    const tinyTexts = [];
    const roots = [document.querySelector('.studio-deck'), document.querySelector('.visual-cards-section')].filter(Boolean);
    for (const root of roots) {
      for (const el of root.querySelectorAll('p, span, strong, em, li, button, h2, h3, text')) {
        const text = (el.textContent ?? '').trim();
        if (!text) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.visibility === 'hidden' || style.opacity === '0') continue;
        let px = parseFloat(style.fontSize);
        if (el.tagName.toLowerCase() === 'text' && typeof el.getScreenCTM === 'function') {
          const ctm = el.getScreenCTM();
          if (ctm) px *= Math.hypot(ctm.a, ctm.b);
        }
        if (px < 12.5) {
          tinyTexts.push({ tag: el.tagName.toLowerCase(), text: text.slice(0, 24), px: Number(px.toFixed(1)) });
        }
      }
    }
    return { mediaHeights, tinyTexts };
  });
  expect(plateAudit.mediaHeights.length).toBeGreaterThanOrEqual(2);
  expect(Math.max(...plateAudit.mediaHeights) - Math.min(...plateAudit.mediaHeights)).toBeLessThanOrEqual(2);
  expect(plateAudit.tinyTexts, `Found <12.5px rendered text: ${JSON.stringify(plateAudit.tinyTexts)}`).toEqual([]);

  // Verify StrataLawsPlate TactileSlider continuous evolution works cleanly
  const strataSlider = page.locator('.visual-cards-section [role="slider"]').first();
  await strataSlider.press('Home');
  await expect(page.locator('.visual-cards-section')).toContainText('① 沉积并倾斜');
  await strataSlider.press('End');
  await expect(page.locator('.visual-cards-section')).toContainText('水平新覆层');

  await click('地质年代');
  // Exercise the fallback before a group gallery or a hover warms the image cache.
  await page.route('**/geo-time/03b-permian-768.webp', route => route.abort());
  await page.reload();
  await click('地质年代');
  const periods = page.locator('.earth-ics-row');
  const painting = page.locator('.earth-era-hero img');
  await expect(periods).toHaveCount(13);
  await periods.filter({ hasText: '二叠纪' }).click();
  await expect(painting).toHaveAttribute('src', /03b-permian\.jpg$/);
  await page.unroute('**/geo-time/03b-permian-768.webp');
  const pictures = new Set();
  for (const row of await periods.all()) {
    await row.click();
    const period = await row.locator('strong').innerText();
    await expect(painting).toHaveAttribute('alt', new RegExp('^' + period));
    await painting.evaluate(img => img.decode());
    await expect(painting).toHaveCSS('object-fit', 'contain');
    pictures.add(await painting.getAttribute('src'));
  }
  expect(pictures.size).toBe(13);
  const scale = page.locator('.earth-era-scale-bar');
  const fraction = await scale.evaluate(bar => bar.querySelector('i:last-of-type').getBoundingClientRect().width / bar.getBoundingClientRect().width);
  expect(fraction).toBeCloseTo(66 / 4567, 3);
  await page.locator('.earth-enlarge').click();
  const gallery = page.locator('.earth-time-dialog');
  await expect(gallery.locator('img')).toHaveAttribute('src', /01-stromatolite\.jpg$/);
  await gallery.getByText('问助教').click();
  await expect(gallery.getByRole('status')).toContainText('前寒武');
  const assistant = page.getByRole('dialog', { name: 'AI 地理助教' });
  await expect(assistant).toBeVisible();
  await assistant.locator('textarea').press('ArrowRight');
  await expect(gallery.locator('img')).toHaveAttribute('src', /01-stromatolite\.jpg$/);
  await assistant.getByRole('button', { name: '关闭', exact: true }).click();
  await expect(assistant).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(gallery.locator('img')).toHaveAttribute('src', /02-trilobite\.jpg$/);
  await page.keyboard.press('Escape');
  await expect(gallery).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__AGIS_AGENT_CONTEXT__.activeMedia)).toBeNull();
  for (const [label, count] of [['古生代', 6], ['中生代', 3], ['新生代', 3]]) {
    await page.locator('.earth-era-jumps button').filter({ hasText: label }).click();
    await expect(page.locator('.earth-ics-row[aria-pressed=true]')).toHaveCount(0);
    await expect(page.locator('.earth-ics-row[data-in-group=true]')).toHaveCount(count);
    await expect(page.locator('.earth-era-overview button')).toHaveCount(count);
    await page.locator('.earth-era-overview button').first().click();
    await expect(page.locator('.earth-up')).toContainText(label);
    await page.locator('.earth-up').click();
    await expect(page.locator('.earth-era-overview button')).toHaveCount(count);
  }
  await page.locator('.earth-era-jumps button').filter({ hasText: '前寒武纪' }).click();
  await periods.evaluateAll(rows => [3, 5, 8, 1].forEach(i => rows[i].click()));
  await expect(painting).toHaveAttribute('src', /neogene-768\.webp$/);
  for (const width of [1440, 1024, 980, 960, 778, 768, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await expect.poll(() => page.evaluate(() => {
      const viewport = document.querySelector('.earth-time .exhibit-frame-viewport').getBoundingClientRect();
      const contents = document.querySelector('.earth-ics-split').getBoundingClientRect();
      return Math.max(viewport.top - contents.top, contents.bottom - viewport.bottom,
        document.documentElement.scrollWidth - innerWidth);
    })).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.locator('.earth-ics-row').filter({ hasText: '二叠纪' }).click();
  await expect(page.locator('.earth-era-hero-caption')).toContainText('异齿龙');
  await expect(page.locator('.chapter-readout-metrics')).toContainText('占地球历史');
  await click('章节自测');
  for (const answer of ['太阳辐射', '地震横波', '变质岩由固态', '板块汇聚', '下部沉积并倾斜']) {
    await page.locator('.ex-quiz-option').filter({ hasText: answer }).click();
    await expect(page.locator('.ex-quiz-feedback')).toHaveClass(/is-correct/);
    await page.locator('.ex-quiz-feedback button.primary').click();
  }
  await expect(page.locator('.ex-quiz-score')).toHaveText('5 / 5');
  await click('地球外部圈层');

  await page.setViewportSize({ width: 390, height: 844 });
  for (const title of ['板块俯冲与动力','岩浆与三大岩转化','地球内部圈层','地球外部圈层']) {
    await click(title);
    await snap('mobile-' + title);
  }
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl2' ? null : original.call(this, type, ...args);
    };
  });
  await page.reload();
  await expect(page.locator('.geo-static img')).toBeVisible();
  await expect.poll(() => page.locator('.geo-static img').evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
  console.log('Earth stages passed in both themes, narrow layout and WebGL fallback.');
} finally {
  await browser.close();
  report(errors.filter(error => !error.includes('Error creating WebGL context')));
}
