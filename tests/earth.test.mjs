import test from 'node:test';
import assert from 'node:assert/strict';
import { earthChapters } from '../src/earth-content.ts';
import { budget, currents, flumeDepth, fossilSection, runSeconds, transport, valleyFloor, valleyState } from '../src/earth-processes.ts';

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

test('贝壳在海底被埋藏，随地层上升，剥蚀后部分露出',()=>{
  const x=495;
  const sea=fossilSection(0), buried=fossilSection(43), high=fossilSection(79), end=fossilSection(100);
  assert.ok(sea.surface(x)>157);
  assert.equal(sea.crust(x),buried.crust(x));
  assert.ok(buried.surface(x)<buried.crust(x)-60);
  assert.ok(high.crust(x)<buried.crust(x));
  assert.ok(high.crust(x)<157);
  assert.ok(end.surface(x)>high.surface(x));
  assert.ok(end.surface(x)>end.crust(x)-55 && end.surface(x)<end.crust(x));
});

test('两种砂随水同步前进，粗砂在第 20 秒、细砂在第 80 秒落底并停止',()=>{
  assert.equal(runSeconds,80);
  for (const v of currents) {
    assert.equal(transport(10,v,true).distance,transport(10,v,false).distance);
    assert.equal(transport(19,v,true).settled,false);
    assert.deepEqual(transport(20,v,true),{depth:flumeDepth,distance:v*20,settled:true});
    assert.deepEqual(transport(20,v,false),{depth:.3,distance:v*20,settled:false});
    assert.equal(transport(79,v,false).settled,false);
    assert.deepEqual(transport(80,v,false),{depth:flumeDepth,distance:v*80,settled:true});
    assert.deepEqual(transport(20,v,true),transport(90,v,true));
    assert.deepEqual(transport(80,v,false),transport(90,v,false));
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
