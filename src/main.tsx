import { configure, usePreferences } from './studio/preferences';
import { initReplyPreferences } from './agent/ui/reply-prefs';
import { initLocalKb } from './agent/gis-blocks/local-kb';
import { Keyline } from './agent/ui/Keyline';
import { DesktopPracticeNotice, isHandheldPractice } from './desktop-practice';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { BuiltinLesson, Campus } from './campus';
import type { buildLesson as BuildLessonFn } from './lesson-scenes';
import type { CaseProgress } from './curriculum';
import CurriculumHome from './curriculum-home';
import { MotionConfig } from 'motion/react';
import { Toaster } from 'sonner';
import { INTERACTION_TAGS } from './achievements';
import { AchievementUnlockPresenter } from './ui/AchievementUnlockPresenter';
import { ArchiveHost, ArchiveTriggerButton } from './ui/ArchiveHost';
import { BrandMark } from './ui/BrandMark';
import { UiTooltip, UiTooltipProvider } from './ui/Tooltip';
import { pickText, toggleLocale, useLocale } from './i18n';
import {
  inspectAchievementVault,
  notifyCaseProgressChanged,
  recordCourseInteraction,
} from './progress-store';
import './style.css';

const CAMPUS_ATTRIBUTION = '© OpenStreetMap contributors';

function requestLabFullscreen() {
  const root = document.getElementById('root');
  if (!document.fullscreenElement) void root?.requestFullscreen?.().catch(() => {});
}

const Lab = lazy(() => import('./Lab'));
const CurriculumDetail = lazy(() => import('./curriculum-detail'));

const CustomCourses = lazy(() => import('./CustomCourses'));
const CustomCoursePage = lazy(() => import('./custom-course-page'));
const UnifiedCoursePage = lazy(() => import('./unified-course-page'));
const UnifiedCourseWorkspace = lazy(() => import('./unified-course-workspace'));
const WorkbenchCoursePage = lazy(() => import('./workbench-course-page'));
const RemoteLab = lazy(() => import('./remote-lab'));
const SoftwareLab = lazy(() => import('./software-lab'));
const InspectionLab = lazy(() => import('./inspection-lab'));
const ProjectionLab = lazy(() => import('./projection-lab'));
const CartographyLab = lazy(() => import('./cartography-lab'));
const StudioPage = lazy(() => import('./studio/StudioPage'));
const GlobalCompactAgent = lazy(() => import('./agent/ui/GlobalCompactAgent'));
const LessonView = lazy(() => import('./lesson-view').then(module => ({ default: module.LessonView })));

const PROGRESS_KEYS: Record<BuiltinLesson, string> = {
  aed: 'agistutor:uc-davis-central-v1:progress',
  'building-area': 'agistutor:building-area-v1:progress',
};
const META = {
  aed: { number: '01', title: '校园 AED 覆盖分析', description: '距教学 AED 直线 300 米内有哪些步道？', scenes: 4, lab: 4 },
  'building-area': { number: '02', title: '校园建筑占地面积', description: '用建筑轮廓与属性表，比较两栋楼的占地。', scenes: 3, lab: 3 },
} as const;

type Page = 'home' | 'learn' | 'lab';
type Progress = CaseProgress;
type CourseProgress = Record<BuiltinLesson, Progress | null>;
type Route =
  | { kind: 'home' }
  | { kind: 'learn'; lesson: BuiltinLesson }
  | { kind: 'lab'; lesson: BuiltinLesson }
  | { kind: 'curriculum'; id: string }
  | { kind: 'projection' }
  | { kind: 'projection-lab' }
  | { kind: 'inspection-lab' }
  | { kind: 'remote-lab' }
  | { kind: 'software-lab' }
  | { kind: 'cartography-lab'; fromAed: boolean }
  | { kind: 'studio' }
  | { kind: 'courses'; query?: string }
  | { kind: 'course-workspace'; id?: string; template?: string }
  | { kind: 'custom'; id: string; mode: 'auto' | 'learn' | 'lab' }
  | { kind: 'unified-course'; id: string }
  | { kind: 'workbench-course'; id: string };

const initialProgress: Progress = { page: 'learn', scene: 0, step: 0 };
const DESKTOP_HINT_KEY = 'agistutor:desktop-hint-dismissed';

function currentRoute(): Route {
  const hash = location.hash || '#/';
  if (hash === '#/') return { kind: 'home' };
  const builtin = /^#\/(learn|lab)(\/building-area)?$/.exec(hash);
  if (builtin) return { kind: builtin[1] as 'learn' | 'lab', lesson: builtin[2] ? 'building-area' : 'aed' };
  if (hash === '#/courses' || hash.startsWith('#/courses?')) {
    const qIdx = hash.indexOf('?');
    return { kind: 'courses', query: qIdx >= 0 ? hash.slice(qIdx + 1) : undefined };
  }
  if (hash === '#/courses/new' || hash.startsWith('#/courses/new?')) {
    const qIdx = hash.indexOf('?');
    const params = qIdx >= 0 ? new URLSearchParams(hash.slice(qIdx + 1)) : null;
    return { kind: 'course-workspace', template: params?.get('template') ?? undefined };
  }
  const courseEdit = /^#\/courses\/edit\/([\w-]+)$/.exec(hash);
  if (courseEdit) return { kind: 'course-workspace', id: courseEdit[1] };
  if (hash === '#/projection') return { kind: 'projection' };
  if (hash === '#/remote/lab') return { kind: 'remote-lab' };
  if (hash === '#/software/lab') return { kind: 'software-lab' };
  if (hash === '#/database/lab') return { kind: 'inspection-lab' };
  if (hash === '#/projection/lab') return { kind: 'projection-lab' };
  if (hash === '#/cartography/lab' || hash === '#/cartography/lab/aed') return { kind: 'cartography-lab', fromAed: hash.endsWith('/aed') };
  if (hash === '#/studio') return { kind: 'studio' };
  const curriculum = /^#\/curriculum\/([\w-]+)$/.exec(hash);
  if (curriculum) return { kind: 'curriculum', id: curriculum[1] };
  const wbCustom = /^#\/workbench-course\/([\w-]+)$/.exec(hash);
  if (wbCustom) return { kind: 'workbench-course', id: wbCustom[1] };
  const unified = /^#\/lesson\/([\w-]+)$/.exec(hash);
  if (unified) return { kind: 'unified-course', id: unified[1] };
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
  try {
    localStorage.setItem(PROGRESS_KEYS[lesson], JSON.stringify(progress));
    notifyCaseProgressChanged();
  }
  catch { /* Learning can continue in the current tab. */ }
}

function Brand() {
  return <a href="#/" className="brand" aria-label="AGISTutor 学习首页">
    <BrandMark size={29} />
    <span>AGIS<span>Tutor</span></span>
  </a>;
}

const THEME_KEY = 'agistutor:theme';
try {
  const initialTheme = localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = initialTheme;
} catch { /* Ignore storage errors */ }
initReplyPreferences();

function useTheme() {
  const { dark } = usePreferences();
  return [dark, () => configure({ dark: !dark })] as const;
}

function Header({ active, gateOnHero = false }: { active: 'home' | 'courses'; gateOnHero?: boolean }) {
  const [dark, toggleTheme] = useTheme();
  const [locale] = useLocale();
  const [visible, setVisible] = useState(false);
  const [pastHero, setPastHero] = useState(!gateOnHero);
  const hoveredRef = useRef(false);
  const focusedRef = useRef(false);
  const lastScrollY = useRef(typeof window !== 'undefined' ? window.scrollY : 0);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const isPastHero = () => {
      if (!gateOnHero) return true;
      const hero = document.querySelector('.hero-scrolly-track') ?? document.querySelector('.hero-stage');
      if (!hero) return window.scrollY > window.innerHeight * 0.65;
      return hero.getBoundingClientRect().bottom <= 88;
    };

    const initialPast = isPastHero();
    setPastHero(initialPast);
    if (!initialPast && !focusedRef.current) setVisible(false);

    const clearHideTimer = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
    const scheduleHide = (delay = 550) => {
      clearHideTimer();
      hideTimerRef.current = window.setTimeout(() => {
        if (!hoveredRef.current && !focusedRef.current) setVisible(false);
      }, delay);
    };

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollY.current;
      lastScrollY.current = y;
      const past = isPastHero();
      setPastHero(past);
      if (!past) {
        clearHideTimer();
        if (!focusedRef.current) setVisible(false);
        return;
      }
      if (delta < -6) {
        clearHideTimer();
        setVisible(true);
      } else if (delta > 8 && !hoveredRef.current && !focusedRef.current) {
        clearHideTimer();
        setVisible(false);
      }
    };

    const onMouseMove = (event: MouseEvent) => {
      if (!isPastHero()) return;
      if (event.clientY <= 44) {
        clearHideTimer();
        setVisible(true);
      } else if (event.clientY > 84 && !hoveredRef.current && !focusedRef.current) {
        scheduleHide(550);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      clearHideTimer();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, [gateOnHero]);

  const tools = <>
    <ArchiveTriggerButton compact={gateOnHero && !pastHero} />
    <UiTooltip label={pickText(locale, 'Switch to English', '切换至中文')}>
      <button
        type="button"
        className="button compact locale-toggle"
        aria-label={pickText(locale, 'Switch to English', '切换至中文')}
        onClick={() => {
          toggleLocale();
          recordCourseInteraction('custom', INTERACTION_TAGS.BILINGUAL_STUDY);
        }}
      >
        {locale === 'zh' ? 'EN' : '中文'}
      </button>
    </UiTooltip>
    <UiTooltip label={dark ? pickText(locale, '切换至日间模式', 'Switch to light mode') : pickText(locale, '切换至夜间模式', 'Switch to dark mode')}>
    <button
      type="button"
      className="button compact theme-toggle"
      aria-label={dark ? pickText(locale, '切换至日间模式', 'Switch to light mode') : pickText(locale, '切换至夜间模式', 'Switch to dark mode')}
      aria-pressed={dark}
      onClick={toggleTheme}
    >
      <Keyline name={dark ? "sun" : "moon"} />
    </button>
    </UiTooltip>
  </>;

  return <>
    {gateOnHero && !pastHero && (
      <div className="hero-floating-tools" aria-label="快捷工具">
        {tools}
      </div>
    )}
    <header
      className={`site-header is-auto-hide${visible ? '' : ' is-hidden'}`}
      onMouseEnter={() => {
        hoveredRef.current = true;
        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        setVisible(true);
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
        if (!focusedRef.current) {
          hideTimerRef.current = window.setTimeout(() => {
            if (!hoveredRef.current && !focusedRef.current) setVisible(false);
          }, 550);
        }
      }}
      onFocus={() => {
        focusedRef.current = true;
        setVisible(true);
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          focusedRef.current = false;
          if (!hoveredRef.current) {
            hideTimerRef.current = window.setTimeout(() => {
              if (!hoveredRef.current && !focusedRef.current) setVisible(false);
            }, 550);
          }
        }
      }}
    >
      <div className="header-inner"><Brand /><nav aria-label={pickText(locale, '主要导航', 'Primary navigation')}>
        <a href="#/" aria-current={active === 'home' ? 'page' : undefined}>{pickText(locale, '学习首页', 'Home')}</a>
        <a href="#/studio">{pickText(locale, 'Agent 工作台', 'Agent Workspace')}</a>
        <a href="#/courses" aria-current={active === 'courses' ? 'page' : undefined}>{pickText(locale, '自定义课程', 'Custom Courses')}</a>
      </nav>
      <div className="header-tools">
        {tools}
      </div>
      </div>
    </header>
  </>;
}

function Desktop({ route }: { route: Extract<Route, { kind: 'home' } | { kind: 'learn' } | { kind: 'lab' }> }) {
  const [locale] = useLocale();
  const [hintDismissed, setHintDismissed] = useState(() => {
    try { return localStorage.getItem(DESKTOP_HINT_KEY) === 'true'; }
    catch { return false; }
  });
  const page: Page = route.kind === 'home' ? 'home' : route.kind;
  const lesson: BuiltinLesson = route.kind === 'home' ? 'aed' : route.lesson;
  const [progress, setProgress] = useState<CourseProgress>(() => ({ aed: readProgress('aed'), 'building-area': readProgress('building-area') }));
  const [campus, setCampus] = useState<Campus | null>(null);
  const [buildLessonFn, setBuildLessonFn] = useState<typeof BuildLessonFn | null>(null);
  const [dataError, setDataError] = useState('');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [lastLab, setLastLab] = useState<BuiltinLesson | null>(() => (route.kind === 'lab' ? lesson : null));
  const definitions = useMemo(() => {
    if (!campus || !buildLessonFn) return null;
    return { aed: buildLessonFn('aed', campus, locale), 'building-area': buildLessonFn('building-area', campus, locale) };
  }, [campus, buildLessonFn, locale]);
  const course = definitions?.[lesson] ?? null;
  const meta = META[lesson];
  const saved = progress[lesson];
  const scene = Math.min(saved?.scene ?? 0, meta.scenes - 1);
  const step = saved?.step ?? 0;
  // Keep one workspace alive on its own explanation page; never feed it another course's state.
  const mountedLab = page === 'lab' ? lesson : lastLab === lesson ? lastLab : null;

  function updateProgress(target: BuiltinLesson, patch: Partial<Progress>) {
    setProgress((previous) => ({ ...previous, [target]: { ...(previous[target] ?? initialProgress), ...patch, updatedAt: Date.now() } }));
  }

  useEffect(() => {
    if (page === 'home') return;
    let active = true;
    Promise.all([import('./campus'), import('./lesson-scenes')])
      .then(async ([campusMod, scenesMod]) => {
        const data = await campusMod.loadCampus();
        if (active) {
          setCampus(data);
          setBuildLessonFn(() => scenesMod.buildLesson);
        }
      })
      .catch(() => {
        if (active) setDataError('校园地图暂时无法载入。');
      });
    return () => { active = false; };
  }, [loadAttempt, page === 'home']);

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
    if (fullscreen && !isHandheldPractice()) requestLabFullscreen();
  }

  function showScene(index: number) {
    updateProgress(lesson, { page: 'learn', scene: index });
  }

  return <>
    {page !== 'lab' && <Header active="home" gateOnHero={page === 'home'} />}
    {page === 'home' && <CurriculumHome />}
    {page === 'learn' && !hintDismissed && <div className="desktop-hint page-desktop-hint" role="note">
      <span>{pickText(locale, 'RustGIS 实验面向桌面端；手机可阅读讲解，建议在电脑上操作。', 'RustGIS labs are designed for desktop browsers; you can read lessons on mobile and run labs on desktop.')}</span>
      <button type="button" className="text-button" onClick={() => {
        setHintDismissed(true);
        try { localStorage.setItem(DESKTOP_HINT_KEY, 'true'); } catch { /* Dismiss for this visit. */ }
      }}>{pickText(locale, '我知道了', 'Got it')}</button>
    </div>}
    {page === 'learn' && course && <Suspense fallback={<main className="scene-placeholder">{pickText(locale, '正在加载课程…', 'Loading lesson…')}</main>}><LessonView
      header={undefined}
      heading={<><a className="back" href="#/">{pickText(locale, '← 学习首页', '← Home')}</a><h1>{course.title}</h1></>}
      scenes={course.scenes}
      index={scene}
      onSelect={showScene}
      layers={course.layers}
      legend={course.legend}
      toggles={course.toggles}
      lineOpacity={course.lineOpacity}
      padding={course.padding}
      bottomInset={course.bottomInset}
      attribution={CAMPUS_ATTRIBUTION}
      attributionHref="https://www.openstreetmap.org/copyright"
      variant="campus"
      dataVersion={lesson}
      caption={pickText(locale, 'UC Davis 中央教学区', 'UC Davis Central Campus')}
      entry={{ label: mountedLab === lesson || step > 0 ? pickText(locale, '继续 RustGIS 实操（电脑）', 'Continue RustGIS Lab (Desktop)') : pickText(locale, '进入 RustGIS 实操（电脑）', 'Open RustGIS Lab (Desktop)'), disabled: !course, onClick: () => go('lab', lesson, true) }}
    /></Suspense>}
    {page === 'learn' && !course && <main className="scene-placeholder">
      <p>{dataError || '正在加载校园地图…'}</p>
      {dataError && <button className="button" onClick={() => { setDataError(''); setLoadAttempt(loadAttempt + 1); }}>重试</button>}
    </main>}
    {mountedLab && campus && <div hidden={page !== 'lab'}><Suspense fallback={<main className="scene-placeholder">正在加载实操工作台…</main>}><Lab key={mountedLab} lesson={mountedLab} campus={campus} active={page === 'lab'} step={progress[mountedLab]?.step ?? 0} onAdvance={(next) => updateProgress(mountedLab, { page: 'lab', step: next })} onReview={() => {
      const currentStep = progress[mountedLab]?.step ?? 0;
      const reviewScene = mountedLab === 'aed' ? currentStep + 1 : currentStep;
      updateProgress(mountedLab, { page: 'learn', scene: Math.min(reviewScene, META[mountedLab].scenes - 1) });
      go('learn', mountedLab);
    }} /></Suspense></div>}
    {page === 'lab' && !campus && <main className="scene-placeholder"><p>{dataError || '正在加载校园数据…'}</p>{dataError && <button className="button" onClick={() => { setDataError(''); setLoadAttempt(loadAttempt + 1); }}>重试</button>}</main>}
  </>;
}

function App() {
  const [route, setRoute] = useState<Route>(currentRoute);
  useEffect(() => {
    const update = () => setRoute(currentRoute());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  const practiceReview = {
    'inspection-lab': '#/curriculum/database', 'projection-lab': '#/curriculum/earth',
    'cartography-lab': '#/curriculum/cartography', 'remote-lab': '#/curriculum/remote',
    'software-lab': '#/curriculum/software',
  } as const;
  const returnLink = route.kind === 'lab' ? lessonHash('learn', route.lesson) :
    route.kind in practiceReview ? practiceReview[route.kind as keyof typeof practiceReview] : undefined;
  if (returnLink && isHandheldPractice()) return <><Header active="home" /><DesktopPracticeNotice key={location.hash} review={returnLink} /></>;
  if (route.kind === 'remote-lab') return <Suspense fallback={<main className="scene-placeholder">正在准备影像实操…</main>}><RemoteLab /></Suspense>;
  if (route.kind === 'software-lab') return <Suspense fallback={<main className="scene-placeholder">正在准备工程复核…</main>}><SoftwareLab /></Suspense>;
  if (route.kind === 'projection') return <><Header active="home" /><Suspense fallback={<main className="scene-placeholder">正在加载课程…</main>}><CurriculumDetail id="earth" /></Suspense></>;
  if (route.kind === 'inspection-lab') return <Suspense fallback={<main className="scene-placeholder">正在准备练习…</main>}><InspectionLab /></Suspense>;
  if (route.kind === 'projection-lab') return <Suspense fallback={<main className="scene-placeholder">正在准备练习…</main>}><ProjectionLab /></Suspense>;
  if (route.kind === 'cartography-lab') return <Suspense fallback={<main className="scene-placeholder">正在准备练习…</main>}><CartographyLab key={String(route.fromAed)} fromAed={route.fromAed} /></Suspense>;
  if (route.kind === 'studio') return <Suspense fallback={<main className="scene-placeholder">正在加载 AI 制图工作台…</main>}><StudioPage /></Suspense>;
  if (route.kind === 'curriculum') return <><Header active="home" /><Suspense fallback={<main className="scene-placeholder">正在加载课程…</main>}><CurriculumDetail id={route.id} /></Suspense></>;
  if (route.kind === 'courses') return <Suspense fallback={<main className="scene-placeholder">正在加载课程目录…</main>}>
    <CustomCourses header={<Header active="courses" />} query={route.query} />
  </Suspense>;
  if (route.kind === 'course-workspace') return <Suspense fallback={<main className="scene-placeholder">正在打开建课工作台…</main>}>
    <UnifiedCourseWorkspace
      key={route.id ?? `new:${route.template ?? 'blank'}`}
      courseId={route.id}
      initialTemplate={route.template}
    />
  </Suspense>;
  if (route.kind === 'unified-course') return <Suspense fallback={<main className="scene-placeholder">正在加载课程…</main>}>
    <UnifiedCoursePage key={route.id} id={route.id} header={<Header active="courses" />} />
  </Suspense>;
  if (route.kind === 'workbench-course') return <Suspense fallback={<main className="scene-placeholder">正在加载工作台课程…</main>}>
    <WorkbenchCoursePage key={route.id} id={route.id} header={<Header active="courses" />} />
  </Suspense>;
  if (route.kind === 'custom') return <Suspense fallback={<main className="scene-placeholder">正在加载课程…</main>}>
    <CustomCoursePage key={route.id} id={route.id} mode={route.mode} header={<Header active="courses" />} />
  </Suspense>;
  return <Desktop route={route} />;
}

function ThemedToaster() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  );
  useEffect(() => {
    const observer = new MutationObserver(() => {
      setTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (import.meta.env.DEV) {
      (window as Window & { __AGIS_ACHIEVEMENTS__?: typeof inspectAchievementVault }).__AGIS_ACHIEVEMENTS__ =
        () => inspectAchievementVault();
    }
  }, []);
  return (
    <>
      <Toaster theme={theme} position="bottom-right" duration={2800} />
      <AchievementUnlockPresenter />
    </>
  );
}

async function boot() {
  if (import.meta.env.DEV) {
    // Local private KB is optional during development; failing to load it must
    // leave the ordinary chat UI fully usable.
    await initLocalKb();
  }
  createRoot(document.getElementById('root')!).render(
    <MotionConfig reducedMotion="user">
      <UiTooltipProvider>
        <App />
        <ArchiveHost />
        <Suspense fallback={null}><GlobalCompactAgent /></Suspense>
        <ThemedToaster />
      </UiTooltipProvider>
    </MotionConfig>
  );
}

void boot();
