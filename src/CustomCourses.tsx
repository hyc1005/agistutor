import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { requestLabFullscreen } from './Lab';
import { MAX_PACKAGE, courseConfigToJson, importCourse, readCourses, saveCourses, validateCourseConfig, type CourseConfig, type CustomCourse } from './custom-course';
import CourseEditor from './course-editor';
import { emptyConfig, type Draft } from './editor-types';
import { pickText, useLocale } from './i18n';
import { recordCourseInteraction } from './progress-store';

/** Build an independent editor draft from a saved course; nothing is shared or mutated. */
export function draftFromCourse(course: CustomCourse): CourseConfig {
  const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
  // Keep the suffix while staying inside the 100-character title limit.
  const suffix = '（副本）';
  const base = course.title.length + suffix.length > 100 ? course.title.slice(0, 100 - suffix.length) : course.title;
  return {
    title: `${base}${suffix}`,
    attribution: course.attribution,
    layers: course.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      data: clone(layer.data),
      ...(layer.colorSlot === undefined ? {} : { colorSlot: layer.colorSlot }),
    })),
    scenes: clone(course.scenes),
    stages: clone(course.stages),
  };
}

export default function CustomCourses({ header }: { header: ReactNode }) {
  const [locale] = useLocale();
  const [courses, setCourses] = useState(readCourses);
  const [editing, setEditing] = useState<{ key: number; initial: Draft } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const generation = useRef(0);

  function startEditor(config: CourseConfig = emptyConfig()) {
    generation.current += 1;
    setReading(false);
    setEditing({ key: generation.current, initial: { config, uploads: new Map() } });
    setError('');
  }

  async function readConfig(file: File, portable = false) {
    const token = ++generation.current;
    setReading(true);
    setNotice('');
    setError('');
    try {
      if (file.size > MAX_PACKAGE) throw new Error('配置文件不能超过 2 MiB。');
      const raw: unknown = JSON.parse(await file.text());
      if (token !== generation.current) return;
      if (portable) {
        const course = importCourse(raw, new Map());
        const next = [...readCourses(), course];
        saveCourses(next);
        setCourses(next);
        setNotice(`已导入「${course.title}」。`);
        toast.success(`已导入课程「${course.title}」`);
        recordCourseInteraction('custom', 'custom:package-io');
      } else {
        setEditing({ key: token, initial: { config: validateCourseConfig(raw), uploads: new Map() } });
      }
    } catch (problem) {
      if (token === generation.current) {
        const message = problem instanceof SyntaxError ? '配置文件不是有效的 JSON。' : problem instanceof Error ? problem.message : '读取配置失败。';
        setError(message);
        toast.error(message);
      }
    } finally {
      if (token === generation.current) setReading(false);
    }
  }

  function exportPackage(course: CustomCourse) {
    setError('');
    const blob = new Blob([JSON.stringify(courseConfigToJson(course))], { type: 'application/json' });
    if (blob.size > MAX_PACKAGE) {
      setError('课程包超过 2 MiB，无法导出。');
      toast.error('课程包超过 2 MiB，无法导出。');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agistutor-' + course.id + '.json';
    link.click();
    toast.success(`已导出课程包「${course.title}」`);
    recordCourseInteraction('custom', 'custom:package-io');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  if (editing) return <>
    {header}
    <CourseEditor key={editing.key} initial={editing.initial} onExit={() => {
      setCourses(readCourses());
      setEditing(null);
    }} />
  </>;

  return <>{header}<main className="layout lesson course-library">
    <div className="lesson-heading">
      <h1>{pickText(locale, '自定义课程', 'Custom Courses')}</h1>
      <p>{pickText(locale, '编排本地 GeoJSON 课程，保存在当前浏览器。', 'Author local GeoJSON lessons stored privately in this browser.')}</p>
    </div>

    <div className="library-actions">
      <button type="button" className="button primary" onClick={() => startEditor()}>{pickText(locale, '创建课程', 'Create Course')}</button>
      <label className="button">
        {reading ? pickText(locale, '正在读取…', 'Reading…') : pickText(locale, '读取课程配置', 'Load Config JSON')}
        <input type="file" accept=".json,application/json" hidden onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void readConfig(file);
          event.currentTarget.value = '';
        }} />
      </label>
      <label className="button">{pickText(locale, '导入课程包', 'Import Package')}<input type="file" aria-label={pickText(locale, '导入课程包', 'Import Package')} accept=".json,application/json" disabled={reading} onChange={event => {
        const file = event.currentTarget.files?.[0];
        if (file) void readConfig(file, true);
        event.currentTarget.value = '';
      }} /></label>
    </div>
    {notice && <p role="status">{notice}</p>}
    {error && <p className="feedback" role="alert">{error}</p>}

    <section aria-label={pickText(locale, '已保存的课程', 'Saved courses')} className="library-list">
      <h2 className="panel-title">
        {locale === 'en' ? `Saved Courses (${courses.length})` : `已保存的课程（${courses.length}）`}
      </h2>
      {!courses.length && <p className="detail-plain">{pickText(locale, '暂无已保存课程。', 'No saved courses yet.')}</p>}
      {courses.map((course) => <div key={course.id} className="course-row">
        <a className="course-row-link" href={`#/course/${course.id}`}
          onClick={() => { if (!course.scenes.length) requestLabFullscreen(); }}>
          <strong>{course.title}</strong>
          <span className="status-chip">
            {locale === 'en'
              ? `${course.scenes.length} scenes · ${course.stages.length} stages`
              : `${course.scenes.length} 个讲解 · ${course.stages.length} 关`}
          </span>
          <span aria-hidden="true">→</span>
        </a>
        <div className="course-row-actions">
          <button type="button" className="button compact" onClick={() => startEditor(draftFromCourse(course))}>{pickText(locale, '复制并编辑', 'Duplicate & Edit')}</button>
          <button type="button" className="button compact" onClick={() => exportPackage(course)}>{pickText(locale, '导出课程包', 'Export Package')}</button>
        </div>
      </div>)}
    </section>
  </main></>;
}
