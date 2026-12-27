import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const { browser, page, errors } = await launch({ width: 1440, height: 900 });
page.setDefaultTimeout(15000);
page.setDefaultNavigationTimeout(25000);
const mark = (label) => console.log(`· ${label}`);

try {
  // 1. Directory page (#/courses): clean entrypoints, no inline editor, no Studio cross-agent link
  await page.goto(`${base}/#/courses`, { waitUntil: 'networkidle' });
  await expect(page.getByRole('button', { name: '用 AI 助教建课' })).toBeVisible();
  await expect(page.getByRole('link', { name: '+ 手动新建课程' })).toBeVisible();
  await expect(page.locator('.showcase-card-featured')).toBeVisible();
  await expect(page.locator('a[href="#/studio"]', { hasText: '去 Studio' })).toHaveCount(0);
  await expect(page.locator('.ucw-shell')).toHaveCount(0);
  mark('directory page (#/courses) clean entrypoints verified');

  // 2. Navigate to dedicated TileMill workspace (#/courses/new)
  await page.getByRole('link', { name: '+ 手动新建课程' }).click();
  await expect(page).toHaveURL(/#\/courses\/new$/);
  await expect(page.locator('.ucw-shell')).toBeVisible();
  await expect(page.locator('.showcase-card-featured')).toHaveCount(0);
  await expect(page.locator('.ucw-resizer')).toBeVisible();
  const sdkVersion = await page.evaluate(() => window.AGISTutorCourseSDK?.version ?? null);
  expect(sdkVersion).toBe('1.1.0');
  mark('dedicated workspace (#/courses/new) & SDK v1.1.0 verified');

  // 3. Apple HIG Segmented Control -> SDK Cheatsheet tab
  await page.getByRole('tab', { name: 'SDK 速查' }).click();
  await expect(page.locator('.ucw-sdk-wrap')).toContainText('visual.kind = "geo-sketch"');
  await expect(page.locator('.ucw-sdk-wrap')).toContainText('visual.kind = "compare-matrix"');
  await expect(page.locator('.ucw-sdk-wrap')).toContainText('visual.kind = "profile-chart"');
  mark('SDK cheatsheet segmented tab verified');

  // 4. Progressive Disclosure "+ 插入模块" menu -> insert geo-sketch & compare-matrix
  await page.getByRole('tab', { name: '源码' }).click();
  await page.getByRole('button', { name: '+ 插入模块 ▾' }).click();
  await expect(page.locator('.hig-menu-popover')).toBeVisible();
  await page.getByRole('menuitem', { name: /空间几何示意画布（SVG）/ }).click();

  // TileMill on-demand contract: preview stays stale until explicit Run Preview
  await expect(page.locator('.ucw-stale-pill')).toBeVisible();
  await expect(page.locator('.wb-sketch-svg')).toHaveCount(0);

  // Click Run Preview -> renders geo-sketch chapter
  await page.getByRole('button', { name: '▶ 运行预览' }).click();
  await expect(page.locator('.ucw-synced-pill')).toBeVisible();
  await page.locator('.ucw-preview-canvas').getByRole('button', { name: '几何机理示意', exact: true }).click();
  await expect(page.locator('.wb-sketch-svg')).toBeVisible();
  await page.locator('.wb-sketch-point-group').nth(1).click();
  await expect(page.locator('.wb-profile-readout')).toContainText('站点 B');
  await page.screenshot({ path: '.verification/course-workspace-geo-sketch-light.png' });
  mark('TileMill on-demand Run Preview & geo-sketch interactive rendering verified');

  // 5. Broken JSON guard: error card shows without destroying preview
  const editor = page.locator('.ucw-code-editor');
  const validSnapshot = await editor.inputValue();
  await editor.fill('{ invalid json');
  await page.getByRole('button', { name: '▶ 运行预览' }).click();
  await expect(page.locator('.ucw-error-card')).toBeVisible();
  await expect(page.locator('.wb-sketch-svg')).toBeVisible();
  await editor.fill(validSnapshot);
  await page.getByRole('button', { name: '▶ 运行预览' }).click();
  await expect(page.locator('.ucw-error-card')).toHaveCount(0);
  mark('broken JSON guard preserves last good preview');

  // 6. Focus Preview toggle & Save -> URL transitions to #/courses/edit/<id>
  await page.getByRole('button', { name: '专注预览' }).click();
  await expect(page.locator('.ucw-editor-pane')).toBeHidden();
  await page.getByRole('button', { name: '恢复分栏' }).click();
  await expect(page.locator('.ucw-editor-pane')).toBeVisible();

  await page.getByRole('button', { name: '保存', exact: true }).click();
  await expect(page).toHaveURL(/#\/courses\/edit\/[\w-]+$/);
  await expect(page.locator('.ucw-status-dot')).toContainText('已保存');
  mark('focus preview toggle & save route transition verified');

  // 7. Open student view via ··· menu -> verify student view + solidified sidebar History dropdown
  await page.getByRole('button', { name: '更多课程操作' }).click();
  await page.getByRole('menuitem', { name: /在学生视角打开/ }).click();
  await expect(page).toHaveURL(/#\/lesson\/[\w-]+$/);
  await expect(page.getByRole('link', { name: '在工作台编辑' })).toBeVisible();

  // Open right-hand sidebar AI drawer and test solidified History dropdown menu
  await page.getByRole('button', { name: '让 AI 修改本课' }).click();
  await expect(page.locator('.compact-agent-drawer')).toBeVisible();
  await page.getByRole('button', { name: '历史对话' }).click();
  const historyPopover = page.locator('.studio-history-popover');
  await expect(historyPopover).toBeVisible();
  const historyStyle = await historyPopover.evaluate((el) => {
    const cs = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    return {
      position: cs.position,
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      zIndex: Number(cs.zIndex) || 0,
      inViewport: rect.left >= 0 && rect.right <= window.innerWidth + 2,
    };
  });
  expect(historyStyle.position).toBe('absolute');
  expect(historyStyle.width).toBeGreaterThanOrEqual(240);
  expect(historyStyle.zIndex).toBeGreaterThanOrEqual(1000);
  expect(historyStyle.inViewport).toBe(true);
  await page.screenshot({ path: '.verification/course-lesson-history-dropdown.png' });
  await page.getByRole('button', { name: '关闭', exact: true }).click();
  mark('student view & solidified sidebar history dropdown verified');

  // 8. Return to #/courses -> verify Apple HIG Inset Grouped List + overflow menu + dark mode
  await page.getByRole('link', { name: /返回自定义课程目录/ }).click();
  await expect(page).toHaveURL(/#\/courses$/);
  await expect(page.locator('.hig-grouped-list')).toBeVisible();
  await expect(page.locator('.hig-grouped-row')).toHaveCount(1);
  await page.locator('.hig-grouped-row .hig-more-btn').click();
  await expect(page.locator('.hig-grouped-row .hig-menu-popover')).toBeVisible();

  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await page.waitForTimeout(200);
  await page.screenshot({ path: '.verification/course-directory-grouped-dark.png', fullPage: true });
  mark('Apple HIG Inset Grouped List, overflow menu & dark mode verified');
} finally {
  await browser.close();
}

report(errors);
