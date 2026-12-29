import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const { browser, page, errors } = await launch({ width: 1440, height: 900 });
page.setDefaultTimeout(15000);
page.setDefaultNavigationTimeout(25000);
const mark = (label) => console.log(`· ${label}`);

try {
  // 1. Decluttered Directory page (#/courses): clean entrypoints, template modal, no inline editor
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: '+ 新建课程' })).toBeVisible();
  await expect(page.getByRole('button', { name: '用 AI 助教建课' })).toBeVisible();
  await expect(page.locator('.showcase-card-featured')).toBeVisible();
  await expect(page.locator('.ucw-shell')).toHaveCount(0);
  mark('decluttered directory page (#/courses) verified');

  // 2. Open template picker modal -> enter Staged Wizard (#/courses/new?template=blank)
  await page.getByRole('button', { name: '+ 新建课程' }).click();
  await expect(page.locator('.hig-template-modal')).toBeVisible();
  await page.locator('.hig-template-card').first().click();
  await expect(page).toHaveURL(/#\/courses\/new\?template=blank$/);
  await expect(page.locator('.ucw-wizard-shell')).toBeVisible();
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'expanded');
  await expect(page.locator('.ucw-wizard-bar')).toContainText('1 / 4');
  const sdkVersion = await page.evaluate(() => window.AGISTutorCourseSDK?.version ?? null);
  expect(sdkVersion).toBe('1.1.0');
  mark('staged wizard shell & SDK v1.1.0 verified');

  // 3. Stage 1 Cover & Data: fill title, toggle Map Data on, attach built-in uc-davis (mixed-geometry split)
  await page.locator('.ucw-stage input[type="text"]').first().fill('校园空间认知微课');
  await page.getByRole('button', { name: /含地图 \/ 实操/ }).click();
  await page.locator('.ucw-preset-row select').selectOption('uc-davis');
  await page.getByRole('button', { name: '+ 挂载内置数据' }).click();
  await expect(page.locator('.ucw-layer-list')).toContainText('校园建筑与步道');
  mark('Stage 1 Cover & built-in preset dataset auto-split verified');

  // 4. Test 3-state Sidebar Collapse: manual rail toggle + medium screen auto-rail + mobile drawer
  await page.getByRole('button', { name: '收起为迷你轨' }).click();
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'rail');
  await expect.poll(async () => (await page.locator('.ucw-nav').boundingBox())?.width ?? 999).toBeLessThanOrEqual(60);
  await page.getByRole('button', { name: '展开步骤边栏' }).first().click();
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'expanded');

  // Medium narrow viewport (1080px) -> auto-collapses to mini rail
  await page.setViewportSize({ width: 1080, height: 800 });
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'rail');

  // Narrow mobile viewport (760px) -> hides inline nav, opens drawer via ☰
  await page.setViewportSize({ width: 760, height: 840 });
  await expect(page.locator('.ucw-nav')).toHaveCount(0);
  await page.getByRole('button', { name: '打开步骤导航' }).click();
  await expect(page.locator('.ucw-nav.is-drawer')).toBeVisible();
  await page.getByRole('button', { name: '关闭导航' }).click();
  await expect(page.locator('.ucw-nav.is-drawer')).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'expanded');
  mark('3-state responsive sidebar collapse (expanded / 54px rail / drawer) verified');

  // 5. WizardBar Next -> Stage 2 Chapter Edit + instant preview + Ctrl+Z undo
  await page.getByRole('button', { name: '下一步 →' }).click();
  await expect(page.locator('.ucw-wizard-bar')).toContainText('2 / 4');
  await expect(page.locator('.ucw-module-body.is-split')).toBeVisible();
  const titleInput = page.locator('.ucw-module-form-pane input[type="text"]').first();
  const prevTitle = await titleInput.inputValue();
  await titleInput.fill('空间指标分布规律');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('空间指标分布规律');
  await page.screenshot({ path: '.verification/course-wizard-split-light.png' });

  // Blur input and press Ctrl+Z -> document-level undo restores title
  await titleInput.blur();
  await page.keyboard.press('Control+z');
  await expect(titleInput).toHaveValue(prevTitle);

  // 5b. No-code collapsible data form for `bars` + multi-state preview sync
  await page.locator('.ucw-state-pills button[role="tab"]').nth(1).click();
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('维度 B 的对比特征');
  await page.locator('.ucw-state-pills button[role="tab"]').nth(0).click();

  const barsFold = page.locator('.ucw-visual-fold[data-visual-kind="bars"]');
  await expect(barsFold).toBeVisible();
  await expect(barsFold).not.toHaveAttribute('open', '');
  await barsFold.locator('summary').click();
  await expect(barsFold).toHaveAttribute('open', '');
  await barsFold.getByRole('button', { name: '+ 添加柱项' }).click();
  await barsFold.getByLabel('柱项 4 名称').fill('生态示范区');
  await barsFold.getByLabel('柱项 4 数值').fill('94');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('生态示范区');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('94');
  mark('Stage 2 focused chapter split edit, bars collapsible form, live preview & Ctrl+Z undo verified');

  // 6. On-demand </> Code & SDK Drawer -> auto-shrinks left sidebar to rail, insert geo-sketch, broken JSON guard & SDK tab
  await page.locator('.ucw-topbar').getByRole('button', { name: '</> 源码' }).click();
  await expect(page.locator('.ucw-code-drawer')).toBeVisible();
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'rail');

  await page.getByRole('tab', { name: 'SDK 速查' }).click();
  await expect(page.locator('.ucw-sdk-wrap')).toContainText('visual.kind = "geo-sketch"');
  await page.getByRole('tab', { name: 'JSON 源码' }).click();

  await page.getByRole('button', { name: '+ 插入模块 ▾' }).click();
  await page.getByRole('menuitem', { name: /空间几何示意画布（SVG）/ }).click();
  await page.getByRole('button', { name: '▶ 应用源码' }).click();
  await expect(page.locator('.ucw-wizard-bar')).toContainText('/ 5');

  // Broken JSON guard preserves course state + error locator & revert work
  const editor = page.locator('.ucw-code-editor');
  await editor.fill('{ invalid json');
  await page.getByRole('button', { name: '▶ 应用源码' }).click();
  await expect(page.locator('.ucw-error-card')).toBeVisible();
  await page.getByRole('button', { name: '定位问题 →' }).click();
  await page.getByRole('button', { name: '还原', exact: true }).click();
  await expect(page.locator('.ucw-error-card')).toHaveCount(0);
  await page.getByRole('button', { name: '关闭源码抽屉' }).click();
  await expect(page.locator('.ucw-nav')).toHaveAttribute('data-nav-mode', 'expanded');
  mark('on-demand </> Code & SDK drawer, auto-rail avoidance & broken JSON guard verified');

  // 6b. No-code collapsible data forms for formula / timeline / compare-matrix via sidebar "+ 加一节"
  // Formula
  await page.locator('.ucw-nav-add-btn').click();
  await page.getByRole('menuitem', { name: /公式实验室/ }).click();
  const formulaFold = page.locator('.ucw-visual-fold[data-visual-kind="formula"]');
  await expect(formulaFold).toBeVisible();
  await formulaFold.locator('summary').click();
  await expect(formulaFold.locator('.ucw-vis-formula-check.is-ok')).toContainText('默认试算：');
  await formulaFold.getByLabel(/数学表达式/).fill('(nir - red) /');
  await expect(formulaFold.locator('.ucw-vis-formula-check.is-warn')).toContainText('表达式暂不可计算');
  await formulaFold.getByLabel(/数学表达式/).fill('(nir - red) / (nir + red)');
  await expect(formulaFold.locator('.ucw-vis-formula-check.is-ok')).toContainText('默认试算：');
  await formulaFold.getByLabel('结果名称').fill('NDVI 指数');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('NDVI 指数');
  // Editing a parameter defaultValue updates the preview slider & live result immediately
  await formulaFold.getByLabel('参数 1 默认值').fill('0.85');
  await expect(page.locator('.ucw-module-preview-pane .wb-formula-value')).toContainText('0.717');
  await formulaFold.getByLabel('参数 1 默认值').fill('0.65');
  await page.screenshot({ path: '.verification/course-wizard-formula-light.png' });

  // Timeline
  await page.locator('.ucw-nav-add-btn').click();
  await page.getByRole('menuitem', { name: /演化步骤轨道/ }).click();
  const timelineFold = page.locator('.ucw-visual-fold[data-visual-kind="timeline"]');
  await expect(timelineFold).toBeVisible();
  await timelineFold.locator('summary').click();
  await timelineFold.getByRole('button', { name: '+ 添加节点' }).click();
  await timelineFold.getByLabel(/轨道短标签/).fill('步骤 04');
  await timelineFold.getByLabel(/节点标题/).fill('成果质检与发布');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('步骤 04');

  // Compare-matrix + dark mode screenshot
  await page.locator('.ucw-nav-add-btn').click();
  await page.getByRole('menuitem', { name: /多维对照矩阵/ }).click();
  const matrixFold = page.locator('.ucw-visual-fold[data-visual-kind="compare-matrix"]');
  await expect(matrixFold).toBeVisible();
  await matrixFold.locator('summary').click();
  await matrixFold.getByRole('button', { name: '+ 添加列' }).click();
  await matrixFold.getByLabel('第 4 列标题').fill('变形特征');
  await matrixFold.getByRole('button', { name: '+ 添加行' }).click();
  await matrixFold.getByLabel(/行名称/).fill('Lambert 等角');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('变形特征');
  await expect(page.locator('.ucw-module-preview-pane')).toContainText('Lambert 等角');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(160);
  await page.screenshot({ path: '.verification/course-wizard-matrix-dark.png' });
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await page.waitForTimeout(120);
  mark('no-code collapsible forms for formula, timeline & compare-matrix verified');

  // 6c. Map-scene authoring (P2): record current camera bounds + feature focus picking
  await page.locator('.ucw-nav-add-btn').click();
  await page.getByRole('menuitem', { name: /GeoJSON 实景地图/ }).click();
  const mapAuthorBar = page.locator('.ucw-map-author-bar');
  await expect(mapAuthorBar).toBeVisible();
  const recordBtn = mapAuthorBar.getByRole('button', { name: '记录当前视角' });
  await expect(recordBtn).toBeEnabled({ timeout: 15000 });
  await expect(page.locator('.ucw-bounds-readout')).toContainText('自动适配视野');

  // Zoom in once on the preview map, then record current view bounds
  await page.locator('.ucw-module-preview-pane button[aria-label="放大地图"]').click();
  await page.waitForTimeout(250);
  await recordBtn.click();
  await expect(page.locator('.ucw-bounds-readout.is-locked')).toContainText('已锁定自定义视角');
  await expect(mapAuthorBar.locator('.ucw-map-status-pill.is-locked')).toContainText('已锁定视角');

  // Enable click-to-focus picking mode on preview map
  await mapAuthorBar.getByRole('button', { name: '点选要素设为焦点' }).click();
  await expect(page.locator('.ucw-module-preview-pane .map-visual.is-picking')).toBeVisible();
  await expect(page.locator('.ucw-module-preview-pane .map-picking-hint')).toBeVisible();
  await page.screenshot({ path: '.verification/course-wizard-map-author-light.png' });

  // Verify focus chip management via quick-add + single-chip removal
  const initialChips = await page.locator('.ucw-focus-chip').count();
  const quickSelect = page.locator('select[aria-label="从图层列表快速添加焦点"]');
  await expect(quickSelect).toBeVisible();
  const secondOptionVal = await quickSelect.locator('option').nth(1).getAttribute('value');
  if (secondOptionVal) {
    await quickSelect.selectOption(secondOptionVal);
    await expect(page.locator('.ucw-focus-chip')).toHaveCount(initialChips + 1);
    await page.locator('.ucw-focus-chip-remove').last().click();
    await expect(page.locator('.ucw-focus-chip')).toHaveCount(initialChips);
  }

  // Dark mode screenshot of map-scene authoring & exit picking cleanly
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(160);
  await page.screenshot({ path: '.verification/course-wizard-map-author-dark.png' });
  await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
  await mapAuthorBar.getByRole('button', { name: '✓ 结束点选' }).click();
  await expect(page.locator('.ucw-module-preview-pane .map-visual.is-picking')).toHaveCount(0);
  mark('map-scene camera view capture & feature focus picking verified');

  // 7. Navigate to Stage 3 Extras & Stage 4 Publish -> Save & open student view
  await page.locator('.ucw-nav').getByRole('button', { name: /自测与速查/ }).click();
  await expect(page.locator('.ucw-stage')).toContainText('随堂自测');
  await page.getByRole('button', { name: '+ 新增自测题' }).click();
  await page.getByRole('button', { name: '下一步 →' }).click();
  await expect(page.locator('.ucw-publish-bar')).toBeVisible();
  await page.getByRole('button', { name: '✓ 保存并体验' }).click();
  await expect(page).toHaveURL(/#\/lesson\/[\w-]+$/);
  mark('Stage 3 Extras, Stage 4 Publish & save-to-student flow verified');

  // 8. Student view progress persistence + sidebar history dropdown
  await page.locator('.wb-course-renderer .studio-pill').nth(1).click();
  await expect(page.locator('.uni-progress-bar')).toBeVisible();
  await page.reload({ waitUntil: 'networkidle' });
  await expect(page.locator('.uni-progress-bar')).toBeVisible();
  await expect(page.locator('.wb-course-renderer .studio-pill').nth(1)).toHaveAttribute('aria-current', 'step');

  await page.getByRole('button', { name: '让 AI 修改本课' }).click();
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  mark('student progress persistence & AI drawer verified');

  // 9. Return to #/courses -> verify Resume Last Edited banner + Fork Official Showcase + SQL live preview
  await page.getByRole('link', { name: /返回自定义课程目录/ }).click();
  await expect(page).toHaveURL(/#\/courses$/);
  await expect(page.locator('.hig-resume-banner')).toBeVisible();
  await expect(page.locator('.hig-grouped-row')).toHaveCount(1);

  // Fork showcase into wizard -> jump to SQL lab chapter -> verify live SQL match preview
  await page.locator('.showcase-card-featured').getByRole('button', { name: '基于样板新建' }).click();
  await expect(page).toHaveURL(/#\/courses\/edit\/[\w-]+$/);
  await page.locator('.ucw-nav-mod-row').nth(3).locator('.ucw-nav-item').click();
  await expect(page.locator('.ucw-sql-readout')).toContainText('实时命中：');
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(200);
  await page.screenshot({ path: '.verification/course-wizard-sql-dark.png' });

  // Return to directory dark mode screenshot
  await page.getByRole('button', { name: '← 目录' }).click();
  await expect(page).toHaveURL(/#\/courses$/);
  await page.waitForTimeout(200);
  await page.screenshot({ path: '.verification/course-directory-grouped-dark.png', fullPage: true });
  mark('resume banner, showcase fork, SQL live match preview & dark mode verified');
} finally {
  await browser.close();
}

report(errors);
