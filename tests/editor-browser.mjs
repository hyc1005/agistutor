import { expect } from '@playwright/test';
import { base, camera, launch, report, waitMap } from './helpers.mjs';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(12000);
page.setDefaultNavigationTimeout(25000);
const mark = (label) => console.log(`· ${label}`);

const buildings = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'b1', properties: { name: '甲楼' }, geometry: { type: 'Polygon', coordinates: [[[116.3, 39.9], [116.3006, 39.9], [116.3006, 39.9006], [116.3, 39.9006], [116.3, 39.9]]] } },
    { type: 'Feature', id: 'b2', properties: { name: '乙楼' }, geometry: { type: 'Polygon', coordinates: [[[116.3012, 39.9], [116.3017, 39.9], [116.3017, 39.9005], [116.3012, 39.9005], [116.3012, 39.9]]] } },
  ],
};
const sites = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'p1', properties: { name: '饮水点' }, geometry: { type: 'Point', coordinates: [116.3002, 39.9002] } },
    { type: 'Feature', id: 'p2', properties: { name: '车棚' }, geometry: { type: 'Point', coordinates: [116.3014, 39.9002] } },
  ],
};

const upload = (name, data) => ({ name, mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(data)) });

try {
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '创建课程' }).click();
  await page.locator('label:has-text("GeoJSON 文件") input[type=file]').setInputFiles([upload('buildings.geojson', buildings), upload('sites.geojson', sites)]);
  await expect(page.locator('.data-layer')).toHaveCount(2, { timeout: 15000 });
  mark('files read');
  await page.getByLabel('课程名称').fill('校园设施分布');
  await page.getByLabel('数据来源与署名').fill('教学用合成数据，非真实位置。');
  await expect(page.locator('.data-layer').nth(0)).toContainText('Polygon · 2 个要素');
  await expect(page.locator('.data-layer').nth(1)).toContainText('Point · 2 个要素');

  // 重复上传同一文件不会新增图层
  await page.locator('label:has-text("GeoJSON 文件") input[type=file]').setInputFiles([upload('buildings.geojson', buildings)]);
  await page.waitForTimeout(300);
  await expect(page.locator('.data-layer')).toHaveCount(2);

  await page.getByRole('button', { name: '下一步' }).click();
  mark('step 2');
  await page.getByRole('button', { name: /添加讲解步骤|\+ 步骤/ }).click();
  await page.getByLabel('导航短标题').fill('看整体');
  await page.getByLabel('讲解标题').fill('先看整体范围');
  await page.getByLabel('正文').fill('两个图层分别是建筑面和设施点。');
  await waitMap(page);
  mark('scene map ready');
  await page.screenshot({ path: '.verification/editor-scene-created.png' });

  // 文字编辑不重建地图、不重置视野
  const canvasHandle = await page.locator('.editor-preview .maplibregl-canvas').elementHandle();
  const cameraBefore = await page.locator('.editor-preview .map-canvas').evaluate((node) => node.dataset.camera);
  await page.getByLabel('观察提示').fill('注意两栋建筑与两个设施的位置。');
  await page.waitForTimeout(500);
  const sameCanvas = canvasHandle ? await canvasHandle.evaluate((node) => node === document.querySelector('.editor-preview .maplibregl-canvas')) : false;
  const cameraAfter = await page.locator('.editor-preview .map-canvas').evaluate((node) => node.dataset.camera);
  expect(sameCanvas).toBe(true);
  expect(cameraAfter).toBe(cameraBefore);

  // 保存视野后切走再切回，镜头一致
  await page.getByRole('button', { name: '选取重点对象' }).click();
  await page.locator('.editor-preview .maplibregl-canvas').click({ position: { x: 120, y: 120 } });
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: '结束选取重点对象' }).click();
  mark('focus added');
  await page.getByRole('button', { name: '保存当前讲解视野' }).click();
  await page.waitForTimeout(500);
  const savedCamera = await page.locator('.editor-preview .map-canvas').evaluate((node) => node.dataset.camera);
  await page.getByRole('button', { name: /添加讲解步骤|\+ 步骤/ }).click();
  await page.getByRole('button', { name: '1. 看整体' }).click();
  await page.waitForTimeout(900);
  const restoredCamera = await page.locator('.editor-preview .map-canvas').evaluate((node) => node.dataset.camera);
  expect(restoredCamera).toBe(savedCamera);
  await page.locator('.scene-tab').nth(1).getByRole('button', { name: '删除' }).click();
  await expect(page.locator('.scene-tab')).toHaveCount(1);
  console.log('saved and restored camera:', savedCamera);

  // 教学表格配置
  await page.getByLabel('在本步骤显示教学属性表').check();
  await expect(page.locator('.table-config')).toBeVisible();
  await page.locator('.table-config .scroll-box').first().getByText('甲楼').click();
  await page.locator('.table-config .scroll-box').nth(1).getByText('name').click();
  await page.waitForTimeout(300);
  await expect(page.locator('.editor-preview .scene-table tbody tr')).toHaveCount(1);
  await page.screenshot({ path: '.verification/editor-scene-table.png' });

  await page.getByRole('button', { name: '下一步' }).click();
  mark('table configured');
  await page.getByRole('button', { name: /添加实操关卡|\+ 关卡/ }).click();
  await page.getByLabel('任务标题').fill('打开设施图层');
  await page.getByLabel('任务正文').fill('设施图层进入时是隐藏的。');
  await page.getByRole('button', { name: '添加提示' }).click();
  await page.getByLabel('提示 1').fill('在图层列表中勾选设施。');
  await page.locator('.editor-panel .layer-row').filter({ hasText: 'sites' }).getByLabel('初始显示').uncheck();
  await page.getByRole('button', { name: '设为本关初始视野' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('.editor-panel')).toContainText('米/像素');
  await page.getByRole('button', { name: '任务卡', exact: true }).click();
  await page.getByRole('button', { name: '查看操作提示' }).click();
  await expect(page.locator('.preview-task .hints')).toContainText('在图层列表中勾选设施。');
  await page.screenshot({ path: '.verification/editor-stage-task.png' });

  mark('stage configured');
  await page.getByRole('button', { name: '下一步' }).click();
  await expect(page.locator('.problem')).toHaveCount(0);
  await page.getByRole('button', { name: '从头预览讲解' }).click();
  await waitMap(page);
  await page.screenshot({ path: '.verification/editor-review-preview.png' });

  // JSON 双向同步
  await page.getByRole('button', { name: '展开高级 JSON' }).click();
  const json = page.getByLabel('课程配置 JSON');
  const parsed = JSON.parse(await json.inputValue());
  expect(parsed.stages[0].hints).toEqual(['在图层列表中勾选设施。']);
  parsed.title = '校园设施分布（修订）';
  await json.fill(JSON.stringify(parsed, null, 2));
  await page.waitForTimeout(400);
  await expect(page.locator('.editor-top h1')).toHaveText('校园设施分布（修订）');
  await json.fill('{ "version": 1, "title":');
  await page.waitForTimeout(350);
  await expect(page.locator('.json-panel .feedback')).toBeVisible();
  await expect(page.locator('.editor-fieldset')).toHaveAttribute('disabled', '');
  await page.getByRole('button', { name: '恢复上次有效配置' }).click();
  await page.waitForTimeout(300);
  await expect(page.locator('.editor-top h1')).toHaveText('校园设施分布（修订）');

  // 保存并按学生端核验
  mark('review ready');
  await page.getByRole('button', { name: '保存到课程目录' }).click();
  await expect(page.getByRole('link', { name: '打开课程' })).toBeVisible();
  const href = await page.getByRole('link', { name: '打开课程' }).getAttribute('href');
  await page.screenshot({ path: '.verification/editor-saved.png' });

  mark('saved '+href);
  await page.goto(`${base}/${href}`, { waitUntil: 'networkidle' });
  await waitMap(page);
  await expect(page.locator('.scene-list button')).toHaveCount(1);
  await expect(page.locator('.scene-table tbody tr')).toHaveCount(1);
  await expect(page.getByRole('button', { name: '进入实验' })).toBeVisible();
  const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('agistutor:custom-courses:v1') ?? '[]'));
  expect(persisted.at(-1).scenes[0].table.featureIds).toEqual(['b1']);
  expect(persisted.at(-1).stages[0].view.metersPerPixel).toBeGreaterThan(0);
  await page.screenshot({ path: '.verification/custom-course-learn.png' });

  // 进度写入后刷新仍停在同一场景
  await page.locator('.scene-list button').first().click();
  await page.reload({ waitUntil: 'networkidle' });
  await waitMap(page);
  await expect(page.locator('.scene-list button[aria-current="step"]')).toHaveCount(1);
} catch (problem) {
  errors.push(`script: ${problem instanceof Error ? problem.message.split('\n').slice(0, 3).join(' | ') : String(problem)}`);
}

// 保存失败时保留草稿
try {
  const quota = await launch({ width: 1280, height: 900 });
  await quota.page.addInitScript(() => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (String(key).includes('custom-courses')) throw new DOMException('quota', 'QuotaExceededError');
      return original.call(this, key, value);
    };
  });
  await quota.page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await quota.page.getByRole('button', { name: '创建课程' }).click();
  await quota.page.getByRole('button', { name: '使用示例课程' }).click();
  for (let index = 0; index < 3; index += 1) await quota.page.getByRole('button', { name: '下一步' }).click();
  await quota.page.getByRole('button', { name: '保存到课程目录' }).click();
  await expect(quota.page.getByText('浏览器本地存储不足')).toBeVisible();
  await expect(quota.page.locator('.editor-top h1')).toHaveText('认识校园设施（示例）');
  await quota.page.locator('.editor-steps button').first().click();
  await expect(quota.page.getByLabel('课程名称')).toHaveValue('认识校园设施（示例）');
  quota.errors.forEach((error) => errors.push(`quota: ${error}`));
  await quota.browser.close();
} catch (problem) {
  errors.push(`quota: ${problem instanceof Error ? problem.message.split('\n')[0] : String(problem)}`);
}

report(errors);
await browser.close();
