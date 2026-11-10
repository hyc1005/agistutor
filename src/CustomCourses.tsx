import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import Lab, { requestLabFullscreen } from './Lab';
import { courseTemplate, customProject, importCourse, MAX_PACKAGE, readCourses, saveCourses, type CustomCourse } from './custom-course';

const template = JSON.stringify(courseTemplate, null, 2);

function projectKey(course: CustomCourse, stage: number) {
  return `agistutor:custom:${course.id}:stage:${stage}`;
}

function progressKey(course: CustomCourse) {
  return `agistutor:custom:${course.id}:progress`;
}

function readStage(course: CustomCourse) {
  try {
    const step = Number(localStorage.getItem(progressKey(course)));
    return Number.isInteger(step) && step >= 0 && step <= course.stages.length ? step : 0;
  } catch { return 0; }
}

function CustomLab({ course }: { course: CustomCourse }) {
  const [step, setStep] = useState(() => readStage(course));
  const [run, setRun] = useState(0);
  const index = Math.min(step, course.stages.length - 1);
  const initialProject = useMemo(() => customProject(course, index), [course, index]);

  function advance(next: number) {
    setStep(next);
    try { localStorage.setItem(progressKey(course), String(next)); }
    catch { /* The current tab can still continue. */ }
  }

  function reset() {
    try { course.stages.forEach((_, i) => localStorage.removeItem(projectKey(course, i))); }
    catch { /* Reset still restarts this tab. */ }
    setRun(value => value + 1);
    advance(0);
  }

  return <Lab key={`${run}:${index}`} step={step} onAdvance={advance} onReview={() => { location.hash = '/courses'; }}
    custom={{ projectKey: projectKey(course, index), initialProject, title: course.title, attribution: course.attribution,
      stageCount: course.stages.length, task: course.stages[index], reset }} />;
}

export default function CustomCourses({ id, header }: { id?: string; header: ReactNode }) {
  const [courses, setCourses] = useState(readCourses);
  const [config, setConfig] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const course = courses.find(item => item.id === id);

  useEffect(() => {
    if (!course && document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  }, [course]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaved('');
    setSaving(true);
    try {
      const bytes = new Blob([config]).size + files.reduce((size, file) => size + file.size, 0);
      if (bytes > MAX_PACKAGE) throw new Error('课程配置和地理数据合计不能超过 2 MiB。');
      if (new Set(files.map(file => file.name)).size !== files.length) throw new Error('请选择文件名各不相同的地理数据。');
      const data = new Map<string, unknown>();
      for (const file of files) {
        try { data.set(file.name, JSON.parse(await file.text())); }
        catch { throw new Error(`无法读取 ${file.name}，请选择有效的 GeoJSON 文件。`); }
      }
      const next = importCourse(JSON.parse(config), data);
      const updated = [...readCourses(), next];
      try { saveCourses(updated); }
      catch { throw new Error('浏览器本地存储不足，课程未保存。'); }
      setCourses(updated);
      setSaved(`已添加「${next.title}」。`);
    } catch (problem) {
      setError(problem instanceof SyntaxError ? '课程配置不是有效的 JSON，请检查引号、逗号和括号。' : problem instanceof Error ? problem.message : '课程导入失败。');
    } finally { setSaving(false); }
  }

  if (course) return <CustomLab key={course.id} course={course} />;
  return <>{header}<main className="layout lesson course-library">
    <div className="lesson-heading"><h1>自定义课程</h1><p>导入课程配置和原始地理数据，在当前浏览器里选课并操作。</p></div>
    {id && <p className="feedback" role="status">当前浏览器没有这门课程，请重新导入配置和数据。</p>}
    <section aria-label="已导入的课程">
      {courses.map(item => <a key={item.id} className="course-row" href={`#/course/${item.id}`} onClick={requestLabFullscreen}>
        <strong>{item.title}</strong><span className="status-chip">{item.stages.length} 关</span><span aria-hidden="true">→</span>
      </a>)}
    </section>
    <form className="course-import" onSubmit={save}>
      <h2>导入课程包</h2>
      <p>用 <code>stages</code> 的条目数确定关卡数。每关填写标题、任务卡、图层和初始显隐。可用 <code>view</code> 指定 <code>center</code> 与 <code>metersPerPixel</code>。</p>
      <p>每关从自己的初始地图开始。数据用 WGS84 GeoJSON，配置中的 <code>file</code> 须与上传文件名相同，也可用 <code>data</code> 直接嵌入。</p>
      <div className="import-actions">
        <button type="button" className="button" onClick={() => setConfig(template)}>填入示例配置</button>
        <label>读取配置文件 <input type="file" accept=".json,application/json" onChange={async event => {
          const file = event.currentTarget.files?.[0];
          if (!file) return;
          if (file.size > MAX_PACKAGE) { setError('配置文件不能超过 2 MiB。'); return; }
          try { setConfig(await file.text()); setError(''); }
          catch { setError('无法读取配置文件。'); }
        }} /></label>
      </div>
      <label htmlFor="course-config">课程配置 JSON</label>
      <textarea id="course-config" value={config} onChange={event => setConfig(event.currentTarget.value)} rows={12} spellCheck={false} required />
      <label>原始 GeoJSON 文件 <input type="file" multiple accept=".geojson,.json,application/geo+json,application/json" onChange={event => setFiles(Array.from(event.currentTarget.files ?? []))} /></label>
      <div><button className="button primary" disabled={saving}>{saving ? '正在导入…' : '添加到课程目录'}</button></div>
      {error && <p className="feedback" role="alert">{error}</p>}
      {saved && <p role="status">{saved}</p>}
    </form>
  </main></>;
}
