import { useState, type ReactNode } from 'react';
import { readWorkbenchCourses } from './workbench-course';
import { EARTH_WORKBENCH_SHOWCASE_ID, findBuiltinWorkbenchShowcase } from './earth-workbench-showcase';
import { WorkbenchCourseRenderer } from './workbench-course-renderer';

export default function WorkbenchCoursePage({ id, header }: { id: string; header: ReactNode }) {
  const [course] = useState(
    () => readWorkbenchCourses().find((item) => item.id === id) ?? findBuiltinWorkbenchShowcase(id) ?? null,
  );
  const isShowcase = course?.id === EARTH_WORKBENCH_SHOWCASE_ID;

  if (!course) {
    return (
      <>
        {header}
        <main className="layout lesson course-library">
          <div className="lesson-heading">
            <h1>标准工作台课程</h1>
            <p>当前浏览器未找到这门课程，请返回目录重新导入或创建。</p>
          </div>
          <a className="button" href="#/courses">返回课程目录</a>
        </main>
      </>
    );
  }

  return (
    <>
      {header}
      <main className="layout lesson wb-course-page">
        <div className="lesson-heading">
          <a className="back" href="#/courses">← 返回自定义课程目录</a>
          {isShowcase && (
            <div className="showcase-banner" role="note">
              <span>正在体验《地球科学概论》标准工作台官方样板（与内置地概同源组件，不占用本地存储）。</span>
              <a href="#/courses">返回目录一键复制改写 →</a>
            </div>
          )}
          <h1>{course.title}</h1>
          {course.subtitle && <p className="detail-plain">{course.subtitle}</p>}
        </div>

        <WorkbenchCourseRenderer course={course} />

        {course.attribution && (
          <p className="small-note wb-attribution">数据与资料说明：{course.attribution}</p>
        )}
      </main>
    </>
  );
}
