import { useEffect, useRef } from 'react';
import { COURSES, courseById as findCourse } from './curriculum';
import { UiDisclosure } from './ui/Disclosure';
import { geographyCourseHours, geographySubjectHref, geographyCourseHref } from './geography-curriculum';

export default function GeographyPage({ subjectId, courseId }: { subjectId: string; courseId?: string }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const subject = findCourse(subjectId)?.outline;
  const courses = subject?.topics ?? [];
  const course = courses.find(item => item.id === courseId);
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [subjectId, courseId]);

  if (subject && !courseId) {
    const overview = findCourse(subject.id)!;
    return <main className="layout course-detail geography-page" lang="zh-CN">
      <a className="back" href="#/geography/gis">← 地理信息科学课程路线</a>
      <header className="detail-head">
        <div className="detail-head-main">
          <h1 ref={headingRef} tabIndex={-1}>{subject.title}</h1>
          <div className="detail-meta">基础 · {courses.length} 个专题 · 建议 {courses.reduce((sum, item) => sum + geographyCourseHours(item), 0)} 小时</div>
        </div>
      </header>
      <p className="detail-summary">{subject.summary}</p>
      <div className="geography-reading">
        <section className="detail-main">
          <h2>课程大纲</h2>
          <ol className="geography-chapter-list">{courses.map((item, index) => <li key={item.id}>
            <span className="geography-chapter-number" aria-hidden="true">0{index + 1}</span>
            <div><h3><a href={geographyCourseHref(item)}>{item.title}</a></h3><p>{item.question}</p></div>
          </li>)}</ol>
        </section>
        <aside className="geography-sidebar">
          <h2>学习目标</h2>
          <ul className="goal-list">{overview.goals.map(goal => <li key={goal}>{goal}</li>)}</ul>
          <p className="geography-availability">{subject.approach}</p>
          <p className="geography-availability">章节正文与实验待建设。</p>
        </aside>
      </div>
    </main>;
  }

  if (!subject || !course) return <main className="layout course-detail geography-page detail-missing" lang="zh-CN">
    <a className="back" href={subject ? geographySubjectHref(subject.id) : '#/'}>← 返回课程路线</a>
    <h1 ref={headingRef} tabIndex={-1}>没有找到这份课程大纲</h1>
  </main>;

  const courseById = new Map(courses.map(item => [item.id, item]));
  const downstream = courses.filter(item => item.prerequisites.includes(course.id));
  return <main className="layout course-detail geography-page" data-subject={subject.id} lang="zh-CN">
    <a className="back" href={geographySubjectHref(subject.id)}>← {subject.title}课程大纲</a>
    <header className="detail-head">
      <div className="detail-head-main">
        <h1 ref={headingRef} tabIndex={-1}>{course.title}</h1>
        <div className="detail-meta"><span>{subject.title}</span><span>{course.stage}</span><span className="status-chip">课程大纲</span><span>{course.units.length} 章 · 建议 {geographyCourseHours(course)} 小时</span></div>
      </div>
      <div className="detail-head-actions"><a className="button" href={geographySubjectHref(subject.id)}>全部专题</a></div>
    </header>
    <p className="concept-question">{course.question}</p>
    <div className="geography-reading">
      <div className="detail-main">
        <section className="geography-chapters" aria-labelledby="geography-chapters-heading">
          <div className="geography-section-heading"><h2 id="geography-chapters-heading">章节安排</h2><span>每章建议 2 小时</span></div>
          <ol className="geography-chapter-list">{course.units.map((item, index) => <li key={item.title}>
            <span className="geography-chapter-number" aria-hidden="true">0{index + 1}</span>
            <div><h3>{item.title}</h3><p>{item.outcome}</p></div>
          </li>)}</ol>
        </section>
        <section className="geography-materials" aria-labelledby="geography-materials"><h2 id="geography-materials">资料准备</h2><p>{course.materials}</p></section>
        <section className="geography-deliverable" aria-labelledby="geography-deliverable"><h2 id="geography-deliverable">专题成果</h2><p>{course.deliverable}</p></section>
        <UiDisclosure summary="成果评价要点" className="geography-criteria">
          <ul>{subject.criteria.map(item => <li key={item}>{item}</li>)}</ul>
        </UiDisclosure>
      </div>
      <aside className="geography-sidebar" aria-label="课程信息">
        <section className="geography-goals" aria-labelledby="geography-goals-heading"><h2 id="geography-goals-heading">学习目标</h2><ul className="goal-list">{course.goals.map(goal => <li key={goal}>{goal}</li>)}</ul></section>
        <section className="geography-prereqs" aria-labelledby="geography-prereqs-heading"><h2 id="geography-prereqs-heading">建议先修</h2>
          {course.prerequisites.length ? <ul className="geography-course-links">{course.prerequisites.map(id => <li key={id}><a href={geographyCourseHref(courseById.get(id)!)}>{courseById.get(id)!.title} →</a></li>)}</ul> : <p>无先修要求。</p>}
        </section>
        <section className="geography-next" aria-labelledby="geography-next-heading"><h2 id="geography-next-heading">后续专题</h2>
          {downstream.length ? <ul className="geography-course-links">{downstream.map(item => <li key={item.id}><a href={geographyCourseHref(item)}>{item.title} →</a></li>)}</ul> : <p>本专题为课程综合调查设计。</p>}
        </section>
        <p className="geography-availability">课程大纲已编排，章节正文与实验待建设。</p>
      </aside>
    </div>
    <div className="prereq-inline-bar geography-related"><span className="prereq-inline-label">相关课程</span>{COURSES.flatMap(item => item.outline && item.id !== subject.id ? [item.outline] : []).map(item => <a key={item.id} href={geographySubjectHref(item.id)}>{item.title} →</a>)}<a href="#/geography/gis">地理信息科学 →</a></div>
  </main>;
}
