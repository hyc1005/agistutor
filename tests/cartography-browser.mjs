import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';
const { browser, page, errors } = await launch();
try {
  await page.goto(`${base}/#/curriculum/cartography`);
  await expect(page.locator('.course-unit-details .concept-glossary-more')).toHaveCount(4);
  await expect(page.locator('.map-examples a')).toHaveCount(3);
  await page.getByRole('link', { name: '进入 RustGIS 实操（电脑）' }).click();
  const check = page.getByRole('button', { name: '检查这一步' });
  await expect(check).toBeEnabled({ timeout: 120000 });
  await check.click();
  await expect(page.locator('.feedback')).toContainText('教学 AED');
  await expect(page.locator('.task-card h1')).toHaveText('点要素：突出教学 AED');
  async function changeColor(y, name, property, initial) {
    // The native ribbon is drawn on a canvas and localizes after the test button becomes enabled.
    await page.waitForTimeout(1200);
    await page.mouse.click(120, y);
    await page.mouse.click(185, 50);
    await page.waitForTimeout(300);
    await page.mouse.click(580, 82);
    await page.waitForTimeout(300);
    await page.mouse.click(650, 445);
    await page.mouse.click(700, 220);
    await page.mouse.click(900, 500);
    await expect.poll(async () => page.evaluate(({name, property, initial}) => {
      const p = JSON.parse(localStorage.getItem('agistutor:cartography-symbols-v1:project') || 'null');
      const color = p?.maps[0].layers.find(l => l.name === name)?.renderer?.Single?.[property];
      return Array.isArray(color) && color.slice(0,3).join(',') !== initial;
    }, {name,property,initial}), { timeout: 10000, message: `Native color change for ${name}` }).toBe(true);
  }
  await changeColor(326, 'Training AED', 'fill', '194,55,83');
  await check.click();
  await expect(page.locator('.task-card h1')).toHaveText('线要素：表达校园步道');
  await check.click();
  await expect(page.locator('.feedback')).toContainText('校园步道线');
  await changeColor(356, 'Campus Paths', 'stroke', '87,115,193');
  await check.click();
  await expect(page.locator('.task-card h1')).toHaveText('面要素：表达建筑轮廓');
  await page.reload();
  await expect(check).toBeEnabled({ timeout: 120000 });
  await expect(page.locator('.task-card h1')).toHaveText('面要素：表达建筑轮廓');
  await check.click();
  await expect(page.locator('.feedback')).toContainText('校园建筑面');
  await changeColor(388, 'Campus Buildings', 'fill', '192,204,223');
  await check.click();
  await expect(page.locator('.task-card h1')).toHaveText('地图整饰：创建地图布局');
  await check.click();
  await expect(page.locator('.feedback')).toContainText('地图');
  await page.mouse.click(90,50);
  await page.mouse.click(85,90);
  await page.waitForTimeout(500);
  // Center of A4 in the current native New Layout menu.
  await page.mouse.click(110,305);
  await expect.poll(async () => page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('agistutor:cartography-symbols-v1:project') || 'null');
    return p?.layouts?.[0]?.elements?.length ?? 0;
  }), {timeout: 10000}).toBeGreaterThan(0);
  await check.click();
  await expect(page.locator('.task-card h1')).toHaveText('检查地图表达');
  await check.click();
  await expect(page.locator('.task-card h1')).toHaveText('地图符号练习');
  console.log('cartography gates and layout passed');
} catch (error) { errors.push(`script: ${error}`); }
finally { await browser.close(); report(errors); }
