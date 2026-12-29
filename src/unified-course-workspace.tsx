import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { CustomCourseBadge } from './achievements';
import { requestAgentAssist } from './agent-context';
import { assetUrl } from './base-url';
import { AGISTutorCourseSDK } from './course-sdk';
import { PRESET_DATASET_SPECS, type PresetDatasetId } from './course-authoring/schema';
import { COURSE_SNIPPETS, insertSnippetIntoCourseJson, type CourseSnippetKind } from './course-authoring/snippets';
import {
  convertPresetDatasetToGeoJson,
  splitGeoJsonByGeometryKind,
  validateWgs84GeoJson,
} from './course-authoring/normalize';
import { buildSceneLayer, savedLayerOf } from './scene-data';
import {
  clearUnifiedDraft,
  createUnifiedTemplate,
  MAX_UNIFIED_PACKAGE,
  readUnifiedCourses,
  readUnifiedDraft,
  renumberModules,
  saveUnifiedDraft,
  serializeUnifiedCourse,
  upsertUnifiedCourse,
  validateUnifiedCourse,
  type CourseModule,
  type UnifiedCourse,
  type UnifiedTemplateId,
} from './unified-course';
import {
  COVER_KEY,
  courseReadiness,
  flattenCoursePages,
  modulePageKey,
  PUBLISH_KEY,
  rememberLastEditedCourse,
} from './unified-course-wizard';
import { WizardBar, WizardSidebar, type NavMode } from './unified-course-wizard-nav';
import {
  CoverStageView,
  ExtrasStageView,
  ModuleStageView,
  PublishStageView,
} from './unified-course-stage-views';

type CodeDrawerTab = 'code' | 'sdk';

const NAV_COLLAPSED_PREF_KEY = 'agistutor:ucw-nav-collapsed:v1';

const SNIPPET_GROUPS: readonly { title: string; kinds: readonly CourseSnippetKind[] }[] = [
  { title: '互动原语（纯数据）', kinds: ['geo-sketch', 'formula', 'compare-matrix', 'profile-chart', 'timeline', 'bars'] },
  { title: 'GIS 地图与实操', kinds: ['map-scene', 'gis-lab'] },
  { title: '随堂测验', kinds: ['quiz'] },
];

function resolveTemplateId(raw?: string): UnifiedTemplateId {
  if (raw === 'concept-quiz' || raw === 'map-lab') return raw;
  return 'blank';
}

function clockTime(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function readCollapsedPref(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(NAV_COLLAPSED_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

function writeCollapsedPref(collapsed: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(NAV_COLLAPSED_PREF_KEY, collapsed ? '1' : '0');
    }
  } catch { /* ignore */ }
}

function cloneModuleWithFreshId(mod: CourseModule, existingIds: Set<string>): CourseModule {
  const copy = structuredClone(mod);
  const base = `${mod.id}-copy`;
  let nextId = base;
  let seq = 2;
  while (existingIds.has(nextId)) {
    nextId = `${base}-${seq++}`;
  }
  copy.id = nextId;
  if (copy.kind === 'interactive') {
    copy.chapter.id = nextId;
    copy.chapter.title = `${copy.chapter.title}（副本）`.slice(0, 40);
  } else if (copy.kind === 'map-scene') {
    copy.scene.id = nextId;
    copy.scene.label = `${copy.scene.label}（副本）`.slice(0, 60);
  } else {
    copy.stage.title = `${copy.stage.title}（副本）`.slice(0, 100);
  }
  return copy;
}

export default function UnifiedCourseWorkspace({
  courseId,
  initialTemplate,
}: {
  courseId?: string;
  initialTemplate?: string;
}) {
  const initialRecord = useMemo(() => {
    if (courseId) {
      const existing = readUnifiedCourses().find((c) => c.id === courseId);
      if (existing) return { course: existing, isNew: false };
    }
    return { course: createUnifiedTemplate(resolveTemplateId(initialTemplate)), isNew: true };
  }, [courseId, initialTemplate]);

  const [isNewRecord, setIsNewRecord] = useState(initialRecord.isNew);
  const [course, setCourseState] = useState<UnifiedCourse>(initialRecord.course);
  const [activeKey, setActiveKey] = useState<string>(COVER_KEY);

  // Save & draft status
  const [savedSnapshot, setSavedSnapshot] = useState<string>(() =>
    initialRecord.isNew ? '' : JSON.stringify(initialRecord.course),
  );
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(() =>
    initialRecord.isNew ? null : initialRecord.course.updatedAt || Date.now(),
  );
  const [recoverableDraft, setRecoverableDraft] = useState<{ savedAt: number; course: UnifiedCourse } | null>(() => {
    if (!initialRecord.isNew) return null;
    const saved = readUnifiedDraft();
    return saved && saved.course.id !== initialRecord.course.id ? saved : null;
  });
  const [externalSyncCourse, setExternalSyncCourse] = useState<UnifiedCourse | null>(null);
  const [loadingPreset, setLoadingPreset] = useState(false);

  // Responsive sidebar & drawer collapse states
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const [userCollapsed, setUserCollapsed] = useState<boolean>(readCollapsedPref);
  const [midExpanded, setMidExpanded] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);

  // Advanced Code & SDK drawer
  const [codeDrawerOpen, setCodeDrawerOpen] = useState(false);
  const [codeTab, setCodeTab] = useState<CodeDrawerTab>('code');
  const [codeText, setCodeText] = useState<string>(() => JSON.stringify(initialRecord.course, null, 2));
  const [codeDirty, setCodeDirty] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [snippetMenuOpen, setSnippetMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const courseRef = useRef(course);
  courseRef.current = course;
  const ignoreNextStorageEvent = useRef(false);
  const codeEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const snippetMenuRef = useRef<HTMLDivElement | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);

  // Document-level Undo / Redo stack (weireport pattern with 1.2s coalesceKey)
  const undoRef = useRef<UnifiedCourse[]>([]);
  const redoRef = useRef<UnifiedCourse[]>([]);
  const lastPushRef = useRef<{ key: string; at: number } | null>(null);

  const commitCourse = useCallback(
    (updater: UnifiedCourse | ((prev: UnifiedCourse) => UnifiedCourse), coalesceKey?: string) => {
      const prev = courseRef.current;
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (next === prev) return;
      const now = Date.now();
      const last = lastPushRef.current;
      const merged = Boolean(coalesceKey && last && last.key === coalesceKey && now - last.at < 1200);
      if (!merged) {
        undoRef.current.push(prev);
        if (undoRef.current.length > 60) undoRef.current.shift();
        redoRef.current = [];
      }
      lastPushRef.current = coalesceKey ? { key: coalesceKey, at: now } : null;
      setCourseState(next);
    },
    [],
  );

  const stepHistory = useCallback((dir: 'undo' | 'redo') => {
    const from = dir === 'undo' ? undoRef.current : redoRef.current;
    const to = dir === 'undo' ? redoRef.current : undoRef.current;
    const target = from.pop();
    if (!target) return false;
    to.push(courseRef.current);
    if (to.length > 60) to.shift();
    lastPushRef.current = null;
    setCourseState(target);
    toast(dir === 'undo' ? '已撤回上一步修改' : '已重做修改', { duration: 1500 });
    return true;
  }, []);

  // Keep JSON drawer text synced when drawer is closed or not being hand-edited
  useEffect(() => {
    if (!codeDirty) {
      setCodeText(JSON.stringify(course, null, 2));
    }
  }, [course, codeDirty]);

  // Track viewport width for adaptive sidebar collapse
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Observe global right-hand AI drawer so our left sidebar smartly shrinks to mini rail
  useEffect(() => {
    const checkAiDrawer = () => {
      setAiDrawerOpen(Boolean(document.querySelector('.compact-agent-drawer')));
    };
    checkAiDrawer();
    const observer = new MutationObserver(checkAiDrawer);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Close popovers on outside click / Escape
  useEffect(() => {
    if (!snippetMenuOpen && !moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (snippetMenuOpen && snippetMenuRef.current && !snippetMenuRef.current.contains(target)) {
        setSnippetMenuOpen(false);
      }
      if (moreMenuOpen && moreMenuRef.current && !moreMenuRef.current.contains(target)) {
        setMoreMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSnippetMenuOpen(false);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [snippetMenuOpen, moreMenuOpen]);

  // Flatten wizard pages & resolve current index safely
  const pages = useMemo(() => flattenCoursePages(course), [course]);
  const currentIndex = useMemo(() => {
    const idx = pages.findIndex((p) => p.key === activeKey);
    return idx >= 0 ? idx : 0;
  }, [pages, activeKey]);
  const currentPage = pages[currentIndex] ?? pages[0];
  const readiness = useMemo(() => courseReadiness(course), [course]);

  // Effective sidebar mode (3-state responsive + automatic avoidance for right drawers)
  const navMode: NavMode = useMemo(() => {
    if (viewportWidth < 960) return 'drawer';
    if (codeDrawerOpen || aiDrawerOpen) return 'rail';
    if (viewportWidth < 1200) return midExpanded ? 'expanded' : 'rail';
    return userCollapsed ? 'rail' : 'expanded';
  }, [viewportWidth, userCollapsed, midExpanded, codeDrawerOpen, aiDrawerOpen]);

  const toggleSidebar = useCallback(() => {
    if (viewportWidth < 960) {
      setDrawerOpen((v) => !v);
    } else if (viewportWidth < 1200) {
      setMidExpanded((v) => !v);
    } else {
      const next = !userCollapsed;
      setUserCollapsed(next);
      writeCollapsedPref(next);
    }
  }, [viewportWidth, userCollapsed]);

  // Compute remaining stage width so ModuleStageView only enables split when spacious
  const navWidthPx = navMode === 'expanded' ? 232 : navMode === 'rail' ? 54 : 0;
  const rightDrawerPx = codeDrawerOpen ? Math.min(480, viewportWidth * 0.42) : aiDrawerOpen ? 400 : 0;
  const stageWidthPx = Math.max(320, viewportWidth - navWidthPx - rightDrawerPx);
  const allowModuleSplit = stageWidthPx >= 980;

  const serializedCourse = useMemo(() => JSON.stringify(course), [course]);
  const isDirty = serializedCourse !== savedSnapshot;

  // Report teaching context to global right-hand AI Assistant
  useEffect(() => {
    AGISTutorCourseSDK.api.reportTeachingContext({
      courseId: course.id,
      courseTitle: course.title || '未命名自定义课程',
      chapterTitle: `${isNewRecord ? '建课向导（新建）' : '建课向导'} · ${currentPage?.label ?? '封面'}`,
      summary: `当前处于分阶段建课向导「${currentPage?.label ?? ''}」，共 ${course.modules.length} 节、${course.layers.length} 个图层、${course.quiz.length} 道自测题。`,
    });
  }, [course.id, course.title, course.modules.length, course.layers.length, course.quiz.length, isNewRecord, currentPage?.label]);

  // Persist save helper
  const saveCourseNow = useCallback((silent = false, targetCourse?: UnifiedCourse): UnifiedCourse | null => {
    const source = targetCourse ?? courseRef.current;
    try {
      const validated = validateUnifiedCourse(source, source.id);
      const stamped: UnifiedCourse = {
        ...validated,
        modules: renumberModules(validated.modules),
        updatedAt: Date.now(),
      };
      // Verify 2 MiB package bound
      serializeUnifiedCourse(stamped);
      ignoreNextStorageEvent.current = true;
      upsertUnifiedCourse(stamped);
      rememberLastEditedCourse(stamped.id);
      clearUnifiedDraft();
      window.dispatchEvent(new CustomEvent('agistutor:custom-courses-changed'));

      setCourseState(stamped);
      setSavedSnapshot(JSON.stringify(stamped));
      setLastSavedAt(stamped.updatedAt);
      setIsNewRecord(false);
      setRecoverableDraft(null);
      setExternalSyncCourse(null);

      if (location.hash !== `#/courses/edit/${stamped.id}`) {
        history.replaceState(null, '', `#/courses/edit/${stamped.id}`);
      }
      if (!silent) toast.success(`已保存课程「${stamped.title}」`);
      return stamped;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '课程校验未通过，无法保存';
      toast.error(msg);
      return null;
    }
  }, []);

  // Auto-save: drafts for new courses, silent auto-save for already-saved courses
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      if (isNewRecord) {
        saveUnifiedDraft(courseRef.current);
      } else {
        saveCourseNow(true);
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [serializedCourse, isDirty, isNewRecord, saveCourseNow]);

  // Warn before closing tab if unsaved
  useEffect(() => {
    if (!isDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // Global keyboard shortcuts: Ctrl+Z / Ctrl+Y / Ctrl+S
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveCourseNow(false);
        return;
      }
      // Keep native textarea undo when editing raw JSON inside the advanced code drawer
      if (document.activeElement === codeEditorRef.current) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key.toLowerCase() === 'z' || e.key.toLowerCase() === 'y')) {
        e.preventDefault();
        const isRedo = e.key.toLowerCase() === 'y' || e.shiftKey;
        stepHistory(isRedo ? 'redo' : 'undo');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveCourseNow, stepHistory]);

  // Live-sync when right-hand AI assistant edits this course
  useEffect(() => {
    const onCoursesChanged = () => {
      if (ignoreNextStorageEvent.current) {
        ignoreNextStorageEvent.current = false;
        return;
      }
      const updated = readUnifiedCourses().find((c) => c.id === courseRef.current.id);
      if (!updated) return;
      if (JSON.stringify(updated) === JSON.stringify(courseRef.current)) return;
      if (!isDirty) {
        setCourseState(updated);
        setSavedSnapshot(JSON.stringify(updated));
        setLastSavedAt(updated.updatedAt);
        toast.success('已自动同步右侧 AI 助教对本课的修改');
      } else {
        setExternalSyncCourse(updated);
      }
    };
    window.addEventListener('agistutor:custom-courses-changed', onCoursesChanged);
    return () => window.removeEventListener('agistutor:custom-courses-changed', onCoursesChanged);
  }, [isDirty]);

  /* ---------------- Course Mutation Helpers ---------------- */

  function handlePatchMeta(
    patch: Partial<Pick<UnifiedCourse, 'title' | 'subtitle' | 'attribution'>>,
    coalesceKey?: string,
  ) {
    commitCourse((prev) => ({ ...prev, ...patch }), coalesceKey);
  }

  function handlePatchBadge(patch: Partial<CustomCourseBadge> | null) {
    commitCourse((prev) => {
      if (patch === null) {
        const next = { ...prev };
        delete next.badge;
        return next;
      }
      const merged: CustomCourseBadge = {
        title: prev.badge?.title ?? prev.title.slice(0, 16),
        ...(prev.badge ?? {}),
        ...patch,
      };
      if (!merged.title.trim()) {
        const next = { ...prev };
        delete next.badge;
        return next;
      }
      return { ...prev, badge: merged };
    });
  }

  function appendGeoJsonBuckets(
    baseId: string,
    baseName: string,
    validated: ReturnType<typeof validateWgs84GeoJson>,
  ): { addedNames: string[]; totalFeatures: number } {
    const existingLayers = [...courseRef.current.layers];
    const used = new Set(existingLayers.map((l) => l.id));
    const buckets = splitGeoJsonByGeometryKind(validated);
    if (!buckets.length) {
      throw new Error('未在 GeoJSON 中识别到有效点、线或面要素。');
    }

    const addedNames: string[] = [];
    let totalFeatures = 0;
    const nextLayers = [...existingLayers];

    for (const bucket of buckets) {
      const rawId = buckets.length > 1 ? `${baseId}-${bucket.suffix}` : baseId;
      let layerId = rawId;
      let n = 2;
      while (used.has(layerId)) layerId = `${rawId}-${n++}`;
      used.add(layerId);

      const layerName = buckets.length > 1 ? `${baseName}（${bucket.labelSuffix}）` : baseName;
      const built = buildSceneLayer({ id: layerId, name: layerName, data: bucket.data });
      const savedLayer = { ...savedLayerOf(built), colorSlot: nextLayers.length };
      nextLayers.push(savedLayer);
      addedNames.push(layerName);
      totalFeatures += bucket.data.features.length;
    }

    commitCourse((prev) => ({ ...prev, layers: nextLayers }));
    return { addedNames, totalFeatures };
  }

  async function handleUploadGeoJson(file: File) {
    try {
      if (file.size > MAX_UNIFIED_PACKAGE) throw new Error('GeoJSON 文件超过 2 MiB 上限。');
      const raw: unknown = JSON.parse(await file.text());
      const validated = validateWgs84GeoJson(raw, 200);
      const baseName = file.name.replace(/\.(geo)?json$/i, '').slice(0, 40) || 'custom-layer';
      const baseId = baseName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-|-$/g, '') || 'custom-layer';
      const { addedNames, totalFeatures } = appendGeoJsonBuckets(baseId, baseName, validated);
      const msg = addedNames.length > 1
        ? `检测到混合几何，已自动拆分为 ${addedNames.length} 个图层（共 ${totalFeatures} 要素）`
        : `已挂载图层「${addedNames[0]}」（${totalFeatures} 个要素）`;
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入 GeoJSON 图层失败');
    }
  }

  async function handleAttachPreset(presetId: PresetDatasetId, where: string, maxFeatures: number) {
    const spec = PRESET_DATASET_SPECS.find((s) => s.id === presetId);
    if (!spec) return;
    setLoadingPreset(true);
    try {
      const resp = await fetch(assetUrl(spec.path));
      if (!resp.ok) throw new Error(`读取内置数据集失败（HTTP ${resp.status}）`);
      const raw: unknown = await resp.json();
      const collection = convertPresetDatasetToGeoJson(presetId, raw, {
        where: where.trim() || undefined,
        maxFeatures,
      });
      const validated = validateWgs84GeoJson(collection, 100);
      const { addedNames, totalFeatures } = appendGeoJsonBuckets(spec.id, spec.label, validated);
      const msg = addedNames.length > 1
        ? `已挂载内置数据集并自动拆分为 ${addedNames.length} 个图层（共 ${totalFeatures} 要素）`
        : `已挂载内置数据集「${addedNames[0]}」（${totalFeatures} 个要素）`;
      toast.success(msg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '挂载内置数据集失败');
    } finally {
      setLoadingPreset(false);
    }
  }

  function handleRemoveLayer(layerId: string) {
    commitCourse((prev) => ({
      ...prev,
      layers: prev.layers.filter((l) => l.id !== layerId),
    }));
    toast.success(`已移除图层 ${layerId}`);
  }

  function handleAddModule(kind: CourseSnippetKind) {
    const res = insertSnippetIntoCourseJson(JSON.stringify(courseRef.current), kind);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    try {
      const parsed = validateUnifiedCourse(JSON.parse(res.json), courseRef.current.id);
      const normalized: UnifiedCourse = { ...parsed, modules: renumberModules(parsed.modules) };
      commitCourse(normalized);
      const lastMod = normalized.modules[normalized.modules.length - 1];
      if (kind !== 'quiz' && lastMod) {
        setActiveKey(modulePageKey(lastMod.id));
      }
      toast.success(res.summary);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '追加章节失败');
    }
  }

  function handleMoveModule(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || from >= course.modules.length || to >= course.modules.length) return;
    commitCourse((prev) => {
      const nextMods = [...prev.modules];
      const [picked] = nextMods.splice(from, 1);
      nextMods.splice(to, 0, picked);
      return { ...prev, modules: renumberModules(nextMods) };
    });
  }

  function handleDuplicateModule(index: number) {
    const existingIds = new Set(course.modules.map((m) => m.id));
    const dup = cloneModuleWithFreshId(course.modules[index], existingIds);
    commitCourse((prev) => {
      const nextMods = [...prev.modules];
      nextMods.splice(index + 1, 0, dup);
      return { ...prev, modules: renumberModules(nextMods) };
    });
    setActiveKey(modulePageKey(dup.id));
    toast.success('已复制当前章节');
  }

  function handleDeleteModule(index: number) {
    if (course.modules.length <= 1) return;
    const nextMods = renumberModules(course.modules.filter((_, i) => i !== index));
    commitCourse((prev) => ({ ...prev, modules: nextMods }));
    const fallback = nextMods[Math.min(index, nextMods.length - 1)];
    if (fallback) setActiveKey(modulePageKey(fallback.id));
    toast.success('已删除该章节');
  }

  /* ---------------- Advanced Code Drawer Actions ---------------- */

  function applyCodeDrawerJson() {
    try {
      const raw: unknown = JSON.parse(codeText);
      const validated = validateUnifiedCourse(raw, course.id);
      const normalized: UnifiedCourse = { ...validated, modules: renumberModules(validated.modules) };
      commitCourse(normalized);
      setCodeError('');
      setCodeDirty(false);
      toast.success(`已应用源码改动（共 ${normalized.modules.length} 节）`);
    } catch (err) {
      const msg = err instanceof SyntaxError
        ? `JSON 语法错误：${err.message}`
        : err instanceof Error
          ? err.message
          : '课程结构校验失败';
      setCodeError(msg);
      toast.error(msg);
    }
  }

  function locateCodeError(errorMsg: string) {
    let offset = 0;
    const posMatch = /position\s+(\d+)/i.exec(errorMsg);
    const lineMatch = /line\s+(\d+)/i.exec(errorMsg);
    if (posMatch) {
      offset = Math.max(0, Math.min(codeText.length, Number(posMatch[1])));
    } else if (lineMatch) {
      const targetLine = Math.max(1, Number(lineMatch[1]));
      const lines = codeText.split('\n');
      for (let i = 0; i < Math.min(targetLine - 1, lines.length); i++) {
        offset += lines[i].length + 1;
      }
    }
    const lineStart = codeText.lastIndexOf('\n', Math.max(0, offset - 1)) + 1;
    const rawEnd = codeText.indexOf('\n', offset);
    const lineEnd = rawEnd === -1 ? codeText.length : rawEnd;

    requestAnimationFrame(() => {
      const el = codeEditorRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(lineStart, lineEnd);
      const lineIdx = codeText.slice(0, lineStart).split('\n').length - 1;
      el.scrollTop = Math.max(0, lineIdx * 20 - 80);
    });
  }

  function handleInsertSnippetInCode(kind: CourseSnippetKind) {
    setSnippetMenuOpen(false);
    const res = insertSnippetIntoCourseJson(codeText, kind);
    if (!res.ok) {
      setCodeError(res.error);
      toast.error(res.error);
      return;
    }
    setCodeText(res.json);
    setCodeDirty(true);
    setCodeError('');
    toast.success(`${res.summary}，点击「▶ 应用源码」生效`);
  }

  function handleApplyTemplate(tpl: UnifiedTemplateId) {
    setMoreMenuOpen(false);
    if (isDirty && !window.confirm('切换模板会替换当前课程内容，确定继续吗？')) return;
    const fresh = createUnifiedTemplate(tpl);
    const nextCourse: UnifiedCourse = isNewRecord ? fresh : { ...fresh, id: course.id };
    commitCourse(nextCourse);
    setActiveKey(COVER_KEY);
    setCodeDirty(false);
    setCodeError('');
    toast.success(`已载入模板「${nextCourse.title}」`);
  }

  function handleExportJson() {
    setMoreMenuOpen(false);
    try {
      const validated = validateUnifiedCourse(course, course.id);
      const formatted = serializeUnifiedCourse({ ...validated, modules: renumberModules(validated.modules) });
      const blob = new Blob([formatted], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `agistutor-course-${validated.id.slice(0, 12)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(`已导出课程包「${validated.title}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败');
    }
  }

  function handleAskAiAssist() {
    let target = course;
    if (isNewRecord || isDirty) {
      const saved = saveCourseNow(true);
      if (!saved) return;
      target = saved;
    }
    requestAgentAssist({
      intent: 'general',
      prompt: `我正在自定义课程工作台编辑「${target.title}」（ID: ${target.id}）。请先调用 get_custom_course 查看当前结构，然后帮我补充或优化章节。`,
    });
  }

  function handleBackToDirectory() {
    if (isNewRecord && isDirty && !window.confirm('当前新建课程尚未保存到目录，确定返回吗？（草稿已自动暂存）')) {
      return;
    }
    if (!isNewRecord && isDirty) {
      saveCourseNow(true);
    }
    location.hash = '#/courses';
  }

  function handleFinishAndOpenStudent() {
    const saved = saveCourseNow(false);
    if (saved) {
      location.hash = `#/lesson/${saved.id}`;
    }
  }

  async function copyToClipboard(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`已复制${label}`);
    } catch {
      toast.error(`复制${label}失败`);
    }
  }

  const savePillText = isNewRecord
    ? (isDirty ? '新建草稿' : '未保存')
    : isDirty
      ? '待保存…'
      : lastSavedAt
        ? `已保存 ${clockTime(lastSavedAt)}`
        : '已保存';

  return (
    <div className="ucw-shell ucw-wizard-shell">
      {/* Calm Single-Row Topbar (weireport inspired) */}
      <header className="ucw-topbar">
        <div className="ucw-topbar-left">
          <button type="button" className="text-button ucw-back-btn" onClick={handleBackToDirectory}>
            ← 目录
          </button>
          <button
            type="button"
            className="ucw-nav-toggle-btn"
            aria-label={navMode === 'drawer' ? '打开步骤导航' : navMode === 'rail' ? '展开步骤边栏' : '收起步骤边栏'}
            title={navMode === 'drawer' ? '打开步骤导航' : navMode === 'rail' ? '展开步骤边栏' : '收起步骤边栏'}
            onClick={toggleSidebar}
          >
            {navMode === 'drawer' ? '☰' : '◧'}
          </button>
          <span className="ucw-sep" aria-hidden="true" />
          <div className="ucw-doc-identity">
            <strong className="ucw-title" title={course.title}>{course.title || '未命名课程'}</strong>
            <span className="ucw-progress-meta">
              {readiness.doneModules}/{readiness.totalModules} 节就绪
            </span>
            <button
              type="button"
              className={`ucw-status-dot ucw-save-pill${isDirty ? ' is-dirty' : ''}`}
              title="点击立刻保存（Ctrl+S）"
              onClick={() => saveCourseNow(false)}
            >
              <i aria-hidden="true" />
              {savePillText}
            </button>
          </div>
        </div>

        <div className="ucw-topbar-right">
          <button type="button" className="button compact" onClick={handleAskAiAssist}>
            AI 协助
          </button>
          <button
            type="button"
            className={`button compact${codeDrawerOpen ? ' is-toggled' : ''}`}
            aria-expanded={codeDrawerOpen}
            onClick={() => {
              setCodeDrawerOpen((v) => {
                const next = !v;
                if (next && !codeDirty) {
                  setCodeText(JSON.stringify(courseRef.current, null, 2));
                }
                return next;
              });
            }}
          >
            {'</> 源码'}
          </button>
          <button
            type="button"
            className="button primary compact"
            title="保存课程（Ctrl+S）"
            onClick={() => saveCourseNow(false)}
          >
            保存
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
                <div className="hig-menu-section-label">载入起步模板</div>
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
                  <a role="menuitem" href={`#/lesson/${course.id}`} onClick={() => setMoreMenuOpen(false)}>
                    <strong>在学生视角打开 →</strong>
                    <span>完整体验课程与全屏 RustGIS 实操</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Optional Non-Blocking Banners */}
      {recoverableDraft && (
        <div className="ucw-sync-banner" role="status">
          <span>
            发现上次未保存的新建草稿「{recoverableDraft.course.title}」（{clockTime(recoverableDraft.savedAt)}），是否恢复？
          </span>
          <div className="ucw-sync-actions">
            <button
              type="button"
              className="button primary compact"
              onClick={() => {
                commitCourse(recoverableDraft.course);
                setRecoverableDraft(null);
                setActiveKey(COVER_KEY);
                toast.success(`已恢复草稿「${recoverableDraft.course.title}」`);
              }}
            >
              恢复草稿
            </button>
            <button
              type="button"
              className="text-button"
              onClick={() => {
                clearUnifiedDraft();
                setRecoverableDraft(null);
              }}
            >
              忽略
            </button>
          </div>
        </div>
      )}

      {externalSyncCourse && (
        <div className="ucw-sync-banner" role="status">
          <span>右侧 AI 助教已更新课程「{externalSyncCourse.title}」，是否加载最新版本？</span>
          <div className="ucw-sync-actions">
            <button
              type="button"
              className="button primary compact"
              onClick={() => {
                setCourseState(externalSyncCourse);
                setSavedSnapshot(JSON.stringify(externalSyncCourse));
                setLastSavedAt(externalSyncCourse.updatedAt);
                setExternalSyncCourse(null);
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

      {/* Main Wizard Body: Collapsible Left Nav + Focused Stage + Optional Right Code Drawer */}
      <div className="ucw-wizard-body">
        <WizardSidebar
          mode={navMode}
          drawerOpen={drawerOpen}
          pages={pages}
          activeKey={currentPage.key}
          quizCount={course.quiz.length}
          glossaryCount={course.glossary.length}
          hasLayers={course.layers.length > 0}
          onSelectKey={setActiveKey}
          onToggleCollapse={toggleSidebar}
          onCloseDrawer={() => setDrawerOpen(false)}
          onAddModule={handleAddModule}
          onMoveModule={handleMoveModule}
          onDeleteModule={handleDeleteModule}
        />

        <main className="ucw-stage" aria-label={`当前阶段：${currentPage.label}`}>
          {currentPage.kind === 'cover' && (
            <CoverStageView
              course={course}
              loadingPreset={loadingPreset}
              onPatchMeta={handlePatchMeta}
              onPatchBadge={handlePatchBadge}
              onUploadGeoJson={(f) => void handleUploadGeoJson(f)}
              onAttachPreset={(pid, where, max) => void handleAttachPreset(pid, where, max)}
              onRemoveLayer={handleRemoveLayer}
            />
          )}

          {currentPage.kind === 'module' && (
            <ModuleStageView
              course={course}
              moduleIndex={currentPage.moduleIndex}
              allowSplit={allowModuleSplit}
              onPatchModule={(updater, coalesceKey) => {
                commitCourse((prev) => ({
                  ...prev,
                  modules: prev.modules.map((m, idx) =>
                    idx === currentPage.moduleIndex ? updater(structuredClone(m)) : m,
                  ),
                }), coalesceKey);
              }}
              onDuplicateModule={() => handleDuplicateModule(currentPage.moduleIndex)}
              onDeleteModule={() => handleDeleteModule(currentPage.moduleIndex)}
              onOpenCodeDrawer={() => {
                setCodeTab('code');
                setCodeDrawerOpen(true);
              }}
            />
          )}

          {currentPage.kind === 'extras' && (
            <ExtrasStageView
              course={course}
              onChangeQuiz={(nextQuiz, coalesceKey) => {
                commitCourse((prev) => ({
                  ...prev,
                  quiz: nextQuiz,
                  sections: { ...(prev.sections ?? {}), showQuiz: nextQuiz.length > 0 },
                }), coalesceKey);
              }}
              onChangeGlossary={(nextGlossary, coalesceKey) => {
                commitCourse((prev) => ({
                  ...prev,
                  glossary: nextGlossary,
                  sections: { ...(prev.sections ?? {}), showGlossary: nextGlossary.length > 0 },
                }), coalesceKey);
              }}
            />
          )}

          {currentPage.kind === 'publish' && (
            <PublishStageView
              course={course}
              onSaveAndOpenStudent={handleFinishAndOpenStudent}
              onExportJson={handleExportJson}
            />
          )}
        </main>

        {/* On-Demand Advanced Code & SDK Drawer */}
        {codeDrawerOpen && (
          <aside className="ucw-code-drawer" aria-label="高级 JSON 源码与 SDK 速查">
            <div className="ucw-code-drawer-head">
              <div className="hig-segmented ucw-compact-seg" role="tablist" aria-label="开发者抽屉切换">
                <button
                  type="button"
                  role="tab"
                  aria-selected={codeTab === 'code'}
                  className={codeTab === 'code' ? 'is-active' : ''}
                  onClick={() => setCodeTab('code')}
                >
                  JSON 源码
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={codeTab === 'sdk'}
                  className={codeTab === 'sdk' ? 'is-active' : ''}
                  onClick={() => setCodeTab('sdk')}
                >
                  SDK 速查
                </button>
              </div>
              <button
                type="button"
                className="text-button"
                aria-label="关闭源码抽屉"
                onClick={() => setCodeDrawerOpen(false)}
              >
                ✕
              </button>
            </div>

            {codeError && (
              <div className="ucw-error-card" role="alert">
                <div className="ucw-error-card-body">
                  <strong>源码校验未通过</strong>
                  <p>{codeError}</p>
                </div>
                <div className="ucw-error-card-actions">
                  <button type="button" className="button compact" onClick={() => locateCodeError(codeError)}>
                    定位问题 →
                  </button>
                  <button type="button" className="text-button" aria-label="关闭错误提示" onClick={() => setCodeError('')}>
                    ✕
                  </button>
                </div>
              </div>
            )}

            {codeTab === 'code' ? (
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
                                  onClick={() => handleInsertSnippetInCode(kind)}
                                >
                                  <strong>{meta.label}</strong>
                                  <span>{meta.requiresLayer ? '需先在第 1 步挂载图层' : '追加标准 JSON 片段'}</span>
                                </button>
                              );
                            })}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="ucw-code-toolbar-right">
                    {codeDirty && (
                      <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                          setCodeText(JSON.stringify(courseRef.current, null, 2));
                          setCodeDirty(false);
                          setCodeError('');
                        }}
                      >
                        还原
                      </button>
                    )}
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => {
                        try {
                          setCodeText(JSON.stringify(JSON.parse(codeText), null, 2));
                          setCodeError('');
                        } catch (err) {
                          setCodeError(`JSON 语法错误：${err instanceof Error ? err.message : '无法格式化'}`);
                        }
                      }}
                    >
                      格式化
                    </button>
                    <button
                      type="button"
                      className="button primary compact"
                      onClick={applyCodeDrawerJson}
                    >
                      ▶ 应用源码
                    </button>
                  </div>
                </div>

                <textarea
                  ref={codeEditorRef}
                  className="ucw-code-editor"
                  aria-label="Unified Course v3 源码 JSON 编辑器"
                  spellCheck={false}
                  value={codeText}
                  onChange={(e) => {
                    setCodeText(e.currentTarget.value);
                    setCodeDirty(true);
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      applyCodeDrawerJson();
                    } else if (e.key === 'Tab') {
                      e.preventDefault();
                      const el = e.currentTarget;
                      const start = el.selectionStart;
                      const end = el.selectionEnd;
                      const next = `${codeText.slice(0, start)}  ${codeText.slice(end)}`;
                      setCodeText(next);
                      setCodeDirty(true);
                      requestAnimationFrame(() => {
                        el.selectionStart = el.selectionEnd = start + 2;
                      });
                    }
                  }}
                />

                <div className="ucw-code-footer">
                  <span>{codeDirty ? '源码有未应用改动' : '✓ 与向导同步'}</span>
                  <span>Ctrl+Enter 应用</span>
                </div>
              </div>
            ) : (
              <div className="ucw-sdk-wrap">
                <p className="detail-plain">
                  AGISTutor Course SDK <code>v{AGISTutorCourseSDK.version}</code> 固化样式组件、纯数据原语与只读 API 速查。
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
                    复制 v3 模板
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
                      '建课工具 Schema',
                    )}
                  >
                    复制工具 Schema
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
          </aside>
        )}
      </div>

      {/* Persistent Bottom WizardBar (weireport pattern) */}
      <WizardBar
        index={currentIndex}
        total={pages.length}
        label={currentPage.kind === 'module' ? `${currentPage.code} · ${currentPage.label}` : currentPage.label}
        filled={currentPage.filled}
        isLast={currentPage.key === PUBLISH_KEY}
        onHome={handleBackToDirectory}
        onPrev={() => {
          if (currentIndex > 0) setActiveKey(pages[currentIndex - 1].key);
        }}
        onNext={() => {
          if (currentIndex < pages.length - 1) setActiveKey(pages[currentIndex + 1].key);
        }}
        onFinish={handleFinishAndOpenStudent}
      />
    </div>
  );
}
