import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CourseIcon } from './course-icons';
import { HeroGlobe } from './hero-globe';
import { assetUrl } from './base-url';
import { ProjectionComparison, useWorldMap } from './projection-map';
import { prefersReducedMotion } from './motion';
import { TactileTabs } from './ui/TactileTabs';
import { RouteArchiveSummary } from './ui/ArchiveHost';
import {
  countMasteredCourses,
  courseProgressRatio,
  courseVisualState,
  type CaseStatusMap,
  type CurriculumProgressSnapshot,
} from './achievements';
import { pickText, useLocale } from './i18n';
import {
  localizedCase,
  localizedCaseActionLabel,
  localizedCasePhaseLabel,
  localizedCourse,
  localizedHasPracticeText,
  localizedStage,
} from './i18n-curriculum';
import {
  getCurriculumProgressSnapshot,
  readCaseStatusMap,
  subscribeCurriculumProgress,
} from './progress-store';
import {
  CAPABILITY_DOMAINS, practiceRoutes, CASES, COURSES, STAGES, caseHref, casePhase,
  casesForCourse, courseById, coursesInStage, domainTrackCourseIds, readCaseProgress,
  type CapabilityDomain, type CurriculumCase, type CurriculumCourse, type CourseStage,
} from './curriculum';

const COLUMN = 246;
const NODE_WIDTH = 208;
const NODE_HEIGHT = 68;
const ROW = 82;
const GRAPH_TOP = 64;
const GRAPH_WIDTH = COLUMN * STAGES.length + 20;
const MAX_ROWS = Math.max(...STAGES.map((stage) => coursesInStage(stage).length));
const GRAPH_HEIGHT = GRAPH_TOP + MAX_ROWS * ROW + 16;

type TrackId = 'all' | CapabilityDomain;
const TRACKS: { id: TrackId; label: string; enLabel: string; courseIds: readonly string[] }[] = [
  { id: 'all', label: '全部 14 门', enLabel: 'All 14 Courses', courseIds: [] },
  ...CAPABILITY_DOMAINS.map((domain) => ({
    id: domain.id,
    label: domain.label,
    enLabel: domain.enLabel,
    courseIds: domainTrackCourseIds(domain.id),
  })),
];

const PRACTICE_COUNT = Object.keys(practiceRoutes).length;

function nodePosition(stage: CourseStage, row: number) {
  const column = STAGES.indexOf(stage);
  return {
    left: column * COLUMN + (COLUMN - NODE_WIDTH) / 2 + 10,
    top: GRAPH_TOP + row * ROW,
  };
}

function stageIndex(stage: CourseStage) {
  return STAGES.indexOf(stage);
}

/** Pick the most actionable next course/case for Hero CTA and idle route preview. */
function resolveNextLearningTarget(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap,
): { kind: 'continue-case' | 'continue-course' | 'recommended' | 'start'; course: CurriculumCourse; href: string; label: string } {
  const inProgressCase = CASES
    .map((item) => ({ item, progress: readCaseProgress(item) }))
    .filter(({ item, progress }) => casePhase(progress, item) === 'in-progress')
    .sort((a, b) => (b.progress?.updatedAt ?? 0) - (a.progress?.updatedAt ?? 0))[0];

  if (inProgressCase) {
    const course = courseById(inProgressCase.item.courseId) ?? COURSES[0];
    return {
      kind: 'continue-case',
      course,
      href: caseHref(inProgressCase.progress, inProgressCase.item),
      label: `继续：${inProgressCase.item.title}`,
    };
  }

  const inProgressCourse = COURSES.find(
    (c) => courseVisualState(c.id, snapshot, caseStatus) === 'in-progress',
  );
  if (inProgressCourse) {
    return {
      kind: 'continue-course',
      course: inProgressCourse,
      href: `#/curriculum/${inProgressCourse.id}`,
      label: `继续：${inProgressCourse.name}`,
    };
  }

  const { mastered } = countMasteredCourses(snapshot, caseStatus);
  const recommendedCourse = COURSES.find(
    (c) => courseVisualState(c.id, snapshot, caseStatus) === 'recommended',
  );
  if (mastered > 0 && recommendedCourse) {
    return {
      kind: 'recommended',
      course: recommendedCourse,
      href: `#/curriculum/${recommendedCourse.id}`,
      label: `推荐下一课：${recommendedCourse.name}`,
    };
  }

  const first = COURSES[0];
  return {
    kind: 'start',
    course: first,
    href: `#/curriculum/${first.id}`,
    label: '开始第一课 →',
  };
}

function LazyProjectionCard() {
  const map = useWorldMap();
  const hostRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const el = hostRef.current;
    if (!el || mounted) return;

    const heroOffscreen = () => {
      if (prefersReducedMotion() || window.innerWidth <= 860) return true;
      const hero = document.querySelector('.hero-scrolly-track');
      if (!hero) return true;
      return hero.getBoundingClientRect().bottom <= window.innerHeight * 0.2;
    };

    let inView = false;
    const tryMount = () => {
      if (inView && heroOffscreen()) setMounted(true);
    };

    const io = typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(
          (entries) => {
            inView = entries[0]?.isIntersecting ?? false;
            tryMount();
          },
          { rootMargin: '160px 0px' },
        )
      : null;

    if (io) io.observe(el);
    else setMounted(true);

    const onScroll = () => tryMount();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      io?.disconnect();
      window.removeEventListener('scroll', onScroll);
    };
  }, [mounted]);

  return (
    <div ref={hostRef} className="hero-map play-featured-card">
      <div className="hero-panel-bar">
        <div className="play-featured-title">
          <span className="starter-tag">交互对比</span>
          <span className="hero-panel-tag">格陵兰和非洲谁更大？</span>
        </div>
        <a className="play-featured-link" href="#/curriculum/earth">进入第 01 课 →</a>
      </div>
      {mounted ? (
        <ProjectionComparison compact data={map}>
          <a href="#/curriculum/earth">看完整地球投影讲解 →</a>
        </ProjectionComparison>
      ) : (
        <div className="play-featured-skeleton" aria-hidden="true">
          <span>滚动至此即加载交互投影对照图…</span>
        </div>
      )}
    </div>
  );
}

function CurriculumGraph() {
  const [locale] = useLocale();
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [track, setTrack] = useState<TrackId>('all');
  const [onlyPractice, setOnlyPractice] = useState(false);
  const progressSnapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();
  const nextTarget = resolveNextLearningTarget(progressSnapshot, caseStatus);
  const active = hover ?? focus;
  const activeCourse = active ? courseById(active) : null;
  const activeCourseCopy = activeCourse ? localizedCourse(activeCourse, locale) : null;
  const activePrerequisiteIds = activeCourse?.prerequisites ?? [];
  const activeDependentIds = active ? COURSES.filter(c => c.prerequisites.includes(active)).map(c => c.id) : [];
  const activeTrackIds = TRACKS.find(t => t.id === track)?.courseIds ?? [];
  const hasDependents = new Set(COURSES.flatMap(c => c.prerequisites));
  const positions = new Map<string, { left: number; top: number }>();
  const names = new Map(COURSES.map((course) => [course.id, localizedCourse(course, locale).name]));
  for (const stage of STAGES) {
    coursesInStage(stage).forEach((course, row) => positions.set(course.id, nodePosition(stage, row)));
  }

  const matchesGraphFilter = (courseId: string) => {
    const inTrack = track === 'all' || activeTrackIds.includes(courseId);
    const inPractice = !onlyPractice || Boolean(practiceRoutes[courseId]);
    return inTrack && inPractice;
  };
  const hasFilterActive = track !== 'all' || onlyPractice;

  return <div className="route-graph-panel">
    <div className="route-controls-bar">
      <div className="route-track-bar">
        <TactileTabs
          value={track}
          onValueChange={setTrack}
          layoutId="curriculum-track-tabs"
          ariaLabel={pickText(locale, '按学习目标高亮路径', 'Highlight learning track')}
          items={TRACKS.map(t => ({ value: t.id, label: pickText(locale, t.label, t.enLabel) }))}
        />
        <button
          type="button"
          className={`button compact route-practice-toggle${onlyPractice ? ' is-active' : ''}`}
          aria-pressed={onlyPractice}
          onClick={() => setOnlyPractice((v) => !v)}
        >
          含 RustGIS 实操 ({PRACTICE_COUNT})
        </button>
      </div>
      <RouteArchiveSummary />
    </div>
    <div className="route-graph-scroll">
      <div className="route-graph" style={{ width: GRAPH_WIDTH, height: GRAPH_HEIGHT }} role="group" aria-label={pickText(locale, '课程先修关系图', 'Course prerequisite graph')}>
        <svg className="route-edges" width={GRAPH_WIDTH} height={GRAPH_HEIGHT} aria-hidden="true">
          {COURSES.flatMap((course) => course.prerequisites.map((prerequisite) => {
            const from = positions.get(prerequisite);
            const to = positions.get(course.id);
            if (!from || !to) return [];
            const x1 = from.left + NODE_WIDTH;
            const y1 = from.top + NODE_HEIGHT / 2;
            const x2 = to.left;
            const y2 = to.top + NODE_HEIGHT / 2;
            const path = from.left === to.left
              ? `M ${from.left} ${y1} C ${from.left - 12} ${y1}, ${to.left - 12} ${y2}, ${to.left} ${y2}`
              : `M ${x1} ${y1} C ${x1 + 38} ${y1}, ${x2 - 38} ${y2}, ${x2} ${y2}`;
            const isPrereqEdge = active === course.id;
            const isNextEdge = active === prerequisite;
            const isTrackEdge = !active && hasFilterActive && matchesGraphFilter(course.id) && matchesGraphFilter(prerequisite);
            const isMuted = (active && !isPrereqEdge && !isNextEdge) || (!active && hasFilterActive && !isTrackEdge);
            const edgeClass = isNextEdge ? 'route-edge-next' : (isPrereqEdge || isTrackEdge) ? 'route-edge-active' : isMuted ? 'route-edge-muted' : undefined;
            return [<g key={`${prerequisite}-${course.id}`} className={edgeClass}>
              <path className="route-edge" d={path} />
              <circle className="route-edge-dot" cx={x2} cy={y2} r="2.8" />
            </g>];
          }))}
        </svg>
        {STAGES.map((stage) => <div key={stage} className="stage-band"
          style={{ left: stageIndex(stage) * COLUMN + 12, width: COLUMN - 8, top: 8, height: GRAPH_HEIGHT - 16 }}>
          <span className="stage-band-name">{localizedStage(stage, locale)}</span>
          <span className="stage-band-count">
            {locale === 'en' ? `${coursesInStage(stage).length}` : `${coursesInStage(stage).length} 门`}
          </span>
        </div>)}
        {COURSES.map((course) => {
          const position = positions.get(course.id)!;
          const hasPractice = Boolean(practiceRoutes[course.id]);
          const copy = localizedCourse(course, locale);
          const sep = locale === 'en' ? ', ' : '、';
          const prerequisites = course.prerequisites.length
            ? `${pickText(locale, '先修：', 'Prerequisites: ')}${course.prerequisites.map((id) => names.get(id) ?? id).join(sep)}`
            : pickText(locale, '无先修', 'No prerequisites');
          const isPrereq = Boolean(active && activePrerequisiteIds.includes(course.id));
          const isNext = Boolean(active && activeDependentIds.includes(course.id));
          const isRelated = Boolean(active && (active === course.id || isPrereq || isNext));
          const isTrackMember = !active && hasFilterActive && matchesGraphFilter(course.id);
          const isDimmed = (active && !isRelated) || (!active && hasFilterActive && !isTrackMember);
          const mastery = courseVisualState(course.id, progressSnapshot, caseStatus);
          const ratio = courseProgressRatio(course.id, progressSnapshot, caseStatus);
          const masteryLabel = mastery === 'mastered'
            ? pickText(locale, '，已掌握', ', mastered')
            : mastery === 'in-progress'
              ? pickText(locale, '，学习中', ', in progress')
              : mastery === 'recommended'
                ? pickText(locale, '，推荐解锁', ', recommended next')
                : '';
          return <a key={course.id} className={`route-node is-${course.status}${isDimmed ? ' is-dimmed' : ''}`}
            href={`#/curriculum/${course.id}`}
            data-related={isRelated ? 'true' : undefined}
            data-relation={active === course.id ? 'self' : isPrereq ? 'prereq' : isNext ? 'next' : undefined}
            data-track={isTrackMember ? 'true' : undefined}
            data-mastery={mastery}
            onPointerEnter={() => setHover(course.id)} onPointerLeave={() => setHover(null)}
            onFocus={() => setFocus(course.id)} onBlur={() => setFocus(null)}
            style={{ left: position.left, top: position.top, width: NODE_WIDTH, height: NODE_HEIGHT }}
            title={`${copy.summary} ${prerequisites}`}
            aria-label={`${copy.name}，${localizedHasPracticeText(course.id, locale)}，${prerequisites}${masteryLabel}`}>
            {course.prerequisites.length > 0 && <span className="route-node-handle is-in" aria-hidden="true" />}
            {hasDependents.has(course.id) && <span className="route-node-handle is-out" aria-hidden="true" />}
            {mastery === 'mastered' && <span className="route-node-badge" aria-hidden="true">✓</span>}
            {mastery === 'recommended' && <span className="route-node-unlock-dot" aria-hidden="true" />}
            <span className="route-node-icon" aria-hidden="true"><CourseIcon courseId={course.id} size={17} /></span>
            <span className="route-node-text">
              <strong>{copy.name}</strong>
              <span className={hasPractice ? 'has-practice' : undefined}>
                {localizedHasPracticeText(course.id, locale)}
              </span>
            </span>
            {mastery === 'in-progress' && ratio > 0 && (
              <span className="route-node-progress" aria-hidden="true">
                <i style={{ transform: `scaleX(${ratio})` }} />
              </span>
            )}
          </a>;
        })}
      </div>
    </div>
    <div className="route-preview-bar" aria-live="polite">
      {activeCourse && activeCourseCopy ? <>
        <strong>{activeCourseCopy.name}</strong>
        <span className="route-preview-summary">{activeCourseCopy.summary}</span>
        <span className="route-preview-prereq">
          {activeCourse.prerequisites.length
            ? `${pickText(locale, '先修：', 'Prerequisites: ')}${activeCourse.prerequisites.map(id => names.get(id) ?? id).join(locale === 'en' ? ', ' : '、')}`
            : pickText(locale, '零基础起点', 'Beginner friendly')}
        </span>
      </> : <>
        <span className="route-preview-badge">推荐下一课</span>
        <strong>{nextTarget.course.name}</strong>
        <span className="route-preview-summary">{nextTarget.course.summary}</span>
        <a className="route-preview-cta" href={nextTarget.href}>{nextTarget.kind.startsWith('continue') ? '继续学习 →' : '开始学习 →'}</a>
      </>}
    </div>
  </div>;
}

type DeviceFilter = 'all' | 'concept' | 'practice';
function CurriculumList({ filter }: { filter: DeviceFilter }) {
  const [locale] = useLocale();
  const visible = (course: typeof COURSES[number]) => filter === 'all'
    || (filter === 'practice' ? Boolean(practiceRoutes[course.id]) : !practiceRoutes[course.id]);
  const names = new Map(COURSES.map((course) => [course.id, localizedCourse(course, locale).name]));
  const sep = locale === 'en' ? ', ' : '、';
  return <div className="route-list">
    {STAGES.filter(stage => coursesInStage(stage).some(visible)).map((stage) => <section key={stage} className="route-stage" aria-labelledby={`stage-${stageIndex(stage)}`}>
      <header className="route-stage-heading">
        <h3 id={`stage-${stageIndex(stage)}`}>{localizedStage(stage, locale)}</h3>
        <span>
          {locale === 'en'
            ? `${coursesInStage(stage).filter(visible).length} courses`
            : `${coursesInStage(stage).filter(visible).length} 门`}
        </span>
      </header>
      <ul className="route-card-grid">
        {coursesInStage(stage).filter(visible).map((course) => {
          const copy = localizedCourse(course, locale);
          return <li key={course.id} className={`route-item is-${course.status}`} data-kubai-trigger="">
            <div className="route-item-icon" aria-hidden="true">
              <CourseIcon courseId={course.id} size={20} />
            </div>
            <div className="route-item-body">
              <div className="route-item-top">
                <a className="route-item-title" href={`#/curriculum/${course.id}`}>
                  <strong>{copy.name}</strong>
                </a>
                <span className={`status-chip status-${course.status}`}>{localizedHasPracticeText(course.id, locale)}</span>
              </div>
              <p className="route-item-summary">{copy.summary}</p>
              <div className="route-item-foot">
                {course.prerequisites.length > 0 && <span className="route-item-prereq">
                  {pickText(locale, '先修：', 'Prerequisites: ')}{course.prerequisites.map((id) => names.get(id) ?? id).join(sep)}
                </span>}
                {casesForCourse(course.id).map((item) => {
                  const progress = readCaseProgress(item);
                  const caseCopy = localizedCase(item, locale);
                  return <a key={item.id} className="case-chip" href={caseHref(progress, item)}>
                    {caseCopy.title} · {localizedCasePhaseLabel(casePhase(progress, item), locale)}
                  </a>;
                })}
              </div>
            </div>
          </li>;
        })}
      </ul>
    </section>)}
  </div>;
}

function CaseCard({ item }: { item: CurriculumCase }) {
  const [locale] = useLocale();
  const progress = readCaseProgress(item);
  const phase = casePhase(progress, item);
  const building = item.id === 'building-area';
  const copy = localizedCase(item, locale);
  return <article className={`case-card is-${phase}`}>
    <figure className="case-map">
      <img className="case-thumbnail" src={assetUrl(`/data/${item.id}-preview.svg`)}
        alt={building
          ? pickText(locale, '校园建筑轮廓，橙色为 Walker Hall，紫色为 Olson Hall', 'Campus building footprints: Walker Hall in orange and Olson Hall in purple')
          : pickText(locale, '中央为教学 AED，绿色圆内的粗线为裁剪后步道', 'Training AED at center with clipped campus paths inside the 300 m green buffer')}
        width="360" height="146" loading="lazy" />
    </figure>
    <div className="case-card-body">
      <h3>{building
        ? pickText(locale, '哪栋建筑占地更大？', 'Which building has the larger footprint?')
        : pickText(locale, '离 AED 直线 300 米内有哪些步道？', 'Which paths lie within 300 m of the AED?')}</h3>
      <p>{copy.title}</p>
      <div className="case-card-foot">
        <a className="case-link" href={caseHref(progress, item)}>{localizedCaseActionLabel(progress, item, locale)} →</a>
        <span className={`status-chip status-${phase}`}>{localizedCasePhaseLabel(phase, locale)}</span>
      </div>
    </div>
  </article>;
}

export default function CurriculumHome() {
  const [locale] = useLocale();
  const [view, setView] = useState<'graph' | 'list'>(() => (window.matchMedia('(max-width: 860px)').matches ? 'list' : 'graph'));
  const [filter, setFilter] = useState<DeviceFilter>('all');
  const progressSnapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();
  const nextTarget = resolveNextLearningTarget(progressSnapshot, caseStatus);

  // Sort campus cases so any in-progress case appears first
  const orderedCases = [...CASES].sort((a, b) => {
    const pa = readCaseProgress(a);
    const pb = readCaseProgress(b);
    const aIn = casePhase(pa, a) === 'in-progress' ? 1 : 0;
    const bIn = casePhase(pb, b) === 'in-progress' ? 1 : 0;
    if (aIn !== bIn) return bIn - aIn;
    return (pb?.updatedAt ?? 0) - (pa?.updatedAt ?? 0);
  });

  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const globeScrollRef = useRef<((p: number) => void) | null>(null);

  useEffect(() => {
    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!track || !viewport) return;
    if (prefersReducedMotion()) {
      viewport.style.setProperty('--hero-p', '0');
      viewport.dataset.act = 'both';
      return;
    }

    let raf = 0;
    const sync = () => {
      raf = 0;
      if (window.innerWidth <= 860) {
        viewport.style.setProperty('--hero-p', '0');
        viewport.dataset.act = 'both';
        globeScrollRef.current?.(0);
        return;
      }
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -track.getBoundingClientRect().top / scrollable));
      viewport.style.setProperty('--hero-p', p.toFixed(4));
      viewport.dataset.act = p >= 0.44 ? '2' : '1';
      globeScrollRef.current?.(p);
    };
    const onScrollOrResize = () => {
      if (!raf) raf = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, []);

  return <main className="layout curriculum-home">
    <section className="curriculum-hero">
      <div className="hero-scrolly-track" ref={trackRef}>
        <div className="hero-sticky-viewport" ref={viewportRef} data-act="1">
          <HeroGlobe scrollHandlerRef={globeScrollRef} />

          <div className="hero-act1-layer">
            <div className="hero-header hero-copy">
              <h1>AGISTutor</h1>
              <p className="hero-lead">在浏览器里学 GIS，也在浏览器里把练习做出来</p>
              <div className="hero-actions">
                <a className="button primary" href={nextTarget.href}>{nextTarget.label}</a>
                <a className="button" href="#course-route" onClick={event => {
                  event.preventDefault();
                  document.getElementById('course-route')?.scrollIntoView({ behavior: 'smooth' });
                  document.getElementById('course-route')?.focus({ preventScroll: true });
                }}>查看 14 门路线</a>
              </div>
            </div>
          </div>

          <div id="hero-explore" className="hero-act2-layer">
            <div className="hero-act2-inner">
              <div className="hero-act2-panel">
                <span className="hero-act2-eyebrow">空间直觉 · 即开即练</span>
                <h2>从球面到平面，在交互中建立空间思维</h2>
                <p className="hero-act2-desc">
                  无需安装桌面软件，直接通过可视化图解与浏览器内 RustGIS 空间计算，亲手验证每一个地理原理。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section className="starter-strip home-split" aria-label="玩：30 秒直觉概念演示">
      <div className="split-intro">
        <h2>玩 · 30 秒看懂直觉</h2>
        <p>先动手拨一拨，建立核心空间概念。</p>
      </div>
      <div className="play-showcase">
        <LazyProjectionCard />
        <div className="starter-grid play-card-grid">
          <a className="starter-card" href="#/curriculum/remote">
            <div className="starter-card-head"><span className="starter-tag">卷帘对比</span></div>
            <strong>绿田怎么一秒变红？</strong>
            <p>拖动 Landsat 多光谱卷帘，用近红外波段识别健康植被。</p>
          </a>
          <a className="starter-card" href="#/curriculum/web3d">
            <div className="starter-card-head"><span className="starter-tag">三维地形</span></div>
            <strong>雨水怎么汇成河？</strong>
            <p>在 DEM 地形上筑坝挖沟，实时观察 D8 汇流改道。</p>
          </a>
          <a className="starter-card" href="#/curriculum/development">
            <div className="starter-card-head"><span className="starter-tag">三层拆解</span></div>
            <strong>网页地图怎么分层渲染？</strong>
            <p>旋转拆解底图、数据与视图三层，看清瓦片缓存与 BBOX 查询。</p>
          </a>
        </div>
      </div>
    </section>

    <section className="case-strip home-split" aria-label="做：10 到 20 分钟浏览器真算">
      <div className="split-intro">
        <h2>做 · 浏览器真算实操</h2>
        <p>10–20 分钟，用 RustGIS 完整跑通真实校园分析。</p>
      </div>
      <div className="case-grid">{orderedCases.map(item => <CaseCard key={item.id} item={item} />)}</div>
    </section>

    <section id="course-route" tabIndex={-1} className="curriculum-route" aria-label="学：14 门系统路线">
      <div className="route-toolbar">
        <h2>学 · 14 门系统路线</h2>
        <TactileTabs
          value={view}
          onValueChange={setView}
          layoutId="route-view-tabs"
          ariaLabel={pickText(locale, '课程路线视图', 'Curriculum view mode')}
          className="view-toggle"
          items={[
            { value: 'graph', label: pickText(locale, '关系图', 'Graph') },
            { value: 'list', label: pickText(locale, '列表', 'List') },
          ]}
        />
      </div>
      {view === 'graph' ? <CurriculumGraph /> : <CurriculumListSection filter={filter} onFilterChange={setFilter} />}
      <div className="route-author-banner">
        <span>教师 / 课程作者：想用自己的校园或专题数据制作一套交互课？</span>
        <a href="#/courses">进入自定义建课 →</a>
      </div>
    </section>

    <footer className="home-footer">
      <div className="home-footer-brand">
        <strong>AGISTutor</strong>
        <span>{pickText(locale, '交互式 GIS 导学工作台', 'Interactive GIS Learning Workbench')}</span>
      </div>
      <div className="home-footer-meta">
        <span>{pickText(locale, '14 门课程路线 · 浏览器内实时实操', '14-Course Roadmap · Browser-Native GIS Labs')}</span>
        <a href="#/courses">自定义建课</a>
        <a
          href="#top"
          onClick={event => {
            event.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          {pickText(locale, '回到顶部 ↑', 'Back to top ↑')}
        </a>
      </div>
    </footer>
  </main>;
}

function CurriculumListSection({
  filter,
  onFilterChange,
}: {
  filter: DeviceFilter;
  onFilterChange: (next: DeviceFilter) => void;
}) {
  const [locale] = useLocale();
  return <>
    <div className="route-list-toolbar">
      <label className="route-list-filter">
        <span>{pickText(locale, '按学习形式筛选', 'Filter by format')}</span>
        <select
          className="tactile-select"
          value={filter}
          onChange={event => onFilterChange(event.target.value as DeviceFilter)}
        >
          <option value="all">{pickText(locale, '全部', 'All')}</option>
          <option value="concept">{pickText(locale, '概念讲解', 'Concept Lessons')}</option>
          <option value="practice">{pickText(locale, '含 RustGIS 实操', 'With RustGIS Lab')}</option>
        </select>
      </label>
      <RouteArchiveSummary />
    </div>
    <CurriculumList filter={filter} />
  </>;
}
