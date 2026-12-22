import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const project = {
  format: 1,
  name: 'AGISTutor · Building Area',
  active_map: 0,
  maps: [{
    name: 'UC Davis',
    layers: [{
      id: 1, name: 'Campus Buildings', visible: true, transparency: 0, selection: [],
      dataset: {
        name: 'Campus Buildings', geometry_type: 'Polygon',
        fields: [{ name: 'name', ty: 'Text' }, { name: 'area_km2', ty: 'Double' }],
        features: [
          { id: 1, geometry: { Polygon: [[{ x: 0, y: 0 }]] }, attrs: [{ Text: 'Walker Hall' }, { Float: 0.002253 }] },
          { id: 2, geometry: { Polygon: [[{ x: 1, y: 1 }]] }, attrs: [{ Text: 'Olson Hall' }, { Float: 0.001936 }] },
        ],
      },
      renderer: { Single: { fill: [192, 204, 223, 255], stroke: [86, 99, 127, 255], stroke_width: 1, size: 0, marker: 'Circle' } },
      labels: { enabled: false, field: 'name', size: 12, color: [48, 44, 80, 255], halo: true, bold: false },
    }],
  }],
  gp_history: [],
};

const { browser, page, errors } = await launch();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);



async function revealControls() {
  const frame = await page.locator('.lab iframe').boundingBox();
  if (!frame) throw new Error('lab iframe missing');
  await page.mouse.move(frame.x + frame.width / 2, frame.y + 8);
  await page.waitForTimeout(500);
}

try {
  await page.goto(`${base}/#/learn/building-area`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /(?:进入|继续) RustGIS 实操/ }).click();
  await expect(page).toHaveURL(/#\/lab\/building-area/);
  // The lazy lab may not have mounted yet when the hash first changes.
  await expect(page.locator('.lab iframe')).toBeAttached();
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑');
  const frame = page.frames().find((item) => item.url().includes('/rustgis/index.html'));
  if (!frame) throw new Error('RustGIS iframe missing');
  // 模拟作者在 RustGIS 中完成计算并把工程快照回传宿主。
  await frame.evaluate((text) => { window.parent.postMessage({ rustgis: 'project', text }, location.origin); }, JSON.stringify(project));
  await page.waitForTimeout(900);
  await expect.poll(() => page.evaluate(() => window.__AGIS_AGENT_CONTEXT__?.lab?.status)).toBe('ready');
  console.log('lesson 2 lab ready', await page.locator('.task-card h1').innerText());
  await page.waitForTimeout(600);

  await page.getByRole('button', { name: '检查查询结果' }).click();
  await expect(page.locator('.feedback')).toContainText('恰好选中');
  await expect.poll(() => page.evaluate(() => window.__AGIS_AGENT_CONTEXT__?.lab?.feedback)).toContain('恰好选中');
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑');
  project.maps[0].layers[0].selection = [0, 1];
  await frame.evaluate((text) => { window.parent.postMessage({ rustgis: 'project', text }, location.origin); }, JSON.stringify(project));
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: '检查查询结果' }).click();
  await expect(page.locator('.task-card h1')).toHaveText('计算建筑轮廓面积');
  await page.getByRole('button', { name: '检查这一步' }).click();
  await expect(page.locator('.task-card h1')).toHaveText('比较两栋楼的占地');
  await page.getByRole('radio', { name: 'Walker Hall' }).check();
  await page.getByRole('button', { name: '提交答案' }).click();
  await expect(page.locator('.task-card h1')).toHaveText('你完成了建筑占地比较');
  const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('agistutor:building-area-v1:progress') ?? 'null'));
  expect(progress.page).toBe('lab');
  expect(progress.step).toBe(3);
  await page.screenshot({ path: '.verification/lesson2-lab-complete.png' });
  console.log('lesson 2 checks and completion passed', JSON.stringify(progress));

  await page.getByRole('button', { name: '重新开始实验' }).click();
  await page.getByRole('button', { name: '确认重置' }).click();
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑');
  const reset = await page.evaluate(() => JSON.parse(localStorage.getItem('agistutor:building-area-v1:progress') ?? 'null'));
  expect(reset.page).toBe('lab');
  expect(reset.step).toBe(0);
  console.log('lesson 2 reset passed');

  // 第一课入口与进度互不影响
  await page.goto(`${base}/#/learn`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: /(?:进入|继续) RustGIS 实操/ })).toBeVisible();
  await page.getByRole('button', { name: /(?:进入|继续) RustGIS 实操/ }).click();
  await page.waitForTimeout(1500);
  await revealControls();
  await expect(page.locator('.lab')).toBeVisible();
  const keys = await page.evaluate(() => ({
    aed: localStorage.getItem('agistutor:uc-davis-central-v1:progress'),
    area: localStorage.getItem('agistutor:building-area-v1:progress'),
  }));
  console.log('progress isolation', JSON.stringify(keys));
  const area = JSON.parse(keys.area);
  expect(area.step).toBe(0);

  // 首页状态与语言/主题切换
  await page.goto(`${base}/#/`, { waitUntil: 'networkidle' });
  await expect(page.locator('.case-card').filter({ hasText: '校园建筑占地面积' })).toContainText('学习中');
  await expect(page.locator('.case-card').filter({ hasText: '校园 AED 覆盖分析' })).toContainText('学习中');
  await page.screenshot({ path: '.verification/home-progress.png' });
} catch (problem) {
  errors.push(`script: ${problem instanceof Error ? problem.message.split('\n').slice(0, 3).join(' | ') : String(problem)}`);
}

report(errors);
await browser.close();
