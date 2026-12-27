import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { requestAgentAssist } from './agent-context';
import { AGISTutorCourseSDK } from './course-sdk';
import { COURSE_SNIPPETS, insertSnippetIntoCourseJson, type CourseSnippetKind } from './course-authoring/snippets';
import { validateWgs84GeoJson } from './course-authoring/normalize';
import { buildSceneLayer, savedLayerOf } from './scene-data';
import {
  createUnifiedTemplate,
  MAX_UNIFIED_PACKAGE,
  readUnifiedCourses,
  renumberModules,
  serializeUnifiedCourse,
  upsertUnifiedCourse,
  validateUnifiedCourse,
  type UnifiedCourse,
  type UnifiedTemplateId,
} from './unified-course';
import { UnifiedCourseRenderer } from './unified-course-renderer';

type LeftTab = 'code' | 'meta' | 'sdk';
type MobileView = 'editor' | 'preview';

const SNIPPET_GROUPS: readonly { title: string; kinds: readonly CourseSnippetKind[] }[] = [
  { title: '互动原语（纯数据）', kinds: ['geo-sketch', 'formula', 'compare-matrix', 'profile-chart', 'timeline', 'bars'] },
  { title: 'GIS 地图与实操', kinds: ['map-scene', 'gis-lab'] },
  { title: '随堂测验', kinds: ['quiz'] },
];

function resolveTemplateId(raw?: string): UnifiedTemplateId {
  if (raw === 'concept-quiz' || raw === 'map-lab') return raw;
  return 'blank';
}

function formatTime(date: Date): string {
  return date.toTimeString().slice(0, 8);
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

export default function UnifiedCourseWorkspace({
  courseId,
  initialTemplate,
}: {
  courseId?: string;
  initialTemplate?: string;
}) {
  const initialCourse = useMemo(() => {
    if (courseId) {
      const existing = readUnifiedCourses().find((c) => c.id === courseId);
      if (existing) return { course: existing, isNew: false };
    }
    return { course: createUnifiedTemplate(resolveTemplateId(initialTemplate)), isNew: true };
  }, [courseId, initialTemplate]);

  const [isNewRecord, setIsNewRecord] = useState(initialCourse.isNew);
  const [activeId, setActiveId] = useState(initialCourse.course.id);
  const [sourceJson, setSourceJson] = useState(() => JSON.stringify(initialCourse.course, null, 2));
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    initialCourse.isNew ? '' : JSON.stringify(initialCourse.course, null, 2),
  );
  const [lastRunSnapshot, setLastRunSnapshot] = useState(() => JSON.stringify(initialCourse.course, null, 2));
  const [previewCourse, setPreviewCourse] = useState<UnifiedCourse>(initialCourse.course);
  const [runSeq, setRunSeq] = useState(1);
  const [lastRunAt, setLastRunAt] = useState(() => formatTime(new Date()));
  const [runError, setRunError] = useState('');

  const [leftTab, setLeftTab] = useState<LeftTab>('code');
  const [mobileView, setMobileView] = useState<MobileView>('editor');
  const [externalSyncCourse, setExternalSyncCourse] = useState<UnifiedCourse | null>(null);

  // Apple HIG Progressive Disclosure & Adaptive Split states
  const [splitPct, setSplitPct] = useState(42);
  const [focusPreview, setFocusPreview] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [snippetMenuOpen, setSnippetMenuOpen] = useState(false);

  const ignoreNextStorageEvent = useRef(false);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const snippetMenuRef = useRef<HTMLDivElement | null>(null);

  const isDirty = sourceJson !== savedSnapshot;
  const isPreviewStale = sourceJson !== lastRunSnapshot;

  // Close popovers on outside click or Escape
  useEffect(() => {
    if (!moreMenuOpen && !snippetMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
      if (snippetMenuOpen && snippetMenuRef.current && !snippetMenuRef.current.contains(target)) {
        setSnippetMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
        setSnippetMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moreMenuOpen, snippetMenuOpen]);

  // Draggable split resizer
  useEffect(() => {
    if (!isResizing) return;
    const onMove = (e: PointerEvent) => {
      const rect = splitRef.current?.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(28, Math.min(62, Math.round(pct * 10) / 10)));
    };
    const onUp = () => setIsResizing(false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [isResizing]);

  const parsedMeta = useMemo(() => {
    try {
      const obj = JSON.parse(sourceJson) as Record<string, unknown>;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        return {
          title: typeof obj.title === 'string' ? obj.title : previewCourse.title,
          subtitle: typeof obj.subtitle === 'string' ? obj.subtitle : '',
          attribution: typeof obj.attribution === 'string' ? obj.attribution : '',
          layers: Array.isArray(obj.layers) ? (obj.layers as UnifiedCourse['layers']) : [],
        };
      }
    } catch { /* fallback */ }
    return {
      title: previewCourse.title,
      subtitle: previewCourse.subtitle,
      attribution: previewCourse.attribution,
      layers: previewCourse.layers,
    };
  }, [sourceJson, previewCourse]);

  const lineCount = useMemo(() => sourceJson.split('\n').length, [sourceJson]);
  const sizeKb = useMemo(() => Math.max(1, Math.round(new Blob([sourceJson]).size / 1024)), [sourceJson]);

  useEffect(() => {
    AGISTutorCourseSDK.api.reportTeachingContext({
      courseId: activeId,
      courseTitle: parsedMeta.title || '未命名自定义课程',
      chapterTitle: isNewRecord ? '自定义课程建课工作台（新建草稿）' : '自定义课程建课工作台（编辑中）',
      summary: `当前位于自定义课程建课工作台，共 ${previewCourse.modules.length} 节、${previewCourse.layers.length} 个图层、${previewCourse.quiz.length} 道自测题。`,
    });
  }, [activeId, parsedMeta.title, isNewRecord, previewCourse.modules.length, previewCourse.layers.length, previewCourse.quiz.length]);

  useEffect(() => {
    const onCoursesChanged = () => {
      if (ignoreNextStorageEvent.current) {
        ignoreNextStorageEvent.current = false;
        return;
      }
      const updated = readUnifiedCourses().find((c) => c.id === activeId);
      if (!updated) return;
      const nextJson = JSON.stringify(updated, null, 2);
      if (nextJson === sourceJson) return;
      if (!isDirty) {
        setSourceJson(nextJson);
        setSavedSnapshot(nextJson);
        setLastRunSnapshot(nextJson);
        setPreviewCourse(updated);
        setRunSeq((n) => n + 1);
        setLastRunAt(formatTime(new Date()));
        setRunError('');
        toast.success('已自动同步右侧 AI 助教对本课的修改');
      } else {
        setExternalSyncCourse(updated);
      }
    };
    window.addEventListener('agistutor:custom-courses-changed', onCoursesChanged);
    return () => window.removeEventListener('agistutor:custom-courses-changed', onCoursesChanged);
  }, [activeId, sourceJson, isDirty]);

  function compileSource(): { ok: true; course: UnifiedCourse; formatted: string } | { ok: false; error: string } {
    try {
      const raw: unknown = JSON.parse(sourceJson);
      const validated = validateUnifiedCourse(raw, activeId);
      const normalized: UnifiedCourse = { ...validated, modules: renumberModules(validated.modules) };
      const formatted = serializeUnifiedCourse(normalized);
      return { ok: true, course: normalized, formatted };
    } catch (err) {
      const msg = err instanceof SyntaxError
        ? `JSON 语法错误：${err.message}`
        : err instanceof Error
          ? err.message
          : '课程校验失败';
      return { ok: false, error: msg };
    }
  }

  function handleRunPreview() {
    const compiled = compileSource();
    if (!compiled.ok) {
      setRunError(compiled.error);
      toast.error(compiled.error);
      return;
    }
    setRunError('');
    setPreviewCourse(compiled.course);
    setLastRunSnapshot(sourceJson);
    setRunSeq((n) => n + 1);
    setLastRunAt(formatTime(new Date()));
    setMobileView('preview');
    toast.success(`预览已更新（${summarizeCourse(compiled.course)}）`);
  }

  function handleSaveCourse(silent = false): UnifiedCourse | null {
    const compiled = compileSource();
    if (!compiled.ok) {
      setRunError(compiled.error);
      toast.error(compiled.error);
      return null;
    }
    const stamped: UnifiedCourse = { ...compiled.course, updatedAt: Date.now() };
    const formatted = JSON.stringify(stamped, null, 2);
    ignoreNextStorageEvent.current = true;
    upsertUnifiedCourse(stamped);
    window.dispatchEvent(new CustomEvent('agistutor:custom-courses-changed'));

    setRunError('');
    setSourceJson(formatted);
    setSavedSnapshot(formatted);
    setLastRunSnapshot(formatted);
    setPreviewCourse(stamped);
    setRunSeq((n) => n + 1);
    setLastRunAt(formatTime(new Date()));
    setIsNewRecord(false);
    setExternalSyncCourse(null);

    if (location.hash !== `#/courses/edit/${stamped.id}`) {
      history.replaceState(null, '', `#/courses/edit/${stamped.id}`);
    }
    if (!silent) toast.success(`已保存课程「${stamped.title}」`);
    return stamped;
  }

  function handleApplyTemplate(tpl: UnifiedTemplateId) {
    setMoreMenuOpen(false);
    if (isDirty && !window.confirm('切换模板会替换当前编辑器中的源码内容，确定继续吗？')) return;
    const fresh = createUnifiedTemplate(tpl);
    const nextCourse: UnifiedCourse = isNewRecord ? fresh : { ...fresh, id: activeId };
    const formatted = JSON.stringify(nextCourse, null, 2);
    setActiveId(nextCourse.id);
    setSourceJson(formatted);
    setLastRunSnapshot(formatted);
    setPreviewCourse(nextCourse);
    setRunSeq((n) => n + 1);
    setLastRunAt(formatTime(new Date()));
    setRunError('');
    toast.success(`已载入模板「${nextCourse.title}」`);
  }

  function handleInsertSnippet(kind: CourseSnippetKind) {
    setSnippetMenuOpen(false);
    const res = insertSnippetIntoCourseJson(sourceJson, kind);
    if (!res.ok) {
      setRunError(res.error);
      toast.error(res.error);
      return;
    }
    setSourceJson(res.json);
    setRunError('');
    toast.success(`${res.summary}，点击「运行预览」查看效果`);
  }

  function updateMetaField(field: 'title' | 'subtitle' | 'attribution', value: string) {
    try {
      const parsed = JSON.parse(sourceJson) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        parsed[field] = value;
        setSourceJson(JSON.stringify(parsed, null, 2));
      }
    } catch {
      toast.error('当前 JSON 语法有误，请先在「源码」中修复后再修改元信息');
    }
  }

  async function handleUploadGeoJsonLayer(file: File) {
    try {
      if (file.size > MAX_UNIFIED_PACKAGE) {
        throw new Error('GeoJSON 文件超过 2 MiB 上限。');
      }
      const raw: unknown = JSON.parse(await file.text());
      const validated = validateWgs84GeoJson(raw, 200);
      const parsed = JSON.parse(sourceJson) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('当前课程 JSON 无法解析，请先修复语法。');
      }
      const existingLayers = Array.isArray(parsed.layers) ? [...parsed.layers] : [];
      const baseName = file.name.replace(/\.(geo)?json$/i, '').slice(0, 40) || `layer-${existingLayers.length + 1}`;
      const baseId = baseName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || `layer-${existingLayers.length + 1}`;
      const used = new Set(existingLayers.map((l) => String((l as Record<string, unknown>)?.id ?? '')));
      let layerId = baseId;
      let n = 2;
      while (used.has(layerId)) layerId = `${baseId}-${n++}`;

      const built = buildSceneLayer({ id: layerId, name: baseName, data: validated });
      const savedLayer = { ...savedLayerOf(built), colorSlot: existingLayers.length };
      parsed.layers = [...existingLayers, savedLayer];
      setSourceJson(JSON.stringify(parsed, null, 2));
      setRunError('');
      toast.success(`已挂载 GeoJSON 图层「${savedLayer.name}」（${validated.features.length} 个要素），点击「运行预览」生效`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '导入 GeoJSON 图层失败';
      setRunError(msg);
      toast.error(msg);
    }
  }

  function handleRemoveLayer(layerId: string) {
    try {
      const parsed = JSON.parse(sourceJson) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
      const existingLayers = Array.isArray(parsed.layers) ? parsed.layers : [];
      parsed.layers = existingLayers.filter((l) => (l as Record<string, unknown>)?.id !== layerId);
      setSourceJson(JSON.stringify(parsed, null, 2));
      toast.success(`已移除图层 ${layerId}`);
    } catch {
      toast.error('请先修复 JSON 语法再移除图层');
    }
  }

  function handleAskAiAssist() {
    let targetId = activeId;
    let targetTitle = parsedMeta.title || '自定义课程';
    if (isNewRecord || isDirty) {
      const saved = handleSaveCourse(true);
      if (!saved) {
        toast.error('请先修复当前 JSON 错误并保存，再让 AI 助教协助修改');
        return;
      }
      targetId = saved.id;
      targetTitle = saved.title;
    }
    requestAgentAssist({
      intent: 'general',
      prompt: `我正在自定义课程工作台编辑「${targetTitle}」（ID: ${targetId}）。请先调用 get_custom_course 查看当前结构，然后帮我补充或优化章节。`,
    });
  }

  function handleExportJson() {
    setMoreMenuOpen(false);
    const compiled = compileSource();
    if (!compiled.ok) {
      setRunError(compiled.error);
      toast.error(compiled.error);
      return;
    }
    const blob = new Blob([compiled.formatted], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agistutor-course-${compiled.course.id.slice(0, 12)}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success(`已导出课程包「${compiled.course.title}」`);
  }

  function handleBackToDirectory() {
    if (isDirty && !window.confirm('当前有尚未保存的修改，确定返回自定义课程目录吗？')) return;
    location.hash = '#/courses';
  }

  async function copyToClipboard(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`已复制${label}`);
    } catch {
      toast.error(`复制${label}失败`);
    }
  }

  const splitGridStyle = focusPreview
    ? { gridTemplateColumns: '0px 0px minmax(0, 1fr)' }
    : { gridTemplateColumns: `minmax(320px, ${splitPct}%) 6px minmax(0, 1fr)` };

  return (
    <div className={`ucw-shell${isResizing ? ' is-resizing' : ''}`}>
      {/* Apple HIG Calm 3-Zone Topbar */}
      <header className="ucw-topbar">
        <div className="ucw-topbar-left">
          <button type="button" className="text-button ucw-back-btn" onClick={handleBackToDirectory}>
            ← 课程目录
          </button>
          <span className="ucw-sep" aria-hidden="true" />
          <div className="ucw-doc-identity">
            <strong className="ucw-title" title={parsedMeta.title}>{parsedMeta.title || '未命名课程'}</strong>
            <span className={`ucw-status-dot${isDirty ? ' is-dirty' : ''}`} title={isDirty ? '有未保存修改' : '已保存'}>
              <i aria-hidden="true" />
              {isDirty ? '未保存' : '已保存'}
            </span>
          </div>
        </div>

        <div className="ucw-topbar-right">
          <button
            type="button"
            className="button primary compact"
            title="校验并刷新右侧预览舞台（Ctrl/Cmd + Enter）"
            onClick={handleRunPreview}
          >
            ▶ 运行预览
          </button>
          <button
            type="button"
            className="button compact"
            title="保存课程到本机目录（Ctrl/Cmd + S）"
            onClick={() => handleSaveCourse(false)}
          >
            保存
          </button>
          <button type="button" className="button compact" onClick={handleAskAiAssist}>
            AI 协助
          </button>
          <button
            type="button"
            className={`button compact${focusPreview ? ' is-toggled' : ''}`}
            aria-pressed={focusPreview}
            title={focusPreview ? '恢复左右分栏' : '收起代码栏，专注预览'}
            onClick={() => setFocusPreview((v) => !v)}
          >
            {focusPreview ? '恢复分栏' : '专注预览'}
          </button>

          <div className="hig-menu-anchor" ref={moreMenuRef}>
            <button
              type="button"
              className="button compact hig-more-btn"
              aria-haspopup="menu"
              aria-expanded={moreMenuOpen}
              aria-label="更多课程操作"
              onClick={() => setMoreMenuOpen((v) => !v)}
            >
              ···
            </button>
            {moreMenuOpen && (
              <div className="hig-menu-popover is-right" role="menu">
                <div className="hig-menu-section-label">载入内置模板</div>
                <button type="button" role="menuitem" onClick={() => handleApplyTemplate('blank')}>
                  <strong>空白互动微课</strong>
                  <span>单节定量柱状对比骨架</span>
                </button>
                <button type="button" role="menuitem" onClick={() => handleApplyTemplate('concept-quiz')}>
                  <strong>公式 + 时间轴 + 自测</strong>
                  <span>含 NDVI 公式实验室与演化步骤轨</span>
                </button>
                <button type="button" role="menuitem" onClick={() => handleApplyTemplate('map-lab')}>
                  <strong>GeoJSON 地图 + SQL 实操</strong>
                  <span>自带示例矢量图层与 RustGIS 判题</span>
                </button>
                <div className="hig-menu-divider" role="separator" />
                <button type="button" role="menuitem" onClick={handleExportJson}>
                  <strong>导出课程包 (.json)</strong>
                  <span>单文件便携导出，支持离线分享</span>
                </button>
                {!isNewRecord && (
                  <a
                    role="menuitem"
                    href={`#/lesson/${activeId}`}
                    onClick={() => setMoreMenuOpen(false)}
                  >
                    <strong>在学生视角打开 →</strong>
                    <span>完整体验课程与全屏 RustGIS 实操</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {externalSyncCourse && (
        <div className="ucw-sync-banner" role="status">
          <span>右侧 AI 助教已更新课程「{externalSyncCourse.title}」，检测到你本地也有未保存修改。</span>
          <div className="ucw-sync-actions">
            <button
              type="button"
              className="button primary compact"
              onClick={() => {
                const nextJson = JSON.stringify(externalSyncCourse, null, 2);
                setSourceJson(nextJson);
                setSavedSnapshot(nextJson);
                setLastRunSnapshot(nextJson);
                setPreviewCourse(externalSyncCourse);
                setRunSeq((n) => n + 1);
                setLastRunAt(formatTime(new Date()));
                setExternalSyncCourse(null);
                setRunError('');
              }}
            >
              加载 AI 最新版本
            </button>
            <button type="button" className="text-button" onClick={() => setExternalSyncCourse(null)}>
              保留本地修改
            </button>
          </div>
        </div>
      )}

      <div className="ucw-mobile-switcher" role="tablist" aria-label="切换代码与预览">
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'editor'}
          className={mobileView === 'editor' ? 'is-active' : ''}
          onClick={() => setMobileView('editor')}
        >
          源码编辑
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileView === 'preview'}
          className={mobileView === 'preview' ? 'is-active' : ''}
          onClick={() => setMobileView('preview')}
        >
          运行预览 {isPreviewStale ? '•' : ''}
        </button>
      </div>

      <div
        ref={splitRef}
        className={`ucw-split is-mobile-${mobileView}${focusPreview ? ' is-focus-preview' : ''}`}
        style={splitGridStyle}
      >
        {/* Left Pane: Apple HIG Segmented Control + Progressive Disclosure */}
        <section className="ucw-editor-pane" aria-label="课程源码编辑区" hidden={focusPreview}>
          <div className="ucw-pane-head">
            <div className="hig-segmented" role="tablist" aria-label="编辑器视图切换">
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'code'}
                className={leftTab === 'code' ? 'is-active' : ''}
                onClick={() => setLeftTab('code')}
              >
                源码
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'meta'}
                className={leftTab === 'meta' ? 'is-active' : ''}
                onClick={() => setLeftTab('meta')}
              >
                元信息与图层 ({parsedMeta.layers.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={leftTab === 'sdk'}
                className={leftTab === 'sdk' ? 'is-active' : ''}
                onClick={() => setLeftTab('sdk')}
              >
                SDK 速查
              </button>
            </div>
          </div>

          {runError && (
            <div className="ucw-error-card" role="alert">
              <div className="ucw-error-card-body">
                <strong>运行校验未通过</strong>
                <p>{runError}</p>
              </div>
              <button type="button" className="text-button" aria-label="关闭错误提示" onClick={() => setRunError('')}>
                ✕
              </button>
            </div>
          )}

          {leftTab === 'code' && (
            <div className="ucw-code-wrap">
              <div className="ucw-code-toolbar">
                <div className="hig-menu-anchor" ref={snippetMenuRef}>
                  <button
                    type="button"
                    className="button compact"
                    aria-haspopup="menu"
                    aria-expanded={snippetMenuOpen}
                    onClick={() => setSnippetMenuOpen((v) => !v)}
                  >
                    + 插入模块 ▾
                  </button>
                  {snippetMenuOpen && (
                    <div className="hig-menu-popover is-left" role="menu">
                      {SNIPPET_GROUPS.map((group, gi) => (
                        <div key={group.title}>
                          {gi > 0 && <div className="hig-menu-divider" role="separator" />}
                          <div className="hig-menu-section-label">{group.title}</div>
                          {group.kinds.map((kind) => {
                            const meta = COURSE_SNIPPETS.find((s) => s.kind === kind)!;
                            return (
                              <button
                                key={kind}
                                type="button"
                                role="menuitem"
                                onClick={() => handleInsertSnippet(kind)}
                              >
                                <strong>{meta.label}</strong>
                                <span>{meta.requiresLayer ? '需先挂载 GeoJSON 图层' : '一键追加标准结构'}</span>
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    try {
                      setSourceJson(JSON.stringify(JSON.parse(sourceJson), null, 2));
                      setRunError('');
                    } catch (err) {
                      setRunError(`JSON 语法错误：${err instanceof Error ? err.message : '无法格式化'}`);
                    }
                  }}
                >
                  格式化 JSON
                </button>
              </div>

              <textarea
                className="ucw-code-editor"
                aria-label="Unified Course v3 源码 JSON 编辑器"
                spellCheck={false}
                value={sourceJson}
                onChange={(e) => setSourceJson(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    handleRunPreview();
                  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                    e.preventDefault();
                    handleSaveCourse(false);
                  } else if (e.key === 'Tab') {
                    e.preventDefault();
                    const el = e.currentTarget;
                    const start = el.selectionStart;
                    const end = el.selectionEnd;
                    const next = `${sourceJson.slice(0, start)}  ${sourceJson.slice(end)}`;
                    setSourceJson(next);
                    requestAnimationFrame(() => {
                      el.selectionStart = el.selectionEnd = start + 2;
                    });
                  }
                }}
              />

              <div className="ucw-code-footer">
                <span>{lineCount} 行 · {sizeKb} KB / 2048 KB</span>
                <span>Ctrl+Enter 运行 · Ctrl+S 保存</span>
              </div>
            </div>
          )}

          {leftTab === 'meta' && (
            <div className="ucw-meta-wrap">
              <div className="hig-inset-group">
                <div className="hig-inset-group-title">课程基本信息</div>
                <div className="ucw-meta-form">
                  <label>
                    <span>课程标题（≤100字）</span>
                    <input
                      type="text"
                      maxLength={100}
                      value={parsedMeta.title}
                      onChange={(e) => updateMetaField('title', e.currentTarget.value)}
                    />
                  </label>
                  <label>
                    <span>课程简介（≤240字）</span>
                    <input
                      type="text"
                      maxLength={240}
                      value={parsedMeta.subtitle}
                      onChange={(e) => updateMetaField('subtitle', e.currentTarget.value)}
                    />
                  </label>
                  <label>
                    <span>数据与资料说明</span>
                    <input
                      type="text"
                      maxLength={300}
                      value={parsedMeta.attribution}
                      onChange={(e) => updateMetaField('attribution', e.currentTarget.value)}
                    />
                  </label>
                </div>
              </div>

              <div className="hig-inset-group">
                <div className="ucw-layers-head">
                  <span className="hig-inset-group-title">已挂载 GeoJSON 图层（{parsedMeta.layers.length}）</span>
                  <label className="button compact">
                    + 上传本地 GeoJSON
                    <input
                      type="file"
                      accept=".geojson,.json,application/geo+json,application/json"
                      hidden
                      onChange={(e) => {
                        const file = e.currentTarget.files?.[0];
                        if (file) void handleUploadGeoJsonLayer(file);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
                {parsedMeta.layers.length === 0 ? (
                  <p className="detail-plain">
                    尚未挂载 GeoJSON 图层。上传 WGS84 GeoJSON 后即可插入 <code>map-scene</code> 或 <code>gis-lab</code>；也可点击顶部「AI 协助」直接绑定内置公共地学数据集。
                  </p>
                ) : (
                  <ul className="ucw-layer-list">
                    {parsedMeta.layers.map((layer) => (
                      <li key={layer.id}>
                        <div>
                          <strong>{layer.name}</strong>
                          <code>{layer.id}</code>
                          <span className="status-chip">{layer.data?.features?.length ?? 0} 要素</span>
                        </div>
                        <button type="button" className="text-button" onClick={() => handleRemoveLayer(layer.id)}>
                          移除
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {leftTab === 'sdk' && (
            <div className="ucw-sdk-wrap">
              <p className="detail-plain">
                AGISTutor Course SDK <code>v{AGISTutorCourseSDK.version}</code> 固化样式组件、纯数据原语与只读 API 速查（自动跟随亮/暗双主题）。
              </p>
              <div className="uni-dev-actions">
                <button
                  type="button"
                  className="button compact"
                  onClick={() => void copyToClipboard(
                    JSON.stringify(createUnifiedTemplate('concept-quiz'), null, 2),
                    'v3 最小模板 JSON',
                  )}
                >
                  复制 v3 最小模板
                </button>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => void copyToClipboard(
                    JSON.stringify(
                      AGISTutorCourseSDK.toolSchemas.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })),
                      null,
                      2,
                    ),
                    '建课工具完整 Schema',
                  )}
                >
                  复制建课工具 Schema
                </button>
              </div>
              <div className="uni-dev-sdk-grid">
                {AGISTutorCourseSDK.catalog.map((entry) => (
                  <div key={entry.id} className="uni-dev-sdk-card">
                    <div className="uni-dev-sdk-card-head">
                      <code>{entry.name}</code>
                      {entry.tag && <span className="status-chip">{entry.tag}</span>}
                    </div>
                    <p>{entry.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Draggable Split Resizer */}
        <div
          className="ucw-resizer"
          role="separator"
          aria-orientation="vertical"
          aria-label="拖拽调整代码区与预览区宽度（双击复位）"
          hidden={focusPreview}
          onPointerDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
          onDoubleClick={() => setSplitPct(42)}
        />

        {/* Right Pane: Content-First On-Demand Preview Stage */}
        <section className="ucw-preview-pane" aria-label="课程运行预览舞台">
          <div className="ucw-preview-bar">
            <span className="ucw-preview-meta">
              上次运行 {lastRunAt} · {summarizeCourse(previewCourse)}
            </span>
            {isPreviewStale ? (
              <button type="button" className="ucw-stale-pill" onClick={handleRunPreview}>
                源码已变更 · 点击运行预览 ↻
              </button>
            ) : (
              <span className="ucw-synced-pill">✓ 已同步</span>
            )}
          </div>
          <div className="ucw-preview-canvas">
            <div className="ucw-preview-stage-inner">
              <UnifiedCourseRenderer key={runSeq} course={previewCourse} preview />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
