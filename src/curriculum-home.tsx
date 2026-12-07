import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { CourseIcon } from './course-icons';
import { HeroGlobe } from './hero-globe';
import { assetUrl } from './base-url';
import { ProjectionComparison, useWorldMap } from './projection-map';
import { prefersReducedMotion } from './motion';
import { TactileTabs } from './ui/TactileTabs';
import { ArchiveDrawer } from './ui/ArchiveDrawer';
import { courseProgressRatio, courseVisualState } from './achievements';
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
  practiceRoutes, CASES, COURSES, STAGES, caseActionLabel, caseHref, casePhase, casePhaseLabel,
  casesForCourse, courseById, coursesInStage, readCaseProgress,
  type CurriculumCase, type CourseStage,
} from './curriculum';

const COLUMN = 204;
const NODE_WIDTH = 168;
const NODE_HEIGHT = 68;
const ROW = 82;
const GRAPH_TOP = 64;
const GRAPH_WIDTH = COLUMN * STAGES.length + 20;
const MAX_ROWS = Math.max(...STAGES.map((stage) => coursesInStage(stage).length));
const GRAPH_HEIGHT = GRAPH_TOP + MAX_ROWS * ROW + 16;

type TrackId = 'all' | 'geodesy' | 'sensing' | 'analysis' | 'engineering';
const TRACKS: { id: TrackId; label: string; enLabel: string; courseIds: readonly string[] }[] = [
  { id: 'all', label: '全部 14 门', enLabel: 'All 14 Courses', courseIds: [] },
  { id: 'geodesy', label: '测绘与基准', enLabel: 'Geodesy & Reference', courseIds: ['earth', 'survey', 'gnss'] },
  { id: 'sensing', label: '遥感与制图', enLabel: 'Sensing & Cartography', courseIds: ['earth', 'survey', 'cartography', 'remote', 'gis', 'web3d', '3s'] },
  { id: 'analysis', label: '数据与分析', enLabel: 'Data & Analysis', courseIds: ['earth', 'survey', 'programming', 'structures', 'cartography', 'gis', 'database', 'analysis'] },
  { id: 'engineering', label: '算法与工程', enLabel: 'Algorithms & Engineering', courseIds: ['programming', 'structures', 'gis', 'database', 'cartography', 'analysis', 'development', 'software'] },
];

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

function CurriculumGraph() {
  const [locale] = useLocale();
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [track, setTrack] = useState<TrackId>('all');
  const progressSnapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();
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
      </div>
      <ArchiveDrawer snapshot={progressSnapshot} caseStatus={caseStatus} />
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
            const isTrackEdge = !active && track !== 'all' && activeTrackIds.includes(course.id) && activeTrackIds.includes(prerequisite);
            const isMuted = (active && !isPrereqEdge && !isNextEdge) || (!active && track !== 'all' && !isTrackEdge);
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
          const isTrackMember = !active && track !== 'all' && activeTrackIds.includes(course.id);
          const isDimmed = (active && !isRelated) || (!active && track !== 'all' && !isTrackMember);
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
      </> : <span className="route-preview-idle">
        {pickText(locale, '悬停任意课程节点查看先修链路与核心主题，点击进入学习。', 'Hover any course node to inspect prerequisites and topics, or click to start learning.')}
      </span>}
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
  const map = useWorldMap();
  const [view, setView] = useState<'graph' | 'list'>(() => (window.matchMedia('(max-width: 860px)').matches ? 'list' : 'graph'));
  const [filter, setFilter] = useState<DeviceFilter>('all');
  const [cases] = useState(() => CASES.map((item) => ({ item, progress: readCaseProgress(item) })));
  const continueCase = cases.filter(({ item, progress }) => casePhase(progress, item) === 'in-progress')
    .sort((a, b) => (b.progress?.updatedAt ?? 0) - (a.progress?.updatedAt ?? 0))[0];
  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!track || !viewport) return;
    if (prefersReducedMotion()) {
      viewport.style.setProperty('--hero-p', '0');
      viewport.dataset.act = '1';
      return;
    }

    let raf = 0;
    const sync = () => {
      raf = 0;
      if (window.innerWidth <= 860) {
        viewport.style.setProperty('--hero-p', '0');
        viewport.dataset.act = 'both';
        return;
      }
      const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const p = Math.max(0, Math.min(1, -track.getBoundingClientRect().top / scrollable));
      viewport.style.setProperty('--hero-p', p.toFixed(4));
      viewport.dataset.act = p >= 0.44 ? '2' : '1';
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
          <HeroGlobe />

          <div className="hero-act1-layer">
            <div className="hero-header hero-copy">
              <h1>AGISTutor</h1>
              <p className="hero-lead">{pickText(locale, '面向初学者的地理信息交互导学。', 'Interactive GIS fundamentals for beginners.')}</p>
            </div>
            <a
              className="hero-scroll-cue"
              href="#hero-explore"
              onClick={event => {
                event.preventDefault();
                const track = trackRef.current;
                if (track && window.innerWidth > 860) {
                  const targetY = track.offsetTop + (track.offsetHeight - window.innerHeight) * 0.78;
                  window.scrollTo({ top: targetY, behavior: 'smooth' });
                } else {
                  document.getElementById('hero-explore')?.scrollIntoView({ behavior: 'smooth' });
                }
              }}
            >
              <span>{pickText(locale, '向下探索', 'Scroll to explore')}</span>
              <span aria-hidden="true">↓</span>
            </a>
          </div>

          <div id="hero-explore" className="hero-act2-layer">
            <div className="hero-act2-inner">
              <div className="hero-act2-panel">
                <span className="hero-act2-eyebrow">{pickText(locale, '交互式 GIS 导学', 'Interactive GIS Learning')}</span>
                <h2>{pickText(locale, '从一个直观的问题开始认识地理信息', 'Learn geographic thinking through hands-on questions')}</h2>
                <p className="hero-act2-desc">
                  {pickText(
                    locale,
                    '无需安装桌面软件，在浏览器中通过交互图解与真实空间计算，建立从地球投影到空间分析的完整直觉。',
                    'No desktop installation needed—build spatial intuition from map projections to real GIS analysis right in your browser.',
                  )}
                </p>
                <ul className="hero-act2-tags" aria-label={pickText(locale, '核心学习方式', 'Core learning modes')}>
                  <li>{pickText(locale, '14 门课程路线', '14-Course Roadmap')}</li>
                  <li>{pickText(locale, '浏览器内 RustGIS 实操', 'In-Browser RustGIS Labs')}</li>
                  <li>{pickText(locale, '交互式概念图解', 'Interactive Visual Stages')}</li>
                </ul>
                <div className="hero-actions">
                  {continueCase
                    ? <a className="button primary" href={caseHref(continueCase.progress, continueCase.item)}>
                        {pickText(locale, '继续：', 'Continue: ')}{localizedCase(continueCase.item, locale).title}
                      </a>
                    : <a className="button primary" href="#/curriculum/earth">{pickText(locale, '开始第一课 →', 'Start First Lesson →')}</a>}
                  <a className="button" href="#course-route" onClick={event => {
                    event.preventDefault();
                    document.getElementById('course-route')?.scrollIntoView({ behavior: 'smooth' });
                    document.getElementById('course-route')?.focus({ preventScroll: true });
                  }}>{pickText(locale, '查看课程路线', 'View Curriculum')}</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="hero-specimen" className="hero-map hero-specimen-band">
        <div className="hero-panel-bar">
          <span className="hero-panel-tag">{pickText(locale, '平面投影对照', 'Map Projection Comparison')}</span>
          <span className="hero-panel-meta">{pickText(locale, '格陵兰 vs 非洲', 'Greenland vs. Africa')}</span>
        </div>
        <ProjectionComparison compact data={map}>
          <a href="#/curriculum/earth">{pickText(locale, '看完整讲解 →', 'Read full guide →')}</a>
        </ProjectionComparison>
      </div>
    </section>

    <section className="starter-strip home-split" aria-label={pickText(locale, '零基础推荐起点', 'Quick starters')}>
      <div className="split-intro">
        <span className="split-index">01</span>
        <h2>{pickText(locale, '3 分钟看懂 GIS', 'GIS in 3 Minutes')}</h2>
      </div>
      <div className="starter-grid">
        <a className="starter-card" href="#/curriculum/earth">
          <div className="starter-card-head"><span>01</span></div>
          <strong>{pickText(locale, '格陵兰和非洲谁更大？', 'Greenland or Africa—which is larger?')}</strong>
          <p>{pickText(locale, '对比墨卡托与等面积投影下的陆地比例。', 'Compare landmass scale under Mercator vs. equal-area projections.')}</p>
        </a>
        <a className="starter-card" href="#/curriculum/analysis">
          <div className="starter-card-head"><span>02</span></div>
          <strong>{pickText(locale, '300 米圈怎么切开步道？', 'How does a 300 m buffer clip paths?')}</strong>
          <p>{pickText(locale, '观察 300 米缓冲区如何裁切校园步道。', 'Watch a 300 m buffer zone clip campus walking paths in real time.')}</p>
        </a>
        <a className="starter-card" href="#/curriculum/remote">
          <div className="starter-card-head"><span>03</span></div>
          <strong>{pickText(locale, '绿田怎么一秒变红？', 'Why do green fields turn bright red?')}</strong>
          <p>{pickText(locale, '用近红外假彩色识别健康植被。', 'Use near-infrared false-color imagery to spot healthy vegetation.')}</p>
        </a>
        <a className="starter-card" href="#/curriculum/web3d">
          <div className="starter-card-head"><span>04</span></div>
          <strong>{pickText(locale, '雨水怎么汇成河？', 'How does rainfall form a stream?')}</strong>
          <p>{pickText(locale, '模拟地形汇流与校园最短路径。', 'Simulate DEM flow accumulation and shortest campus routes.')}</p>
        </a>
      </div>
    </section>

    <section className="case-strip home-split" aria-label={pickText(locale, '校园实操案例', 'Campus hands-on labs')}>
      <div className="split-intro">
        <span className="split-index">02</span>
        <h2>{pickText(locale, '校园实操案例', 'Campus Hands-On Labs')}</h2>
      </div>
      <div className="case-grid">{CASES.map(item => <CaseCard key={item.id} item={item} />)}</div>
    </section>

    <section id="course-route" tabIndex={-1} className="curriculum-route" aria-label={pickText(locale, '课程路线', 'Curriculum roadmap')}>
      <div className="route-toolbar">
        <h2>{pickText(locale, '课程路线', 'Curriculum Roadmap')}</h2>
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
    </section>

    <footer className="home-footer">
      <div className="home-footer-brand">
        <strong>AGISTutor</strong>
        <span>{pickText(locale, '交互式 GIS 导学工作台', 'Interactive GIS Learning Workbench')}</span>
      </div>
      <div className="home-footer-meta">
        <span>{pickText(locale, '14 门课程路线 · 浏览器内实时实操', '14-Course Roadmap · Browser-Native GIS Labs')}</span>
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
  const progressSnapshot = useSyncExternalStore(
    subscribeCurriculumProgress,
    getCurriculumProgressSnapshot,
  );
  const caseStatus = readCaseStatusMap();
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
      <ArchiveDrawer snapshot={progressSnapshot} caseStatus={caseStatus} />
    </div>
    <CurriculumList filter={filter} />
  </>;
}
