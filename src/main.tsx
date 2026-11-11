import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ATTRIBUTION, loadCampus, type BuiltinLesson, type Campus } from './campus';
import { buildLesson, type BuiltinDefinition } from './lesson-scenes';
import { LessonView } from './lesson-view';
import SceneMap from './scene-map';
import { sceneCameraOf } from './scene-data';
import Lab, { requestLabFullscreen } from './Lab';
import './style.css';

const CustomCourses = lazy(() => import('./CustomCourses'));
const CustomCoursePage = lazy(() => import('./custom-course-page'));

const PROGRESS_KEYS: Record<BuiltinLesson, string> = {
  aed: 'agistutor:uc-davis-central-v1:progress',
  'building-area': 'agistutor:building-area-v1:progress',
};
const LESSON_IDS: BuiltinLesson[] = ['aed', 'building-area'];
const META = {
  aed: { number: '01', title: '校园 AED 覆盖分析', description: '距教学 AED 直线 300 米内有哪些步道？', scenes: 4, lab: 4 },
  'building-area': { number: '02', title: '校园建筑占地面积', description: '用建筑轮廓与属性表，比较两栋楼的占地。', scenes: 3, lab: 3 },
} as const;

const HOME_PREVIEWS = LESSON_IDS.flatMap((lesson) => (
  Array.from({ length: META[lesson].scenes }, (_, scene) => ({ lesson, scene }))
));

type Page = 'home' | 'learn' | 'lab';
type Progress = { page: 'learn' | 'lab'; scene: number; step: number };
type CourseProgress = Record<BuiltinLesson, Progress | null>;
type Route =
  | { kind: 'home' }
  | { kind: 'learn'; lesson: BuiltinLesson }
  | { kind: 'lab'; lesson: BuiltinLesson }
  | { kind: 'courses' }
  | { kind: 'custom'; id: string; mode: 'auto' | 'learn' | 'lab' };

const initialProgress: Progress = { page: 'learn', scene: 0, step: 0 };

function currentRoute(): Route {
  const hash = location.hash || '#/';
  if (hash === '#/') return { kind: 'home' };
  const builtin = /^#\/(learn|lab)(\/building-area)?$/.exec(hash);
  if (builtin) return { kind: builtin[1] as 'learn' | 'lab', lesson: builtin[2] ? 'building-area' : 'aed' };
  if (hash === '#/courses') return { kind: 'courses' };
  const custom = /^#\/course\/([\w-]+)(?:\/(learn|lab))?$/.exec(hash);
  if (custom) return { kind: 'custom', id: custom[1], mode: (custom[2] as 'learn' | 'lab' | undefined) ?? 'auto' };
  return { kind: 'home' };
}

function lessonHash(page: Page, lesson: BuiltinLesson): string {
  return page === 'home' ? '#/' : `#/${page}${lesson === 'aed' ? '' : '/building-area'}`;
}

function readProgress(lesson: BuiltinLesson): Progress | null {
  try {
    const data = JSON.parse(localStorage.getItem(PROGRESS_KEYS[lesson]) ?? 'null');
    const meta = META[lesson];
    if ((data?.page === 'learn' || data?.page === 'lab') && Number.isInteger(data.scene) && data.scene >= 0 && data.scene < meta.scenes && Number.isInteger(data.step) && data.step >= 0 && data.step <= meta.lab) return data;
  } catch { /* An unreadable record starts only this lesson anew. */ }
  return null;
}

function persistProgress(lesson: BuiltinLesson, progress: Progress | null) {
  if (!progress) return;
  try { localStorage.setItem(PROGRESS_KEYS[lesson], JSON.stringify(progress)); }
  catch { /* Learning can continue in the current tab. */ }
}

function Brand() {
  return <a href="#/" className="brand" aria-label="AGISTutor 学习首页">
    <img src="/brand.svg" width="31" height="31" alt="" />
    <span>AGIS<span>Tutor</span></span>
  </a>;
}

function Header({ page }: { page: Page | 'courses' }) {
  return <header className="site-header">
    <div className="header-inner"><Brand /><nav aria-label="主要导航"><a href="#/" aria-current={page === 'home' ? 'page' : undefined}>学习首页</a><a href="#/learn" aria-current={page === 'learn' ? 'page' : undefined}>样课</a><a href="#/courses" aria-current={page === 'courses' ? 'page' : undefined}>自定义课程</a></nav><span className="header-label">GIS 互动导学</span></div>
  </header>;
}

function Home({ campus, progress, start, definitions }: {
  campus: Campus | null;
  progress: CourseProgress;
  start: (lesson: BuiltinLesson) => void;
  definitions: Record<BuiltinLesson, BuiltinDefinition> | null;
}) {
  const [selection] = useState(() => HOME_PREVIEWS[Math.floor(Math.random() * HOME_PREVIEWS.length)]);
  const preview = definitions?.[selection.lesson];
  const previewScene = preview?.scenes[selection.scene];
  return <main className="layout home">
    <div className="intro"><h1>课程目录</h1><p>地图与空间分析入门</p></div>
    <div className="home-grid">
      <section aria-label="课程和学习进度">
        {LESSON_IDS.map((lesson) => {
          const course = META[lesson], saved = progress[lesson];
          const done = saved?.step === course.lab;
          return <article className="builtin-course" key={lesson} aria-label={course.title}>
            <div className="course-entry">
              <span className="course-number">{course.number}</span>
              <div><h2><a href={lessonHash('learn', lesson)}>{course.title}</a></h2><p>{course.description}</p></div>
              <span className="status-chip">{done ? '已完成' : saved ? '学习中' : '未开始'}</span>
            </div>
            <div className="course-entry-action">
              {saved && !done && <p>{saved.page === 'lab' ? '上次停在 RustGIS 实验' : `上次停在「${definitions?.[lesson]?.scenes[saved.scene]?.label ?? '讲解'}」`}</p>}
              <button className="button primary" onClick={() => start(lesson)}>{done ? lesson === 'aed' ? '回顾样课' : '回顾课程' : saved ? '继续学习' : lesson === 'aed' ? '开始第一课' : '开始第二课'} <span aria-hidden="true">→</span></button>
            </div>
          </article>;
        })}
      </section>
      <figure className="map-sheet">
        <figcaption className="sheet-caption"><b>课程 {META[selection.lesson].number}</b>{META[selection.lesson].title} · {previewScene?.label ?? '地图预览'}</figcaption>
        <div className="course-map">
          {campus && preview && previewScene
            ? <SceneMap layers={preview.layers} scene={previewScene} camera={sceneCameraOf(previewScene, preview.layers)}
                variant="campus" padding={20} thumbnail dataVersion={`home:${selection.lesson}`} attribution={ATTRIBUTION}
                attributionHref="https://www.openstreetmap.org/copyright" />
            : <div className="scene-placeholder">{campus ? '正在准备样课地图…' : '正在加载校园数据…'}</div>}
        </div>
      </figure>
    </div>
  </main>;
}

function Desktop({ route }: { route: Extract<Route, { kind: 'home' } | { kind: 'learn' } | { kind: 'lab' }> }) {
  const page: Page = route.kind === 'home' ? 'home' : route.kind;
  const lesson: BuiltinLesson = route.kind === 'home' ? 'aed' : route.lesson;
  const [progress, setProgress] = useState<CourseProgress>(() => ({ aed: readProgress('aed'), 'building-area': readProgress('building-area') }));
  const [campus, setCampus] = useState<Campus | null>(null);
  const [dataError, setDataError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [lastLab, setLastLab] = useState<BuiltinLesson | null>(() => (route.kind === 'lab' ? lesson : null));
  const definitions = useMemo(() => {
    if (!campus) return null;
    return { aed: buildLesson('aed', campus), 'building-area': buildLesson('building-area', campus) };
  }, [campus]);
  const course = definitions?.[lesson] ?? null;
  const meta = META[lesson];
  const saved = progress[lesson];
  const scene = Math.min(saved?.scene ?? 0, meta.scenes - 1);
  const step = saved?.step ?? 0;
  // Keep one workspace alive on its own explanation page; never feed it another course's state.
  const mountedLab = page === 'lab' ? lesson : lastLab && (page === 'home' || lastLab === lesson) ? lastLab : null;

  function updateProgress(target: BuiltinLesson, patch: Partial<Progress>) {
    setProgress((previous) => ({ ...previous, [target]: { ...(previous[target] ?? initialProgress), ...patch } }));
  }

  useEffect(() => {
    let active = true;
    loadCampus().then((data) => { if (active) setCampus(data); }, () => { if (active) setDataError('校园地图暂时无法载入。'); });
    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    if (page !== 'lab' && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    if (page === 'home') return;
    if (page === 'lab') setLastLab(lesson);
    else setLastLab((previous) => (previous === lesson ? previous : null));
    updateProgress(lesson, { page });
  }, [page, lesson]);

  useEffect(() => persistProgress('aed', progress.aed), [progress.aed]);
  useEffect(() => persistProgress('building-area', progress['building-area']), [progress['building-area']]);

  function go(next: Page, target: BuiltinLesson = lesson, fullscreen = false) {
    location.hash = lessonHash(next, target);
    if (fullscreen) requestLabFullscreen();
  }

  function showScene(index: number) {
    updateProgress(lesson, { page: 'learn', scene: index });
  }

  return <>
    {page !== 'lab' && <Header page={page} />}
    {page === 'home' && <Home campus={campus} progress={progress} definitions={definitions} start={(target) => {
      const savedProgress = progress[target];
      const next = savedProgress?.step === META[target].lab ? 'learn' : savedProgress?.page ?? 'learn';
      go(next, target, next === 'lab');
    }} />}
    {page === 'learn' && course && <LessonView
      header={undefined}
      heading={<><a className="back" href="#/">← 学习首页</a><h1>{course.title}</h1></>}
      scenes={course.scenes}
      index={scene}
      onSelect={showScene}
      layers={course.layers}
      legend={course.legend}
      toggles={course.toggles}
      lineOpacity={course.lineOpacity}
      padding={course.padding}
      bottomInset={course.bottomInset}
      attribution={ATTRIBUTION}
      attributionHref="https://www.openstreetmap.org/copyright"
      variant="campus"
      dataVersion={lesson}
      caption="UC Davis 中央教学区"
      entry={{ label: mountedLab === lesson || step > 0 ? '返回实验' : '进入全屏实验', disabled: !course, onClick: () => go('lab', lesson, true) }}
    />}
    {page === 'learn' && !course && <main className="scene-placeholder">
      <p>{dataError || '正在加载校园地图…'}</p>
      {dataError && <button className="button" onClick={() => { setDataError(''); setLoadAttempt(loadAttempt + 1); }}>重试</button>}
    </main>}
    {mountedLab && campus && <div hidden={page !== 'lab'}><Lab key={mountedLab} lesson={mountedLab} campus={campus} active={page === 'lab'} step={progress[mountedLab]?.step ?? 0} onAdvance={(next) => updateProgress(mountedLab, { page: 'lab', step: next })} onReview={() => {
      const currentStep = progress[mountedLab]?.step ?? 0;
      const reviewScene = mountedLab === 'aed' ? currentStep + 1 : currentStep;
      updateProgress(mountedLab, { page: 'learn', scene: Math.min(reviewScene, META[mountedLab].scenes - 1) });
      go('learn', mountedLab);
    }} /></div>}
    {page === 'lab' && !campus && <main className="scene-placeholder"><p>{dataError || '正在加载校园数据…'}</p>{dataError && <button className="button" onClick={() => { setDataError(''); setLoadAttempt(loadAttempt + 1); }}>重试</button>}</main>}
  </>;
}

function App() {
  const query = '(max-width: 767px) and (pointer: coarse)';
  const phoneAgent = /iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent);
  const [phone, setPhone] = useState(phoneAgent || matchMedia(query).matches);
  const [route, setRoute] = useState<Route>(currentRoute);
  useEffect(() => {
    const update = () => setRoute(currentRoute());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setPhone(phoneAgent || media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [phoneAgent]);
  if (phone) return <main className="phone"><Brand /><h1>请在电脑上打开 AGISTutor</h1><p>样课需要在 RustGIS 工作台里操作地图。</p></main>;
  if (route.kind === 'courses') return <Suspense fallback={<main className="scene-placeholder">正在加载课程目录…</main>}>
    <CustomCourses header={<Header page="courses" />} />
  </Suspense>;
  if (route.kind === 'custom') return <Suspense fallback={<main className="scene-placeholder">正在加载课程…</main>}>
    <CustomCoursePage key={route.id} id={route.id} mode={route.mode} header={<Header page="courses" />} />
  </Suspense>;
  return <Desktop route={route} />;
}

createRoot(document.getElementById('root')!).render(<App />);
