import test from 'node:test';
import assert from 'node:assert/strict';
import { courseUnits } from '../src/course-plan.ts';

test('纸面练习只附在空间数据库与遥感单元，且每项都有任务与参考要点', () => {
  const papers = Object.entries(courseUnits).flatMap(([id, units]) => units.filter((unit) => unit.paper).map((unit) => ({ id, title: unit.title })));
  assert.deepEqual(papers, [
    { id: 'database', title: '数据库设计' },
    { id: 'database', title: '空间查询' },
    { id: 'remote', title: '真彩色与标准假彩色' },
  ]);
  for (const { id, title } of papers) {
    const unit = courseUnits[id].find((item) => item.title === title);
    assert.ok(unit.paper.task.trim(), `${title} 缺少任务`);
    assert.ok(unit.paper.reference.trim(), `${title} 缺少参考要点`);
  }
});

test('数据库设计参考要点包含唯一标识、坐标参考系统与缺失值处理', () => {
  const { reference } = courseUnits.database.find((unit) => unit.title === '数据库设计').paper;
  for (const word of ['主键', '坐标参考系统', '缺失']) assert.ok(reference.includes(word), `参考要点应包含「${word}」`);
});

test('空间查询草案写明距离单位，并标注未在固定版本中验证', () => {
  const unit = courseUnits.database.find((item) => item.title === '空间查询');
  assert.ok(unit.paper.reference.includes('单位'));
  assert.ok(unit.paper.task.includes('未在固定版本'));
});

test('遥感映射练习使用 3/2/1 与 4/3/2，并支持仅在网页上完成对照', () => {
  const unit = courseUnits.remote.find((item) => item.title === '真彩色与标准假彩色');
  assert.ok(unit.paper.task.includes('3/2/1'));
  assert.ok(unit.paper.task.includes('4/3/2'));
  assert.ok(unit.practice.includes('本页切换'));
  assert.ok(unit.practice.includes('同一地块'));
  assert.ok(unit.paper.reference.includes('不能单凭颜色'));
});
