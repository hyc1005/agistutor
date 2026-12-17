import test from 'node:test';
import assert from 'node:assert/strict';
import { CASES, COURSES, STAGES } from '../src/curriculum.ts';
import { ACHIEVEMENTS } from '../src/achievements.ts';
import { getLocale, pickText, readStoredLocale, setLocale, toggleLocale } from '../src/i18n.ts';
import {
  ACHIEVEMENT_EN,
  CASE_EN,
  COURSE_EN,
  RADAR_LABEL_EN,
  STAGE_EN,
  localizedAchievement,
  localizedCase,
  localizedCourse,
  localizedStage,
} from '../src/i18n-curriculum.ts';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
}

test('语言状态默认中文，可切换并持久化到 storage', () => {
  const storage = memoryStorage();
  assert.equal(readStoredLocale(storage), 'zh');
  setLocale('en', storage);
  assert.equal(getLocale(), 'en');
  assert.equal(readStoredLocale(storage), 'en');
  assert.equal(pickText('en', '中文', 'English'), 'English');
  toggleLocale(storage);
  assert.equal(getLocale(), 'zh');
  assert.equal(pickText('zh', '中文', 'English'), '中文');
});

test('已审阅课程、4 个阶段、2 个案例、16 枚印章均具备完整英文翻译', () => {
  for (const stage of STAGES) {
    assert.ok(STAGE_EN[stage], `缺少阶段英文：${stage}`);
    assert.equal(localizedStage(stage, 'en'), STAGE_EN[stage]);
  }
  for (const course of COURSES) {
    if (course.chineseOnly) {
      assert.equal(localizedCourse(course, 'en').summary, course.summary);
      continue;
    }
    assert.ok(COURSE_EN[course.id], `缺少课程英文：${course.id}`);
    const en = localizedCourse(course, 'en');
    assert.ok(en.name.length > 0);
    assert.ok(en.summary.length > 0);
    assert.equal(en.goals.length, course.goals.length);
  }
  for (const item of CASES) {
    assert.ok(CASE_EN[item.id], `缺少案例英文：${item.id}`);
    assert.ok(localizedCase(item, 'en').title.length > 0);
  }
  for (const badge of ACHIEVEMENTS) {
    assert.ok(ACHIEVEMENT_EN[badge.id], `缺少印章英文：${badge.id}`);
    const en = localizedAchievement(badge, 'en');
    assert.ok(en.title.length > 0 && en.clue.length > 0 && en.description.length > 0);
  }
  assert.equal(Object.keys(RADAR_LABEL_EN).length, 4);
});
