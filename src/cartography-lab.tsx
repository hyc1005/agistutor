import { useEffect, useState } from 'react';
import Lab from './Lab';
import { checkCartographyStep } from './cartography-check';
import { AED_CARTOGRAPHY_PROJECT_KEY, AED_PROJECT_KEY, ATTRIBUTION, lessonEvidence, loadCampus, parseProject, seedProject, type RustProject } from './campus';

const KEY = 'agistutor:cartography-symbols-v1:project';
const PROGRESS = 'agistutor:cartography-symbols-v3:step';
const tasks = [
  { title: '点要素：突出教学 AED', body: '给第一次来到校园的访客制作 A4 导览图。先让教学 AED 容易辨认。系统检查：Training AED 图层可见且颜色已改变。请自行观察：点是否与建筑和步道容易区分。完成后点击检查。', steps: ['在左侧点击 Training AED 图层名称。', '在顶部选择「样式」，点击颜色色块调整点的颜色。', '观察地图上的点，确认它与建筑和步道容易区分。'] },
  { title: '线要素：表达校园步道', body: '为校园步道设置适合线要素的颜色。系统检查：Campus Paths 图层可见且颜色已改变，不检查线宽。请自行观察：步道是否清楚而不过分抢眼。完成后点击检查。', steps: ['点击 Campus Paths 图层名称，打开顶部「样式」。', '修改线的颜色，让步道清楚而不过分抢眼。', '与教学 AED 和建筑一起观察效果。'] },
  { title: '面要素：表达建筑轮廓', body: '为建筑面设置填充颜色，保持建筑与步道可辨。系统检查：Campus Buildings 图层可见且颜色已改变。请自行观察：建筑、步道和 AED 三类要素是否可辨。完成后点击检查。', steps: ['点击 Campus Buildings 图层名称，打开顶部「样式」。', '调整建筑填充颜色。', '检查建筑、步道和 AED 三类要素的对比。'] },
  { title: '地图整饰：创建地图布局', body: '创建地图布局，观察地图框、标题、图例、指北针和比例尺如何共同帮助读图。系统检查：布局中存在校园地图框、标题、图例、指北针和比例尺。请自行观察：元素是否遮挡地图内容。完成后点击检查。', steps: ['打开顶部「主页」，点击「新建布局」，选择 A4。', '等待布局生成，找到地图框、标题、图例、指北针和比例尺。观察整图时可收起任务卡。', '对照地图检查图例中的点、线、面符号；如有遮挡，可以调整布局中的元素位置。'] },
  { title: '检查地图表达', body: '综合检查读者能否理解校园地图。系统检查：三个图层颜色已改变，布局元素存在。系统不判断标题是否准确、图例是否完整或地图是否遮挡，请自行观察。完成后点击检查。', steps: ['检查标题是否反映地图内容，图例能否解释三类图层。', '请一位同学指出 AED 的位置，再请对方只看图例辨认校园步道。记录对方卡住的地方，调整符号或位置后再试。', '课程练习中的 AED 点是教学假设点，独立于 OSM 数据；校园建筑与步道来自 OpenStreetMap（ODbL），署名见地图。'] },
];

export default function CartographyLab({ fromAed }: { fromAed: boolean }) {
  const projectKey = fromAed ? AED_CARTOGRAPHY_PROJECT_KEY : KEY;
  const progressKey = fromAed ? PROGRESS + ':aed' : PROGRESS;
  const [project, setProject] = useState<RustProject | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(() => { try { const value = Number(localStorage.getItem(progressKey)); return Number.isInteger(value) && value >= 0 && value <= tasks.length ? value : 0; } catch { return 0; } });
  useEffect(() => {
    let active = true;
    if (fromAed) {
      setError('');
      try {
        const saved = parseProject(localStorage.getItem(projectKey) ?? '');
        const prior = saved ?? parseProject(localStorage.getItem(AED_PROJECT_KEY) ?? '');
        if (prior && lessonEvidence(prior).clip) {
          prior.name = '校园 AED 分析成果制图';
          if (!saved) {
            prior.maps[prior.active_map].layers.forEach(layer => { layer.visible = true; });
            localStorage.setItem(projectKey, JSON.stringify(prior));
          }
          setProject(prior);
          return;
        }
      } catch { /* The original analysis project can be reopened to regenerate results. */ }
      setProject(null);
      setError('无法读取或保存可接续的 AED 裁剪成果。请检查浏览器存储，或完成空间分析后再打开。');
      return;
    }
    loadCampus().then(campus => {
      const next = seedProject(campus);
      next.name = '地图符号练习';
      next.maps[0].layers.forEach(layer => { layer.visible = true; });
      if (active) setProject(next);
    }).catch(() => { if (active) setError('校园数据加载失败，请刷新后重试。'); });
    return () => { active = false; };
  }, [fromAed, projectKey, run]);
  const reset = () => { try { localStorage.removeItem(projectKey); localStorage.removeItem(progressKey); } catch { /* Continue in this tab. */ } setStep(0); setRun(value => value + 1); };
  if (!project) return <main className="scene-placeholder"><p>{error || '正在准备地图符号练习…'}</p><a href="#/curriculum/cartography">返回地图学</a>{fromAed && <> · <a href="#/cartography/lab">开始独立制图练习</a></>}</main>;
  return <Lab key={run} step={step} onAdvance={next => { setStep(next); try { localStorage.setItem(progressKey, String(next)); } catch { /* Continue in this tab. */ } }} onReview={() => { location.hash = '#/curriculum/cartography'; }} custom={{
    projectKey, initialProject: project, title: '地图符号练习', attribution: ATTRIBUTION, reviewLabel: ['返回地图学', 'Back to cartography'], stageCount: tasks.length, reset, checkStep: checkCartographyStep,
    successFeedback: ['已检测到 Training AED 点填充颜色改变。缩小后还能找到设施吗？','已检测到 Campus Paths 线色改变。它与建筑边界容易区分吗？','已检测到 Campus Buildings 面填充色改变。步道仍清晰吗？','已检测到地图框和布局元素。图例有没有遮住地图？'],
    task: tasks[Math.min(step, tasks.length - 1)],
  }} />;
}
