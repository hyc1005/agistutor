import { useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { requestLabFullscreen } from './Lab';
import { MAX_PACKAGE, courseConfigToJson, importCourse, readCourses, saveCourses, validateCourseConfig, type CourseConfig, type CustomCourse } from './custom-course';
import CourseEditor from './course-editor';
import WorkbenchCourseEditor from './workbench-course-editor';
import { CustomCourseAnatomy } from './custom-course-anatomy';
import {
  EARTH_SHOWCASE_ID,
  earthShowcaseConfig,
  earthShowcaseDraft,
  earthShowcasePackageJson,
} from './earth-custom-showcase';
import {
  cloneWorkbenchCourse,
  EARTH_WORKBENCH_SHOWCASE_ID,
  earthWorkbenchShowcase,
} from './earth-workbench-showcase';
import {
  emptyWorkbenchCourse,
  isWorkbenchCourseJson,
  readWorkbenchCourses,
  upsertWorkbenchCourse,
  validateWorkbenchCourse,
  type WorkbenchCourse,
} from './workbench-course';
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
  const [wbCourses, setWbCourses] = useState(readWorkbenchCourses);
  const [editing, setEditing] = useState<{ key: number; initial: Draft } | null>(null);
  const [editingWb, setEditingWb] = useState<{ key: number; initial: WorkbenchCourse } | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reading, setReading] = useState(false);
  const generation = useRef(0);

  function startWorkbenchEditor(initial: WorkbenchCourse = emptyWorkbenchCourse()) {
    generation.current += 1;
    setReading(false);
    setEditing(null);
    setEditingWb({ key: generation.current, initial });
    setError('');
  }

  function exportWorkbenchPackage(course: WorkbenchCourse) {
    setError('');
    const blob = new Blob([JSON.stringify(course, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agistutor-workbench-${course.id}.json`;
    link.click();
    toast.success(`已导出工作台课程包「${course.title}」`);
    recordCourseInteraction('custom', 'custom:package-io');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function startEditor(config: CourseConfig = emptyConfig()) {
    generation.current += 1;
    setReading(false);
    setEditing({ key: generation.current, initial: { config, uploads: new Map() } });
    setError('');
  }

  function startEditorWithDraft(initial: Draft) {
    generation.current += 1;
    setReading(false);
    setEditing({ key: generation.current, initial });
    setError('');
  }

  function downloadEarthShowcase() {
    setError('');
    const blob = new Blob([earthShowcasePackageJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agistutor-${EARTH_SHOWCASE_ID}.json`;
    link.click();
    toast.success(pickText(locale, '已下载地概示范课程包 (.json)', 'Downloaded Earth Science showcase package (.json)'));
    recordCourseInteraction('custom', 'custom:package-io');
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
        if (isWorkbenchCourseJson(raw)) {
          const wb = validateWorkbenchCourse(raw, crypto.randomUUID());
          const next = upsertWorkbenchCourse(wb);
          setWbCourses(next);
          setNotice(`已导入工作台课程「${wb.title}」。`);
          toast.success(`已导入工作台课程「${wb.title}」`);
          recordCourseInteraction('custom', 'custom:package-io');
        } else {
          const course = importCourse(raw, new Map());
          const next = [...readCourses(), course];
          saveCourses(next);
          setCourses(next);
          setNotice(`已导入「${course.title}」。`);
          toast.success(`已导入课程「${course.title}」`);
          recordCourseInteraction('custom', 'custom:package-io');
        }
      } else if (isWorkbenchCourseJson(raw)) {
        setEditingWb({ key: token, initial: validateWorkbenchCourse(raw, crypto.randomUUID()) });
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

  if (editingWb) return <>
    {header}
    <WorkbenchCourseEditor key={editingWb.key} initial={editingWb.initial} onExit={() => {
      setWbCourses(readWorkbenchCourses());
      setEditingWb(null);
    }} />
  </>;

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
      <button type="button" className="button primary" onClick={() => startWorkbenchEditor()}>{pickText(locale, '创建标准工作台课（推荐）', 'Create Workbench Course')}</button>
      <button type="button" className="button" onClick={() => startEditor()}>{pickText(locale, '创建课程', 'Create GeoJSON Course')}</button>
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

    <section aria-label={pickText(locale, '官方示范样板', 'Official Showcase Template')} className="showcase-section">
      <div className="showcase-header">
        <div>
          <span className="eyebrow">{pickText(locale, '官方示范样板 · 推荐新手先看', 'Official Showcase · Start Here')}</span>
          <h2 className="panel-title">{pickText(locale, '以《地球科学概论》为例：双轨示范样板', 'Earth Science Models: Workbench & GeoJSON Lab')}</h2>
        </div>
      </div>

      <article className="showcase-card showcase-card-featured">
        <div className="showcase-preview" aria-hidden="true">
          <svg viewBox="0 0 300 176" className="showcase-svg">
            <rect x="0" y="0" width="300" height="176" rx="10" className="sc-bg" />
            <rect x="10" y="10" width="280" height="18" rx="6" className="sc-legend-bg" />
            <rect x="16" y="14" width="44" height="10" rx="5" fill="#0f766e" />
            <rect x="66" y="14" width="44" height="10" rx="5" className="sc-zone" />
            <rect x="116" y="14" width="44" height="10" rx="5" className="sc-zone" />
            <rect x="10" y="34" width="166" height="132" rx="8" className="sc-legend-bg" />
            <path d="M18,108 L86,108 Q106,112 128,154 L112,154 L88,120 L18,120 Z" className="sc-zone" />
            <path d="M98,104 L122,82 L140,94 L168,94 L168,126 L108,126 Z" className="sc-zone sc-zone-hatch" />
            <circle cx="96" cy="116" r="4" className="sc-quake-mega" />
            <circle cx="118" cy="138" r="4" className="sc-quake-deep" />
            <rect x="184" y="34" width="106" height="132" rx="8" className="sc-legend-bg" />
            <rect x="194" y="46" width="84" height="8" rx="3" fill="#0f766e" opacity="0.8" />
            <rect x="194" y="62" width="72" height="6" rx="3" fill="currentColor" opacity="0.28" />
            <rect x="194" y="74" width="86" height="6" rx="3" fill="currentColor" opacity="0.2" />
            <rect x="194" y="90" width="40" height="22" rx="4" className="sc-zone" />
            <rect x="240" y="90" width="40" height="22" rx="4" className="sc-zone" />
            <rect x="194" y="122" width="86" height="14" rx="5" fill="#0f766e" opacity="0.2" stroke="#0f766e" />
            <rect x="194" y="144" width="86" height="6" rx="3" fill="#0f766e" opacity="0.45" />
            <circle cx="246" cy="147" r="5" fill="#0f766e" />
          </svg>
        </div>

        <div className="showcase-content">
          <span className="eyebrow">{pickText(locale, '样板 1 · 与内置地概同款工作台（推荐）', 'Model 1 · Built-in Earth Workbench Style (Recommended)')}</span>
          <h3>{earthWorkbenchShowcase.title}</h3>
          <p className="detail-plain">
            {pickText(
              locale,
              '直接调用 AGISTutor 内置课程的 60:40 锁高双栏工作台与安全课程 SDK：默认内置分段按钮组、项目同款下拉框（CustomSelect）、精密游标滑条（TactileSlider）、定量柱状对比、单题自测与概念速查，零代码即可做出与内置《地球科学概论》同水准的课程。',
              'Uses the exact same 60:40 locked-height CourseChapterDeck and safe Course SDK as built-in Earth Science—with segmented buttons, CustomSelect dropdowns, TactileSlider, quantitative charts, ExercismQuiz, and glossary.',
            )}
          </p>
          <div className="showcase-chips">
            <span className="status-chip">分段按钮 · 下拉框 · 精密滑条</span>
            <span className="status-chip">{earthWorkbenchShowcase.chapters.length} 节互动工作台 + {earthWorkbenchShowcase.quiz.length} 题自测</span>
            <span className="status-chip">开放安全 SDK 与默认样式</span>
          </div>
          <div className="showcase-actions">
            <a className="button primary compact" href={`#/workbench-course/${EARTH_WORKBENCH_SHOWCASE_ID}`}>
              {pickText(locale, '学生视角体验工作台', 'Try Workbench Showcase')}
            </a>
            <button
              type="button"
              className="button compact"
              onClick={() => startWorkbenchEditor(cloneWorkbenchCourse(earthWorkbenchShowcase, true))}
            >
              {pickText(locale, '复制并改写（进工作台建课器）', 'Duplicate in Workbench Editor')}
            </button>
            <button type="button" className="button compact" onClick={() => exportWorkbenchPackage(earthWorkbenchShowcase)}>
              {pickText(locale, '下载工作台样板 (.json)', 'Download Workbench (.json)')}
            </button>
          </div>
        </div>
      </article>

      <article className="showcase-card">
        <div className="showcase-preview" aria-hidden="true">
          <svg viewBox="0 0 300 176" className="showcase-svg">
            <rect x="0" y="0" width="300" height="176" rx="10" className="sc-bg" />
            <g className="sc-grid" opacity="0.35">
              <line x1="0" y1="44" x2="300" y2="44" />
              <line x1="0" y1="88" x2="300" y2="88" />
              <line x1="0" y1="132" x2="300" y2="132" />
              <line x1="75" y1="0" x2="75" y2="176" />
              <line x1="150" y1="0" x2="150" y2="176" />
              <line x1="225" y1="0" x2="225" y2="176" />
            </g>
            <polygon points="184,32 238,34 268,94 232,102 192,68" className="sc-zone" />
            <polygon points="108,58 164,58 172,88 114,92" className="sc-zone sc-zone-hatch" />
            <polygon points="36,84 62,84 74,142 46,154" className="sc-zone" />
            <path d="M262,38 C246,60 232,76 226,108" className="sc-boundary" fill="none" />
            <path d="M112,72 C132,80 148,76 168,78" className="sc-boundary" fill="none" />
            <path d="M44,88 C52,112 56,128 50,152" className="sc-boundary" fill="none" />
            <path d="M84,22 C74,56 76,84 88,128" className="sc-ridge" fill="none" />
            <circle cx="252" cy="48" r="5" className="sc-quake-mega" />
            <circle cx="234" cy="70" r="4" className="sc-quake" />
            <circle cx="212" cy="76" r="4.5" className="sc-quake-deep" />
            <circle cx="222" cy="94" r="4" className="sc-quake-deep" />
            <circle cx="144" cy="76" r="3.5" className="sc-quake" />
            <circle cx="58" cy="118" r="4" className="sc-quake-deep" />
            <circle cx="78" cy="54" r="3.5" className="sc-quake" />
            <g className="sc-legend">
              <rect x="10" y="142" width="176" height="24" rx="6" className="sc-legend-bg" />
              <rect x="18" y="150" width="10" height="8" rx="2" className="sc-zone" />
              <text x="33" y="158" className="sc-legend-text">构造区</text>
              <line x1="74" y1="154" x2="88" y2="154" className="sc-boundary" />
              <text x="93" y="158" className="sc-legend-text">板块边界</text>
              <circle cx="146" cy="154" r="3.5" className="sc-quake-mega" />
              <text x="154" y="158" className="sc-legend-text">震例</text>
            </g>
          </svg>
        </div>

        <div className="showcase-content">
          <h3>{earthShowcaseConfig.title}</h3>
          <p className="detail-plain">
            {pickText(
              locale,
              '复用仓库真实的 PB2002 全球板块边界与 USGS 2025 强震数据，完整示范了「点/线/面三类图层 → 4 步交互讲解与属性表联动 → 2 关 RustGIS SQL 自动核对」的标准建课套路。',
              'Built on real PB2002 plate boundaries and USGS 2025 earthquakes, demonstrating Polygon/Line/Point layers, 4 guided scenes with synced tables, and 2 RustGIS lab stages with SQL auto-check.',
            )}
          </p>
          <div className="showcase-chips">
            <span className="status-chip">{pickText(locale, '3 类真实图层（面/线/点）', '3 Real Layers (Poly/Line/Point)')}</span>
            <span className="status-chip">{pickText(locale, `${earthShowcaseConfig.scenes.length} 步交互讲解`, `${earthShowcaseConfig.scenes.length} Guided Scenes`)}</span>
            <span className="status-chip">{pickText(locale, `${earthShowcaseConfig.stages.length} 关 RustGIS + SQL 判题`, `${earthShowcaseConfig.stages.length} Lab Stages + SQL Check`)}</span>
          </div>
          <div className="showcase-actions">
            <a className="button primary compact" href={`#/course/${EARTH_SHOWCASE_ID}`}>
              {pickText(locale, '学生视角体验', 'Try as Student')}
            </a>
            <button type="button" className="button compact" onClick={() => startEditorWithDraft(earthShowcaseDraft())}>
              {pickText(locale, '复制并改写（进编辑器）', 'Duplicate & Customize')}
            </button>
            <button type="button" className="button compact" onClick={downloadEarthShowcase}>
              {pickText(locale, '下载范例包 (.json)', 'Download Sample (.json)')}
            </button>
          </div>
        </div>
      </article>

      <CustomCourseAnatomy onCopyEarth={() => startEditorWithDraft(earthShowcaseDraft())} />
    </section>

    <section aria-label={pickText(locale, '已保存的课程', 'Saved courses')} className="library-list">
      <h2 className="panel-title">
        {locale === 'en' ? `Saved Courses (${wbCourses.length + courses.length})` : `已保存的课程（${wbCourses.length + courses.length}）`}
      </h2>
      {!wbCourses.length && !courses.length && <p className="detail-plain">{pickText(locale, '暂无已保存课程。', 'No saved courses yet.')}</p>}
      {wbCourses.map((wb) => <div key={wb.id} className="course-row">
        <a className="course-row-link" href={`#/workbench-course/${wb.id}`}>
          <strong>{wb.title}</strong>
          <span className="status-chip">工作台 · {wb.chapters.length} 节 · {wb.quiz.length} 题</span>
          <span aria-hidden="true">→</span>
        </a>
        <div className="course-row-actions">
          <button type="button" className="button compact" onClick={() => startWorkbenchEditor(cloneWorkbenchCourse(wb, false))}>继续编辑</button>
          <button type="button" className="button compact" onClick={() => exportWorkbenchPackage(wb)}>导出课程包</button>
        </div>
      </div>)}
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
