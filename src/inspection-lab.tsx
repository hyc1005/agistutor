import { useEffect, useMemo, useState } from 'react';
import Lab from './Lab';
import { customProject, importCourse, stageMapping, stageMappingKey, type CustomCourse } from './custom-course';

const DATA = '/data/author-exercises/riverside-inspection/inspection-sites.geojson';
const PROJECT = 'agistutor:inspection-practice-v1:project';
const PROGRESS = 'agistutor:inspection-practice-v1:complete';
const layer = { id: 'sites', name: '巡检设施', visible: true };
const query = { layerId: layer.id, where: "priority = 3 AND issue = '护栏松动'", expectedFeatureIds: ['site-2'] };
const task = {
  title: '筛选需优先处理的巡检设施',
  body: '筛选优先级为 3 且问题为护栏松动的设施。运行查询后检查选中的要素。',
  hints: ['打开按属性查询。', '输入条件后运行，检查选中的设施名称。'],
  layers: [layer],
  attributeQuery: query,
};

export default function InspectionLab() {
  const [course, setCourse] = useState<CustomCourse | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(() => {
    try { return localStorage.getItem(PROGRESS) === '1' ? 1 : 0; } catch { return 0; }
  });
  useEffect(() => {
    const controller = new AbortController();
    fetch(DATA, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('巡检数据加载失败。');
      return response.json();
    }).then(data => {
      setCourse(importCourse({ version: 1, title: task.title, attribution: '滨水巡检教学数据', layers: [{ ...layer, data }], scenes: [], stages: [task] }, new Map()));
    }).catch((problem: unknown) => {
      if (!controller.signal.aborted) setError(problem instanceof Error ? problem.message : '无法打开巡检练习。');
    });
    return () => controller.abort();
  }, []);
  const workspace = useMemo(() => {
    if (!course) return null;
    const mapping = stageMapping(course, 0);
    return { mapping, initialProject: customProject(course, 0, mapping), task: course.stages[0] };
  }, [course]);
  function advance(next: number) {
    setStep(next);
    try { localStorage.setItem(PROGRESS, String(next)); } catch { /* Continue in the current tab. */ }
  }
  function reset() {
    try {
      localStorage.removeItem(PROJECT);
      localStorage.removeItem(stageMappingKey(PROJECT));
    } catch { /* Continue in the current tab. */ }
    advance(0);
    setRun(value => value + 1);
  }
  if (!workspace) return <main className="scene-placeholder"><p role={error ? 'alert' : 'status'}>{error || '正在加载巡检数据…'}</p><a href="#/curriculum/database">返回空间数据库</a></main>;
  return <Lab key={run} step={step} onAdvance={advance} onReview={() => { location.hash = '#/curriculum/database'; }} custom={{
    ...workspace, projectKey: PROJECT, stageCount: 1, title: '巡检设施查询已完成', attribution: '滨水巡检教学数据',
    query: { ...query, layerName: layer.name }, reviewLabel: ['返回空间数据库', 'Back to spatial database'], reset, resetStage: reset,
  }} />;
}
