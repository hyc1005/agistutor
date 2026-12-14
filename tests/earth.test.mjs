import test from 'node:test';
import assert from 'node:assert/strict';
import { earthChapters } from '../src/earth-content.ts';
import { courseUnits } from '../src/course-plan.ts';
import { practiceRoutes } from '../src/curriculum.ts';
import { recordCourseStep } from '../src/progress-store.ts';

test('地球科学大纲与 11 个章内实验同步', () => {
  assert.equal(practiceRoutes.earth, undefined);
  assert.equal(new Set(earthChapters.map(c=>c.id)).size, 11);
  assert.deepEqual(courseUnits.earth.map(c=>c.title), [
    '绪论','宇宙中的地球','地球的外部圈层','地球的内部圈层','地质年代与地质作用',
    '风化作用与剥蚀作用','搬运作用与沉积作用','岩浆作用与变质作用','地球动力系统','地球的资源与环境','地球的起源与演化',
  ]);
});
test('地球科学各章有双语讲解、实验与可核对的自测', () => {
  for (const {zh,en} of earthChapters) {
    assert.equal(zh.answer,en.answer);
    for (const ch of [zh,en]) {
      assert.ok(ch.topics.length>=3 && ch.instructions && ch.lab && ch.feedback);
      assert.ok(ch.choices[ch.answer]);
      assert.equal(new Set(ch.choices).size,3);
    }
  }
});
test('切换到新大纲后按实际浏览记录进度，直达末章不会提前完成', () => {
  const data = new Map();
  const store = {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const visit = (i,n=11)=>recordCourseStep('earth',i,n,store,{}).snapshot.courses.earth;
  visit(2,6);
  assert.deepEqual(visit(10).visitedSteps,[10]);
  for(let i=0;i<9;i++) assert.equal(visit(i).completedAt,undefined);
  assert.ok(visit(9).completedAt);
});
