import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);
const mark = (label) => console.log(`· ${label}`);

const sites = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'site-1', properties: { name: '西入口', issue: '完好', priority: 1 }, geometry: { type: 'Point', coordinates: [116.3002, 39.9002] } },
    { type: 'Feature', id: 'site-2', properties: { name: '观景平台', issue: '护栏松动', priority: 3 }, geometry: { type: 'Point', coordinates: [116.3008, 39.9006] } },
    { type: 'Feature', id: 'site-3', properties: { name: '东入口', issue: '巡查', priority: 2 }, geometry: { type: 'Point', coordinates: [116.3014, 39.9003] } },
  ],
};
const zones = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'zone-west', properties: { name: '西侧片区' }, geometry: { type: 'Polygon', coordinates: [[[116.3, 39.9], [116.3006, 39.9], [116.3006, 39.9005], [116.3, 39.9005], [116.3, 39.9]]] } },
  ],
};
const upload = (name, data) => ({ name, mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(data)) });
for (let index = 4; index <= 205; index += 1) {
  sites.features.push({ type: 'Feature', id: `site-${index}`, properties: { name: `巡检点${index}`, issue: '巡查', priority: 1 }, geometry: { type: 'Point', coordinates: [116.3014, 39.9003] } });
}

async function runNativeQuery(expression, target = page) {
  // The card button opens the native tool with the query layer prefilled.
  await target.getByRole('button', { name: '打开按属性查询', exact: true }).click();
  await target.waitForTimeout(800);
  await target.mouse.click(1270, 376);
  await target.keyboard.press('ControlOrMeta+A');
  await target.keyboard.insertText(expression);
  // The live match-count row grows the dialog; wait for the reflow before Run.
  await target.waitForTimeout(500);
  await target.mouse.click(1380, 419);
}

try {
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '创建课程' }).click();
  await page.locator('label:has-text("GeoJSON 文件") input[type=file]').setInputFiles([upload('zones.geojson', zones), upload('sites.geojson', sites)]);
  await expect(page.locator('.data-layer')).toHaveCount(2, { timeout: 15000 });
  await page.getByLabel('课程名称').fill('巡检查询验收');
  await page.getByLabel('数据来源与署名').fill('教学用合成数据。');
  await page.getByLabel('图层 layer-1 名称').fill('管理片区');
  await page.getByLabel('图层 layer-2 名称').fill('巡检点');

  // 层序：片区先上传在下，巡检点在上；下移片区后顺序互换。
  await expect(page.locator('.data-layer').nth(0)).toContainText('Polygon');
  await page.getByRole('button', { name: '下移图层 管理片区' }).click();
  await expect(page.locator('.data-layer').nth(0)).toContainText('Point');
  await expect(page.locator('.data-layer').nth(1)).toContainText('Polygon');
  await page.screenshot({ path: '.verification/custom-query-layer-order.png' });
  mark('layer order changed');

  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: /添加讲解步骤|\+ 步骤/ }).click();
  await page.getByLabel('导航短标题').fill('看片区');
  await page.getByLabel('讲解标题').fill('先认识片区');
  await page.getByLabel('正文').fill('片区标出巡检范围。');
  await page.getByRole('button', { name: '下一步' }).click();

  // 第一关手动完成，第二关检查查询结果。
  await page.getByRole('button', { name: '添加实操关卡' }).click();
  await page.getByLabel('任务标题').fill('打开巡检点');
  await page.getByLabel('任务正文').fill('打开巡检点图层。');
  await page.getByRole('button', { name: '+ 关卡' }).click();
  await page.getByLabel('任务标题').fill('按属性查询优先巡检点');
  await page.getByLabel('任务正文').fill('运行 priority = 3，选出高优先级对象。');
  await page.getByRole('radio', { name: '检查属性查询结果' }).check();
  await page.getByLabel('查询图层').selectOption({ label: '巡检点' });
  await expect(page.locator('.query-fields')).toContainText('priority');
  await page.getByPlaceholder('例如：priority = 3').fill('priority = 3');
  await page.getByRole('checkbox', { name: '巡检点205', exact: true }).check();
  await page.getByRole('checkbox', { name: '巡检点205', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: '观景平台' }).check();
  await expect(page.getByText(/预期选中对象（1）/)).toBeVisible();
  mark('query configured');
  await page.screenshot({ path: '.verification/custom-query-editor.png' });

  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '保存到课程目录' }).click();
  await expect(page.getByRole('status').filter({ hasText: '已保存' })).toHaveCount(1);

  const first = await page.evaluate(() => {
    const courses = JSON.parse(localStorage.getItem('agistutor:custom-courses:v1'));
    return { course: courses.at(-1), count: courses.length };
  });
  expect(first.course.stages[1].attributeQuery).toEqual({ layerId: 'layer-2', where: 'priority = 3', expectedFeatureIds: ['site-2'] });
  expect(first.course.layers.map((layer) => layer.name)).toEqual(['巡检点', '管理片区']);
  expect(first.course.stages[1].layers.map((ref) => ref.id)).toEqual(['layer-2', 'layer-1']);
  expect(first.course.layers.every((layer) => Number.isInteger(layer.colorSlot))).toBe(true);
  mark('saved with query config');

  // 复制并编辑：标题加副本，原课程不变。
  await page.getByRole('link', { name: '← 课程目录' }).click();
  await expect(page.locator('.course-row')).toHaveCount(1);
  await page.getByRole('button', { name: '复制并编辑' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('（副本）');
  for (let step = 0; step < 3; step += 1) await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: '保存到课程目录' }).click();
  await expect(page.getByRole('status').filter({ hasText: '已保存' })).toHaveCount(1);
  await page.getByRole('link', { name: '← 课程目录' }).click();
  await expect(page.locator('.course-row')).toHaveCount(2);
  const courses = await page.evaluate(() => JSON.parse(localStorage.getItem('agistutor:custom-courses:v1')));
  expect(courses).toHaveLength(2);
  expect(courses.find((course) => course.id === first.course.id)).toEqual(first.course);
  expect(courses.find((course) => course.id !== first.course.id).title).toBe('巡检查询验收（副本）');
  await page.screenshot({ path: '.verification/custom-query-copy.png' });
  mark('copy saved');

  // 学生端：进度直接放到查询关卡。
  const courseId = first.course.id;
  await page.evaluate((id) => localStorage.setItem(`agistutor:custom:${id}:progress`, '1'), courseId);
  await page.goto(`${base}/#/course/${courseId}/lab`);
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询优先巡检点');
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect(page.locator('.task-card')).toContainText('priority = 3');
  await expect(page.getByRole('button', { name: '打开按属性查询', exact: true })).toBeVisible();

  // 先跑一次原生查询，让工程快照写入本地，再模拟“有工程、没有映射记录”的旧工程。
  await runNativeQuery('priority = 3');
  await page.waitForTimeout(900);
  await page.screenshot({ path: '.verification/custom-query-native.png' });

  // RustGIS 工程按课程层序反向排列：管理片区在下、巡检点在上。
  let nativeProject = null;
  for (let attempt = 0; attempt < 20 && !nativeProject; attempt += 1) {
    await page.waitForTimeout(500);
    nativeProject = await page.evaluate((id) => JSON.parse(localStorage.getItem(`agistutor:custom:${id}:stage:1`) ?? 'null'), courseId);
  }
  expect(nativeProject.maps[0].layers.map((layer) => layer.name)).toEqual(['管理片区', '巡检点']);

  await page.evaluate((id) => localStorage.removeItem(`agistutor:custom:${id}:stage:1:mapping`), courseId);
  await page.reload();
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await page.getByRole('button', { name: '检查选择结果', exact: true }).click();
  await expect(page.locator('.feedback')).toContainText('无法确认');
  await page.getByRole('button', { name: '重置本关工程' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  mark('unknown mapping blocked and reset');

  await page.getByRole('button', { name: '检查选择结果', exact: true }).click();
  await expect(page.locator('.feedback')).toContainText('还没有选中对象');
  expect(await page.evaluate((id) => localStorage.getItem(`agistutor:custom:${id}:progress`), courseId)).toBe('1');
  await page.screenshot({ path: '.verification/custom-query-empty.png' });
  mark('empty selection rejected');

  // 等价表达式选出同一对象时也应通过（不解析 SQL，只比较选择集）。
  await runNativeQuery('priority >= 3');
  await page.waitForTimeout(900);

  let advanced = false;
  for (let attempt = 0; attempt < 6 && !advanced; attempt += 1) {
    await page.getByRole('button', { name: '检查选择结果', exact: true }).click();
    await page.waitForTimeout(700);
    advanced = (await page.evaluate((id) => localStorage.getItem(`agistutor:custom:${id}:progress`), courseId)) === '2';
  }
  expect(advanced).toBe(true);
  await page.screenshot({ path: '.verification/custom-query-complete.png' });
  mark('query advanced');

  // 返回讲解、再从目录重新进入，进度和课程内容仍可读取。
  await page.goto(`${base}/#/courses`);
  await expect(page.locator('.course-row')).toHaveCount(2);
  await page.goto(`${base}/#/course/${courseId}/learn`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('巡检查询验收');
  await page.screenshot({ path: '.verification/custom-query-reentry.png' });
  mark('re-entered from the library');

  await page.goto(`${base}/#/courses`);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('.course-row').filter({ hasText: '巡检查询验收' }).first().getByRole('button', { name: '导出课程包' }).click();
  const download = await downloadPromise;
  const buffer = await readFile(await download.path());
  const exported = JSON.parse(buffer);
  expect(exported.version).toBe(1);
  expect(exported.attribution).toBe('教学用合成数据。');
  expect(exported.layers.every(layer => layer.data?.features?.length > 0)).toBe(true);

  const isolated = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    const student = await isolated.newPage();
    await student.goto(`${base}/#/courses`);
    const input = student.getByLabel('导入课程包');
    await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{') });
    await expect(student.getByRole('alert')).toContainText('不是有效的 JSON');
    const invalid = { ...exported, stages: exported.stages.map(stage => stage.attributeQuery
      ? { ...stage, attributeQuery: { ...stage.attributeQuery, expectedFeatureIds: ['absent-site'] } } : stage) };
    await input.setInputFiles(upload('invalid.json', invalid));
    await expect(student.getByRole('alert')).toContainText('预期对象不在查询图层中');
    await expect(student.locator('.course-row')).toHaveCount(0);
    for (let count = 1; count <= 2; count += 1) {
      await input.setInputFiles({ name: 'course.json', mimeType: 'application/json', buffer });
      await expect(student.locator('.course-row')).toHaveCount(count);
    }
    const imported = await student.locator('.course-row-link').evaluateAll(links => links.map(link => link.getAttribute('href')));
    expect(new Set(imported).size).toBe(2);
    expect(imported).not.toContain(`#/course/${courseId}`);
    await student.locator('.course-row-link').first().click();
    await expect(student.getByRole('heading', { name: '巡检查询验收', exact: true })).toBeVisible();
    const importedId = imported[0].split('/').at(-1);
    await student.goto(`${base}/${imported[0]}/lab`);
    await student.getByRole('button', { name: '我已完成这一步' }).click({ timeout: 30000 });
    await runNativeQuery('priority = 3', student);
    const check = student.getByRole('button', { name: '检查选择结果', exact: true });
    await expect(async () => {
      await check.click();
      expect(await student.evaluate(id => localStorage.getItem(`agistutor:custom:${id}:progress`), importedId)).toBe('2');
    }).toPass({ timeout: 10000 });
    mark('portable package imported twice and checked in a clean browser context');
  } finally {
    await isolated.close();
  }

  expect(errors).toEqual([]);
  console.log('Custom query stage passed: editor config, copy-edit, layer order, native query check.');
} catch (error) {
  await page.screenshot({ path: '.verification/custom-query-failure.png' });
  throw error;
} finally {
  await browser.close();
  report(errors);
}
