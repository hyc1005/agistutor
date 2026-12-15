import test from 'node:test';
import assert from 'node:assert/strict';
import { earthChapters } from '../src/earth-content.ts';
import { budget, timeAt, transport, valleyFloor, valleyState } from '../src/earth-processes.ts';

test('流域与地下水收支按时间累积，平衡条件下储量不变',()=>{
  for (const [well,rate,annual] of [[false,800,50],[true,100,-20],[false,750,0],[true,80,0]]) {
    for (const p of [0,50,100]) assert.equal(budget(well,rate,p).delta,annual*p/100);
  }
});

test('浅谷风化阶段不下切，冰川消退后保留宽谷底',()=>{
  for (const x of [230,400,565]) {
    assert.equal(valleyFloor(x,0,false),valleyFloor(x,30,true));
    assert.equal(valleyFloor(x,84,true),valleyFloor(x,100,true));
  }
  assert.ok(valleyFloor(300,100,true)>valleyFloor(300,100,false));
  assert.equal(valleyState(100,true).front,0);
});

test('颗粒同时入水，先后落底，已沉积颗粒停止水平运动',()=>{
  assert.equal(timeAt(35),40);
  assert.equal(timeAt(100),4000);
  for (const v of [.05,.1,.3]) {
    assert.equal(transport(20,v,true).distance,transport(20,v,false).distance);
    assert.deepEqual(transport(40,v,true),transport(4000,v,true));
    assert.equal(transport(40,v,false).depth,.02);
    assert.deepEqual(transport(4000,v,false),{depth:2,distance:v*4000,settled:true});
  }
});
import { courseUnits } from '../src/course-plan.ts';
import { practiceRoutes } from '../src/curriculum.ts';
import { evaluateAchievements, isCourseMastered } from '../src/achievements.ts';
import { CURRICULUM_PROGRESS_KEY, importCurriculumProgress, resetCurriculumProgress,
  getCurriculumProgressSnapshot, readCurriculumProgress, subscribeCurriculumProgress, recordCourseStep } from '../src/progress-store.ts';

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

test('旧档案保留投影印章，不覆盖新版进度或解锁新版印章', () => {
  const data = new Map();
  const store = {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
  const legacy = JSON.stringify({ version:1, courses:{
    earth:{totalSteps:6,visitedSteps:[0,5],completedAt:1},
    survey:{totalSteps:4,visitedSteps:[0]},
  }, unlockedAt:{'projection-breaker':2},pinnedSeals:['projection-breaker'] });
  const key='agistutor:curriculum-progress-v1';
  data.set(key,legacy);
  assert.equal(readCurriculumProgress(store).courses.earth, undefined);
  const {snapshot}=importCurriculumProgress(legacy,store);
  assert.equal(isCourseMastered('earth',snapshot),false);
  assert.deepEqual(evaluateAchievements(snapshot),['projection-breaker']);
  assert.equal(snapshot.courses.survey.totalSteps,4);
  recordCourseStep('earth',2,11,store,{});
  data.set(key,legacy);
  assert.deepEqual(readCurriculumProgress(store).courses.earth.visitedSteps,[2]);
  resetCurriculumProgress(store);
  assert.deepEqual(readCurriculumProgress(store).courses,{});
});

test('同一章节重复访问能同步另一标签页进度，不写盘或重复通知', () => {
  let disk=null, writes=0, notifications=0;
  const store={getItem:k=>k===CURRICULUM_PROGRESS_KEY?disk:null,setItem:(_,v)=>{disk=v;writes++;}};
  recordCourseStep('earth',0,11,store,{});
  const next=JSON.parse(disk);
  next.courses.earth.visitedSteps=[0,1];
  disk=JSON.stringify(next);
  const stop=subscribeCurriculumProgress(()=>notifications++);
  try {
    for(let i=0;i<2;i++)assert.deepEqual(recordCourseStep('earth',1,11,store,{}).unlocked,[]);
    assert.equal(notifications,1);
    assert.equal(writes,1);
    assert.deepEqual(getCurriculumProgressSnapshot().courses.earth.visitedSteps,[0,1]);
  } finally {stop();}
});

test('写入失败时保留会话章节，恢复后补写',()=>{
  let disk=null,fail=true;
  const store={getItem:()=>disk,setItem:(_,v)=>{if(fail)throw Error('quota');disk=v;}};
  recordCourseStep('earth',0,11,store,{});
  recordCourseStep('earth',1,11,store,{});
  fail=false;
  recordCourseStep('earth',2,11,store,{});
  assert.deepEqual(JSON.parse(disk).courses.earth.visitedSteps,[0,1,2]);
});
