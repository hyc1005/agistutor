import { useRef, useState, type ReactNode } from 'react';
import { requestLabFullscreen } from './Lab';
import { MAX_PACKAGE, readCourses, validateCourseConfig, type CourseConfig } from './custom-course';
import CourseEditor from './course-editor';
import { emptyConfig, type Draft } from './editor-types';

export default function CustomCourses({ header }: { header: ReactNode }) {
  const [courses, setCourses] = useState(readCourses);
  const [editing, setEditing] = useState<{ key: number; initial: Draft } | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const generation = useRef(0);

  function startEditor(config: CourseConfig = emptyConfig()) {
    generation.current += 1;
    setEditing({ key: generation.current, initial: { config, uploads: new Map() } });
    setError('');
  }

  async function readConfig(file: File) {
    const token = ++generation.current;
    setReading(true);
    setError('');
    try {
      if (file.size > MAX_PACKAGE) throw new Error('配置文件不能超过 2 MiB。');
      const parsed = validateCourseConfig(JSON.parse(await file.text()));
      if (token !== generation.current) return;
      setEditing({ key: token, initial: { config: parsed, uploads: new Map() } });
    } catch (problem) {
      if (token === generation.current) setError(problem instanceof SyntaxError ? '配置文件不是有效的 JSON。' : problem instanceof Error ? problem.message : '读取配置失败。');
    } finally {
      if (token === generation.current) setReading(false);
    }
  }

  if (editing) return <>
    {header}
    <CourseEditor key={editing.key} initial={editing.initial} onExit={() => {
      setCourses(readCourses());
      setEditing(null);
    }} />
  </>;

  return <>{header}<main className="layout lesson course-library">
    <div className="lesson-heading"><h1>自定义课程</h1><p>导入数据、编排讲解与实操，保存在当前浏览器里。</p></div>

    <div className="library-actions">
      <button type="button" className="button primary" onClick={() => startEditor()}>创建课程</button>
      <label className="button">
        {reading ? '正在读取…' : '读取课程配置'}
        <input type="file" accept=".json,application/json" hidden onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void readConfig(file);
          event.currentTarget.value = '';
        }} />
      </label>
      <span className="small-note">数据用 WGS84 GeoJSON，配置与数据合计不超过 2 MiB。</span>
    </div>
    {error && <p className="feedback" role="alert">{error}</p>}

    <section aria-label="已保存的课程" className="library-list">
      <h2 className="panel-title">已保存的课程（{courses.length}）</h2>
      {!courses.length && <p className="small-note">还没有课程。点击「创建课程」开始。</p>}
      {courses.map((course) => <a key={course.id} className="course-row" href={`#/course/${course.id}`}
        onClick={() => { if (!course.scenes.length) requestLabFullscreen(); }}>
        <strong>{course.title}</strong>
        <span className="status-chip">{course.scenes.length} 个讲解 · {course.stages.length} 关</span>
        <span aria-hidden="true">→</span>
      </a>)}
    </section>
    <p className="small-note">课程保存在浏览器本地；换浏览器或清理站点数据后需要重新导入。已保存课程的原地修改将在后续安排，本轮保存为创建新课程。</p>
  </main></>;
}
