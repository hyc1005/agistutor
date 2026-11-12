import {
  STAGE_META, caseActionLabel, caseHref, casePhase, casePhaseLabel, casesForCourse, courseById,
  readCaseProgress, statusDescription, statusLabel,
} from './curriculum';

export default function CurriculumDetail({ id }: { id: string }) {
  const course = courseById(id);
  if (!course) {
    return <main className="layout course-detail">
      <a className="back" href="#/">← 课程路线</a>
      <div className="detail-missing">
        <h1>没有找到这门课程</h1>
        <p>课程可能已调整链接。回到课程路线重新选择。</p>
        <a className="button" href="#/">返回课程路线</a>
      </div>
    </main>;
  }
  const prerequisites = course.prerequisites.map((item) => courseById(item)).filter((item): item is NonNullable<typeof item> => !!item);
  const cases = casesForCourse(course.id).map((item) => ({ item, progress: readCaseProgress(item) }));
  return <main className="layout course-detail">
    <a className="back" href="#/">← 课程路线</a>
    <header className="detail-head">
      <div className="detail-meta">
        <span>{course.stage} · {STAGE_META[course.stage].en}</span>
        <span className={`status-chip status-${course.status}`}>{statusLabel(course.status)}</span>
      </div>
      <h1>{course.name}</h1>
      <p className="detail-en">{course.en}</p>
      <p className="detail-summary">{course.summary}</p>
    </header>

    <div className="detail-grid">
      <section className="detail-main">
        <h2>学习目标</h2>
        <ul className="goal-list">{course.goals.map((goal) => <li key={goal}>{goal}</li>)}</ul>

        <h2>建议先修</h2>
        {prerequisites.length
          ? <ul className="prereq-list">{prerequisites.map((item) => <li key={item.id}>
            <a href={`#/curriculum/${item.id}`}>{item.name}</a>
            <span>{statusLabel(item.status)}</span>
          </li>)}</ul>
          : <p className="detail-plain">没有指定先修课程，可以直接阅读本课介绍。</p>}
        <p className="small-note">先修关系只作学习顺序建议，不限制你阅读其他课程或进入已开放案例。</p>
      </section>

      <aside className="detail-side">
        <section className="detail-panel">
          <h2>建设状态</h2>
          <p>{statusDescription(course)}</p>
          {course.status !== 'open' && <span className="detail-unavailable">实验尚未开放</span>}
        </section>

        <section className="detail-panel">
          <h2>关联案例</h2>
          {cases.length ? cases.map(({ item, progress }) => <article key={item.id} className="detail-case">
            <strong>{item.title}</strong>
            <p>{item.summary}</p>
            <div className="detail-case-footer">
              <span className={`status-chip status-${casePhase(progress, item)}`}>{casePhaseLabel(casePhase(progress, item))}</span>
              <a className="button compact" href={caseHref(progress, item)}>{caseActionLabel(progress, item)}</a>
            </div>
          </article>) : <p>暂无已开放案例。案例准备好后会在这里出现。</p>}
        </section>
      </aside>
    </div>
  </main>;
}
