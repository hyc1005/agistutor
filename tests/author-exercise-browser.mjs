import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { base, launch, report, waitMap } from './helpers.mjs';
import { RIVERSIDE_GUIDE } from '../src/author-exercise.ts';

const queryTask = Object.fromEntries(RIVERSIDE_GUIDE[2].sections[1].blocks.find((block) => block.kind === 'fields').rows);

const FILES = [
  { filename: 'management-zones.geojson', label: '下载管理片区', path: 'public/data/author-exercises/riverside-inspection/management-zones.geojson', count: 2 },
  { filename: 'inspection-routes.geojson', label: '下载巡检路线', path: 'public/data/author-exercises/riverside-inspection/inspection-routes.geojson', count: 2 },
  { filename: 'inspection-sites.geojson', label: '下载巡检点', path: 'public/data/author-exercises/riverside-inspection/inspection-sites.geojson', count: 3 },
];
const ATTRIBUTION = '教学用合成公园巡检数据，非真实公园、设施或巡检记录。';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(15000);
page.setDefaultNavigationTimeout(30000);

async function rendererState() {
  return page.locator('.map-canvas').last().evaluate((element) => {
    const fiberKey = Object.keys(element).find((key) => key.startsWith('__reactFiber$'));
    let fiber = element[fiberKey];
    while (fiber) {
      let hook = fiber.memoizedState;
      while (hook) {
        const map = hook.memoizedState?.current;
        if (typeof map?.getStyle === 'function') {
          return {
            layerOrder: map.getStyle().layers.map((layer) => layer.id),
            layers: map.getStyle().layers,
            hatch: map.hasImage('agistutor-hatch'),
            patternVisible: map.getLayoutProperty('focus.pattern', 'visibility'),
            routeVisible: map.getLayoutProperty('base.layer-2.line', 'visibility'),
          };
        }
        hook = hook.next;
      }
      fiber = fiber.return;
    }
    throw new Error('Cannot inspect the mounted MapLibre renderer');
  });
}

async function openFocusList() {
  const details = page.locator('details.add-focus');
  if (!(await details.evaluate((node) => node.open))) await details.locator('summary').click();
}

async function openGuide() {
  const guide = page.locator('details.author-guide');
  if (!(await guide.evaluate((node) => node.open))) await guide.locator('summary').click();
  return guide;
}

async function closeGuide() {
  const guide = page.locator('details.author-guide');
  if (await guide.evaluate((node) => node.open)) await guide.locator('summary').click();
}

async function addHints(prefix, items) {
  for (let index = 0; index < items.length; index += 1) {
    await page.getByRole('button', { name: '添加提示', exact: true }).click();
    await page.getByLabel(`提示 ${index + 1}`).fill(items[index]);
  }
}

async function sceneLayerVisibility(name, checked) {
  const row = page.locator('.editor-panel .layer-toggle').filter({ hasText: name });
  const box = row.locator('.inline-check').filter({ hasText: '初始显示' }).locator('input');
  if (checked) await box.check();
  else await box.uncheck();
}

async function stageLayerVisibility(name, checked) {
  const row = page.locator('.editor-panel .layer-row').filter({ hasText: name }).last();
  const box = row.locator('.inline-check').filter({ hasText: '初始显示' }).locator('input');
  if (checked) await box.check();
  else await box.uncheck();
}

try {
  // 0. 指南与下载区：默认收起、链接可下载、不污染草稿与存储
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '创建课程', exact: true }).click();
  const guide = page.locator('details.author-guide');
  await expect(guide).toHaveCount(1);
  expect(await guide.evaluate((node) => node.open)).toBe(false);
  await expect(guide.locator('summary')).toContainText('第 1 步 · 数据');
  await expect(guide.locator('summary')).toContainText('滨河公园课程制作指南');

  const downloads = page.locator('details.exercise-downloads');
  expect(await downloads.evaluate((node) => node.open)).toBe(false);
  await downloads.locator('summary').click();
  await expect(downloads.locator('summary')).toHaveText('用另一组数据练习创建课程');
  await expect(downloads).toContainText('教学用合成公园巡检数据');
  await expect(downloads).toContainText('完成后，你将得到 3 个讲解步骤和 2 个实操关卡');
  await expect(downloads.locator('a[download]')).toHaveCount(3);
  await page.screenshot({ path: '.verification/exercise-downloads.png' });

  const downloaded = [];
  for (const file of FILES) {
    const link = downloads.locator(`a[download="${file.filename}"]`);
    await expect(link).toHaveText(file.label);
    const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
    expect(download.suggestedFilename()).toBe(file.filename);
    const path = await download.path();
    const buffer = readFileSync(path);
    const parsed = JSON.parse(buffer.toString('utf8'));
    expect(parsed.type).toBe('FeatureCollection');
    expect(parsed.features.length).toBe(file.count);
    expect(buffer.toString('utf8')).toBe(readFileSync(file.path, 'utf8'));
    downloaded.push({ ...file, buffer });
  }
  expect(page.url()).toContain('#/courses');
  const beforeCourses = await page.evaluate(() => localStorage.getItem('agistutor:custom-courses:v1'));
  expect(beforeCourses).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('agistutor:uc-davis-central-v1:progress'))).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('agistutor:building-area-v1:progress'))).toBeNull();
  console.log('downloads ok');

  // 指南展开不修改草稿
  await guide.locator('summary').click();
  await expect(guide.locator('.guide-section')).toHaveCount(5);
  await expect(guide).toContainText('滨河公园巡检入门');
  await expect(guide).toContainText('Point · 3、Polyline · 2、Polygon · 2');
  await closeGuide();

  // 1. 数据：按顺序逐个上传并改名
  const fileInput = page.locator('label:has-text("GeoJSON 文件") input[type=file]');
  for (const [index, file] of downloaded.entries()) {
    await fileInput.setInputFiles({ name: file.filename, mimeType: 'application/geo+json', buffer: file.buffer });
    await expect(page.locator('.data-layer')).toHaveCount(index + 1);
  }
  await page.locator('.data-layer input').nth(0).fill('管理片区');
  await page.locator('.data-layer input').nth(1).fill('巡检路线');
  await page.locator('.data-layer input').nth(2).fill('巡检点');
  await page.getByLabel('课程名称').fill('滨河公园巡检入门');
  await page.getByLabel('数据来源与署名').fill(ATTRIBUTION);
  await expect(page.locator('.data-layer').nth(0)).toContainText('Polygon · 2 个要素');
  await expect(page.locator('.data-layer').nth(1)).toContainText('Polyline · 2 个要素');
  await expect(page.locator('.data-layer').nth(2)).toContainText('Point · 3 个要素');
  await waitMap(page);
  await page.screenshot({ path: '.verification/exercise-data-preview.png' });
  const order = (await rendererState()).layerOrder;
  expect(order.indexOf('base.layer-1.fill')).toBeLessThan(order.indexOf('base.layer-2.line'));
  expect(order.indexOf('base.layer-2.line')).toBeLessThan(order.indexOf('base.layer-3.circle'));

  // 2. 场景 1
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await expect(guide.locator('summary')).toContainText('第 2 步 · 概念讲解');
  await expect(guide).toContainText('三个场景');
  await page.getByRole('button', { name: /添加讲解步骤|\+ 步骤/ }).click();
  await page.getByLabel('导航短标题').fill('看整体');
  await page.getByLabel('讲解标题').fill('巡检信息怎样放在一张地图上');
  await page.getByLabel('正文').fill('点表示巡检位置，线表示巡检路线，面表示管理片区。它们来自三个图层，可以分别显示或隐藏。');
  await page.getByLabel('本步骤的问题（会加粗显示）').fill('优先级最高的巡检点在哪里，它属于哪个管理片区？');
  await page.getByLabel('观察提示').fill('先找到左、右两个片区，再看路线怎样经过三个巡检点。');
  await expect(page.locator('.layer-toggle')).toHaveCount(3);
  await page.getByRole('button', { name: '适配本步骤数据范围' }).click();
  await page.waitForTimeout(1000);
  await expect(page.locator('.editor-step-note')).toContainText('本步内容完整');

  // 3. 场景 2
  await page.getByRole('button', { name: /添加讲解步骤|\+ 步骤/ }).click();
  await page.getByLabel('导航短标题').fill('查记录');
  await page.getByLabel('讲解标题').fill('一个巡检点对应一条问题记录');
  await page.getByLabel('正文').fill('巡检点的属性表记录保存名称、发现的问题和优先级。priority 的数值 3 在本练习中表示最高优先级。');
  await page.getByLabel('观察提示').fill('点击观景平台这条记录，确认地图高亮的是同一个巡检点。');
  await page.getByRole('button', { name: '适配本步骤数据范围' }).click();
  await page.waitForTimeout(900);
  await page.getByRole('button', { name: '保存当前讲解视野' }).click();
  await page.waitForTimeout(500);
  await openFocusList();
  await page.locator('details.add-focus label').filter({ hasText: '观景平台' }).locator('input').check();
  const focusRow = page.locator('.compact-list .layer-row').filter({ hasText: '观景平台' });
  await focusRow.getByText('显示标注').click();
  await focusRow.getByLabel('标注字段').selectOption('name');
  await page.getByLabel('在本步骤显示教学属性表').check();
  await page.getByLabel('表格图层').selectOption({ label: '巡检点' });
  const records = page.locator('.table-config .scroll-box').first();
  for (const name of ['西入口', '观景平台', '东侧休息区']) await records.getByText(name, { exact: true }).click();
  const fields = page.locator('.table-config .scroll-box').nth(1);
  for (const name of ['name', 'issue', 'priority']) await fields.getByText(name, { exact: true }).click();
  await expect(page.locator('.editor-preview .scene-table tbody tr')).toHaveCount(3);
  await page.screenshot({ path: '.verification/exercise-scene2.png' });

  // 4. 场景 3
  await page.getByRole('button', { name: /添加讲解步骤|\+ 步骤/ }).click();
  await page.getByLabel('导航短标题').fill('看片区');
  await page.getByLabel('讲解标题').fill('用片区说明巡检责任范围');
  await page.getByLabel('正文').fill('巡检点的位置可以和管理片区叠加阅读。观景平台位于西侧管理片区，由甲组负责。本练习通过查看地图判断位置关系。');
  await page.getByLabel('观察提示').fill('对照片区边界与观景平台的位置，再查看片区名称和负责班组。');
  await sceneLayerVisibility('巡检路线', false);
  await openFocusList();
  await page.locator('details.add-focus label').filter({ hasText: '西侧管理片区' }).locator('input').check();
  await page.locator('details.add-focus label').filter({ hasText: '观景平台' }).locator('input').check();
  for (const name of ['西侧管理片区', '观景平台']) {
    const row = page.locator('.compact-list .layer-row').filter({ hasText: name });
    await row.getByText('显示标注').click();
    await row.getByLabel('标注字段').selectOption('name');
  }
  await page.getByLabel('重点面填充').selectOption('hatch');
  await page.getByLabel('在本步骤显示教学属性表').check();
  await page.getByLabel('表格图层').selectOption({ label: '管理片区' });
  const zoneRecords = page.locator('.table-config .scroll-box').first();
  for (const name of ['西侧管理片区', '东侧管理片区']) await zoneRecords.getByText(name, { exact: true }).click();
  const zoneFields = page.locator('.table-config .scroll-box').nth(1);
  for (const name of ['name', 'team']) await zoneFields.getByText(name, { exact: true }).click();
  await page.getByRole('button', { name: '缩小地图' }).click();
  const canvas = page.locator('.editor-preview .maplibregl-canvas');
  const box = await canvas.boundingBox();
  if (box) {
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6 - 60, box.y + box.height * 0.45 + 20, { steps: 5 });
    await page.mouse.up();
  }
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: '保存当前讲解视野' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: '.verification/exercise-scene3.png' });
  await expect(page.locator('.editor-preview .scene-table tbody tr')).toHaveCount(2);

  // 指南切换不修改草稿
  await page.getByRole('button', { name: '展开高级 JSON' }).click();
  const jsonText = page.getByLabel('课程配置 JSON');
  const beforeGuide = await jsonText.inputValue();
  await openGuide();
  await page.locator('.editor-steps button').nth(0).click();
  await page.waitForTimeout(300);
  await page.locator('.editor-steps button').nth(1).click();
  await page.waitForTimeout(300);
  await closeGuide();
  expect(await jsonText.inputValue()).toBe(beforeGuide);
  await page.getByRole('button', { name: '收起高级 JSON' }).click();
  const config = JSON.parse(beforeGuide);
  expect(config.scenes).toHaveLength(3);
  expect(config.scenes[1].table.featureIds).toHaveLength(3);
  expect(config.scenes[2].map.fillPattern).toBe('hatch');
  expect(config.scenes[2].map.layers.find((layer) => layer.id === 'layer-2').visible).toBe(false);
  expect(config.scenes[2].map.bounds).not.toEqual(config.scenes[1].map.bounds);
  console.log('three scenes configured');

  // 5. 关卡 1
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await expect(guide.locator('summary')).toContainText('第 3 步 · 实操关卡');
  await page.getByRole('button', { name: /添加实操关卡|\+ 关卡/ }).click();
  await page.getByLabel('任务标题').fill('把巡检点和路线显示出来');
  await page.getByLabel('任务正文').fill('进入时只显示管理片区。请在左侧图层列表打开巡检路线和巡检点，观察三个点与两条线的位置。');
  await addHints('关卡一', [
    '找到巡检路线，勾选图层名前的可见性方框。',
    '打开巡检点，确认看见三个点。',
    '试着隐藏巡检路线，再重新显示，观察点和面仍然存在。',
  ]);
  await stageLayerVisibility('巡检路线', false);
  await stageLayerVisibility('巡检点', false);
  await waitMap(page);
  await page.getByRole('button', { name: '设为本关初始视野' }).click();
  await page.waitForTimeout(300);
  await page.getByLabel('从本关返回讲解时对应场景').selectOption({ label: '看整体' });
  await page.screenshot({ path: '.verification/exercise-stage1-preview.png' });

  // 6. 关卡 2
  await page.getByRole('button', { name: /添加实操关卡|\+ 关卡/ }).click();
  await page.getByLabel('任务标题').fill(queryTask['任务标题']);
  await page.getByLabel('任务正文').fill(queryTask['任务正文']);
  await addHints('关卡二', [queryTask['提示 1'], queryTask['提示 2'], queryTask['提示 3']]);
  await waitMap(page);
  await page.getByRole('button', { name: '设为本关初始视野' }).click();
  await page.waitForTimeout(300);
  await page.getByLabel('从本关返回讲解时对应场景').selectOption({ label: '查记录' });
  await page.screenshot({ path: '.verification/exercise-stage2-preview.png' });

  // 7. 检查与保存
  await page.getByRole('button', { name: '下一步', exact: true }).click();
  await expect(guide.locator('summary')).toContainText('第 4 步 · 检查与保存');
  await openGuide();
  await expect(guide).toContainText('人工检查清单');
  await expect(page.locator('.problem')).toHaveCount(0);
  await closeGuide();
  await page.getByRole('button', { name: '从头预览讲解' }).click();
  await waitMap(page);
  await page.screenshot({ path: '.verification/exercise-review-preview.png' });
  await page.getByRole('button', { name: '保存到课程目录' }).click();
  await expect(page.getByRole('link', { name: '打开课程' })).toBeVisible();
  const savedHref = await page.getByRole('link', { name: '打开课程' }).getAttribute('href');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('agistutor:custom-courses:v1') ?? '[]').at(-1));
  expect(saved.scenes).toHaveLength(3);
  expect(saved.stages).toHaveLength(2);
  const savedName = (id) => saved.layers.find((layer) => layer.id === id)?.name;
  const savedFlag = (stage, name) => stage.layers.find((layer) => savedName(layer.id) === name)?.visible;
  expect(savedFlag(saved.stages[0], '巡检点')).toBe(false);
  expect(savedFlag(saved.stages[0], '巡检路线')).toBe(false);
  expect(savedFlag(saved.stages[0], '管理片区')).toBe(true);
  expect(saved.stages[1].layers.every((layer) => layer.visible)).toBe(true);
  expect(saved.stages[0].reviewSceneId).toBe(saved.scenes[0].id);
  expect(saved.stages[1].reviewSceneId).toBe(saved.scenes[1].id);
  await page.screenshot({ path: '.verification/exercise-saved.png' });
  console.log('author flow saved', savedHref);

  // 8. 学生端
  await page.goto(`${base}/${savedHref}`, { waitUntil: 'networkidle' });
  await waitMap(page);
  await expect(page.locator('.scene-list button')).toHaveCount(3);
  await page.screenshot({ path: '.verification/exercise-student-scene1.png' });
  await page.locator('.scene-list button').nth(1).click();
  await page.waitForTimeout(1000);
  await expect(page.locator('.scene-table tbody tr')).toHaveCount(3);
  await page.screenshot({ path: '.verification/exercise-student-scene2.png' });
  await page.locator('.scene-list button').nth(2).click();
  await page.waitForTimeout(1200);
  const studentState = await rendererState();
  expect(studentState.hatch).toBe(true);
  expect(studentState.patternVisible).toBe('visible');
  expect(studentState.routeVisible).toBe('none');
  await expect(page.locator('.scene-table tbody tr')).toHaveCount(2);
  await expect(page.locator('.scene-table th')).toHaveText(['记录', 'name', 'team']);
  await page.screenshot({ path: '.verification/exercise-student-scene3.png' });

  // 9. 进入实操第一关：工程快照
  await page.getByRole('button', { name: '进入实验' }).click();
  await expect(page).toHaveURL(/#\/course\/[\w-]+\/lab/);
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect(page.locator('.task-card h1')).toHaveText('把巡检点和路线显示出来');
  const firstStage = await page.evaluate(() => {
    const course = JSON.parse(localStorage.getItem('agistutor:custom-courses:v1') ?? '[]').at(-1);
    return course.stages[0].layers.map((layer) => ({ name: course.layers.find((item) => item.id === layer.id)?.name, visible: layer.visible }));
  });
  expect(firstStage.find((layer) => layer.name === '管理片区').visible).toBe(true);
  expect(firstStage.find((layer) => layer.name === '巡检路线').visible).toBe(false);
  expect(firstStage.find((layer) => layer.name === '巡检点').visible).toBe(false);
  await page.screenshot({ path: '.verification/exercise-lab-stage1.png' });

  // 10. 返回讲解 + 刷新续学
  const frame = await page.locator('.lab iframe').boundingBox();
  if (frame) {
    await page.mouse.move(frame.x + frame.width / 2, frame.y + 8);
    await page.waitForTimeout(500);
  }
  await page.locator('.lab-actions button').first().click();
  await expect(page).toHaveURL(/#\/course\/[\w-]+\/learn/);
  await expect(page.locator('.scene-list button[aria-current="step"]')).toHaveText('1看整体');
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.scene-list button[aria-current="step"]')).toHaveText('1看整体');

  // 11. 重置只影响本课程
  await page.getByRole('button', { name: /进入实验|返回实验/ }).click();
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await page.getByRole('button', { name: '我已完成这一步' }).click();
  await expect(page.locator('.task-card h1')).toHaveText(queryTask['任务标题']);
  await expect(page.locator('.task-card')).toContainText('priority = 3');
  await page.getByRole('button', { name: '我已完成这一步' }).click();
  await expect(page.getByRole('button', { name: '重新开始实验' })).toBeVisible();
  await page.getByRole('button', { name: '重新开始实验' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await expect(page.locator('.task-card h1')).toHaveText('把巡检点和路线显示出来');
  const progress = await page.evaluate(() => ({
    aed: localStorage.getItem('agistutor:uc-davis-central-v1:progress'),
    area: localStorage.getItem('agistutor:building-area-v1:progress'),
  }));
  expect(progress.aed).toBeNull();
  expect(progress.area).toBeNull();
  console.log('student and reset ok');
} catch (problem) {
  errors.push(`script: ${problem instanceof Error ? problem.message.split('\n').slice(0, 4).join(' | ') : String(problem)}`);
}

report(errors);
await browser.close();
