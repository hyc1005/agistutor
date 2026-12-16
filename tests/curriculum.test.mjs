import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAPABILITY_DOMAINS, CASES, COURSES, STAGES, caseActionLabel, caseById, caseHref, casePhase, casePhaseLabel,
  coursesInStage, domainTrackCourseIds, maturityLabel, practiceRoutes, prerequisiteProblems, statusDescription, statusLabel,
} from '../src/curriculum.ts';

const IDS = ['earth', 'survey', 'gnss', 'programming', 'structures', 'cartography', 'gis', 'database', 'remote', 'analysis', 'development', 'web3d', 'software', '3s'];

const outlines = COURSES.filter(course => course.outline);

test('主干课程与大纲、四个阶段、ID 与阶段顺序符合路线', () => {
  assert.deepEqual(STAGES, ['基础', '核心', '拓展', '实战']);
  assert.deepEqual(COURSES.filter(course => !course.outline).map((course) => course.id), IDS);
  assert.equal(COURSES.length, 14 + outlines.length);
  assert.equal(new Set(COURSES.map((course) => course.id)).size, 14 + outlines.length);
  assert.deepEqual(STAGES.map((stage) => coursesInStage(stage).length), [3 + outlines.length, 5, 4, 2]);
});

test('每门课程具备名称、简介、目标与英文名', () => {
  for (const course of COURSES) {
    assert.ok(course.name, course.id);
    assert.ok(course.en, `${course.id} 缺少英文名`);
    assert.ok(course.summary.length > 0, `${course.id} 缺少简介`);
    assert.ok(course.goals.length >= 2, `${course.id} 目标不足`);
    assert.equal(new Set(course.goals).size, course.goals.length, `${course.id} 目标重复`);
  }
});

test('先修引用有效且无环', () => {
  assert.deepEqual(prerequisiteProblems(), []);
  const ids = new Set(COURSES.map((course) => course.id));
  for (const course of COURSES) {
    assert.ok(!course.prerequisites.includes(course.id), `${course.id} 不能依赖自己`);
    for (const prerequisite of course.prerequisites) assert.ok(ids.has(prerequisite), `${course.id} 的先修 ${prerequisite} 不存在`);
  }
});

test('课程状态、成熟度与实操路由口径一致', () => {
  const open = COURSES.filter((course) => course.status === 'open');
  assert.deepEqual(open.map((course) => course.id).sort(), Object.keys(practiceRoutes).sort());
  assert.deepEqual(CASES.map((item) => item.id), ['building-area', 'aed']);
  assert.equal(CASES.length, 2);
  for (const item of CASES) {
    const course = COURSES.find((entry) => entry.id === item.courseId);
    assert.ok(course, `案例 ${item.id} 的课程不存在`);
    assert.ok(course.caseIds.includes(item.id), `课程 ${course.id} 未登记案例 ${item.id}`);
    assert.ok(course.status === 'open', `案例课程 ${course.id} 应为 open`);
  }
  assert.equal(COURSES.filter((course) => course.status === 'interactive').length, 7);
  assert.equal(COURSES.filter((course) => course.status === 'planned').length, 0);
  assert.equal(COURSES.filter((course) => course.status === 'intro').length, outlines.length);
  for (const course of COURSES) {
    assert.ok(['benchmark', 'complete', 'draft'].includes(course.maturity), `${course.id} 缺少合法 maturity`);
  }
  assert.equal(COURSES.find((c) => c.id === 'earth')?.maturity, 'benchmark');
  assert.equal(maturityLabel('benchmark'), '标杆');
  assert.equal(maturityLabel('complete'), '完整');
  assert.equal(maturityLabel('draft'), '初版');
});

test('能力域路线与先修闭包一致', () => {
  const byId = new Map(COURSES.map((c) => [c.id, c]));
  for (const domain of CAPABILITY_DOMAINS) {
    const trackIds = new Set(domainTrackCourseIds(domain.id));
    for (const course of COURSES) {
      if (course.domain === domain.id) {
        assert.ok(trackIds.has(course.id), `${domain.id} 路线应包含本域课程 ${course.id}`);
      }
    }
    for (const id of trackIds) {
      for (const pre of byId.get(id)?.prerequisites ?? []) {
        assert.ok(trackIds.has(pre), `${domain.id} 路线中 ${id} 的先修 ${pre} 缺失`);
      }
    }
  }
});

test('案例路由、进度键与步数保持现有约定', () => {
  const building = caseById('building-area');
  const aed = caseById('aed');
  assert.equal(building.learnHref, '#/learn/building-area');
  assert.equal(building.labHref, '#/lab/building-area');
  assert.equal(building.progressKey, 'agistutor:building-area-v1:progress');
  assert.equal(aed.learnHref, '#/learn');
  assert.equal(aed.labHref, '#/lab');
  assert.equal(aed.progressKey, 'agistutor:uc-davis-central-v1:progress');
  assert.deepEqual(CASES.map((item) => [item.scenes, item.labSteps]), [[3, 3], [4, 4]]);
});

test('案例状态、链接与文案按进度切换', () => {
  const item = caseById('building-area');
  assert.equal(casePhase(null, item), 'not-started');
  assert.equal(caseHref(null, item), '#/learn/building-area');
  assert.equal(caseActionLabel(null, item), '开始案例');

  const inLab = { page: 'lab', scene: 0, step: 1 };
  assert.equal(casePhase(inLab, item), 'in-progress');
  assert.equal(caseHref(inLab, item), '#/lab/building-area');
  assert.equal(caseActionLabel(inLab, item), '继续学习');

  const inLearn = { page: 'learn', scene: 2, step: 0 };
  assert.equal(caseHref(inLearn, item), '#/learn/building-area');

  const done = { page: 'learn', scene: 0, step: 3 };
  assert.equal(casePhase(done, item), 'done');
  assert.equal(caseHref(done, item), '#/learn/building-area');
  assert.equal(caseActionLabel(done, item), '回顾案例');

  assert.equal(casePhaseLabel('not-started'), '未开始');
  assert.equal(casePhaseLabel('in-progress'), '学习中');
  assert.equal(casePhaseLabel('done'), '已完成');
});

test('建设状态文案与界面用语一致', () => {
  assert.equal(statusLabel('open'), '含实操已开放');
  assert.equal(statusLabel('interactive'), '交互课已开放');
  assert.equal(statusLabel('planned'), '规划中');
  assert.equal(statusLabel('intro'), '仅介绍');
  const gis = COURSES.find((course) => course.id === 'gis');
  const earth = COURSES.find((course) => course.id === 'earth');
  const remote = COURSES.find((course) => course.id === 'remote');
  const s3 = COURSES.find((course) => course.id === '3s');
  assert.match(statusDescription(gis), /完成案例只代表这个案例完成/);
  assert.match(statusDescription(earth), /地图投影讲解与互动案例/);
  assert.match(statusDescription(remote), /真实影像/);
  assert.match(statusDescription(s3), /3S 协同链路/);
});

test('先修检查能发现缺失引用和循环', () => {
  const missing = prerequisiteProblems([{ id: 'a', prerequisites: ['ghost'] }]);
  assert.match(missing.join('、'), /不存在/);
  const cycle = prerequisiteProblems([
    { id: 'a', prerequisites: ['b'] },
    { id: 'b', prerequisites: ['a'] },
  ]);
  assert.match(cycle.join('、'), /循环/);
});

for (const course of outlines) {
  test(course.name + '基础课大纲与专题先修顺序', () => {
    assert.equal(course.stage, '基础');
    assert.equal(course.status, 'intro');
    assert.ok(!course.interactive && !practiceRoutes[course.id]);
    assert.deepEqual(course.prerequisites, []);
    assert.equal(course.outline.id, course.id);
    assert.equal(course.outline.title, course.name);
    const seen = new Set();
    for (const topic of course.outline.topics) {
      assert.equal(topic.subject, course.id);
      assert.ok(topic.prerequisites.every(id => seen.has(id)));
      seen.add(topic.id);
      assert.equal(topic.units.length, 4);
      assert.ok(topic.units.every(unit => unit.title && unit.outcome && unit.hours > 0));
      assert.ok(topic.materials && topic.deliverable && topic.goals.length);
    }
    assert.equal(seen.size, 8);
  });
}
