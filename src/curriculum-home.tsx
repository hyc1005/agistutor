import { useEffect, useRef, useState } from 'react';
import { CourseIcon } from './course-icons';
import { HeroGlobe } from './hero-globe';
import { assetUrl } from './base-url';
import { ProjectionComparison, useWorldMap } from './projection-map';
import { prefersReducedMotion } from './motion';
import { TactileTabs } from './ui/TactileTabs';
import {
  practiceRoutes, CASES, COURSES, STAGES, caseActionLabel, caseHref, casePhase, casePhaseLabel,
  casesForCourse, courseById, coursesInStage, readCaseProgress,
  type CurriculumCase, type CourseStage,
} from './curriculum';

const COLUMN = 226;
const NODE_WIDTH = 180;
const NODE_HEIGHT = 68;
const ROW = 82;
const GRAPH_TOP = 64;
const GRAPH_WIDTH = COLUMN * STAGES.length + 24;
const MAX_ROWS = Math.max(...STAGES.map((stage) => coursesInStage(stage).length));
const GRAPH_HEIGHT = GRAPH_TOP + MAX_ROWS * ROW + 16;

type TrackId = 'all' | 'analysis' | 'remote3d' | 'survey';
const TRACKS: { id: TrackId; label: string; courseIds: readonly string[] }[] = [
  { id: 'all', label: '全部 14 门', courseIds: [] },
  { id: 'analysis', label: '空间分析与开发路径', courseIds: ['earth', 'survey', 'programming', 'structures', 'gis', 'cartography', 'database', 'analysis', 'development', 'software'] },
  { id: 'remote3d', label: '遥感与三维地形路径', courseIds: ['earth', 'survey', 'gnss', 'gis', 'remote', 'web3d', '3s'] },
  { id: 'survey', label: '测绘与制图路径', courseIds: ['earth', 'survey', 'gnss', 'cartography', 'gis', 'analysis', 'software', '3s'] },
];

function nodePosition(stage: CourseStage, row: number) {
  const column = STAGES.indexOf(stage);
  return {
    left: column * COLUMN + (COLUMN - NODE_WIDTH) / 2 + 12,
    top: GRAPH_TOP + row * ROW,
  };
}

function stageIndex(stage: CourseStage) {
  return STAGES.indexOf(stage);
}

function CurriculumGraph() {
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [track, setTrack] = useState<TrackId>('all');
  const active = hover ?? focus;
  const activeCourse = active ? courseById(active) : null;
  const activePrerequisiteIds = activeCourse?.prerequisites ?? [];
  const activeDependentIds = active ? COURSES.filter(c => c.prerequisites.includes(active)).map(c => c.id) : [];
  const activeTrackIds = TRACKS.find(t => t.id === track)?.courseIds ?? [];
  const positions = new Map<string, { left: number; top: number }>();
  const names = new Map(COURSES.map((course) => [course.id, course.name]));
  for (const stage of STAGES) {
    coursesInStage(stage).forEach((course, row) => positions.set(course.id, nodePosition(stage, row)));
  }
  return <div className="route-graph-panel">
    <div className="route-track-bar" role="group" aria-label="按学习目标高亮路径">
      {TRACKS.map(t => (
        <button key={t.id} type="button" className="button compact"
          aria-pressed={track === t.id} onClick={() => setTrack(t.id)}>{t.label}</button>
      ))}
    </div>
    <div className="route-graph-scroll">
      <div className="route-graph" style={{ width: GRAPH_WIDTH, height: GRAPH_HEIGHT }} role="group" aria-label="课程先修关系图">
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
          style={{ left: stageIndex(stage) * COLUMN + 18, width: COLUMN - 12, top: 8, height: GRAPH_HEIGHT - 16 }}>
          <span className="stage-band-name">{stage}</span>
          <span className="stage-band-count">{coursesInStage(stage).length} 门</span>
        </div>)}
        {COURSES.map((course) => {
          const position = positions.get(course.id)!;
          const cases = casesForCourse(course.id).length + (course.id === 'earth' ? 1 : 0);
          const hasPractice = Boolean(practiceRoutes[course.id]);
          const prerequisites = course.prerequisites.length
            ? `先修：${course.prerequisites.map((id) => names.get(id) ?? id).join('、')}`
            : '无先修';
          const isPrereq = Boolean(active && activePrerequisiteIds.includes(course.id));
          const isNext = Boolean(active && activeDependentIds.includes(course.id));
          const isRelated = Boolean(active && (active === course.id || isPrereq || isNext));
          const isTrackMember = !active && track !== 'all' && activeTrackIds.includes(course.id);
          const isDimmed = (active && !isRelated) || (!active && track !== 'all' && !isTrackMember);
          return <a key={course.id} className={`route-node is-${course.status}${isDimmed ? ' is-dimmed' : ''}`}
            href={`#/curriculum/${course.id}`}
            data-related={isRelated ? 'true' : undefined}
            data-relation={active === course.id ? 'self' : isPrereq ? 'prereq' : isNext ? 'next' : undefined}
            data-track={isTrackMember ? 'true' : undefined}
            onPointerEnter={() => setHover(course.id)} onPointerLeave={() => setHover(null)}
            onFocus={() => setFocus(course.id)} onBlur={() => setFocus(null)}
            style={{ left: position.left, top: position.top, width: NODE_WIDTH, height: NODE_HEIGHT }}
            title={`${course.summary} ${prerequisites}`}
            aria-label={`${course.name}，${hasPractice ? '含 RustGIS 实操' : '概念讲解'}，${prerequisites}`}>
            <span className="route-node-icon" aria-hidden="true"><CourseIcon courseId={course.id} size={17} /></span>
            <span className="route-node-text">
              <strong>{course.name}</strong>
              <span className={hasPractice ? 'has-practice' : undefined}>
                {hasPractice ? '含 RustGIS 实操' : '交互概念'}
              </span>
            </span>
          </a>;
        })}
      </div>
    </div>
    <div className="route-preview-bar" aria-live="polite">
      {activeCourse ? <>
        <strong>{activeCourse.name}</strong>
        <span className="route-preview-summary">{activeCourse.summary}</span>
        <span className="route-preview-prereq">
          {activeCourse.prerequisites.length
            ? `先修：${activeCourse.prerequisites.map(id => names.get(id) ?? id).join('、')}`
            : '零基础起点'}
        </span>
      </> : <span className="route-preview-idle">悬停任意课程节点查看先修链路与核心主题，点击进入学习。</span>}
    </div>
  </div>;
}

type DeviceFilter = 'all' | 'concept' | 'practice';
function CurriculumList({ filter }: { filter: DeviceFilter }) {
  const visible = (course: typeof COURSES[number]) => filter === 'all'
    || (filter === 'practice' ? Boolean(practiceRoutes[course.id]) : !practiceRoutes[course.id]);
  const names = new Map(COURSES.map((course) => [course.id, course.name]));
  return <div className="route-list">
    {STAGES.filter(stage => coursesInStage(stage).some(visible)).map((stage) => <section key={stage} className="route-stage" aria-labelledby={`stage-${stageIndex(stage)}`}>
      <header className="route-stage-heading">
        <h3 id={`stage-${stageIndex(stage)}`}>{stage}</h3>
        <span>{coursesInStage(stage).filter(visible).length} 门</span>
      </header>
      <ul className="route-card-grid">
        {coursesInStage(stage).filter(visible).map((course) => <li key={course.id} className={`route-item is-${course.status}`} data-kubai-trigger="">
          <div className="route-item-icon" aria-hidden="true">
            <CourseIcon courseId={course.id} size={20} />
          </div>
          <div className="route-item-body">
            <div className="route-item-top">
              <a className="route-item-title" href={`#/curriculum/${course.id}`}>
                <strong>{course.name}</strong>
              </a>
              <span className={`status-chip status-${course.status}`}>{practiceRoutes[course.id] ? '含 RustGIS 实操' : '概念讲解'}</span>
            </div>
            <p className="route-item-summary">{course.summary}</p>
            <div className="route-item-foot">
              {course.prerequisites.length > 0 && <span className="route-item-prereq">先修：{course.prerequisites.map((id) => names.get(id) ?? id).join('、')}</span>}
              {casesForCourse(course.id).map((item) => {
                const progress = readCaseProgress(item);
                return <a key={item.id} className="case-chip" href={caseHref(progress, item)}>{item.title} · {casePhaseLabel(casePhase(progress, item))}</a>;
              })}
            </div>
          </div>
        </li>)}
      </ul>
    </section>)}
  </div>;
}

function CaseCard({ item }: { item: CurriculumCase }) {
  const progress = readCaseProgress(item);
  const phase = casePhase(progress, item);
  const building = item.id === 'building-area';
  return <article className={`case-card is-${phase}`}>
    <figure className="case-map">
      <img className="case-thumbnail" src={assetUrl(`/data/${item.id}-preview.svg`)}
        alt={building ? '校园建筑轮廓，橙色为 Walker Hall，紫色为 Olson Hall' : '中央为教学 AED，绿色圆内的粗线为裁剪后步道'}
        width="360" height="146" loading="lazy" />
    </figure>
    <div className="case-card-body">
      <h3>{building ? '哪栋建筑占地更大？' : '离 AED 直线 300 米内有哪些步道？'}</h3>
      <p>{item.title}</p>
      <div className="case-card-foot">
        <a className="case-link" href={caseHref(progress, item)}>{caseActionLabel(progress, item)} →</a>
        <span className={`status-chip status-${phase}`}>{casePhaseLabel(phase)}</span>
      </div>
    </div>
  </article>;
}

export default function CurriculumHome() {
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
              <p className="hero-lead">面向初学者的地理信息交互导学。</p>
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
              <span>向下探索</span>
              <span aria-hidden="true">↓</span>
            </a>
          </div>

          <div id="hero-explore" className="hero-act2-layer">
            <div className="hero-act2-inner">
              <div className="hero-act2-panel">
                <span className="hero-act2-eyebrow">交互式 GIS 导学</span>
                <h2>从一个直观的问题开始认识地理信息</h2>
                <p className="hero-act2-desc">
                  无需安装桌面软件，在浏览器中通过交互图解与真实空间计算，建立从地球投影到空间分析的完整直觉。
                </p>
                <ul className="hero-act2-tags" aria-label="核心学习方式">
                  <li>14 门课程路线</li>
                  <li>浏览器内 RustGIS 实操</li>
                  <li>交互式概念图解</li>
                </ul>
                <div className="hero-actions">
                  {continueCase
                    ? <a className="button primary" href={caseHref(continueCase.progress, continueCase.item)}>继续：{continueCase.item.title}</a>
                    : <a className="button primary" href="#/curriculum/earth">开始第一课 →</a>}
                  <a className="button" href="#course-route" onClick={event => {
                    event.preventDefault();
                    document.getElementById('course-route')?.scrollIntoView({ behavior: 'smooth' });
                    document.getElementById('course-route')?.focus({ preventScroll: true });
                  }}>查看课程路线</a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div id="hero-specimen" className="hero-map hero-specimen-band">
        <div className="hero-panel-bar">
          <span className="hero-panel-tag">平面投影对照</span>
          <span className="hero-panel-meta">格陵兰 vs 非洲</span>
        </div>
        <ProjectionComparison compact data={map}>
          <a href="#/projection">看完整讲解 →</a>
        </ProjectionComparison>
      </div>
    </section>

    <section className="starter-strip home-split" aria-label="零基础推荐起点">
      <div className="split-intro">
        <span className="split-index">01</span>
        <h2>3 分钟看懂 GIS</h2>
      </div>
      <div className="starter-grid">
        <a className="starter-card" href="#/curriculum/earth">
          <div className="starter-card-head"><span>01</span></div>
          <strong>格陵兰和非洲谁更大？</strong><p>对比墨卡托与等面积投影下的陆地比例。</p>
        </a>
        <a className="starter-card" href="#/curriculum/analysis">
          <div className="starter-card-head"><span>02</span></div>
          <strong>300 米圈怎么切开步道？</strong><p>观察 300 米缓冲区如何裁切校园步道。</p>
        </a>
        <a className="starter-card" href="#/curriculum/remote">
          <div className="starter-card-head"><span>03</span></div>
          <strong>绿田怎么一秒变红？</strong><p>用近红外假彩色识别健康植被。</p>
        </a>
        <a className="starter-card" href="#/curriculum/web3d">
          <div className="starter-card-head"><span>04</span></div>
          <strong>雨水怎么汇成河？</strong><p>模拟地形汇流与校园最短路径。</p>
        </a>
      </div>
    </section>

    <section className="case-strip home-split" aria-label="校园实操案例">
      <div className="split-intro">
        <span className="split-index">02</span>
        <h2>校园实操案例</h2>
      </div>
      <div className="case-grid">{CASES.map(item => <CaseCard key={item.id} item={item} />)}</div>
    </section>

    <section id="course-route" tabIndex={-1} className="curriculum-route" aria-label="课程路线">
      <div className="route-toolbar">
        <h2>课程路线</h2>
        <TactileTabs
          value={view}
          onValueChange={setView}
          layoutId="route-view-tabs"
          ariaLabel="课程路线视图"
          className="view-toggle"
          items={[
            { value: 'graph', label: '关系图' },
            { value: 'list', label: '列表' },
          ]}
        />
      </div>
      {view === 'graph' ? <CurriculumGraph /> : <>
        <label className="study-controls">按学习形式筛选
          <select value={filter} onChange={event => setFilter(event.target.value as DeviceFilter)}>
            <option value="all">全部</option><option value="concept">概念讲解</option><option value="practice">含 RustGIS 实操</option>
          </select>
        </label>
        <CurriculumList filter={filter} />
      </>}
    </section>
  </main>;
}
