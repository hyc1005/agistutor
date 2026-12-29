import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { requestAgentAssist } from './agent-context';
import type { CourseConfig, CustomCourse } from './custom-course';
import { EARTH_UNIFIED_SHOWCASE_ID, getEarthUnifiedShowcase } from './earth-unified-showcase';
import { pickText, useLocale } from './i18n';
import {
  readCurriculumProgress,
  recordCourseInteraction,
  subscribeCurriculumProgress,
} from './progress-store';
import {
  cloneUnifiedCourse,
  MAX_UNIFIED_PACKAGE,
  moduleTitle,
  parseAnyCoursePackage,
  readUnifiedCourses,
  removeUnifiedCourse,
  serializeUnifiedCourse,
  upsertUnifiedCourse,
  type UnifiedCourse,
} from './unified-course';
import { clearLastEditedCourse, readLastEditedCourseId, rememberLastEditedCourse } from './unified-course-wizard';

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

function formatUpdatedTime(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return '刚刚更新';
  if (diffMin < 60) return `${diffMin} 分钟前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} 小时前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

function initialQueryText(query?: string): string {
  if (!query) return '';
  const params = new URLSearchParams(query);
  return (params.get('q') ?? '').trim();
}

export default function CustomCourses({
  header,
  query,
}: {
  header: ReactNode;
  query?: string;
}) {
  const [locale] = useLocale();
  const showcase = getEarthUnifiedShowcase();
  const [courses, setCourses] = useState<UnifiedCourse[]>(readUnifiedCourses);
  const [completedMap, setCompletedMap] = useState(() => readCurriculumProgress().customCompleted ?? {});
  const [lastEditedId, setLastEditedId] = useState<string | null>(readLastEditedCourseId);
  const [searchQuery, setSearchQuery] = useState(() => initialQueryText(query));
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const generation = useRef(0);

  useEffect(() => {
    const next = initialQueryText(query);
    if (next) setSearchQuery(next);
  }, [query]);

  useEffect(() => {
    const sync = () => {
      setCourses(readUnifiedCourses());
      setCompletedMap(readCurriculumProgress().customCompleted ?? {});
      setLastEditedId(readLastEditedCourseId());
    };
    const unsubProgress = subscribeCurriculumProgress(sync);
    window.addEventListener('agistutor:custom-courses-changed', sync);
    window.addEventListener('storage', sync);
    window.addEventListener('focus', sync);
    return () => {
      unsubProgress();
      window.removeEventListener('agistutor:custom-courses-changed', sync);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', sync);
    };
  }, []);

  useEffect(() => {
    if (!openMenuId && !templateModalOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (openMenuId && !target?.closest('[data-row-menu]')) {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenuId(null);
        setConfirmDeleteId(null);
        setTemplateModalOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenuId, templateModalOpen]);

  const sortedCourses = useMemo(
    () => [...courses].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [courses],
  );

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sortedCourses;
    return sortedCourses.filter((course) => {
      if (course.title.toLowerCase().includes(q)) return true;
      if (course.subtitle.toLowerCase().includes(q)) return true;
      return course.modules.some((m) => moduleTitle(m).toLowerCase().includes(q));
    });
  }, [sortedCourses, searchQuery]);

  const resumeCourse = useMemo(
    () => (lastEditedId ? courses.find((c) => c.id === lastEditedId) ?? null : null),
    [courses, lastEditedId],
  );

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
    clearLastEditedCourse(course.id);
    setCourses(next);
    setLastEditedId(readLastEditedCourseId());
    setConfirmDeleteId(null);
    setOpenMenuId(null);
    toast.success(`已删除课程「${course.title}」`);
  }

  function handleDuplicateCourse(course: UnifiedCourse, openInWorkspace = false) {
    setOpenMenuId(null);
    const copy = cloneUnifiedCourse(course, true);
    const next = upsertUnifiedCourse(copy);
    rememberLastEditedCourse(copy.id);
    setCourses(next);
    setLastEditedId(copy.id);
    window.dispatchEvent(new CustomEvent('agistutor:custom-courses-changed'));
    toast.success(`已创建副本「${copy.title}」`);
    if (openInWorkspace) {
      location.hash = `#/courses/edit/${copy.id}`;
    }
  }

  return (
    <>
      {header}
      <main
        className={`layout lesson course-library hig-courses-page${dragOver ? ' is-drag-over' : ''}`}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDragOver(false);
        }}
        onDrop={(e) => {
          setDragOver(false);
          const file = e.dataTransfer.files?.[0];
          if (file && /\.json$/i.test(file.name)) {
            e.preventDefault();
            void handleImportFile(file);
          }
        }}
      >
        <div className="lesson-heading hig-page-header">
          <h1>{pickText(locale, '自定义课程', 'Custom Courses')}</h1>
          <p>
            {pickText(
              locale,
              '按步骤搭出互动课程与 GIS 实操，或让右侧 AI 助教帮你生成；数据仅保存在本机浏览器，支持 .json 导入导出。',
              'Author interactive GIS courses step-by-step or with the AI Assistant; stored locally with .json import/export.',
            )}
          </p>
        </div>

        <div className="library-actions hig-action-bar">
          <button
            type="button"
            className="button primary"
            onClick={() => setTemplateModalOpen(true)}
          >
            {pickText(locale, '+ 新建课程', '+ New Course')}
          </button>
          <button
            type="button"
            className="button"
            onClick={() => requestAgentAssist({ intent: 'general' })}
          >
            {pickText(locale, '用 AI 助教建课', 'Create with AI Assistant')}
          </button>
          <label className="button">
            {reading ? pickText(locale, '正在导入…', 'Importing…') : pickText(locale, '导入 .json', 'Import .json')}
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

        {/* weireport-style Resume Last Edited Banner */}
        {resumeCourse && (
          <div className="hig-resume-banner" role="region" aria-label="继续上次编辑">
            <div className="hig-resume-text">
              <span className="hig-resume-kicker">继续上次</span>
              <strong>{resumeCourse.title}</strong>
              <span className="hig-row-time">{summarizeCourse(resumeCourse)}</span>
            </div>
            <a className="button compact primary" href={`#/courses/edit/${resumeCourse.id}`}>
              继续编辑 →
            </a>
          </div>
        )}

        {notice && <p role="status">{notice}</p>}
        {error && <p className="feedback" role="alert">{error}</p>}

        {/* Calm Saved Courses List */}
        <section aria-label={pickText(locale, '已保存的课程', 'Saved courses')} className="hig-section-group">
          <div className="hig-section-header hig-section-header-bar">
            <h2 className="panel-title">
              {locale === 'en' ? `My Courses (${courses.length})` : `我的课程（${courses.length}）`}
            </h2>
            {(courses.length >= 4 || searchQuery.trim().length > 0) && (
              <div className="hig-search-box">
                <input
                  type="search"
                  aria-label="筛选已保存课程"
                  placeholder="搜索课程名或章节…"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.currentTarget.value)}
                />
              </div>
            )}
          </div>

          {!courses.length ? (
            <div className="hig-empty-card">
              <p className="detail-plain">
                {pickText(
                  locale,
                  '还没有课程。点击「+ 新建课程」按步骤搭一门微课，或直接把 .json 课程包拖进此页面。',
                  'No saved courses yet. Click + New Course to start, or drop a .json package here.',
                )}
              </p>
            </div>
          ) : !filteredCourses.length ? (
            <div className="hig-empty-card">
              <p className="detail-plain">
                没有匹配「{searchQuery.trim()}」的课程。{' '}
                <button type="button" className="text-button" onClick={() => setSearchQuery('')}>清空搜索</button>
              </p>
            </div>
          ) : (
            <div className="hig-grouped-list">
              {filteredCourses.map((course) => {
                const isMenuOpen = openMenuId === course.id;
                const isConfirming = confirmDeleteId === course.id;
                const isCompleted = Boolean(completedMap[course.id]);
                const updatedLabel = formatUpdatedTime(course.updatedAt);
                return (
                  <div key={course.id} className="hig-grouped-row">
                    <a className="hig-grouped-row-main" href={`#/lesson/${course.id}`}>
                      <div className="hig-grouped-row-title">
                        <strong>{course.title}</strong>
                        <span className="status-chip">{summarizeCourse(course)}</span>
                        {isCompleted && <span className="status-chip is-done">✓ 已完成</span>}
                        {updatedLabel && <span className="hig-row-time">{updatedLabel}</span>}
                      </div>
                      {course.subtitle && <p className="hig-grouped-row-sub">{course.subtitle}</p>}
                    </a>

                    <div className="hig-grouped-row-actions">
                      <a className="button compact" href={`#/courses/edit/${course.id}`}>
                        编辑
                      </a>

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
                            <a role="menuitem" href={`#/lesson/${course.id}`} onClick={() => setOpenMenuId(null)}>
                              <strong>学生视角打开</strong>
                              <span>以学习者身份完整体验课程</span>
                            </a>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setOpenMenuId(null);
                                requestAgentAssist({
                                  intent: 'general',
                                  prompt: `请先调用 get_custom_course 查看已保存课程「${course.title}」（ID: ${course.id}），帮我优化它的章节内容或补充自测题。`,
                                });
                              }}
                            >
                              <strong>让 AI 优化本课</strong>
                              <span>调用右侧 AI 助教增量改写</span>
                            </button>
                            <button type="button" role="menuitem" onClick={() => handleDuplicateCourse(course, false)}>
                              <strong>创建副本</strong>
                              <span>复制为新课程，保留原课不变</span>
                            </button>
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

        {/* Official Showcase (Decluttered to 2 primary actions + quiet links) */}
        <section aria-label={pickText(locale, '官方综合示范样板', 'Official Showcase')} className="hig-section-group showcase-section">
          <div className="hig-section-header">
            <h2 className="panel-title">{pickText(locale, '官方示范样板', 'Official Showcase')}</h2>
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
              <span className="eyebrow">{pickText(locale, '官方综合示范样板', 'Official Showcase')}</span>
              <h3>{showcase.title}</h3>
              <p className="detail-plain">{showcase.subtitle}</p>
              <div className="showcase-chips">
                <span className="status-chip">{summarizeCourse(showcase)}</span>
              </div>
              <div className="showcase-actions">
                <a className="button primary compact" href={`#/lesson/${EARTH_UNIFIED_SHOWCASE_ID}`}>
                  {pickText(locale, '学生视角体验', 'Try as Student')}
                </a>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => handleDuplicateCourse(showcase, true)}
                >
                  基于样板新建
                </button>
                <button type="button" className="text-button" onClick={() => exportCoursePackage(showcase)}>
                  下载 .json
                </button>
              </div>
            </div>
          </article>
        </section>
      </main>

      {templateModalOpen && (
        <div
          className="hig-modal-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setTemplateModalOpen(false);
          }}
        >
          <div
            className="hig-template-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="tpl-modal-title"
          >
            <div className="hig-template-modal-head">
              <div>
                <h2 id="tpl-modal-title">选择起步骨架</h2>
                <p className="detail-plain">选一种骨架进入分阶段建课向导，随时可以增删章节或挂载地图。</p>
              </div>
              <button
                type="button"
                className="text-button"
                aria-label="关闭模板选择"
                onClick={() => setTemplateModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="hig-template-grid">
              <a
                className="hig-template-card"
                href="#/courses/new?template=blank"
                onClick={() => setTemplateModalOpen(false)}
              >
                <strong>空白互动微课</strong>
                <span>单节定量柱状对比骨架，适合快速搭建概念对比课。</span>
              </a>
              <a
                className="hig-template-card"
                href="#/courses/new?template=concept-quiz"
                onClick={() => setTemplateModalOpen(false)}
              >
                <strong>公式 + 时间轴 + 自测</strong>
                <span>内置 NDVI 公式实验室、演化步骤轨与随堂自测流。</span>
              </a>
              <a
                className="hig-template-card"
                href="#/courses/new?template=map-lab"
                onClick={() => setTemplateModalOpen(false)}
              >
                <strong>GeoJSON 地图 + SQL 实操</strong>
                <span>自带示例矢量图层、实景地图讲解与 RustGIS 自动判题。</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
