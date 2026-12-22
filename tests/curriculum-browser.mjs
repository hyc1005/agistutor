import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);

try {
  await page.goto(`${base}/#/`, { waitUntil: 'networkidle' });
  const nav = page.locator('nav a');
  await expect(nav).toHaveText(['学习首页', 'Agent 工作台', '自定义课程']);
  await expect(nav.first()).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.route-node')).toHaveCount(14);
  await expect(page.locator('.route-graph')).toBeVisible();

  const heroMap = page.locator('.hero-map');
  await heroMap.scrollIntoViewIfNeeded();
  const heroEqual = heroMap.getByRole('button', { name: '等面积投影', exact: true });
  await expect(heroMap.getByRole('img')).toHaveAccessibleName(/墨卡托投影/);
  const colors = () => heroMap.locator('svg .projection-map-land[style]').evaluateAll(
    paths => paths.map(path => getComputedStyle(path).fill)
  );
  const originalColors = await colors();
  expect(originalColors).toContain('rgb(113, 89, 156)');
  expect(originalColors).toContain('rgb(186, 104, 46)');
  await heroMap.getByRole('button', { name: '墨卡托投影' }).focus();
  await page.keyboard.press('Tab');
  await expect(heroEqual).toBeFocused();
  await page.keyboard.press('Space');
  await expect(heroEqual).toHaveAttribute('aria-pressed', 'true');
  await expect(heroMap.getByRole('img')).toHaveAccessibleName(/等面积投影/);
  await expect(heroMap).toContainText('14 倍');
  expect(await colors()).toEqual(originalColors);
  await expect(page).toHaveURL(/#\/$/);
  await heroMap.getByRole('link', { name: /看完整地球投影讲解/ }).click();
  await expect(page).toHaveURL(/#\/curriculum\/earth$/);
  await page.goto(`${base}/#/`);
  await page.getByRole('link', { name: '查看课程路线' }).click();
  await expect(page.locator('#course-route')).toBeFocused();
  for (const [label, route] of [[/哪栋建筑/, /#\/learn\/building-area$/], [/离 AED/, /#\/learn$/]]) {
    await page.locator('.case-card').filter({ hasText: label }).getByRole('link').click();
    await expect(page).toHaveURL(route);
    await page.evaluate(() => localStorage.clear());
    await page.goto(`${base}/#/`);
  }

  const analysis = page.locator('.route-node[href="#/curriculum/analysis"]');
  const prerequisites = await analysis.getAttribute('aria-label');
  await analysis.hover();
  const related = page.locator('.route-node[data-related=true]');
  expect(await related.count()).toBeGreaterThan(2);
  await expect(related.and(page.locator('[data-relation=prereq]'))).toHaveCount(2);
  await expect(related.and(page.locator('[data-relation=next]')).first()).toBeVisible();
  for (const title of await page.locator('.route-node[data-relation=prereq] strong').allTextContents()) {
    expect(prerequisites).toContain(title);
  }
  await page.locator('h1').hover();
  await analysis.focus();
  expect(await related.count()).toBeGreaterThan(2);
  await page.locator('.route-node[href="#/curriculum/earth"]').focus();
  await expect(page.locator('.route-node[data-relation=self]')).toHaveAttribute('href','#/curriculum/earth');
  await expect(page.locator('.route-node[data-relation=prereq]')).toHaveCount(0);
  // Only the active view is mounted. Check each entry point in its own view.
  await expect(page.locator('.route-graph a[href="#/curriculum/earth"]')).toHaveCount(1);
  await heroMap.scrollIntoViewIfNeeded();
  await expect(heroMap.locator('a[href="#/curriculum/earth"]')).toHaveCount(2);
  await expect(page.locator('.case-card')).toHaveCount(2);
  for (const image of await page.locator('.case-card img').all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
  }

  // The graph paints stage bands first, edges above them, nodes above edges.
  await page.locator('.route-graph').scrollIntoViewIfNeeded();
  const stacking = await page.evaluate(() => {
    const z = (selector) => Number(getComputedStyle(document.querySelector(selector)).zIndex);
    const edges = document.querySelector('.route-edges');
    const paths = [...edges.querySelectorAll('path.route-edge')];
    let hit = null;
    edges.style.pointerEvents = 'auto';
    for (const path of paths) {
      path.style.pointerEvents = 'visibleStroke';
      const box = edges.getBoundingClientRect();
      for (const fraction of [0.25, 0.5, 0.75]) {
        const point = path.getPointAtLength(path.getTotalLength() * fraction);
        const stack = document.elementsFromPoint(box.left + point.x, box.top + point.y);
        const pathIndex = stack.findIndex((node) => node.tagName === 'path' && node.classList.contains('route-edge'));
        const bandIndex = stack.findIndex((node) => node.classList.contains('stage-band'));
        if (pathIndex < 0 || bandIndex < 0) continue;
        hit = {
          pathIndex,
          bandIndex,
          nodeIndex: stack.findIndex((node) => node.classList.contains('route-node')),
        };
        break;
      }
      if (hit) break;
    }
    paths.forEach((path) => { path.style.pointerEvents = ''; });
    edges.style.pointerEvents = '';
    return { edgeZ: z('.route-edges'), bandZ: z('.stage-band'), nodeZ: z('.route-node'), hit };
  });
  assert.ok(stacking.edgeZ > stacking.bandZ, `关系线层级 ${stacking.edgeZ} 应高于阶段背景 ${stacking.bandZ}`);
  assert.ok(stacking.nodeZ > stacking.edgeZ, `节点层级 ${stacking.nodeZ} 应高于关系线 ${stacking.edgeZ}`);
  assert.ok(stacking.hit, '没有找到与阶段背景重叠的关系线段');
  assert.ok(stacking.hit.pathIndex < stacking.hit.bandIndex, '关系线被阶段背景遮挡');
  assert.ok(stacking.hit.nodeIndex < 0 || stacking.hit.pathIndex < stacking.hit.nodeIndex, '关系线被课程节点遮挡');
  await page.locator('.route-graph').screenshot({ path: '.verification/curriculum-graph.png' });

  await page.getByRole('tab', { name: '列表', exact: true }).click();
  await expect(page.locator('.route-item')).toHaveCount(14);
  await expect(page.locator('.route-item a[href="#/curriculum/earth"]')).toHaveCount(1);
  await expect(page.locator('.route-list')).toBeVisible();
  await page.getByRole('tab', { name: '关系图', exact: true }).click();
  await expect(page.locator('.route-graph')).toBeVisible();
  await page.screenshot({ path: '.verification/curriculum-home.png', fullPage: true });
  console.log('desktop route graph and list toggled');

  await page.locator('.route-node').filter({ hasText: '地理信息系统原理' }).click();
  await expect(page).toHaveURL(/#\/curriculum\/gis$/);
  await expect(page.locator('.detail-head h1')).toHaveText('地理信息系统原理');
  await expect(page.locator('.goal-list li')).toHaveCount(3);
  await expect(page.locator('.detail-meta .status-chip')).toHaveText('案例已开放');
  await expect(page.getByRole('link', { name: '进入 RustGIS 实操（电脑）', exact: true })).toHaveAttribute('href', '#/lab/building-area');
  await page.screenshot({ path: '.verification/curriculum-detail.png', fullPage: true });

  await page.goto(`${base}/#/curriculum/earth`);
  await expect(page.locator('.detail-head h1')).toHaveText('地球科学概论');
  await expect(page.locator('.earth-module-card')).toHaveCount(3);
  await expect(page.locator('.illustration-pair figure')).toHaveCount(2);
  await expect(page.locator('.projection-illustration')).toHaveClass(/distortion/);
  await page.getByRole('tab', { name: /等面积平面/ }).click();
  await expect(page.locator('.projection-illustration')).toHaveClass(/comparison/);
  await expect(page.locator('.projection-demo select option')).toHaveCount(6);
  await expect(page.locator('.projection-demo select optgroup')).toHaveCount(2);
  await page.locator('.projection-demo select').selectOption('guyou');
  await expect(page.locator('.projection-demo svg')).toHaveAttribute('aria-label', /居尤/);
  await expect(page.locator('.tissot-toggle')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.tissot-toggle').click();
  await expect(page.locator('.tissot-toggle')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.earth-quiz-item').nth(0).getByRole('button', { name: /Equal Earth/ }).click();
  await expect(page.locator('.earth-quiz-feedback').first()).toContainText('对。');
  await expect(page.locator('.projection-practice .projection-map path').first()).toBeVisible();
  const before = await page.locator('.projection-practice .projection-map path').first().getAttribute('d');
  await page.locator('.projection-practice').getByRole('button', { name: 'Equal Earth 等面积投影' }).click();
  assert.notEqual(await page.locator('.projection-practice .projection-map path').first().getAttribute('d'), before);
  await expect(page.getByRole('heading', { name: '格陵兰真的和非洲一样大吗？' })).toBeVisible();
  await page.getByRole('button', { name: /叠到一起比大小/ }).click();
  await expect(page.getByRole('img', { name: /等面积投影，非洲为橙色/ })).toBeVisible();
  await page.goto(`${base}/#/projection`);
  await expect(page.locator('.detail-head h1')).toHaveText('地球科学概论');
  await page.getByRole('link', { name: '进入 RustGIS 实操（电脑）', exact: true }).first().click();
  await page.getByRole('button', { name: /找到坐标系并更换投影/ }).click();
  await expect(page.locator('.task-card h1')).toHaveText('找到坐标系并更换投影', { timeout: 120000 });
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect(page.locator('.task-card')).toContainText('检查这一步');
  await page.getByRole('button', { name: '查看操作提示' }).click();
  await expect(page.locator('.task-card')).toContainText('Equal Earth 等积投影');

  await page.goto(`${base}/#/curriculum/survey`);
  await expect(page.getByRole('button', {name:'查看概念演示'})).toBeVisible();
  await page.getByRole('button', {name:'查看概念演示'}).click();
  await expect(page.locator('#course-task')).toBeFocused();
  await expect(page.getByText(/独立练习/)).toHaveCount(0);
  // First verify tilted rod produces realistic oversized reading (1.500 / cos(12°) = 1.534 m)
  await page.getByRole('button', { name: /切到小人 B · 开镜瞄准/ }).click();
  await page.getByRole('button', { name: '自动对准标尺' }).click();
  await page.getByRole('button', { name: /记录后视 \(A 点\) \(1\.534 m\)/ }).click();
  await expect(page.locator('.survey-fieldbook')).toContainText('1.534');
  // Reset, level vertically, and verify clean 1.500 / 101.500
  await page.getByRole('button', { name: /重新实操/ }).click();
  await page.getByRole('button', { name: '一键扶垂直' }).click();
  await page.getByRole('button', { name: /切到小人 B · 开镜瞄准/ }).click();
  await page.getByRole('button', { name: '自动对准标尺' }).click();
  await page.getByRole('button', { name: /记录后视 \(A 点\) \(1\.500 m\)/ }).click();
  await expect(page.locator('.survey-fieldbook')).toContainText('1.500');
  await expect(page.locator('.survey-fieldbook')).toContainText('101.500');
  const surveyCardImg = page.locator('.survey-warmup-card .visual-card-img').first();
  await surveyCardImg.scrollIntoViewIfNeeded();
  await expect.poll(() => surveyCardImg.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('.survey-phase-strip li')).toHaveCount(5);
  await page.locator('.earth-quiz-item').first().getByRole('button', { name: /超过 ±10 mm 容差/ }).click();
  await expect(page.locator('.earth-quiz-feedback').first()).toContainText('对。');
  await page.goto(`${base}/#/curriculum/gnss`);
  await page.getByRole('button', { name: '1 颗星 · 卫星 A' }).click();
  await expect(page.getByRole('img', { name: /小蓝点沿 500 米圆环游走/ })).toBeVisible();
  await page.getByRole('button', { name: '2 颗星 · A + B' }).click();
  await expect(page.getByRole('img', { name: /只剩图书馆与湖心亭两个闪烁候选地标/ })).toBeVisible();
  await page.getByRole('button', { name: '3 颗星 · 加入 C' }).click();
  await expect(page.getByText(/卫星 C 的 330 米测距圈正好扫过图书馆/)).toBeVisible();
  await expect(page.getByText(/独立练习/)).toHaveCount(0);
  await expect(page.locator('.visual-card')).toHaveCount(2);
  await expect(page.locator('.visual-card').first()).toContainText('300 米');
  await expect(page.locator('.visual-card').nth(1)).toContainText('第 4 颗');
  await page.getByRole('tab', { name: '卫星分布（DOP）' }).click();
  await page.getByRole('button', { name: '挤在同一侧（差几何）' }).click();
  await expect(page.locator('.gnss-lab-svg')).toHaveAttribute('aria-label', /不确定区大/);
  await page.locator('.earth-quiz-item').first().getByRole('button', { name: /多路径效应/ }).click();
  await expect(page.locator('.earth-quiz-feedback').first()).toContainText('对。');
  await page.goto(`${base}/#/curriculum/remote`);
  await page.getByRole('button', {name:'假彩色 4/3/2'}).first().click();
  await expect(page.locator('.crop-frame img')).toHaveAttribute('src', /false-colour/);
  await expect(page.locator('.band-key')).toContainText('近红外（波段 4） → 红通道');
  await expect(page.getByRole('button', { name: '检查答案' })).toHaveCount(0);

  await page.goto(`${base}/#/curriculum/gis`);
  await page.getByRole('button', { name: /看表里亮起来的那行/ }).click();
  await expect(page.getByRole('row', { name: /Walker Hall/ })).toHaveClass('study-active');
  await page.getByRole('button', { name: /换成 Olson Hall 试试/ }).click();
  await expect(page.getByRole('button', { name: '在地图选中 Olson Hall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('row', { name: /Olson Hall/ })).toHaveClass('study-active');

  await page.goto(`${base}/#/curriculum/cartography`);
  await page.getByRole('button', { name: /拿图例反向核对/ }).click();
  await expect(page.locator('.cartography-key')).toContainText('缓冲范围内步道');
  await page.getByRole('button', { name: /装进 A4 纸版式/ }).click();
  await expect(page.locator('.cartography-paper')).toBeVisible();

  await page.goto(`${base}/#/curriculum/analysis`);
  const clip = page.locator('.study-state');
  const clipMap = clip.getByRole('img', { name: /原始步道|绿色部分保留/ });
  await expect(clipMap).toHaveAccessibleName(/原始步道/);
  const originalLine = await clipMap.locator('polyline').first().getAttribute('points');
  await clip.getByRole('button', { name: '裁剪后' }).click();
  await expect(clipMap.locator('polyline')).toHaveCount(2);
  await expect(clipMap.locator('polyline').first()).toHaveAttribute('points', originalLine);
  await expect(clip).toContainText('沿路步行的距离还要看步道如何连接');
  await clip.getByRole('button', { name: '放大步道与边界交接处' }).click();
  const zoom = clip.getByRole('img', { name: '裁剪切点的局部放大图' });
  await expect(zoom).toBeVisible();
  await expect(zoom).toHaveAttribute('data-camera', 'cut');
  await expect.poll(async () => {
    const [, , w] = (await zoom.getAttribute('viewBox') ?? '0 0 360 245').split(/\s+/).map(Number);
    return Math.round(w);
  }).toBe(48);
  const zoomBounds = await zoom.getAttribute('viewBox');
  await clip.getByRole('button', { name: '裁剪前' }).click();
  await expect(zoom).toHaveAttribute('viewBox', zoomBounds);
  await page.getByRole('button', { name: /推近看截断点/ }).click();
  await expect(zoom).toBeVisible();
  await expect(zoom.locator('polyline')).toHaveCount(2);

  await page.goto(`${base}/#/curriculum/development`);
  await expect(page.locator('.webgis-layers-stage')).toBeVisible();
  await expect(page.locator('.webgis-plate')).toHaveCount(3);
  await page.getByRole('tab', { name: '阶梯拆解' }).click();
  await expect(page.locator('.webgis-viewport.is-cascade')).toBeVisible();
  await page.getByRole('button', { name: /03 视图层/ }).click();
  await expect(page.locator('.webgis-readout')).toContainText('业务 API 交互叠加');
  await page.getByRole('checkbox', { name: '隐藏 数据层' }).uncheck();
  await expect(page.locator('.webgis-plate[data-layer-id="data"]')).toHaveClass(/is-hidden/);
  await page.getByRole('tab', { name: '平铺对比' }).click();
  await expect(page.locator('.webgis-viewport.is-grid')).toBeVisible();
  await page.getByRole('tab', { name: '合并底图' }).click();
  await expect(page.locator('.webgis-viewport.is-flat')).toBeVisible();
  await expect(page.locator('.webgis-req-stage')).toBeVisible();
  await page.getByRole('tab', { name: '局部放大' }).click();
  await expect(page.locator('.webgis-req-dock')).toContainText('4×4 瓦片');
  await page.getByRole('button', { name: '向右滑 →' }).click();
  await expect(page.locator('.webgis-req-dock')).toContainText('复用缓存 2');
  await page.getByRole('checkbox', { name: '按视野查建筑' }).check();
  await expect(page.locator('.webgis-req-dock')).toContainText('BBOX:');
  await expect(page.getByRole('button', { name: '下载真实 GeoJSON' })).toBeEnabled();

  await page.goto(`${base}/#/curriculum/web3d`);
  const d8Guide = page.locator('.concept-guide').first();
  await expect(d8Guide.locator('canvas')).toBeVisible();
  await d8Guide.getByRole('button', { name: /下雨汇流：数出蓝色河道/ }).click();
  await expect(d8Guide.locator('.stage-kicker')).toContainText('最大累积 49 格');
  await d8Guide.getByRole('button', { name: '双沟交汇' }).click();
  await expect(d8Guide.locator('.stage-kicker')).toContainText('最大累积 49 格');
  await d8Guide.getByRole('button', { name: '平地（无流向）' }).click();
  await expect(d8Guide.locator('.stage-kicker')).toContainText('最大累积 1 格');
  await d8Guide.getByRole('button', { name: '单谷汇流' }).click();
  await d8Guide.getByRole('button', { name: '俯视（平面图）' }).click();
  await expect(d8Guide.getByRole('img', { name: /三维 D8 水文沙盘，俯视/ })).toBeVisible();
  await d8Guide.getByRole('button', { name: '立体斜视' }).click();
  await page.screenshot({ path: '.verification/concept-terrain.png', fullPage: true });
  await expect(page.getByText(/独立练习/)).toHaveCount(0);
  await page.getByLabel('施工封闭北侧步道').check();
  await expect(page.getByLabel('施工封闭北侧步道')).toBeChecked();
  for (const img of await page.locator('.visual-card-img').all()) {
    await img.scrollIntoViewIfNeeded();
    await expect.poll(() => img.evaluate(node => node.naturalWidth)).toBeGreaterThan(0);
  }

  const fallbackPage = await browser.newPage({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  try {
    await fallbackPage.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        return type.startsWith('webgl') ? null : original.call(this, type, options);
      };
    });
    await fallbackPage.goto(`${base}/#/curriculum/web3d`);
    const fallbackGuide = fallbackPage.locator('.concept-guide').first();
    await expect(fallbackGuide.getByText(/三维视图暂不可用/)).toBeVisible();
    await expect(fallbackGuide.getByRole('img', { name: /7乘7 DEM 网格/ })).toBeVisible();
  } finally {
    await fallbackPage.close();
  }

  await page.goto(`${base}/#/curriculum/not-a-course`);
  await expect(page.locator('.detail-missing h1')).toHaveText('没有找到这门课程');

  // The retired capstone route falls back instead of resurrecting a course.
  await page.goto(`${base}/#/curriculum/thesis`);
  await expect(page.locator('.detail-missing h1')).toHaveText('没有找到这门课程');
  await expect(page.locator('.route-node, .route-item')).toHaveCount(0);
  console.log('course detail open, planned and missing states passed');

  await page.goto(`${base}/#/`);
  // Inside Hero fold, top-edge hover stays suppressed; scrolling past Hero allows header reveal.
  await page.mouse.move(240, 12);
  await expect(page.locator('.site-header')).toHaveClass(/is-hidden/);
  await page.evaluate(() => {
    const hero = document.querySelector('.hero-scrolly-track') ?? document.querySelector('.hero-stage');
    window.scrollTo(0, (hero?.offsetHeight ?? window.innerHeight) + 40);
  });
  await page.mouse.move(240, 120);
  await page.mouse.move(240, 16);
  await expect(page.locator('.site-header')).not.toHaveClass(/is-hidden/);
  await page.getByRole('link', { name: '自定义课程' }).click();
  await expect(page).toHaveURL(/#\/courses$/);
  await expect(page.locator('nav a[aria-current="page"]')).toHaveText('自定义课程');
  console.log('header navigation to custom courses passed');

  await page.goto(`${base}/#/learn/building-area`, { waitUntil: 'networkidle' });
  await expect(page.locator('.page-desktop-hint')).toBeHidden();
  await expect(page.locator('.map-canvas')).toHaveAttribute('data-camera', /.+/, { timeout: 25000 });
  await page.goto(`${base}/#/lab/building-area`);
  await expect(page.locator('.lab-desktop-hint')).toBeHidden();
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑', { timeout: 120000 });
  const headerBox = await page.locator('.task-header.is-draggable').boundingBox();
  const cardBefore = await page.locator('.task-card').boundingBox();
  await page.mouse.move(headerBox.x + 40, headerBox.y + 12);
  await page.mouse.down();
  await page.mouse.move(headerBox.x + 120, headerBox.y - 50, { steps: 6 });
  await page.mouse.up();
  const cardAfter = await page.locator('.task-card').boundingBox();
  expect(cardAfter.x).toBeGreaterThan(cardBefore.x + 40);
  expect(cardAfter.y).toBeLessThan(cardBefore.y - 25);
  await page.goto(`${base}/#/courses`);
  await expect(page.locator('.lesson-heading h1')).toHaveText('自定义课程');
  console.log('legacy lesson, lab and custom course routes preserved');

  await page.goto(`${base}/#/`);
  await page.evaluate(() => {
    localStorage.setItem('agistutor:uc-davis-central-v1:progress', JSON.stringify({ page: 'lab', scene: 0, step: 2 }));
    localStorage.setItem('agistutor:building-area-v1:progress', JSON.stringify({ page: 'learn', scene: 0, step: 3 }));
  });
  await page.reload({ waitUntil: 'networkidle' });
  const aedCard = page.locator('.case-card').filter({ hasText: '校园 AED 覆盖分析' });
  const buildingCard = page.locator('.case-card').filter({ hasText: '校园建筑占地面积' });
  await expect(aedCard).toContainText('学习中');
  await expect(aedCard).toContainText('继续学习');
  await expect(buildingCard).toContainText('已完成');
  await expect(buildingCard).toContainText('回顾案例');
  await expect(page.getByRole('link', { name: /继续：校园 AED 覆盖分析/ })).toHaveAttribute('href', '#/lab');
  console.log('existing case progress reflected without migration');

  await page.goto(`${base}/#/curriculum/software`);
  await page.getByRole('button', { name: '待复核工程', exact: true }).click();
  await expect(page.getByRole('table', { name: '操作记录与输出图层' })).toContainText('缺少使用该缓冲边界生成的裁剪步道');
  await page.getByRole('button', { name: '完整对照工程', exact: true }).click();
  await expect(page.getByRole('table', { name: '操作记录与输出图层' })).toContainText('Paths in Buffer');
  await page.getByRole('link', { name: '进入 RustGIS 实操（电脑）' }).click();
  const projectFile = page.locator('input[type="file"]');
  await projectFile.setInputFiles({ name: 'invalid.rgis', mimeType: 'application/json', buffer: Buffer.from('invalid') });
  await expect(page.getByRole('alert')).toContainText('无法读取这份工程');
  await expect(page.getByRole('table', { name: '操作记录与输出图层' })).toHaveCount(0);
  await projectFile.setInputFiles('public/data/aed-review-complete.rgis');
  await expect(page.locator('.task-card h1')).toHaveText('沿操作记录复核校园 AED 工程');
  const projectText = await (await page.request.get(`${base}/data/aed-review-complete.rgis`)).text();
  await page.evaluate(text => localStorage.setItem('agistutor:uc-davis-central-v1:project', text), projectText);
  await page.goto(`${base}/#/curriculum/gis`);
  await page.getByRole('button', { name: /看表里亮起来的那行/ }).click();
  await expect(page.getByRole('row', { name: /Walker Hall/ })).toHaveClass('study-active');
  await page.getByRole('button', { name: /换成 Olson Hall 试试/ }).click();
  await expect(page.getByRole('button', { name: '在地图选中 Olson Hall' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('row', { name: /Olson Hall/ })).toHaveClass('study-active');

  await page.goto(`${base}/#/curriculum/cartography`);
  await page.getByRole('button', { name: /拿图例反向核对/ }).click();
  await expect(page.locator('.cartography-key')).toContainText('缓冲范围内步道');
  await page.getByRole('button', { name: /装进 A4 纸版式/ }).click();
  await expect(page.locator('.cartography-paper')).toBeVisible();

  await page.goto(`${base}/#/curriculum/analysis`);
  await page.getByRole('link', { name: /用分析成果制作校园图/ }).click();
  await expect(page.locator('.task-card h1')).toHaveText('点要素：突出教学 AED');
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect.poll(() => page.evaluate(() => localStorage.getItem('agistutor:cartography-aed-v1:project'))).toContain('Paths in Buffer');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('agistutor:uc-davis-central-v1:project'))).toBe(projectText);
  await page.goto(`${base}/#/software/lab`);
  await page.getByRole('button', { name: '打开本机 AED 成果' }).click();
  await expect(page.locator('.task-card h1')).toHaveText('沿操作记录复核校园 AED 工程');

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148' });
  try {
    await mobile.goto(`${base}/#/`, { waitUntil: 'networkidle' });
    const mobileMap = mobile.locator('.hero-map');
    const mobileEqual = mobileMap.getByRole('button', { name: '等面积投影', exact: true });
    await expect(mobileMap.getByRole('img')).toBeVisible();
    await mobileEqual.tap();
    await expect(mobileEqual).toHaveAttribute('aria-pressed', 'true');
    await expect(mobileMap.locator('svg text')).toHaveText(['格陵兰', '非洲']);
    const [titleBox, mapBox, toggleBox, linkBox] = await Promise.all([
      mobile.locator('.hero-copy h1').boundingBox(),
      mobileMap.getByRole('img').boundingBox(),
      mobileEqual.boundingBox(),
      mobileMap.getByRole('link').boundingBox(),
    ]);
    expect(titleBox.y).toBeLessThan(mapBox.y);
    expect(mapBox.y + mapBox.height).toBeLessThan(toggleBox.y);
    expect(toggleBox.y).toBeLessThan(linkBox.y);
    await expect(mobile.locator('.route-list')).toBeVisible();
    await expect(mobile.locator('.route-graph')).toHaveCount(0);
    await expect(mobile.locator('.route-item')).toHaveCount(14);
    const boxes = await mobile.locator('nav a').evaluateAll((nodes) => nodes.map((node) => {
      const box = node.getBoundingClientRect();
      return { text: node.textContent, left: box.left, right: box.right, width: box.width };
    }));
    assert.deepEqual(boxes.map((box) => box.text), ['学习首页', '自定义课程']);
    for (let index = 0; index < boxes.length; index += 1) {
      assert.ok(boxes[index].width > 0, '导航项不可见');
      assert.ok(boxes[index].left >= 0 && boxes[index].right <= 390, '导航项超出屏幕');
      if (index > 0) assert.ok(boxes[index].left >= boxes[index - 1].right, '导航项重叠');
    }
    await mobile.screenshot({ path: '.verification/curriculum-mobile.png', fullPage: true });

    await mobile.getByRole('tab', { name: '关系图', exact: true }).click();
    await expect(mobile.locator('.route-graph')).toBeVisible();
    await mobile.getByRole('tab', { name: '列表', exact: true }).click();
    await expect(mobile.locator('.route-list')).toBeVisible();

    const filters = mobile.getByLabel('按学习形式筛选');
    await filters.selectOption('concept');
    await expect(mobile.locator('.route-item a[href="#/curriculum/survey"]')).toBeVisible();
    await expect(mobile.locator('.route-item a[href="#/curriculum/cartography"]')).toHaveCount(0);
    await filters.selectOption('practice');
    await expect(mobile.locator('.route-item a[href="#/curriculum/cartography"]')).toBeVisible();
    await expect(mobile.locator('.route-item a[href="#/curriculum/survey"]')).toHaveCount(0);
    await filters.selectOption('all');
    await mobile.locator('.route-item').filter({ hasText: '地理信息系统原理' }).getByRole('link').first().click();
    await expect(mobile).toHaveURL(/#\/curriculum\/gis$/);
    await expect(mobile.locator('.detail-head h1')).toHaveText('地理信息系统原理');
    await expect(mobile.getByRole('link', { name: '进入 RustGIS 实操（电脑）', exact: true })).toBeVisible();

    await mobile.goto(`${base}/#/curriculum/database`);
    await expect(mobile.getByText('尚未启用筛选条件')).toBeVisible();
    const guide = mobile.locator('.concept-guide');
    const next = guide.getByRole('button', { name: '下一步' });
    await next.focus();
    await next.press('Enter');
    await expect(mobile.getByText('结果 ID：A、B', { exact: true })).toBeVisible();
    await guide.getByRole('button', { name: '只看优先级' }).click();
    await expect(mobile.getByText('结果 ID：A、C', { exact: true })).toBeVisible();
    await next.click();
    await expect(mobile.getByText('结果 ID：A', { exact: true })).toBeVisible();
    await guide.getByRole('button', { name: /用 OR 取并集/ }).click();
    await expect(mobile.getByText('结果 ID：A、B、C', { exact: true })).toBeVisible();
    await expect(mobile.getByRole('row', { name: /B 照明/ })).toContainText('仅类别满足');
    await expect(mobile.getByRole('row', { name: /C 座椅/ })).toContainText('仅优先级满足');
    await expect(mobile.getByRole('img', { name: /已选 A、B、C/ })).toBeVisible();
    await expect(guide.getByRole('link', { name: '进入 RustGIS 实操（电脑）' })).toHaveAttribute('href', '#/database/lab');
    await guide.getByRole('button', { name: '上一步' }).click();
    await expect(mobile.getByText('结果 ID：A', { exact: true })).toBeVisible();
    expect(await mobile.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual((await mobile.viewportSize()).width);
    await mobile.goto(`${base}/#/curriculum/remote`);
    await mobile.getByRole('button', { name: '假彩色 4/3/2' }).click();
    await expect(mobile.locator('.band-key')).toContainText('近红外（波段 4） → 红通道');
    await mobile.getByRole('button', { name: '放大缺失条带' }).click();
    await expect(mobile.getByRole('img', { name: /扫描缺失条带/ })).toBeVisible();

    const rustgisRequests = [];
    mobile.on('request', request => { if (request.url().includes('/rustgis/')) rustgisRequests.push(request.url()); });
    for (const route of ['lab', 'lab/building-area', 'projection/lab', 'database/lab', 'remote/lab', 'cartography/lab', 'cartography/lab/aed', 'software/lab']) {
      await mobile.goto(`${base}/#/${route}`);
      await expect(mobile.getByRole('heading', { name: '本节实操需要使用电脑' })).toBeVisible();
      await expect(mobile.getByRole('button', { name: '复制实操链接' })).toBeVisible();
      await expect(mobile.getByRole('link', { name: '返回概念讲解' })).toBeVisible();
      await expect(mobile.locator('iframe')).toHaveCount(0);
    }
    expect(rustgisRequests).toEqual([]);

    await mobile.goto(`${base}/#/learn/building-area`);
    await expect(mobile.locator('.page-desktop-hint')).toBeVisible();
    await mobile.locator('.page-desktop-hint').screenshot({ path: '.verification/mobile-learn-hint.png' });
    await mobile.goto(`${base}/#/learn/building-area`);
    await mobile.locator('.page-desktop-hint').getByRole('button', { name: '我知道了' }).click();
    await expect(mobile.locator('.page-desktop-hint')).toHaveCount(0);
    await mobile.reload();
    await expect(mobile.locator('.page-desktop-hint')).toHaveCount(0);
    await mobile.goto(`${base}/#/learn`);
    await expect(mobile.locator('.page-desktop-hint')).toHaveCount(0);

    await mobile.goto(`${base}/#/`);
    await mobile.evaluate(() => {
      window.scrollTo(0, 1200);
      window.dispatchEvent(new Event('scroll'));
    });
    await mobile.waitForTimeout(80);
    await mobile.evaluate(() => {
      window.scrollTo(0, 850);
      window.dispatchEvent(new Event('scroll'));
    });
    await mobile.getByRole('link', { name: '自定义课程' }).click();
    await expect(mobile.locator('nav a[aria-current="page"]')).toHaveText('自定义课程');
    console.log('mobile list default, navigation and pages passed');
  } finally {
    await mobile.close();
  }

  expect(errors).toEqual([]);
  console.log('Curriculum route passed: graph/list, detail states, examples link, legacy routes, progress and mobile.');
} catch (error) {
  await page.screenshot({ path: '.verification/curriculum-failure.png' });
  throw error;
} finally {
  await browser.close();
  report(errors);
}
