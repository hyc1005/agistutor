import { expect } from '@playwright/test';
import { base, launch } from './helpers.mjs';

const { browser, page, errors } = await launch({ width: 1440, height: 900 });
page.setDefaultTimeout(20000);

await page.addInitScript(() => {
  window.addEventListener('message', (event) => {
    if (event.origin === location.origin && event.source === document.querySelector('.lab iframe')?.contentWindow
      && event.data?.rustgis === 'project') window.querySnapshot = JSON.parse(event.data.text);
  });
});

async function selectedRecords(layerName) {
  return page.evaluate((name) => {
    const project = window.querySnapshot;
    const layer = project?.maps[project.active_map]?.layers.find((item) => item.name === name);
    if (!layer) return [];
    return (layer.selection ?? []).map((index) => {
      const feature = layer.dataset.features[index];
      return Object.fromEntries(layer.dataset.fields.map((field, column) => {
        const value = feature?.attrs[column];
        return [field.name, value?.Text ?? value?.Float ?? value?.Int ?? null];
      }));
    });
  }, layerName);
}

async function runBuildingQuery(expression) {
  await page.getByRole('button', { name: '打开按属性查询', exact: true }).click();
  await page.waitForTimeout(650);
  // RustGIS is a canvas. These positions target Where and Run at the fixed viewport above.
  await page.mouse.click(1270, 376);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText(expression);
  await page.waitForTimeout(500);
  await page.mouse.click(1380, 419);
}

try {
  await page.goto(`${base}/#/lab/building-area`);
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑');
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  const expression = "name = 'Walker Hall' OR name = 'Olson Hall'";
  await expect(page.locator('.query-example code')).toHaveText(expression);

  await page.getByRole('button', { name: '检查查询结果', exact: true }).click();
  await expect(page.locator('.feedback')).toContainText('恰好选中');
  await runBuildingQuery("name = 'No Such Building'");
  await page.waitForTimeout(900);
  expect(await selectedRecords('Campus Buildings')).toEqual([]);
  await page.getByRole('button', { name: '检查查询结果', exact: true }).click();
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑');

  await runBuildingQuery(expression);
  await expect.poll(async () => (await selectedRecords('Campus Buildings')).map((row) => row.name).sort(), { timeout: 20000 })
    .toEqual(['Olson Hall', 'Walker Hall']);
  await page.screenshot({ path: '.verification/attribute-query-buildings.png' });
  await page.getByRole('button', { name: '检查查询结果', exact: true }).click();
  await expect(page.locator('.task-card h1')).toHaveText('计算建筑轮廓面积');

  await page.goto(`${base}/#/courses`);
  const id = await page.evaluate(async () => {
    const { importCourse, saveCourses } = await import('/src/custom-course.ts');
    const { RIVERSIDE_GUIDE } = await import('/src/author-exercise.ts');
    const fields = Object.fromEntries(RIVERSIDE_GUIDE[2].sections[1].blocks.find((block) => block.kind === 'fields').rows);
    const data = await (await fetch('/data/author-exercises/riverside-inspection/inspection-sites.geojson')).json();
    const layers = [{ id: 'sites', visible: true }];
    const course = importCourse({
      version: 1, title: '巡检属性查询验收',
      layers: [{ id: 'sites', name: '巡检点', data }],
      stages: [
        { title: '准备图层', body: '打开巡检点。', layers },
        {
          title: fields['任务标题'], body: fields['任务正文'], hints: [fields['提示 1'], fields['提示 2'], fields['提示 3']], layers,
          attributeQuery: { layerId: 'sites', where: 'priority = 3', expectedFeatureIds: ['site-2'] },
        },
      ],
    }, new Map());
    saveCourses([course]);
    localStorage.setItem(`agistutor:custom:${course.id}:progress`, '1');
    return course.id;
  });
  await page.goto(`${base}/#/course/${id}/lab`);
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询优先巡检点');
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect(page.locator('.task-card')).toContainText('priority = 3');
  await page.getByRole('button', { name: '打开按属性查询', exact: true }).click();
  await page.waitForTimeout(800);
  await page.mouse.click(1270, 376);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.insertText('priority = 3');
  // The live match-count row increases the tool-panel height after typing.
  await page.waitForTimeout(500);
  await page.mouse.click(1380, 419);
  await expect.poll(() => selectedRecords('巡检点'), { timeout: 20000 })
    .toEqual([{ name: '观景平台', issue: '护栏松动', priority: 3 }]);
  await page.screenshot({ path: '.verification/attribute-query-inspection.png' });
  await page.goto(`${base}/#/database/lab`);
  await expect(page.locator('.task-card h1')).toContainText('工单一');
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await runBuildingQuery('priority = 2');
  await expect.poll(async () => (await selectedRecords('巡检设施')).map(row => row.name)).toEqual(['西入口']);
  await page.getByRole('button', { name: '检查选择结果', exact: true }).click();
  await expect(page.locator('.feedback')).toContainText('漏选 1 处');
  await expect(page.locator('.feedback')).toContainText('西入口的优先级为 2');
  await runBuildingQuery("priority = 3 AND issue = '护栏松动'");
  await expect.poll(async () => (await selectedRecords('巡检设施')).map(row => row.name)).toEqual(['观景平台']);
  await page.getByRole('button', { name: '检查选择结果', exact: true }).click();
  await expect(page.locator('.task-card h1')).toContainText('工单二');
  await page.reload();
  await expect(page.locator('.task-card h1')).toContainText('工单二');
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await runBuildingQuery("priority >= 2 AND issue != '无异常'");
  await expect.poll(async () => (await selectedRecords('巡检设施')).map(row => row.name).sort()).toEqual(['西入口', '观景平台'].sort());
  await page.getByRole('button', { name: '检查选择结果', exact: true }).click();
  await expect(page.locator('.task-card h1')).toHaveText('巡检设施查询已完成');
  expect(errors).toEqual([]);
  console.log('Native SQL queries passed: zero-match feedback, OR selects the two buildings, numeric priority selects the inspection point.');
} catch (error) {
  await page.screenshot({ path: '.verification/attribute-query-failure.png' });
  throw error;
} finally {
  await browser.close();
}
