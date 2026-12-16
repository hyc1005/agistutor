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
    await click('岩石圈表层');
    await snap('ground');
    await click('地球内部圈层');
    await snap('core');
    await click('假设全固态地核');
    await snap('solid');
    await click('古登堡面');
    await snap('boundary');
    await click('岩浆与三大岩转化');
    await snap('magma');
    const sample = i => page.locator('.geo-flow button').nth(i).click();
    await page.locator('.geo-flow g[role=button]').first().press('Enter');
    await expect(page.locator('.geo-history')).toHaveText('岩浆 → 岩浆岩');
    await snap('igneous');
    await sample(4);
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
    await click('深源 >300 km');
    await snap('deep');
    await click('透视地幔：关');
    await snap('xray');
    await click('2.5D 造山剖面');
    await snap('arc');
    await slider.press('Home');
    await snap('trench');
    await slider.press('End');
    await snap('andes');
    await click('陆陆碰撞（喜马拉雅）');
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
  // Verify desktop chapter-switching height stability (<= 2px drift across chapters 01-05 and Ch.03 clicks)
  const measureHeight = () => page.evaluate(() => ({
    canvas: Math.round(document.querySelector('.studio-canvas')?.getBoundingClientRect().height ?? 0),
    side: Math.round(document.querySelector('.studio-side')?.getBoundingClientRect().height ?? 0),
  }));
  const heights = [];
  for (const label of ['地球外部圈层', '地球内部圈层', '岩浆与三大岩转化', '板块俯冲与动力', '地质年代']) {
    await click(label);
    await page.waitForTimeout(220);
    heights.push(await measureHeight());
  }
  const canvasH = heights.map(h => h.canvas);
  const sideH = heights.map(h => h.side);
  expect(Math.max(...canvasH) - Math.min(...canvasH)).toBeLessThanOrEqual(2);
  expect(Math.max(...sideH) - Math.min(...sideH)).toBeLessThanOrEqual(2);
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
