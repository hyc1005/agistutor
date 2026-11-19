import { expect } from '@playwright/test';
import { base, camera, launch, report, step, waitMap } from './helpers.mjs';

const { browser, page, errors } = await launch();

async function openLesson() {
  await page.goto(`${base}/#/learn/building-area`, { waitUntil: 'networkidle' });
  await expect(page.locator('.map-canvas')).toHaveAttribute('data-camera', /.+/, { timeout: 25000 });
  await waitMap(page);
}

try {
  // 1. 三个场景视觉状态与教学表格
  await openLesson();
  await page.screenshot({ path: '.verification/lesson2-scene1.png' });
  const first = await camera(page);
  const canvasHandle = await page.locator('.maplibregl-canvas').elementHandle();
  await step(page, 1);
  await expect(page.locator('.scene-table tbody tr')).toHaveCount(2);
  await expect(page.locator('.scene-table-head')).toContainText('教学属性示意');
  await expect(page.locator('.scene-table th')).toHaveText(['记录', 'name']);
  await page.screenshot({ path: '.verification/lesson2-scene2.png' });
  const second = await camera(page);

  await step(page, 2);
  await expect(page.locator('.scene-table th')).toHaveText(['记录', 'name', '面积（km²）']);
  await expect(page.locator('.scene-table td.is-pending').first()).toHaveText('待计算');
  await page.screenshot({ path: '.verification/lesson2-scene3.png' });
  const third = await camera(page);

  expect(first).toBe(second);
  expect(second).toBe(third);
  console.log('camera unchanged across three scenes:', first);

  // 2. 切步骤不重建 MapLibre 实例
  const sameCanvas = canvasHandle ? await canvasHandle.evaluate((node) => node === document.querySelector('.maplibregl-canvas')) : false;
  expect(sameCanvas).toBe(true);
  console.log('same canvas node:', sameCanvas);

  // 3. 表格行与地图对象联动
  await page.locator('.scene-table tbody tr').nth(0).click();
  await expect(page.locator('.scene-table tbody tr[aria-selected="true"]')).toHaveCount(1);
  const label = await page.locator('.building-map-label').first().boundingBox();
  if (label) {
    await page.mouse.click(label.x + label.width / 2, label.y + label.height + 26);
    await page.waitForTimeout(400);
  }
  const selected = await page.locator('.scene-table tbody tr[aria-selected="true"]').innerText();
  console.log('selected row after map click:', selected.replace(/\n/g, ' | '));

  // 4. 快速连续切换以最后一次为准
  await openLesson();
  await page.locator('.scene-list button').nth(0).click();
  await page.locator('.scene-list button').nth(1).click();
  await page.locator('.scene-list button').nth(2).click();
  await page.waitForTimeout(1200);
  await expect(page.locator('.map-canvas')).toHaveAttribute('data-scene', 'area');
  await expect(page.locator('.scene-table th')).toHaveCount(3);

  // 5. 拖动中断相机动画（第一课步骤 0 → 1）
  await page.goto(`${base}/#/learn`, { waitUntil: 'networkidle' });
  await waitMap(page);
  // 先记录正常切换后的目标镜头。
  await page.locator('.scene-list button').nth(0).click();
  await page.waitForTimeout(1000);
  await page.locator('.scene-list button').nth(1).click();
  await page.waitForTimeout(1200);
  const target = await camera(page);

  let dragged = '';
  for (let attempt = 0; attempt < 3 && (dragged === target || !dragged); attempt += 1) {
    await page.locator('.scene-list button').nth(0).click();
    await page.waitForTimeout(1000);
    await page.locator('.scene-list button').nth(1).click();
    await page.waitForTimeout(80);
    const box = await page.locator('.maplibregl-canvas').boundingBox();
    if (!box) break;
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6 + 160, box.y + box.height * 0.4 + 60, { steps: 10 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
    await expect.poll(async () => (await camera(page)).length, { timeout: 5000 }).toBeGreaterThan(0);
    dragged = await camera(page);
  }
  console.log('dragged camera:', dragged, 'target camera:', target);
  expect(dragged).not.toBe('');
  expect(dragged).not.toBe(target);

  // 6. 第一课四个场景、图层勾选、进入实操按钮
  await page.locator('.scene-list button').nth(2).click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: '.verification/lesson1-scene3.png' });
  await page.locator('.scene-list button').nth(3).click();
  await page.waitForTimeout(1000);
  await expect(page.locator('.map-key')).toContainText('裁剪后保留的步道');
  await page.screenshot({ path: '.verification/lesson1-scene4.png' });
  await page.locator('.scene-list button').nth(1).click();
  await page.waitForTimeout(800);
  const layerBox = page.locator('.layer-controls input').first();
  await layerBox.uncheck();
  await page.waitForTimeout(300);
  const layers = await page.locator('.layer-controls input').evaluateAll((nodes) => nodes.map((node) => node.checked));
  expect(layers[0]).toBe(false);
  await page.locator('.scene-list button').nth(0).click();
  await page.waitForTimeout(800);
  await page.locator('.scene-list button').nth(1).click();
  await page.waitForTimeout(800);
  await expect(page.locator('.layer-controls input').first()).toBeChecked();
  await expect(page.getByRole('button', { name: /(?:进入|继续) RustGIS 实操/ })).toBeVisible();
} catch (problem) {
  errors.push(`script: ${problem instanceof Error ? problem.message.split('\n')[0] : String(problem)}`);
}

// 7. 减少动态效果：切换立即到位
try {
  const reduced = await launch({ width: 1280, height: 800 }, { reducedMotion: 'reduce' });
  await reduced.page.goto(`${base}/#/learn`, { waitUntil: 'networkidle' });
  await expect(reduced.page.locator('.map-canvas')).toHaveAttribute('data-camera', /.+/, { timeout: 25000 });
  const before = await camera(reduced.page);
  await reduced.page.locator('.scene-list button').nth(1).click();
  await reduced.page.waitForTimeout(150);
  const after = await camera(reduced.page);
  expect(after).not.toBe('');
  expect(after).not.toBe(before);
  console.log('reduced motion camera switched immediately:', before !== after);
  await reduced.page.screenshot({ path: '.verification/reduced-motion.png' });
  reduced.errors.forEach((error) => errors.push(`reduced: ${error}`));
  await reduced.browser.close();
} catch (problem) {
  errors.push(`reduced: ${problem instanceof Error ? problem.message.split('\n')[0] : String(problem)}`);
}

// 8. WebGL 不可用：备用地图随场景变化
try {
  const fallback = await launch({ width: 1280, height: 900 });
  await fallback.page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...args) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') return null;
      return original.call(this, type, ...args);
    };
  });
  await fallback.page.goto(`${base}/#/learn/building-area`, { waitUntil: 'networkidle' });
  await expect(fallback.page.locator('.map-fallback')).toBeVisible({ timeout: 25000 });
  await expect(fallback.page.locator('.map-fallback-badge')).toContainText('备用地图');
  await expect(fallback.page.getByRole('button', { name: '保存当前讲解视野' })).toHaveCount(0);
  await fallback.page.screenshot({ path: '.verification/fallback-scene1.png' });
  await fallback.page.locator('.scene-list button').nth(2).click();
  await fallback.page.waitForTimeout(400);
  await expect(fallback.page.locator('.scene-table th')).toHaveCount(3);
  await fallback.page.screenshot({ path: '.verification/fallback-scene3.png' });
  const rects = await fallback.page.locator('.map-fallback svg path[fill^="url"]').count();
  console.log('fallback hatch paths:', rects);
  fallback.errors.forEach((error) => errors.push(`fallback: ${error}`));
  await fallback.browser.close();
} catch (problem) {
  errors.push(`fallback: ${problem instanceof Error ? problem.message.split('\n')[0] : String(problem)}`);
}

report(errors);
await browser.close();
