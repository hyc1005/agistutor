import test from 'node:test';
import assert from 'node:assert/strict';
import { GUIDE_STEPS, evaluateStaticChecks, stripComments } from '../src/programming-notebook-steps.ts';

const step = (id) => GUIDE_STEPS.find((s) => s.id === id);
const allPassed = (outcomes) => outcomes.every((o) => o.passed);

test('引导步骤覆盖三项课程目标', () => {
  const goals = new Set(GUIDE_STEPS.map((s) => s.goal));
  assert.deepEqual([...goals], ['读懂并写出简单的输出语句', '使用变量保存中间结果', '用条件或循环完成一个小任务']);
});

test('print 步骤：输出正确且使用 print 才通过', () => {
  assert.ok(allPassed(evaluateStaticChecks(step('print'), 'print("南湖桥涵洞")', '南湖桥涵洞\n')));
  assert.ok(!allPassed(evaluateStaticChecks(step('print'), 'print("北门低洼口")', '北门低洼口\n')));
});

test('source 检查忽略注释里的示例代码', () => {
  assert.equal(stripComments('# 用 if 判断\nx = "# not comment"\n').includes('if'), false);
  assert.ok(!allPassed(evaluateStaticChecks(step('if'), 'water_cm = 68\n# if water_cm >= 30:\nprint("预警")', '预警\n')));
  assert.ok(allPassed(evaluateStaticChecks(step('if'), 'if water_cm >= 30:\n    print("预警")', '预警\n')));
});

test('for 步骤：必须输出三个预警站且不输出安全站', () => {
  const ok = '北门低洼口\n南湖桥涵洞\n西岸堤坝\n';
  assert.ok(allPassed(evaluateStaticChecks(step('for'), 'for s in stations:\n    pass', ok)));
  assert.ok(!allPassed(evaluateStaticChecks(step('for'), 'for s in stations:\n    print(s["NAME"])', ok + '图书馆广场\n东区操场\n')));
  assert.ok(!allPassed(evaluateStaticChecks(step('for'), 'print("北门低洼口")', ok)));
});
