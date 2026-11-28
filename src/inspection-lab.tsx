import { useEffect, useMemo, useState } from 'react';
import Lab from './Lab';
import { readQuerySelection } from './query-check';
import { customProject, importCourse, stageMapping, stageMappingKey, type CustomCourse } from './custom-course';
import { assetUrl } from './base-url';

const DATA = assetUrl('/data/author-exercises/riverside-inspection/inspection-sites.geojson');
const PROJECT = 'agistutor:inspection-practice-v1:project';
const PROGRESS = 'agistutor:inspection-practice-v1:complete';
const layer = { id: 'sites', name: '巡检设施', visible: true };
const jobs = [
  { title: '工单一 · 优先检查松动的护栏', condition: '优先级为 3 且问题为护栏松动', where: "priority = 3 AND issue = '护栏松动'", expectedFeatureIds: ['site-2'] },
  { title: '工单二 · 汇总待处理异常', condition: '优先级至少为 2 且存在异常', where: "priority >= 2 AND issue != '无异常'", expectedFeatureIds: ['site-1', 'site-2'] },
];
const stages = jobs.map(job => ({
  title: job.title,
  body: `用属性查询选出${job.condition}的设施。查看选中记录，再在地图上核对它们的位置。`,
  hints: ['打开按属性查询。', '运行条件后查看地图高亮和属性表，再检查查询结果。'],
  layers: [layer],
  attributeQuery: { layerId: layer.id, where: job.where, expectedFeatureIds: job.expectedFeatureIds },
}));
const stageProject = (index: number) => index === 0 ? PROJECT : PROJECT + ':work-order-2';

export default function InspectionLab() {
  const [course, setCourse] = useState<CustomCourse | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(() => {
    try { const saved = Number(localStorage.getItem(PROGRESS)); return saved === 1 || saved === 2 ? saved : 0; } catch { return 0; }
  });
  useEffect(() => {
    const controller = new AbortController();
    fetch(DATA, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('巡检数据加载失败。');
      return response.json();
    }).then(data => {
      setCourse(importCourse({ version: 1, title: jobs[0].title, attribution: '滨水巡检教学数据', layers: [{ ...layer, data }], scenes: [], stages }, new Map()));
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : '无法打开巡检练习。');
    });
    return () => controller.abort();
  }, []);
  const stage = Math.min(step, jobs.length - 1);
  const workspace = useMemo(() => {
    if (!course) return null;
    const mapping = stageMapping(course, stage);
    return { mapping, initialProject: customProject(course, stage, mapping), task: course.stages[stage] };
  }, [course, stage]);
  function advance(next: number) {
    setStep(next);
    try { localStorage.setItem(PROGRESS, String(next)); } catch { /* Continue in the current tab. */ }
  }
  function clearProject(index: number) {
    const key = stageProject(index);
    try { localStorage.removeItem(key); localStorage.removeItem(stageMappingKey(key)); } catch { /* Continue in this tab. */ }
  }
  function reset() {
    jobs.forEach((_, index) => clearProject(index));
    advance(0);
    setRun(value => value + 1);
  }
  if (!workspace) return <main className="scene-placeholder"><p role={error ? 'alert' : 'status'}>{error || '正在加载巡检数据…'}</p><a href="#/curriculum/database">返回空间数据库</a></main>;
  return <Lab key={`${run}:${stage}`} step={step} onAdvance={advance} onReview={() => { location.hash = '#/curriculum/database'; }} custom={{
    ...workspace, taskDock: 'left', projectKey: stageProject(stage), stageCount: jobs.length, title: '巡检设施查询已完成', attribution: '滨水巡检教学数据',
    query: { ...stages[stage].attributeQuery, layerName: layer.name },
    describeQueryFailure: (snapshot, mapping) => {
      const selection = readQuerySelection(layer.id, snapshot, mapping);
      if (!('ids' in selection)) return undefined;
      const missing = jobs[stage].expectedFeatureIds.filter(id => !selection.ids.includes(id)).length;
      const reasons: Record<string, string> = stage === 0
        ? { 'site-1': '西入口的优先级为 2，问题是积水', 'site-3': '东侧休息区的优先级为 1，且无异常' }
        : { 'site-3': '东侧休息区的优先级低于 2，且无异常' };
      const rejected = selection.ids.map(id => reasons[String(id)]).filter(Boolean);
      return [missing ? `漏选 ${missing} 处。` : '', ...rejected.map(reason => `误选：${reason}。`)].join('');
    },
    reviewLabel: ['返回空间数据库', 'Back to spatial database'], reset,
    resetStage: () => { clearProject(stage); setRun(value => value + 1); },
  }} />;
}
