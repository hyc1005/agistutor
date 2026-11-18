import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { base, launch, report } from './helpers.mjs';

const { browser, page, errors } = await launch();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(30000);

try {
  await page.goto(`${base}/#/`, { waitUntil: 'networkidle' });
  const nav = page.locator('nav a');
  await expect(nav).toHaveText(['学习首页', '自定义课程', '课程范例']);
  await expect(nav.first()).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.route-node')).toHaveCount(14);
  await expect(page.locator('.route-graph')).toBeVisible();

  const heroMap = page.locator('.hero-map');
  const heroEqual = heroMap.getByRole('button', { name: '等面积投影', exact: true });
  await expect(heroMap.getByRole('img')).toHaveAccessibleName(/墨卡托投影/);
  const colors = () => heroMap.locator('svg path[fill="#71599c"], svg path[fill="#ba682e"]').evaluateAll(
    paths => paths.map(path => path.getAttribute('fill'))
  );
  const originalColors = await colors();
  expect(originalColors).toContain('#71599c');
  expect(originalColors).toContain('#ba682e');
  await heroMap.getByRole('button', { name: '墨卡托投影' }).focus();
  await page.keyboard.press('Tab');
  await expect(heroEqual).toBeFocused();
  await page.keyboard.press('Space');
  await expect(heroEqual).toHaveAttribute('aria-pressed', 'true');
  await expect(heroMap.getByRole('img')).toHaveAccessibleName(/等面积投影/);
  await expect(heroMap).toContainText('14 倍');
  expect(await colors()).toEqual(originalColors);
  await expect(page).toHaveURL(/#\/$/);
  await heroMap.getByRole('link', { name: /看完整讲解/ }).click();
  await expect(page).toHaveURL(/#\/projection$/);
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
  for (const title of await related.locator('strong').allTextContents()) {
    expect(prerequisites).toContain(title);
  }
  await page.locator('h1').hover();
  await analysis.focus();
  expect(await related.count()).toBeGreaterThan(2);
  await page.locator('.route-node[href="#/curriculum/earth"]').focus();
  await expect(related).toHaveCount(1);
  await expect(page.locator('.curriculum-home a[href="#/projection"]')).toHaveCount(1);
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

  await page.getByRole('button', { name: '列表', exact: true }).click();
  await expect(page.locator('.route-item')).toHaveCount(14);
  await expect(page.locator('.route-list')).toBeVisible();
  await page.getByRole('button', { name: '关系图', exact: true }).click();
  await expect(page.locator('.route-graph')).toBeVisible();
  await page.screenshot({ path: '.verification/curriculum-home.png', fullPage: true });
  console.log('desktop route graph and list toggled');

  await page.locator('.route-node').filter({ hasText: '地理信息系统原理' }).click();
  await expect(page).toHaveURL(/#\/curriculum\/gis$/);
  await expect(page.locator('.detail-head h1')).toHaveText('地理信息系统原理');
  await expect(page.locator('.goal-list li')).toHaveCount(3);
  await expect(page.locator('.detail-meta .status-chip')).toHaveText('案例已开放');
  await expect(page.getByRole('link', { name: '开始案例', exact: true })).toHaveAttribute('href', '#/learn/building-area');
  await page.screenshot({ path: '.verification/curriculum-detail.png', fullPage: true });

  await page.goto(`${base}/#/curriculum/earth`);
  await expect(page.locator('.detail-head h1')).toHaveText('地球科学概论');
  await page.getByRole('link', { name: '开始学习' }).click();
  await expect(page.locator('.projection-chapters details')).toHaveCount(2);
  await page.getByRole('button', { name: /地球表面接近球面/ }).click();
  await expect(page.locator('.illustration-pair figure')).toHaveCount(2);
  await page.getByRole('button', { name: /不可避免地改变/ }).click();
  await expect(page.locator('.projection-illustration')).toHaveClass(/distortion/);
  await page.locator('.projection-chapters summary').nth(1).click();
  await page.getByRole('button', { name: '等面积投影', exact: true }).click();
  await expect(page.locator('.projection-demo select option')).toHaveCount(6);
  await page.getByRole('button', { name: '等角投影', exact: true }).click();
  await expect(page.locator('.projection-demo select optgroup')).toHaveCount(2);
  await page.locator('.projection-demo select').selectOption('guyou');
  await expect(page.locator('.projection-demo svg')).toHaveAttribute('aria-label', /居尤/);
  await expect(page.locator('.projection-practice .projection-map path').first()).toBeVisible();
  const before = await page.locator('.projection-practice .projection-map path').first().getAttribute('d');
  await page.getByRole('button', { name: 'Equal Earth 等面积投影' }).click();
  assert.notEqual(await page.locator('.projection-practice .projection-map path').first().getAttribute('d'), before);
  await expect(page.getByRole('heading', { name: '格陵兰真的和非洲一样大吗？' })).toBeVisible();
  await page.getByRole('link', { name: '进入 RustGIS 练习 →' }).click();
  await page.getByRole('button', { name: /找到坐标系并更换投影/ }).click();
  await expect(page.locator('.task-card h1')).toHaveText('找到坐标系并更换投影', { timeout: 120000 });
  await expect(page.locator('.lab-loading')).toHaveCount(0, { timeout: 120000 });
  await expect(page.locator('.task-card')).toContainText('完成后自行确认');
  await page.getByRole('button', { name: '查看操作提示' }).click();
  await expect(page.locator('.task-card')).toContainText('Equal Earth 等积投影');

  await page.goto(`${base}/#/curriculum/survey`);
  await expect(page.getByRole('button', {name:'计算两站高程'})).toBeVisible();
  await page.getByRole('button', {name:'计算两站高程'}).click();
  await expect(page.locator('#course-task')).toBeFocused();
  await page.goto(`${base}/#/curriculum/remote`);
  await page.getByRole('button', {name:'假彩色 4/3/2'}).click();
  await expect(page.locator('.crop-frame img')).toHaveAttribute('src', /false-colour/);
  await expect(page.locator('.band-key')).toContainText('近红外（波段 4） → 红通道');
  await expect(page.getByRole('button', { name: '检查答案' })).toHaveCount(0);

  await page.goto(`${base}/#/curriculum/analysis`);
  const clip = page.locator('.study-state');
  const clipMap = clip.getByRole('img');
  await expect(clipMap).toHaveAccessibleName(/原始步道/);
  const originalLine = await clipMap.locator('polyline').first().getAttribute('points');
  await clip.getByRole('button', { name: '裁剪后' }).click();
  await expect(clipMap.locator('polyline')).toHaveCount(2);
  await expect(clipMap.locator('polyline').first()).toHaveAttribute('points', originalLine);
  await expect(clip).toContainText('沿路步行的距离还要看步道如何连接');

  await page.goto(`${base}/#/curriculum/not-a-course`);
  await expect(page.locator('.detail-missing h1')).toHaveText('没有找到这门课程');

  // The retired capstone route falls back instead of resurrecting a course.
  await page.goto(`${base}/#/curriculum/thesis`);
  await expect(page.locator('.detail-missing h1')).toHaveText('没有找到这门课程');
  await expect(page.locator('.route-node, .route-item')).toHaveCount(0);
  console.log('course detail open, planned and missing states passed');

  await page.goto(`${base}/#/`);
  await page.getByRole('link', { name: '课程范例' }).click();
  await expect(page).toHaveURL(/#\/examples$/);
  await expect(page.locator('nav a[aria-current="page"]')).toHaveText('课程范例');
  await expect(page.locator('.example-body h2')).toHaveText('山海寻踪 / MythMap');
  await expect(page.locator('.example-disclaimer')).toContainText('不由 AGISTutor 制作');
  const repository = page.getByRole('link', { name: /GitHub 仓库/ });
  await expect(repository).toHaveAttribute('href', 'https://github.com/hyc1005/mythmap');
  await expect(repository).toHaveAttribute('target', '_blank');
  const rel = await repository.getAttribute('rel');
  assert.match(rel ?? '', /noopener/);
  assert.match(rel ?? '', /noreferrer/);
  await page.screenshot({ path: '.verification/examples.png', fullPage: true });
  console.log('examples page and external link passed');

  await page.goto(`${base}/#/learn/building-area`, { waitUntil: 'networkidle' });
  await expect(page.locator('.page-desktop-hint')).toBeHidden();
  await expect(page.locator('.map-canvas')).toHaveAttribute('data-camera', /.+/, { timeout: 25000 });
  await page.goto(`${base}/#/lab/building-area`);
  await expect(page.locator('.lab-desktop-hint')).toBeHidden();
  await expect(page.locator('.task-card h1')).toHaveText('按属性查询两栋建筑', { timeout: 120000 });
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

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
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
    assert.deepEqual(boxes.map((box) => box.text), ['学习首页', '自定义课程', '课程范例']);
    for (let index = 0; index < boxes.length; index += 1) {
      assert.ok(boxes[index].width > 0, '导航项不可见');
      assert.ok(boxes[index].left >= 0 && boxes[index].right <= 390, '导航项超出屏幕');
      if (index > 0) assert.ok(boxes[index].left >= boxes[index - 1].right, '导航项重叠');
    }
    await mobile.screenshot({ path: '.verification/curriculum-mobile.png', fullPage: true });

    await mobile.getByRole('button', { name: '关系图', exact: true }).click();
    await expect(mobile.locator('.route-graph')).toBeVisible();
    await mobile.getByRole('button', { name: '列表', exact: true }).click();
    await expect(mobile.locator('.route-list')).toBeVisible();

    const filters = mobile.getByLabel('按设备筛选');
    await filters.selectOption('mobile');
    await expect(mobile.locator('.route-item a[href="#/curriculum/remote"]')).toBeVisible();
    await expect(mobile.locator('.route-item a[href="#/curriculum/cartography"]')).toHaveCount(0);
    await filters.selectOption('desktop');
    await expect(mobile.locator('.route-item a[href="#/curriculum/cartography"]')).toBeVisible();
    await expect(mobile.locator('.route-item a[href="#/curriculum/survey"]')).toHaveCount(0);
    await filters.selectOption('all');
    await mobile.locator('.route-item').filter({ hasText: '地理信息系统原理' }).getByRole('link').first().click();
    await expect(mobile).toHaveURL(/#\/curriculum\/gis$/);
    await expect(mobile.locator('.detail-head h1')).toHaveText('地理信息系统原理');
    await expect(mobile.getByRole('link', { name: '开始案例', exact: true })).toBeVisible();

    await mobile.goto(`${base}/#/curriculum/database`);
    await expect(mobile.getByText('结果 ID：A', { exact: true })).toBeVisible();
    await mobile.getByRole('button', { name: 'OR 满足其一' }).click();
    await expect(mobile.getByText('结果 ID：A、B、C', { exact: true })).toBeVisible();
    await expect(mobile.getByRole('row', { name: /B 照明/ })).toContainText('仅类别满足');
    await expect(mobile.getByRole('row', { name: /C 座椅/ })).toContainText('仅优先级满足');
    await mobile.getByText('独立练习 · 筛选真实巡检记录', { exact: true }).click();
    const wrong = mobile.getByLabel(/site-1 · 西入口/);
    await wrong.check();
    await mobile.getByRole('button', { name: '核对设施 ID' }).click();
    await expect(mobile.getByText(/数量正确，但设施 ID 不匹配/)).toBeVisible();
    await wrong.uncheck();
    await mobile.getByLabel(/site-2 · 观景平台/).check();
    await mobile.getByRole('button', { name: '核对设施 ID' }).click();
    await expect(mobile.getByText(/对象核对通过/)).toBeVisible();
    await mobile.screenshot({ path: '.verification/inspection-study-mobile.png', fullPage: true });

    await mobile.goto(`${base}/#/curriculum/remote`);
    const frame = mobile.locator('.crop-frame span');
    const frameOffset = () => frame.evaluate(node => [node.offsetLeft, node.offsetTop, node.offsetWidth, node.offsetHeight]);
    const beforeFrame = await frameOffset();
    const field = mobile.getByRole('button', { name: '标记区域 A' });
    await field.click();
    await mobile.getByRole('button', { name: '假彩色 4/3/2' }).click();
    expect(await frameOffset()).toEqual(beforeFrame);
    await expect(mobile.locator('.band-key')).toContainText('近红外（波段 4） → 红通道');
    await field.click();
    const checkMarks = mobile.getByRole('button', { name: '核对影像标记' });
    await checkMarks.click();
    await expect(mobile.getByRole('status')).toContainText('田块位置一致');
    await mobile.getByRole('button', { name: '标记缺失条带' }).click();
    await mobile.getByRole('button', { name: '标记区域 B' }).click();
    await checkMarks.click();
    await expect(mobile.getByRole('status')).toContainText('属于扫描缺失');
    await mobile.screenshot({ path: '.verification/landsat-study-mobile.png', fullPage: true });

    await mobile.goto(`${base}/#/learn/building-area`);
    await expect(mobile.locator('.page-desktop-hint')).toBeVisible();
    await mobile.locator('.page-desktop-hint').screenshot({ path: '.verification/mobile-learn-hint.png' });
    await mobile.goto(`${base}/#/lab/building-area`);
    await expect(mobile.locator('.lab-desktop-hint')).toBeVisible();
    await expect(mobile.locator('.lab-desktop-hint')).toContainText('面向桌面端');
    await mobile.locator('.lab-desktop-hint').screenshot({ path: '.verification/mobile-lab-hint.png' });

    await mobile.goto(`${base}/#/learn/building-area`);
    await mobile.locator('.page-desktop-hint').getByRole('button', { name: '我知道了' }).click();
    await expect(mobile.locator('.page-desktop-hint')).toHaveCount(0);
    await mobile.reload();
    await expect(mobile.locator('.page-desktop-hint')).toHaveCount(0);
    await mobile.goto(`${base}/#/learn`);
    await expect(mobile.locator('.page-desktop-hint')).toHaveCount(0);

    await mobile.goto(`${base}/#/`);
    await mobile.getByRole('link', { name: '课程范例' }).click();
    await expect(mobile.locator('nav a[aria-current="page"]')).toHaveText('课程范例');
    await expect(mobile.locator('.example-body h2')).toHaveText('山海寻踪 / MythMap');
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
