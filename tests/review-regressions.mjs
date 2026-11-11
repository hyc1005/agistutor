import { expect } from '@playwright/test';
import { base, camera, launch, waitMap } from './helpers.mjs';

const { browser, context, page, errors } = await launch();
page.setDefaultTimeout(15000);

// Inspect the live renderer so assertions cover source data and registered images.
async function rendererState() {
  return page.locator('.map-canvas').first().evaluate((element) => {
    const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
    let fiber = element[fiberKey];
    while (fiber) {
      let hook = fiber.memoizedState;
      while (hook) {
        const map = hook.memoizedState?.current;
        if (typeof map?.getStyle === 'function') {
          window.reviewMap = map;
          return {
            sources: map.getStyle().sources,
            layers: map.getStyle().layers,
            hatch: map.hasImage('agistutor-hatch'),
            patternVisible: map.getLayoutProperty('focus.pattern', 'visibility'),
          };
        }
        hook = hook.next;
      }
      fiber = fiber.return;
    }
    throw new Error('Cannot inspect the mounted MapLibre renderer');
  });
}

async function next() {
  await page.locator('.editor-footer').getByRole('button', { name: '下一步', exact: true }).click();
}

try {
  await page.goto(`${base}/#/courses`);
  await page.getByRole('button', { name: '创建课程', exact: true }).click();
  await page.getByRole('link', { name: '← 课程目录' }).click();
  await expect(page.locator('.editor')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '创建课程', exact: true })).toBeVisible();

  await page.getByRole('button', { name: '创建课程', exact: true }).click();
  await page.getByRole('button', { name: '使用示例课程', exact: true }).click();
  await next();
  await waitMap(page);

  const canvas = await page.locator('.maplibregl-canvas').elementHandle();
  const box = await page.locator('.maplibregl-canvas').boundingBox();
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.35);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.45 + 110, box.y + box.height * 0.35 + 60, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(1100);
  const dragged = await camera(page);
  await page.getByLabel('讲解标题', { exact: true }).fill('改文字应保留手动视野');
  await page.waitForTimeout(1000);
  expect(await camera(page)).toBe(dragged);

  await page.getByRole('button', { name: '展开高级 JSON' }).click();
  const json = page.getByRole('textbox', { name: '课程配置 JSON' });
  const config = JSON.parse(await json.inputValue());
  const oldLongitude = config.layers[0].data.features[0].geometry.coordinates[0][0][0];
  for (const ring of config.layers[0].data.features[0].geometry.coordinates) {
    for (const coordinate of ring) coordinate[0] += 0.0002;
  }
  config.layers[0].data.features[0].properties.name = '更新后的教学楼';
  config.stages[0].reviewSceneId = 'scene-1';
  await json.fill(JSON.stringify(config, null, 2));
  await expect.poll(async () => (await rendererState()).sources['src.example-buildings'].data.features[0].geometry.coordinates[0][0][0])
    .toBeCloseTo(oldLongitude + 0.0002, 8);
  expect((await rendererState()).sources['src.example-buildings'].data.features[0].properties.name).toBe('更新后的教学楼');
  expect(await canvas.evaluate((node) => node === document.querySelector('.maplibregl-canvas'))).toBe(true);
  expect(await camera(page)).toBe(dragged);

  const state = await rendererState();
  const mapColor = state.layers.find((layer) => layer.id === 'base.example-sites.circle').paint['circle-color'];
  const legendColor = await page.locator('.map-key li').filter({ hasText: '示例设施' }).locator('i')
    .evaluate((node) => node.style.backgroundColor);
  const expectedColor = await page.evaluate((color) => {
    const element = document.createElement('i');
    element.style.backgroundColor = color;
    return element.style.backgroundColor;
  }, mapColor);
  expect(legendColor).toBe(expectedColor);

  await page.locator('.scene-tab').first().getByRole('button', { name: '删除', exact: true }).click();
  await expect(page.locator('.scene-tab')).toHaveCount(1);
  expect(JSON.parse(await json.inputValue()).stages[0].reviewSceneId).toBeUndefined();
  await next();
  await page.locator('.editor-steps button').nth(1).click();
  await expect(page.locator('.editor-steps button').nth(2)).toBeEnabled();

  await page.locator('.direct-lab summary').click();
  await page.getByRole('button', { name: '清空讲解步骤', exact: true }).click();
  await page.getByRole('button', { name: '确认清空讲解', exact: true }).click();
  await next();
  await next();
  await page.getByRole('button', { name: '保存到课程目录', exact: true }).click();
  await expect(page.getByRole('link', { name: '打开课程', exact: true })).toBeVisible();
  await page.getByRole('link', { name: '← 课程目录' }).click();
  await expect(page.locator('.course-row')).toHaveCount(1);
  await expect(page.locator('.course-row')).toContainText('认识校园设施');

  await page.goto(`${base}/#/learn/building-area`);
  await waitMap(page);
  await page.locator('.scene-list button').nth(1).click();
  await page.waitForTimeout(1000);
  const solidCanvas = await page.locator('.maplibregl-canvas').screenshot();
  const beforePattern = await camera(page);
  await page.locator('.scene-list button').nth(2).click();
  await page.waitForTimeout(1000);
  const patternedCanvas = await page.locator('.maplibregl-canvas').screenshot();
  expect(await camera(page)).toBe(beforePattern);
  expect((await rendererState()).hatch).toBe(true);
  expect((await rendererState()).patternVisible).toBe('visible');
  expect(patternedCanvas.equals(solidCanvas)).toBe(false);
  await page.screenshot({ path: '.verification/review-fixed-lesson2.png' });

  await page.goto(`${base}/#/learn`);
  await waitMap(page);
  await rendererState();
  await page.evaluate(() => {
    window.wheelZooms = [];
    window.wheelStart = window.reviewMap.getZoom();
    window.reviewMap.on('zoom', () => window.wheelZooms.push(window.reviewMap.getZoom()));
  });
  const wheelBox = await page.locator('.maplibregl-canvas').boundingBox();
  await page.mouse.move(wheelBox.x + wheelBox.width / 2, wheelBox.y + wheelBox.height / 2);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(700);
  const wheel = await page.evaluate(() => ({ start: window.wheelStart, values: window.wheelZooms }));
  expect(wheel.values.length).toBeGreaterThan(3);
  expect(wheel.values.at(-1) - wheel.start).toBeGreaterThan(0.23);
  await page.getByRole('button', { name: '回到本步骤视野' }).click();
  await page.locator('.scene-list button').nth(2).click();
  await page.waitForTimeout(1000);
  const bufferState = await rendererState();
  const bufferIndex = bufferState.layers.findIndex((layer) => layer.id === 'base.buffer.fill');
  for (const id of ['base.buildings.fill', 'base.paths.line', 'base.aed.circle']) {
    expect(bufferIndex).toBeLessThan(bufferState.layers.findIndex((layer) => layer.id === id));
  }
  expect(bufferState.layers[bufferIndex].paint['fill-opacity']).toBe(0.24);
  expect(bufferState.layers.find((layer) => layer.id === 'base.buffer.outline').paint['line-dasharray']).toEqual([2, 1.5]);
  await page.screenshot({ path: '.verification/buffer-under-layers.png' });

  const progressBeforePreview = await page.evaluate(() => localStorage.getItem('agistutor:uc-davis-central-v1:progress'));
  for (const [random, lesson, scene] of [[0.01, '01', 'locate'], [0.4, '01', 'buffer'], [0.99, '02', 'area']]) {
    const preview = await context.newPage();
    try {
      await preview.addInitScript((value) => {
        const originalRandom = Math.random;
        Math.random = () => new Error().stack?.includes('/src/main.tsx') ? value : originalRandom();
      }, random);
      await preview.goto(`${base}/#/`);
      await waitMap(preview);
      await expect(preview.locator('.sheet-caption')).toContainText(`课程 ${lesson}`);
      await expect(preview.locator('.map-canvas')).toHaveAttribute('data-scene', scene);
      await expect(preview.locator('.course-map .scene-table')).toHaveCount(0);
      const caption = await preview.locator('.sheet-caption').innerText();
      await preview.waitForTimeout(300);
      expect(await preview.locator('.sheet-caption').innerText()).toBe(caption);
      expect(await preview.evaluate(() => localStorage.getItem('agistutor:uc-davis-central-v1:progress'))).toBe(progressBeforePreview);
    } finally {
      await preview.close();
    }
  }
  expect(errors).toEqual([]);
  console.log('Review regressions passed: editor fixes, live rendering, continuous wheel zoom, buffer ordering and seeded random home previews.');
} finally {
  await browser.close();
}
