import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS,
  INTERACTIVE_COURSE_IDS,
  computeRadarAxes,
  countMasteredCourses,
  courseProgressRatio,
  courseVisualState,
  evaluateAchievements,
} from '../src/achievements.ts';
import {
  createEmptyProgress,
  importCurriculumProgress,
  parseProgressBackup,
  readCurriculumProgress,
  recordCourseInteraction,
  recordCourseStep,
  resetCurriculumProgress,
  serializeProgressBackup,
} from '../src/progress-store.ts';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: (key) => { map.delete(key); },
  };
}

test('成就清单包含 10 枚不重复的制图印章与编码', () => {
  assert.equal(ACHIEVEMENTS.length, 10);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.id)).size, 10);
  assert.equal(new Set(ACHIEVEMENTS.map((a) => a.stampCode)).size, 10);
  assert.equal(INTERACTIVE_COURSE_IDS.length, 11);
});

test('步骤推进记录进度、最后一步自动完成且不重复触发解锁通知', () => {
  const storage = createMemoryStorage();
  const r1 = recordCourseStep('earth', 0, 4, storage, {});
  assert.deepEqual(r1.unlocked, []);
  assert.equal(courseVisualState('earth', r1.snapshot, {}), 'in-progress');
  assert.equal(courseProgressRatio('earth', r1.snapshot, {}), 0.25);

  const r2 = recordCourseStep('earth', 3, 4, storage, {});
  assert.deepEqual(r2.unlocked, ['projection-breaker']);
  assert.equal(courseVisualState('earth', r2.snapshot, {}), 'mastered');
  assert.equal(courseProgressRatio('earth', r2.snapshot, {}), 1);

  // Repeating the last step must not unlock or notify again
  const r3 = recordCourseStep('earth', 3, 4, storage, {});
  assert.deepEqual(r3.unlocked, []);
});

test('先修课全部掌握后，下游未开始课程自动进入 recommended 推荐解锁态', () => {
  const storage = createMemoryStorage();
  assert.equal(courseVisualState('remote', createEmptyProgress(), {}), 'unstarted');
  assert.equal(courseVisualState('cartography', createEmptyProgress(), {}), 'unstarted');

  // Master earth -> remote (prereq: earth) becomes recommended, cartography (prereq: earth, survey) stays unstarted
  const afterEarth = recordCourseStep('earth', 3, 4, storage, {}).snapshot;
  assert.equal(courseVisualState('remote', afterEarth, {}), 'recommended');
  assert.equal(courseVisualState('cartography', afterEarth, {}), 'unstarted');

  // Master survey -> cartography & gis become recommended, and survey-starter unlocks
  const afterSurvey = recordCourseStep('survey', 3, 4, storage, {});
  assert.ok(afterSurvey.unlocked.includes('survey-starter'));
  assert.ok(afterSurvey.unlocked.includes('leveling-zero'));
  assert.equal(courseVisualState('cartography', afterSurvey.snapshot, {}), 'recommended');
  assert.equal(courseVisualState('gis', afterSurvey.snapshot, {}), 'recommended');
});

test('兼容旧版 RustGIS 实操进度：AED 完成可点亮 analysis 与空间分析师印章', () => {
  const empty = createEmptyProgress();
  const caseStatus = { aed: 'done' };
  assert.equal(courseVisualState('analysis', empty, caseStatus), 'mastered');
  const unlocked = evaluateAchievements(empty, caseStatus);
  assert.ok(unlocked.includes('spatial-analyst'));
});

test('实验交互标记可解锁对应彩蛋印章', () => {
  const storage = createMemoryStorage();
  const nir = recordCourseInteraction('remote', 'remote:nir-curtain', storage, {});
  assert.deepEqual(nir.unlocked, ['nir-eye']);

  const custom = recordCourseInteraction('custom', 'custom:package-io', storage, {});
  assert.deepEqual(custom.unlocked, ['course-architect']);
});

test('四维能力雷达与全图鉴掌握统计准确反映 11 门互动课进度', () => {
  const storage = createMemoryStorage();
  let snapshot = createEmptyProgress();
  for (const id of INTERACTIVE_COURSE_IDS) {
    snapshot = recordCourseStep(id, 3, 4, storage, {}).snapshot;
  }
  const counts = countMasteredCourses(snapshot, {});
  assert.equal(counts.mastered, 11);
  assert.equal(counts.interactiveTotal, 11);
  assert.equal(counts.totalCourses, 14);

  const axes = computeRadarAxes(snapshot, {});
  assert.equal(axes.length, 4);
  for (const axis of axes) {
    assert.equal(axis.score, 1);
    assert.equal(axis.mastered, axis.total);
  }
  assert.ok(evaluateAchievements(snapshot, {}).includes('full-atlas'));
});

test('进度 JSON 导出/导入往返一致，非法 JSON 被安全拒绝，重置可清空进度', () => {
  const storage = createMemoryStorage();
  const { snapshot } = recordCourseStep('earth', 3, 4, storage, {});
  const json = serializeProgressBackup(snapshot);

  const parsed = parseProgressBackup(json);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.data.courses.earth.visitedSteps, [3]);

  const bad = parseProgressBackup('{"hello":"world"}');
  assert.equal(bad.ok, false);

  const storage2 = createMemoryStorage();
  const imported = importCurriculumProgress(json, storage2);
  assert.equal(imported.ok, true);
  assert.equal(readCurriculumProgress(storage2).courses.earth.totalSteps, 4);

  resetCurriculumProgress(storage2);
  assert.deepEqual(readCurriculumProgress(storage2).courses, {});
});
