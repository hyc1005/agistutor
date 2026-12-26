import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { requestAgentAssist } from './agent-context';
import type { CourseConfig, CustomCourse } from './custom-course';
import { EARTH_UNIFIED_SHOWCASE_ID, getEarthUnifiedShowcase } from './earth-unified-showcase';
import { pickText, useLocale } from './i18n';
import { recordCourseInteraction } from './progress-store';
import {
  MAX_UNIFIED_PACKAGE,
  parseAnyCoursePackage,
  readUnifiedCourses,
  removeUnifiedCourse,
  serializeUnifiedCourse,
  upsertUnifiedCourse,
  type UnifiedCourse,
} from './unified-course';

/** Kept for backward compatibility with legacy tests importing draftFromCourse. */
export function draftFromCourse(course: CustomCourse): CourseConfig {
  const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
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

function summarizeCourse(course: UnifiedCourse): string {
  const mapCount = course.modules.filter((m) => m.kind === 'map-scene').length;
  const labCount = course.modules.filter((m) => m.kind === 'gis-lab').length;
  const parts = [`${course.modules.length} 节`];
  if (mapCount > 0) parts.push(`${mapCount} 地图`);
  if (labCount > 0) parts.push(`${labCount} 实操`);
  if (course.quiz.length > 0) parts.push(`${course.quiz.length} 题自测`);
  return parts.join(' · ');
}

export default function CustomCourses({
  header,
}: {
  header: ReactNode;
  query?: string;
}) {
  const [locale] = useLocale();
  const showcase = getEarthUnifiedShowcase();
  const [courses, setCourses] = useState<UnifiedCourse[]>(readUnifiedCourses);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const generation = useRef(0);

  // Live-refresh whenever the right-hand sidebar Agent or workspace creates/updates/deletes a course
  useEffect(() => {
    const sync = () => setCourses(readUnifiedCourses());
    window.addEventListener('agistutor:custom-courses-changed', sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      window.removeEventListener('agistutor:custom-courses-changed', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  // Close row overflow menu on outside click or Escape
  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-row-menu]')) {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId]);

  function exportCoursePackage(course: UnifiedCourse) {
    setOpenMenuId(null);
    setError('');
    try {
      const json = serializeUnifiedCourse(course);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `agistutor-course-${course.id.slice(0, 12)}.json`;
      link.click();
      toast.success(`已导出课程包「${course.title}」`);
      recordCourseInteraction('custom', 'custom:package-io');
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (problem) {
      const message = problem instanceof Error ? problem.message : '导出课程包失败。';
      setError(message);
      toast.error(message);
    }
  }

  async function handleImportFile(file: File) {
    const token = ++generation.current;
    setReading(true);
    setError('');
    setNotice('');
    try {
      if (file.size > MAX_UNIFIED_PACKAGE) {
        throw new Error('课程包文件不能超过 2 MiB。');
      }
      const raw: unknown = JSON.parse(await file.text());
      if (token !== generation.current) return;
      const { course, sourceFormat } = parseAnyCoursePackage(raw, true);
      const next = upsertUnifiedCourse(course);
      setCourses(next);
      const tag = sourceFormat === 'studio-recipe'
        ? '（由 Studio 配方转换）'
        : sourceFormat !== 'v3'
          ? `（已自动升级自 ${sourceFormat.toUpperCase()}）`
          : '';
      const msg = `已导入课程「${course.title}」${tag}`;
      setNotice(msg);
      toast.success(msg);
      recordCourseInteraction('custom', 'custom:package-io');
    } catch (problem) {
      if (token === generation.current) {
        const message = problem instanceof SyntaxError
          ? '文件不是有效的 JSON。'
          : problem instanceof Error
            ? problem.message
            : '导入课程包失败。';
        setError(message);
        toast.error(message);
      }
    } finally {
      if (token === generation.current) setReading(false);
    }
  }

  function handleDeleteCourse(course: UnifiedCourse) {
    const next = removeUnifiedCourse(course.id);
    setCourses(next);
    setConfirmDeleteId(null);
    setOpenMenuId(null);
    toast.success(`已删除课程「${course.title}」`);
  }

  return (
    <>
      {header}
      <main className="layout lesson course-library hig-courses-page">
        <div className="lesson-heading hig-page-header">
          <h1>{pickText(locale, '自定义课程', 'Custom Courses')}</h1>
          <p>
            {pickText(
              locale,
              '通过右侧 AI 助教自然语言建课，或进入独立建课工作台编写源码并运行预览；也支持导入单文件 .json 课程包。',
              'Build custom GIS courses with the right-hand AI Assistant, author in the dedicated Course Workspace, or import .json packages.',
            )}
          </p>
        </div>

        <div className="library-actions hig-action-bar">
          <button
            type="button"
            className="button primary"
            onClick={() => requestAgentAssist({ intent: 'general' })}
          >
            {pickText(locale, '用 AI 助教建课', 'Create with AI Assistant')}
          </button>
          <a className="button" href="#/courses/new">
            {pickText(locale, '+ 手动新建课程', '+ New Manual Course')}
          </a>
          <label className="button">
            {reading ? pickText(locale, '正在导入…', 'Importing…') : pickText(locale, '导入课程包 (.json)', 'Import Package (.json)')}
            <input
              type="file"
              aria-label={pickText(locale, '导入课程包', 'Import Package')}
              accept=".json,application/json"
              hidden
              disabled={reading}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) void handleImportFile(file);
                event.currentTarget.value = '';
              }}
            />
          </label>
        </div>

        {notice && <p role="status">{notice}</p>}
        {error && <p className="feedback" role="alert">{error}</p>}

        {/* Apple HIG Inset Grouped List */}
        <section aria-label={pickText(locale, '已保存的课程', 'Saved courses')} className="hig-section-group">
          <div className="hig-section-header">
            <h2 className="panel-title">
              {locale === 'en' ? `Saved Courses (${courses.length})` : `已保存的课程（${courses.length}）`}
            </h2>
          </div>

          {!courses.length ? (
            <div className="hig-empty-card">
              <p className="detail-plain">
                {pickText(
                  locale,
                  '暂无已保存课程。点击「用 AI 助教建课」直接描述主题，或点击「+ 手动新建课程」进入独立建课工作台。',
                  'No saved courses yet. Use AI Assistant to generate one, or open the dedicated Course Workspace.',
                )}
              </p>
            </div>
          ) : (
            <div className="hig-grouped-list">
              {courses.map((course) => {
                const isMenuOpen = openMenuId === course.id;
                const isConfirming = confirmDeleteId === course.id;
                return (
                  <div key={course.id} className="hig-grouped-row">
                    <a className="hig-grouped-row-main" href={`#/lesson/${course.id}`}>
                      <div className="hig-grouped-row-title">
                        <strong>{course.title}</strong>
                        <span className="status-chip">{summarizeCourse(course)}</span>
                      </div>
                      {course.subtitle && <p className="hig-grouped-row-sub">{course.subtitle}</p>}
                    </a>

                    <div className="hig-grouped-row-actions">
                      <a className="button compact" href={`#/courses/edit/${course.id}`}>
                        手动编辑
                      </a>
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => requestAgentAssist({
                          intent: 'general',
                          prompt: `请先调用 get_custom_course 查看已保存课程「${course.title}」（ID: ${course.id}），帮我优化它的章节内容或补充自测题。`,
                        })}
                      >
                        AI 修改
                      </button>

                      <div className="hig-menu-anchor" data-row-menu>
                        <button
                          type="button"
                          className="button compact hig-more-btn"
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          aria-label={`更多操作：${course.title}`}
                          onClick={() => {
                            setOpenMenuId(isMenuOpen ? null : course.id);
                            setConfirmDeleteId(null);
                          }}
                        >
                          ···
                        </button>
                        {isMenuOpen && (
                          <div className="hig-menu-popover is-right" role="menu">
                            <button type="button" role="menuitem" onClick={() => exportCoursePackage(course)}>
                              <strong>导出课程包 (.json)</strong>
                              <span>保存为单文件便于分享或备份</span>
                            </button>
                            <div className="hig-menu-divider" role="separator" />
                            {isConfirming ? (
                              <button
                                type="button"
                                role="menuitem"
                                className="is-danger"
                                onClick={() => handleDeleteCourse(course)}
                              >
                                <strong>确认永久删除</strong>
                                <span>此操作不可撤销</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                className="is-danger"
                                onClick={() => setConfirmDeleteId(course.id)}
                              >
                                <strong>删除课程…</strong>
                                <span>从当前浏览器目录移除</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section aria-label={pickText(locale, '官方综合示范样板', 'Official Showcase')} className="hig-section-group showcase-section">
          <div className="hig-section-header">
            <h2 className="panel-title">{pickText(locale, '官方综合示范样板', 'Official Unified Showcase')}</h2>
          </div>
          <article className="showcase-card showcase-card-featured">
            <div className="showcase-preview" aria-hidden="true">
              <svg viewBox="0 0 300 176" className="showcase-svg">
                <rect x="0" y="0" width="300" height="176" rx="10" className="sc-bg" />
                <rect x="10" y="10" width="280" height="18" rx="6" className="sc-legend-bg" />
                <rect x="16" y="14" width="44" height="10" rx="5" fill="#0f766e" />
                <rect x="66" y="14" width="44" height="10" rx="5" className="sc-zone" />
                <rect x="116" y="14" width="44" height="10" rx="5" className="sc-zone" />
                <rect x="166" y="14" width="44" height="10" rx="5" className="sc-zone" />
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
              <span className="eyebrow">{pickText(locale, '官方综合示范样板', 'Official Unified Showcase')}</span>
              <h3>{showcase.title}</h3>
              <p className="detail-plain">{showcase.subtitle}</p>
              <div className="showcase-chips">
                <span className="status-chip">{summarizeCourse(showcase)}</span>
                <span className="status-chip">统一课程 v3</span>
              </div>
              <div className="showcase-actions">
                <a className="button primary compact" href={`#/lesson/${EARTH_UNIFIED_SHOWCASE_ID}`}>
                  {pickText(locale, '学生视角体验', 'Try as Student')}
                </a>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => requestAgentAssist({
                    intent: 'general',
                    prompt: '请参考《地球科学概论》官方综合样板的结构，帮我创建一门新的地理自定义课程（先问我想讲什么主题）。',
                  })}
                >
                  {pickText(locale, '让 AI 仿照样板建课', 'Build Similar with AI')}
                </button>
                <button type="button" className="text-button" onClick={() => exportCoursePackage(showcase)}>
                  {pickText(locale, '下载 .json', 'Download .json')}
                </button>
              </div>
            </div>
          </article>
        </section>
      </main>
    </>
  );
}
