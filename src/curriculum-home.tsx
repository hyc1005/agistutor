import { useState } from 'react';
import { CourseIcon } from './course-icons';
import { ProjectionComparison, useWorldMap } from './projection-map';
import {
  practiceRoutes, CASES, COURSES, STAGES, STAGE_META, caseActionLabel, caseHref, casePhase, casePhaseLabel,
  casesForCourse, courseById, coursesInStage, readCaseProgress,
  type CurriculumCase, type CourseStage,
} from './curriculum';

const COLUMN = 248;
const NODE_WIDTH = 192;
const NODE_HEIGHT = 72;
const ROW = 88;
const GRAPH_TOP = 86;
const GRAPH_WIDTH = COLUMN * STAGES.length + 32;
const MAX_ROWS = Math.max(...STAGES.map((stage) => coursesInStage(stage).length));
const GRAPH_HEIGHT = GRAPH_TOP + MAX_ROWS * ROW + 18;

function nodePosition(stage: CourseStage, row: number) {
  const column = STAGES.indexOf(stage);
  return {
    left: column * COLUMN + (COLUMN - NODE_WIDTH) / 2,
    top: GRAPH_TOP + row * ROW,
  };
}

function stageIndex(stage: CourseStage) {
  return STAGES.indexOf(stage);
}

function CurriculumGraph() {
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const active = hover ?? focus;
  const activePrerequisiteIds = active ? courseById(active)?.prerequisites ?? [] : [];
  const positions = new Map<string, { left: number; top: number }>();
  const names = new Map(COURSES.map((course) => [course.id, course.name]));
  for (const stage of STAGES) {
    coursesInStage(stage).forEach((course, row) => positions.set(course.id, nodePosition(stage, row)));
  }
  return <div className="route-graph-scroll">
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
          // Same-stage prerequisites run down the left gutter instead of looping
          // back across the nodes.
          const path = from.left === to.left
            ? `M ${from.left} ${y1} C ${from.left - 12} ${y1}, ${to.left - 12} ${y2}, ${to.left} ${y2}`
            : `M ${x1} ${y1} C ${x1 + 46} ${y1}, ${x2 - 46} ${y2}, ${x2} ${y2}`;
          return [<g key={`${prerequisite}-${course.id}`} className={active && active !== course.id ? "route-edge-muted" : undefined}>
            <path className="route-edge" d={path} />
            <circle className="route-edge-dot" cx={x2} cy={y2} r="2.6" />
          </g>];
        }))}
      </svg>
      {STAGES.map((stage) => <div key={stage} className="stage-band"
        style={{ left: stageIndex(stage) * COLUMN + 6, width: COLUMN - 12, top: 8, height: GRAPH_HEIGHT - 16 }}>
        <span className="stage-band-name">{stage}<em>{STAGE_META[stage].en}</em></span>
        <span className="stage-band-count">{coursesInStage(stage).length} 门</span>
      </div>)}
      {COURSES.map((course) => {
        const position = positions.get(course.id)!;
        const cases = casesForCourse(course.id).length + (course.id === 'earth' ? 1 : 0);
        const prerequisites = course.prerequisites.length
          ? `先修：${course.prerequisites.map((id) => names.get(id) ?? id).join('、')}`
          : '无先修';
        return <a key={course.id} className={`route-node is-${course.status}`}
          href={`#/curriculum/${course.id}`}
          data-related={active && (active === course.id || activePrerequisiteIds.includes(course.id)) ? 'true' : undefined}
          onPointerEnter={() => setHover(course.id)} onPointerLeave={() => setHover(null)}
          onFocus={() => setFocus(course.id)} onBlur={() => setFocus(null)}
          style={{ left: position.left, top: position.top, width: NODE_WIDTH, height: NODE_HEIGHT }}
          title={`${course.summary} ${prerequisites}`}
          aria-label={`${course.name}，${practiceRoutes[course.id] ? '含 RustGIS 实操' : '概念讲解'}，${prerequisites}`}>
          <span className="route-node-text">
            <strong>{course.name}</strong>
            <span>{practiceRoutes[course.id] ? '含 RustGIS 实操' : '概念讲解'}{cases ? ` · ${cases} 个案例` : ''}</span>
          </span>
        </a>;
      })}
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
        <div><h3 id={`stage-${stageIndex(stage)}`}>{stage}<em>{STAGE_META[stage].en}</em></h3>
          <p>{STAGE_META[stage].note}</p></div>
        <span>{coursesInStage(stage).filter(visible).length} 门</span>
      </header>
      <ul className="route-card-grid">
        {coursesInStage(stage).filter(visible).map((course) => <li key={course.id} className={`route-item is-${course.status}`} data-kubai-trigger="">
          <div className="route-item-icon" aria-hidden="true">
            <CourseIcon courseId={course.id} size={22} />
          </div>
          <div className="route-item-body">
            <div className="route-item-top">
              <a className="route-item-title" href={`#/curriculum/${course.id}`}>
                <strong>{course.name}</strong>
                <span className="route-item-en">{course.en}</span>
              </a>
              <span className={`status-chip status-${course.status}`}>{practiceRoutes[course.id] ? '含 RustGIS 实操' : '概念讲解'}</span>
            </div>
            <p className="route-item-summary">{course.summary}</p>
            <div className="route-item-foot">
              <span className="route-item-prereq">先修：{course.prerequisites.length
                ? course.prerequisites.map((id) => names.get(id) ?? id).join('、')
                : '无（零基础可学）'}</span>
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
  const course = courseById(item.courseId);
  const building = item.id === 'building-area';
  return <article className={`case-card is-${phase}`}>
    <div className="case-card-head">
      <span className="eyebrow">{course ? `${course.name} · 案例` : '案例'}</span>
      <span className={`status-chip status-${phase}`}>{casePhaseLabel(phase)}</span>
    </div>
    <figure className="case-map">
      <img className="case-thumbnail" src={`/data/${item.id}-preview.svg`}
        alt={building ? '校园建筑轮廓，橙色为 Walker Hall，紫色为 Olson Hall' : '中央为教学 AED，绿色圆内的粗线为裁剪后步道'}
        width="360" height="146" loading="lazy" />
      <figcaption>{building ? 'Walker Hall 轮廓占地约 2,251 m²' : '教学 AED · 300 米缓冲圈 · 圈内步道'}</figcaption>
    </figure>
    <small className="case-credit">校园地物 © OpenStreetMap 贡献者</small>
    <h3>{building ? '哪栋建筑占地更大？' : '离 AED 直线 300 米内有哪些步道？'}</h3>
    <p>{item.title}</p>
    <a className="case-link" href={caseHref(progress, item)}>{caseActionLabel(progress, item)} →</a>
  </article>;
}

export default function CurriculumHome() {
  const map = useWorldMap();
  const [view, setView] = useState<'graph' | 'list'>(() => (window.matchMedia('(max-width: 860px)').matches ? 'list' : 'graph'));
  const [filter, setFilter] = useState<DeviceFilter>('all');
  const [cases] = useState(() => CASES.map((item) => ({ item, progress: readCaseProgress(item) })));
  const continueCase = cases.filter(({ item, progress }) => casePhase(progress, item) === 'in-progress')
    .sort((a, b) => (b.progress?.updatedAt ?? 0) - (a.progress?.updatedAt ?? 0))[0];
  return <main className="layout curriculum-home">
    <section className="curriculum-hero">
      <div className="hero-copy">
        <p className="eyebrow">AGISTutor 1.0 · GIS 交互导学</p>
        <h1>格陵兰真的和<span className="hero-place">非洲</span>一样大吗？</h1>
        <p className="hero-lead">把球面地球摊成平面，面积一定会撒谎。点一下右边切换投影，亲眼看看两块陆地的真实比例。</p>
      </div>
      <div className="hero-map">
        <ProjectionComparison compact data={map}>
          <a href="#/projection">看完整讲解 →</a>
        </ProjectionComparison>
      </div>
      <div className="hero-actions">
        {continueCase && <a className="button primary" href={caseHref(continueCase.progress, continueCase.item)}>继续：{continueCase.item.title}</a>}
        <a href="#course-route" onClick={event => {
          event.preventDefault();
          document.getElementById('course-route')?.focus();
        }}>查看课程路线</a>
      </div>
    </section>

    <section className="starter-strip" aria-label="零基础推荐起点">
      <div className="strip-heading">
        <h2>3 分钟看懂 GIS（推荐起点）</h2>
        <p className="starter-note">不用装软件，先从这 4 个交互舞台动手试一试</p>
      </div>
      <div className="starter-grid">
        <a className="starter-card" href="#/curriculum/earth">
          <div className="starter-card-head"><span>01 · 投影</span></div>
          <strong>格陵兰和非洲谁更大？</strong><p>亲手拖动投影变形，把格陵兰飞到非洲上比大小。</p>
        </a>
        <a className="starter-card" href="#/curriculum/analysis">
          <div className="starter-card-head"><span>02 · 缓冲裁剪</span></div>
          <strong>300 米圈怎么切开步道？</strong><p>拖动半径滑块，实时看缓冲圈怎样裁出可达线段。</p>
        </a>
        <a className="starter-card" href="#/curriculum/remote">
          <div className="starter-card-head"><span>03 · 遥感</span></div>
          <strong>绿田怎么一秒变红？</strong><p>左右拉动真/假彩色分割帘，看清近红外秘密。</p>
        </a>
        <a className="starter-card" href="#/curriculum/web3d">
          <div className="starter-card-head"><span>04 · 水文与路网</span></div>
          <strong>雨水怎么汇成河？校园哪条路最快？</strong><p>亲手改地形看 D8 河道改道，再跑一场校园最短路竞速。</p>
        </a>
      </div>
    </section>

    <section className="case-strip" aria-label="校园实操案例">
      <div className="strip-heading"><h2>校园实操案例</h2></div>
      <div className="case-grid">{CASES.map(item => <CaseCard key={item.id} item={item} />)}</div>
    </section>

    <section id="course-route" tabIndex={-1} className="curriculum-route" aria-label="课程路线">
      <div className="route-toolbar">
        <div>
          <div className="route-title-row">
            <h2>课程路线</h2>
            <span className="route-track-stats">14 门课 · 11 门交互舞台 · 6 项 RustGIS 实操</span>
          </div>
          <p>按阶段探索 GIS 完整轨道；切换「列表」体验卡片网格，切换「关系图」查看建议先修。</p>
        </div>
        <div className="view-toggle" role="group" aria-label="课程路线视图">
          <button type="button" className="button compact" aria-pressed={view === 'graph'} onClick={() => setView('graph')}>关系图</button>
          <button type="button" className="button compact" aria-pressed={view === 'list'} onClick={() => setView('list')}>列表</button>
        </div>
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
