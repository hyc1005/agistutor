import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const course = {
  id: 'course-test-1',
  title: '设施与建筑（测试）',
  attribution: '测试数据，非真实位置。',
  layers: [
    {
      id: 'buildings', name: '建筑',
      data: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', id: 'b1', properties: { name: '甲楼' }, geometry: { type: 'Polygon', coordinates: [[[116.3, 39.9], [116.3005, 39.9], [116.3005, 39.9005], [116.3, 39.9005], [116.3, 39.9]]] } }],
      },
    },
    {
      id: 'sites', name: '设施',
      data: {
        type: 'FeatureCollection',
        features: [{ type: 'Feature', id: 'p1', properties: { name: '饮水点' }, geometry: { type: 'Point', coordinates: [116.3002, 39.9002] } }],
      },
    },
  ],
  scenes: [
    { id: 'scene-1', label: '看整体', title: '先看整体', body: '建筑面和设施点分别在两个图层。', map: { layers: [{ id: 'buildings', visible: true }, { id: 'sites', visible: true }] } },
    {
      id: 'scene-2', label: '看建筑', title: '建筑是多边形', body: '一个多边形对应一条记录。',
      map: {
        bounds: [[116.2995, 39.899], [116.301, 39.901]],
        layers: [{ id: 'buildings', visible: true }, { id: 'sites', visible: false }],
        focus: [{ layerId: 'buildings', featureId: 'b1' }],
        labels: [{ feature: { layerId: 'buildings', featureId: 'b1' }, field: 'name' }],
      },
      table: { layerId: 'buildings', featureIds: ['b1'], fields: ['name'] },
    },
  ],
  stages: [
    { title: '第一关：看图层', body: '先确认建筑图层可见。', steps: ['勾选建筑图层。'], layers: [{ id: 'buildings', visible: true }, { id: 'sites', visible: false }] },
    { title: '第二关：比较对象', body: '比较建筑与设施的位置。', steps: [], layers: [{ id: 'buildings', visible: true }, { id: 'sites', visible: true }], reviewSceneId: 'scene-2' },
  ],
};

const legacy = {
  id: 'legacy-1',
  title: '旧课程（无讲解）',
  attribution: '旧数据',
  layers: [{
    id: 'sites', name: '设施',
    data: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: '教学楼' }, geometry: { type: 'Point', coordinates: [116.3, 39.9] } }] },
  }],
  stages: [{ title: '旧关卡', body: '直接进入实操。', hints: ['显示设施图层。'], layers: [{ id: 'sites', visible: false }] }],
};

const { browser, page, errors } = await launch();

async function revealControls(target) {
  const frame = await target.locator('.lab iframe').boundingBox();
  if (!frame) throw new Error('lab iframe missing');
  await target.mouse.move(frame.x + frame.width / 2, frame.y + 8);
  await target.waitForTimeout(500);
  await expect(target.locator('.lab-actions')).toHaveClass(/is-shown/);
}
page.setDefaultTimeout(15000);
page.setDefaultNavigationTimeout(30000);

await page.addInitScript(([courseData, legacyData]) => {
  if (!localStorage.getItem('agistutor:custom-courses:v1')) {
    localStorage.setItem('agistutor:custom-courses:v1', JSON.stringify([courseData, legacyData]));
  }
}, [course, legacy]);

try {
  await page.goto(`${base}/#/course/course-test-1`, { waitUntil: 'networkidle' });
  await expect(page.locator('.scene-list button')).toHaveCount(2);
  await expect(page.locator('.lesson-heading h1')).toHaveText('设施与建筑（测试）');
  await page.locator('.scene-list button').nth(1).click();
  await expect(page.locator('.scene-table tbody tr')).toHaveCount(1);
  await page.screenshot({ path: '.verification/study-scene2.png' });

  const conceptKey = await page.evaluate(() => localStorage.getItem('agistutor:custom:course-test-1:scene'));
  expect(conceptKey).toBe('scene-2');

  await page.getByRole('button', { name: '进入实验' }).click();
  await expect(page).toHaveURL(/#\/course\/course-test-1\/lab/);
  await expect(page.locator('.task-card h1')).toHaveText('第一关：看图层', { timeout: 120000 });
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect.poll(() => page.evaluate(() => window.__AGIS_AGENT_CONTEXT__?.lab?.title)).toBe('第一关：看图层');
  console.log('custom lab ready');

  // 窄桌面 + 英文 + 暗色
  await revealControls(page);
  await page.setViewportSize({ width: 1024, height: 768 });
  await revealControls(page);
  await page.locator('.lab-actions select').first().selectOption('en');
  await page.locator('.lab-actions select').nth(1).selectOption('dark');
  await page.waitForTimeout(800);
  await expect(page.locator('.lab')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.task-card')).toContainText('Mark this step complete');
  await page.screenshot({ path: '.verification/study-lab-dark-1024.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await revealControls(page);
  await page.locator('.lab-actions select').first().selectOption('zh');
  await page.locator('.lab-actions select').nth(1).selectOption('light');
  await page.waitForTimeout(500);

  // 从实操返回指定讲解（本关未指定 reviewSceneId → 上次查看的场景）
  await revealControls(page);
  await page.locator('.lab-actions button').first().click();
  await expect(page).toHaveURL(/#\/course\/course-test-1\/learn/);
  await expect(page.locator('.scene-list button[aria-current="step"]')).toHaveText('2看建筑');
  await expect(page.locator('.lab')).toHaveCount(1);
  expect(await page.locator('.lab').isVisible()).toBe(false);
  const hidden = page.frames().find(frame => frame.url().includes('/rustgis/index.html'));
  await hidden.evaluate(() => parent.postMessage({rustgis:'result', id:'lesson-query', ok:false},location.origin));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await page.evaluate(() => Boolean(window.__AGIS_AGENT_CONTEXT__?.lab))).toBe(false);
  await page.screenshot({ path: '.verification/study-return-scene.png' });

  // 刷新后仍停在有效概念步骤
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.scene-list button[aria-current="step"]')).toHaveText('2看建筑');

  // 工程快照已保存，刷新可恢复
  const projectKeys = await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('agistutor:custom:course-test-1:stage:')));
  console.log('project keys after lab:', projectKeys.join(','));

  // 三门课程进度互不影响
  const progress = await page.evaluate(() => ({
    aed: localStorage.getItem('agistutor:uc-davis-central-v1:progress'),
    area: localStorage.getItem('agistutor:building-area-v1:progress'),
    custom: localStorage.getItem('agistutor:custom:course-test-1:progress'),
    scene: localStorage.getItem('agistutor:custom:course-test-1:scene'),
  }));
  console.log('progress', JSON.stringify(progress));
  expect(progress.aed).toBeNull();
  expect(progress.area).toBeNull();
  expect(progress.scene).toBe('scene-2');

  // 旧课程没有 scenes：直接进入实操
  await page.goto(`${base}/#/course/legacy-1`, { waitUntil: 'networkidle' });
  await expect(page.locator('.lab')).toBeVisible();
  await expect(page.locator('.scene-list')).toHaveCount(0);
  await expect(page.locator('.task-card h1')).toHaveText('旧关卡', { timeout: 120000 });
  await page.screenshot({ path: '.verification/study-legacy-lab.png' });
  await expect.poll(() => page.evaluate(() => window.__AGIS_AGENT_CONTEXT__?.lab?.title)).toBe('旧关卡');
  console.log('legacy course opens lab directly');

  // 不存在的课程给出提示与返回入口
  await page.goto(`${base}/#/course/missing-course`, { waitUntil: 'networkidle' });
  await expect(page.getByText('当前浏览器没有这门课程')).toBeVisible();
} catch (problem) {
  errors.push(`script: ${problem instanceof Error ? problem.message.split('\n').slice(0, 3).join(' | ') : String(problem)}`);
}

report(errors);
await browser.close();
