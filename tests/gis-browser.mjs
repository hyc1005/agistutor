import { expect } from '@playwright/test';
import { launch, base, report } from './helpers.mjs';
import { mkdir } from 'node:fs/promises';

const shotRoot = process.env.GIS_SHOT_DIR ?? '.verification';
await mkdir(shotRoot, { recursive: true });

const { browser, page, errors } = await launch({ width: 1440, height: 900 });

const snap = async (name) => {
  await page.waitForTimeout(250);
  const theme = await page.evaluate(() => document.documentElement.dataset.theme || 'light');
  await page.screenshot({ path: `${shotRoot}/gis-${theme}-${name}.png`, fullPage: false });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);
};

const pill = (code) => page.locator('button.studio-pill').filter({ hasText: code }).first();

const measureStage = () =>
  page.evaluate(() => {
    const canvas = document.querySelector('.studio-canvas');
    const side = document.querySelector('.studio-side');
    if (!canvas || !side) return { canvas: 0, side: 0 };
    return {
      canvas: Math.round(canvas.getBoundingClientRect().height),
      side: Math.round(side.getBoundingClientRect().height),
    };
  });

try {
  await page.goto(base + '/#/curriculum/gis');
  await expect(page.locator('[data-agent-course="gis"]')).toBeVisible({ timeout: 20000 });
  await expect(page.getByText('GIS 组成与空间数据')).toBeVisible();

  const canvasHeights = [];
  const sideHeights = [];
  for (const code of ['01', '02', '03', '04', '05']) {
    await pill(code).click();
    await page.waitForTimeout(320);
    const h = await measureStage();
    canvasHeights.push(h.canvas);
    sideHeights.push(h.side);
  }
  expect(Math.max(...canvasHeights) - Math.min(...canvasHeights)).toBeLessThanOrEqual(2);
  expect(Math.max(...sideHeights) - Math.min(...sideHeights)).toBeLessThanOrEqual(2);

  await pill('02').click();
  await page.getByRole('button', { name: '面', exact: true }).click();
  await page.getByRole('button', { name: /显示拓扑示意|隐藏拓扑示意/ }).click();
  await expect(page.locator('.studio-canvas')).toContainText('邻接');

  await pill('03').click();
  const slider = page.getByRole('slider').first();
  await expect(slider).toBeVisible();
  await slider.press('End');
  await expect(page.locator('.chapter-readout')).toContainText('20 m');

  await pill('04').click();
  await page.getByRole('button', { name: /Intersects/ }).click();
  await expect(page.locator('.gis-attr-table')).toBeVisible();

  await pill('05').click();
  // 默认已显示求交结果；先取消再执行，确认按钮仍可切换
  await expect(page.locator('.studio-canvas')).toContainText('叠加命中');
  await page.getByRole('button', { name: /取消求交高亮/ }).click();
  await page.getByRole('button', { name: /执行叠加求交/ }).click();
  await expect(page.locator('.studio-canvas')).toContainText('高亮');

  await snap('structure');

  for (const theme of ['light', 'dark']) {
    await page.evaluate((mode) => { document.documentElement.dataset.theme = mode; }, theme);
    await pill('01').click();
    await snap('ch01');
  }

  // Scroll plates into view
  await page.locator('.editorial-plate').first().scrollIntoViewIfNeeded();
  const plates = page.locator('.editorial-plate');
  await expect(plates).toHaveCount(2);
  const plateMediaH = await plates.evaluateAll((els) =>
    els.map((e) => Math.round(e.querySelector('.editorial-plate-media')?.getBoundingClientRect().height || 0)),
  );
  expect(Math.abs(plateMediaH[0] - plateMediaH[1])).toBeLessThanOrEqual(2);

  await expect(page.getByRole('link', { name: /建筑占地|实操/ }).first()).toBeVisible();

  await pill('06').click();
  await expect(page.locator('.ex-quiz')).toBeVisible();
  await page.getByRole('button', { name: /位置（几何）与属性/ }).click();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });
  await pill('01').click();
  await snap('phone');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(2);

  console.log('GIS BROWSER PASSED', { canvasHeights, sideHeights, plateMediaH });
} finally {
  report(errors);
  await browser.close();
}
