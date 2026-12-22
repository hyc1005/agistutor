import { expect } from '@playwright/test';
import { base, launch, report, waitMap } from './helpers.mjs';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(12000);
page.setDefaultNavigationTimeout(25000);
const mark = (label) => console.log(`· ${label}`);

try {
  // 1. 访问自定义课程首页，验证双轨地概官方示范卡片（工作台 + 地图）与可视化结构解剖图
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await expect(page.locator('.showcase-card-featured')).toBeVisible();
  await expect(page.locator('.showcase-card-featured')).toContainText('板块、深震与地球内部');
  await expect(page.locator('.showcase-card').nth(1)).toBeVisible();
  await expect(page.locator('.anatomy-panel')).toBeVisible();
  await page.getByRole('tab', { name: /编排概念讲解/ }).click();
  await expect(page.locator('.anatomy-detail')).toContainText('西太平洋深源震');
  await page.getByRole('tab', { name: /设计实操关卡/ }).click();
  await expect(page.locator('.anatomy-detail')).toContainText('depth_km >= 300');
  await page.screenshot({ path: '.verification/earth-showcase-library-light.png', fullPage: true });
  mark('showcase cards & anatomy verified (light)');

  // 1.5 体验地概标准工作台样板（验证分段按钮、滑条、CustomSelect 下拉框、自测题与 window.AGISTutorCourseSDK）
  await page.getByRole('link', { name: '学生视角体验工作台' }).click();
  await expect(page.locator('.showcase-banner')).toBeVisible();
  await expect(page.locator('.wb-diagram-svg')).toBeVisible();
  const sdkVersion = await page.evaluate(() => window.AGISTutorCourseSDK?.version ?? null);
  expect(sdkVersion).toBe('1.0.0');
  await page.getByRole('button', { name: '陆陆碰撞' }).click();
  await expect(page.locator('.chapter-readout-head')).toContainText('陆陆碰撞');
  await page.screenshot({ path: '.verification/earth-workbench-student.png' });
  // 切到第 3 节测试项目同款下拉框 CustomSelect
  await page.getByRole('button', { name: /内部圈层/ }).click();
  await page.locator('.agent-select-trigger').click();
  await page.getByRole('option', { name: /液态外核/ }).click();
  await expect(page.locator('.chapter-readout-head')).toContainText('液态外核');
  mark('workbench showcase (buttons, dropdown, SDK) verified');

  // 1.6 进入标准工作台建课器，测试实时所见即所得预览、保存并打开
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /复制并改写（进工作台建课器）/ }).click();
  await expect(page.locator('.wb-live-stage')).toBeVisible();
  await page.getByRole('tab', { name: /开放组件与安全 API 清单/ }).click();
  await expect(page.locator('.wb-sdk-card')).toHaveCount(11);
  await page.getByRole('tab', { name: /交互章节/ }).click();
  await page.getByLabel('状态结论标题').fill('洋壳俯冲：实时改写立即生效');
  await expect(page.locator('.wb-live-stage .chapter-readout-head')).toContainText('洋壳俯冲：实时改写立即生效');
  await page.screenshot({ path: '.verification/earth-workbench-editor.png' });
  mark('workbench editor WYSIWYG & SDK catalog verified');

  // 2. 点击返回目录，测试 GeoJSON 样板「学生视角体验」，验证免 localStorage 污染直接体验 4 步讲解
  await page.getByRole('link', { name: /返回自定义课程目录/ }).click();
  await page.getByRole('link', { name: '学生视角体验', exact: true }).click();
  await expect(page.locator('.showcase-banner')).toBeVisible();
  await waitMap(page);
  await page.getByRole('button', { name: /俯冲与深源震/ }).click();
  await expect(page.locator('.scene-table tbody tr')).toHaveCount(5);
  const storedCount = await page.evaluate(() => {
    const raw = localStorage.getItem('agistutor:custom-courses:v1');
    return raw ? JSON.parse(raw).length : 0;
  });
  expect(storedCount).toBe(0);
  await page.screenshot({ path: '.verification/earth-showcase-student.png' });
  mark('student showcase verified with zero localStorage pollution');

  // 3. 返回目录点击 GeoJSON「复制并改写（进编辑器）」，验证实时预览与字段高亮
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '复制并改写（进编辑器）', exact: true }).click();
  await expect(page.locator('.live-data-summary')).toBeVisible();
  await expect(page.locator('.live-layer-pill')).toHaveCount(3);
  await waitMap(page);
  mark('editor step 0 live layer summary verified');

  await page.getByRole('button', { name: '下一步' }).click();
  await expect(page.locator('.live-scene-card')).toBeVisible();
  await waitMap(page);

  // 验证编辑讲解标题时，右侧实时预览卡同步更新、出现高亮，且 MapLibre canvas 不重建
  const canvasHandle = await page.locator('.editor-preview .maplibregl-canvas').elementHandle();
  const titleInput = page.getByLabel('讲解标题');
  await titleInput.click();
  await expect(page.locator('.editor-impact-banner')).toContainText('讲解标题');
  await expect(page.locator('[data-preview-slot="scene-title"]')).toHaveClass(/live-hl/);
  await titleInput.fill('地震带勾勒板块边界（已自定义）');
  await expect(page.locator('[data-preview-slot="scene-title"]')).toHaveText('地震带勾勒板块边界（已自定义）');
  const sameCanvas = canvasHandle
    ? await canvasHandle.evaluate((node) => node === document.querySelector('.editor-preview .maplibregl-canvas'))
    : false;
  expect(sameCanvas).toBe(true);
  await page.screenshot({ path: '.verification/earth-showcase-editor-live.png' });
  mark('editor step 1 live preview & highlight verified without map remount');

  // 4. 验证第 3 步任务卡预览中的 SQL 与高亮
  await page.getByRole('button', { name: '下一步' }).click();
  await page.getByRole('button', { name: /2\./ }).click();
  await page.getByRole('button', { name: '任务卡', exact: true }).click();
  await expect(page.locator('.preview-task')).toContainText('depth_km >= 300');
  await expect(page.locator('.preview-task')).toContainText('预期选中 6 个对象');
  mark('editor step 2 SQL task card preview verified');

  // 5. 暗色模式首页截图检查
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(200);
  await page.screenshot({ path: '.verification/earth-showcase-library-dark.png', fullPage: true });
  mark('dark theme showcase verified');
} finally {
  await browser.close();
}

report(errors);
