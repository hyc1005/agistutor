import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  evaluateSafeFormula,
  validateWorkbenchCourse,
  workbenchChapterFromStudioRecipe,
} from '../src/workbench-course.ts';

test('evaluateSafeFormula computes whitelisted math safely and rejects unsafe code', () => {
  const ndvi = evaluateSafeFormula('(nir - red) / (nir + red)', { nir: 0.75, red: 0.25 });
  assert.equal(ndvi, 0.5);

  const area = evaluateSafeFormula('pi * r ^ 2', { r: 10 });
  assert.ok(area !== null && Math.abs(area - Math.PI * 100) < 1e-6);

  const hyp = evaluateSafeFormula('sqrt(a^2 + b^2)', { a: 3, b: 4 });
  assert.equal(hyp, 5);

  // Rejects arbitrary JS / unknown functions / injection
  assert.equal(evaluateSafeFormula('process.exit(1)', {}), null);
  assert.equal(evaluateSafeFormula('eval("1+1")', {}), null);
  assert.equal(evaluateSafeFormula('1 / 0', {}), null);
});

test('validateWorkbenchCourse accepts all 4 custom blocks, optional control, and section toggles', () => {
  const course = validateWorkbenchCourse({
    schemaVersion: 2,
    kind: 'workbench',
    title: '自由积木地理课',
    subtitle: '跨学科自定义互动课程',
    attribution: '测试作者',
    sections: { showQuiz: false, showGlossary: false },
    chapters: [
      {
        id: 'c1',
        code: '01',
        title: '双图卷帘',
        exhibitTitle: '遥感对比',
        exhibitMeta: '卷帘',
        question: '植被覆盖如何变化？',
        states: [
          {
            id: 's1',
            title: '对比结论',
            conclusion: '近红外卷帘清晰识别植被。',
            metrics: [],
            visual: { kind: 'swipe', beforeSrc: '', afterSrc: '', beforeLabel: '2015', afterLabel: '2025', defaultSplit: 45 },
          },
        ],
      },
      {
        id: 'c2',
        code: '02',
        title: '公式实验室',
        exhibitTitle: 'NDVI',
        exhibitMeta: '公式',
        question: 'NDVI 如何变化？',
        states: [
          {
            id: 's2',
            title: 'NDVI 实时探索',
            conclusion: '植被越茂盛 NDVI 越接近 1。',
            metrics: [],
            visual: {
              kind: 'formula',
              expression: '(nir - red) / (nir + red)',
              resultLabel: 'NDVI',
              minResult: -1,
              maxResult: 1,
              params: [
                { id: 'p1', name: 'nir', label: '近红外', min: 0.1, max: 0.9, step: 0.1, defaultValue: 0.7 },
                { id: 'p2', name: 'red', label: '红光', min: 0.1, max: 0.9, step: 0.1, defaultValue: 0.2 },
              ],
            },
          },
        ],
      },
      {
        id: 'c3',
        code: '03',
        title: '热点图',
        exhibitTitle: '校园热点',
        exhibitMeta: '热点',
        question: '点击查看功能区',
        states: [
          {
            id: 's3',
            title: '热点标注',
            conclusion: '点击编号查看说明。',
            metrics: [],
            visual: {
              kind: 'hotspot',
              pins: [{ id: 'pin1', xPct: 30, yPct: 40, label: '图书馆', detail: '核心学习区', metric: '5 层' }],
            },
          },
        ],
      },
      {
        id: 'c4',
        code: '04',
        title: '演化轨道',
        exhibitTitle: '城市化进程',
        exhibitMeta: '时间轴',
        question: '城市如何演进？',
        states: [
          {
            id: 's4',
            title: '三阶段演化',
            conclusion: '逐步由集聚走向多中心。',
            metrics: [],
            visual: {
              kind: 'timeline',
              steps: [
                { id: 't1', tag: '初期', title: '单核集聚', detail: '围绕核心交通节点发育。', metric: '30%' },
                { id: 't2', tag: '成熟', title: '多中心协同', detail: '形成轨道交通网络。', metric: '75%' },
              ],
            },
          },
        ],
      },
    ],
    quiz: [],
    glossary: [],
  });

  assert.equal(course.chapters.length, 4);
  assert.equal(course.sections?.showQuiz, false);
  assert.equal(course.sections?.showGlossary, false);
  assert.equal(course.chapters[0].control, undefined);
});

test('workbenchChapterFromStudioRecipe converts Studio recipe into a valid timeline chapter', () => {
  const chapter = workbenchChapterFromStudioRecipe({
    title: '亚洲 GDP 分级分析',
    prompt: '按 gdp_md 分 5 级设色并筛选亚洲',
    layerNames: ['Countries'],
    steps: [
      { title: '按 gdp_md 分 5 级设色', commands: ['layer.symbology', { bad: true }, null], teachingNote: '自然断点法使类内方差最小。' },
      { title: '筛选亚洲区域', commands: ['layer.definitionQuery'], sqlWhere: "continent = 'Asia'" },
    ],
  }, 2);

  assert.equal(chapter.code, '03');
  assert.equal(chapter.states[0].visual.kind, 'timeline');
  if (chapter.states[0].visual.kind === 'timeline') {
    assert.equal(chapter.states[0].visual.steps.length, 2);
    assert.equal(chapter.states[0].visual.steps[0].metric, 'layer.symbology');
    assert.match(chapter.states[0].visual.steps[1].detail, /continent = 'Asia'/);
  }
});

test('typography.css enforces modular scale >= 13px floor and Light/Dark font-smoothing split', () => {
  const css = readFileSync('src/styles/typography.css', 'utf8');
  assert.match(css, /--text-xs:\s*13px/);
  assert.match(css, /text-wrap:\s*balance/);
  assert.match(css, /text-wrap:\s*pretty/);
  assert.match(css, /font-variant-numeric:\s*tabular-nums/);
  assert.match(css, /html\[data-theme="dark"\]\s+body/);
});
