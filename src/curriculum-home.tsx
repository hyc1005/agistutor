import { useState } from 'react';
import {
  CASES, COURSES, STAGES, STAGE_META, caseActionLabel, caseHref, casePhase, casePhaseLabel,
  casesForCourse, courseById, coursesInStage, readCaseProgress, statusLabel,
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
          return [<g key={`${prerequisite}-${course.id}`}>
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
        const cases = casesForCourse(course.id).length;
        const prerequisites = course.prerequisites.length
          ? `先修：${course.prerequisites.map((id) => names.get(id) ?? id).join('、')}`
          : '无先修';
        return <a key={course.id} className={`route-node is-${course.status}`}
          href={`#/curriculum/${course.id}`}
          style={{ left: position.left, top: position.top, width: NODE_WIDTH, height: NODE_HEIGHT }}
          title={`${course.summary} ${prerequisites}`}
          aria-label={`${course.name}，${statusLabel(course.status)}`}>
          <strong>{course.name}</strong>
          <span>{statusLabel(course.status)}{cases ? ` · ${cases} 个案例` : ''}</span>
        </a>;
      })}
    </div>
  </div>;
}

function CurriculumList() {
  const names = new Map(COURSES.map((course) => [course.id, course.name]));
  return <div className="route-list">
    {STAGES.map((stage) => <section key={stage} className="route-stage" aria-labelledby={`stage-${stageIndex(stage)}`}>
      <header className="route-stage-heading">
        <div><h3 id={`stage-${stageIndex(stage)}`}>{stage}<em>{STAGE_META[stage].en}</em></h3>
          <p>{STAGE_META[stage].note}</p></div>
        <span>{coursesInStage(stage).length} 门</span>
      </header>
      <ul>
        {coursesInStage(stage).map((course) => <li key={course.id} className={`route-item is-${course.status}`}>
          <div className="route-item-main">
            <a href={`#/curriculum/${course.id}`}><strong>{course.name}</strong><span className="route-item-en">{course.en}</span></a>
            <p>{course.summary}</p>
            <p className="route-item-prereq">先修：{course.prerequisites.length
              ? course.prerequisites.map((id) => names.get(id) ?? id).join('、')
              : '无'}</p>
          </div>
          <div className="route-item-side">
            <span className={`status-chip status-${course.status}`}>{statusLabel(course.status)}</span>
            {casesForCourse(course.id).map((item) => {
              const progress = readCaseProgress(item);
              return <a key={item.id} className="case-chip" href={caseHref(progress, item)}>{item.title} · {casePhaseLabel(casePhase(progress, item))}</a>;
            })}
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
  return <article className={`case-card is-${phase}`}>
    <div className="case-card-head">
      <span className="eyebrow">{course ? `${course.name} · 案例` : '案例'}</span>
      <span className={`status-chip status-${phase}`}>{casePhaseLabel(phase)}</span>
    </div>
    <h3>{item.title}</h3>
    <p>{item.summary}</p>
    <a className="case-link" href={caseHref(progress, item)}>{caseActionLabel(progress, item)} →</a>
  </article>;
}

export default function CurriculumHome() {
  const [view, setView] = useState<'graph' | 'list'>(() => (window.matchMedia('(max-width: 860px)').matches ? 'list' : 'graph'));
  const [cases] = useState(() => CASES.map((item) => ({ item, progress: readCaseProgress(item) })));
  const continueCase = cases.find(({ item, progress }) => casePhase(progress, item) === 'in-progress');
  return <main className="layout curriculum-home">
    <section className="curriculum-hero">
      <div className="hero-copy">
        <span className="eyebrow">GIS 专业课程路线 · 从零基础开始</span>
        <h1>先读懂地图，再动手解决一个空间问题</h1>
        <p className="hero-lead">15 门课程按基础、核心、拓展、实战四个阶段组织。首期开放两个可以真正动手的案例；其余课程可以先读介绍，等实验准备好再进入。</p>
        <div className="hero-actions">
          <a className="button primary" href="#/curriculum/gis">从这里开始 · 地理信息系统原理 →</a>
          {continueCase && <a className="button" href={caseHref(continueCase.progress, continueCase.item)}>继续：{continueCase.item.title}</a>}
        </div>
        <p className="hero-note">先修关系只作建议，不限制阅读课程介绍或进入已开放的案例。</p>
      </div>
      <aside className="hero-facts" aria-label="路线概览">
        <div><b>15</b><span>门课程</span></div>
        <div><b>4</b><span>个阶段</span></div>
        <div><b>2</b><span>个已开放案例</span></div>
      </aside>
    </section>

    <section className="case-strip" aria-label="已开放案例">
      <div className="strip-heading"><h2>已开放案例</h2><p>案例完成不等于修完整门课程。</p></div>
      <div className="case-grid">{CASES.map((item) => <CaseCard key={item.id} item={item} />)}</div>
    </section>

    <section className="curriculum-route" aria-label="课程路线">
      <div className="route-toolbar">
        <div>
          <h2>课程路线</h2>
          <p>按阶段查看 15 门课程；关系图展示建议先修，列表补充简介与状态。</p>
        </div>
        <div className="view-toggle" role="group" aria-label="课程路线视图">
          <button type="button" className="button compact" aria-pressed={view === 'graph'} onClick={() => setView('graph')}>关系图</button>
          <button type="button" className="button compact" aria-pressed={view === 'list'} onClick={() => setView('list')}>列表</button>
        </div>
      </div>
      {view === 'graph' ? <CurriculumGraph /> : <CurriculumList />}
    </section>
  </main>;
}
