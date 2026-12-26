/**
 * Unified Course v3 (`schemaVersion: 3, kind: 'unified-course'`).
 * Combines interactive workbench modules, real GeoJSON MapLibre scenes,
 * RustGIS WASM lab stages, quizzes, and glossaries into a single portable schema.
 * Fully backward-compatible with v1 GeoJSON courses, v2 Workbench courses,
 * and Studio `.recipe.json` exports.
 */

import type { CustomCourseBadge } from './achievements.ts';
import {
  courseConfigToJson,
  importCourse,
  MAX_PACKAGE,
  readCourses as readLegacyV1Courses,
  validateCourseConfig,
  type CourseConfig,
  type CustomCourse,
  type Stage,
} from './custom-course.ts';
import { checkSceneRefs, parseScenes } from './scene-config.ts';
import { buildSceneLayer, findFeature, savedLayerOf } from './scene-data.ts';
import type { LessonScene, SavedLayer, SceneLayer } from './scene-types.ts';
import {
  isWorkbenchCourseJson,
  readWorkbenchCourses as readLegacyV2Courses,
  validateWorkbenchCourse,
  workbenchChapterFromStudioRecipe,
  type WorkbenchChapter,
  type WorkbenchCourse,
  type WorkbenchQuizItem,
  type WorkbenchSections,
} from './workbench-course.ts';
import type { StudioRecipe } from './agent/recipe-store.ts';

export type CourseModule =
  | { kind: 'interactive'; id: string; code: string; chapter: WorkbenchChapter }
  | { kind: 'map-scene'; id: string; code: string; scene: LessonScene }
  | { kind: 'gis-lab'; id: string; code: string; stage: Stage };

export type UnifiedCourse = {
  schemaVersion: 3;
  kind: 'unified-course';
  id: string;
  title: string;
  subtitle: string;
  attribution: string;
  updatedAt: number;
  layers: SavedLayer[];
  modules: CourseModule[];
  quiz: WorkbenchQuizItem[];
  glossary: { term: string; detail: string }[];
  sections?: WorkbenchSections;
  badge?: CustomCourseBadge;
};

export const UNIFIED_STORAGE_KEY = 'agistutor:unified-courses:v3';
export const UNIFIED_DRAFT_KEY = 'agistutor:unified-course-draft:v3';
export const MAX_UNIFIED_PACKAGE = MAX_PACKAGE; // 2 MiB
export const MAX_UNIFIED_MODULES = 12;

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label}格式无效，应为对象。`);
  }
  return value as Record<string, unknown>;
}

function asText(value: unknown, label: string, max = 600, allowEmpty = false): string {
  if (typeof value !== 'string') throw new Error(`${label}应为文本。`);
  const trimmed = value.trim();
  if (!allowEmpty && !trimmed) throw new Error(`${label}不能为空。`);
  return trimmed.slice(0, max);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function isUnifiedCourseJson(raw: unknown): boolean {
  return Boolean(
    raw && typeof raw === 'object' && !Array.isArray(raw)
    && (raw as Record<string, unknown>).kind === 'unified-course'
    && (raw as Record<string, unknown>).schemaVersion === 3,
  );
}

export function isStudioRecipeJson(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  return typeof obj.title === 'string' && Array.isArray(obj.steps) && obj.steps.length > 0 && !obj.schemaVersion && !obj.version;
}

export function renumberModules(modules: readonly CourseModule[]): CourseModule[] {
  return modules.map((mod, idx) => {
    const code = String(idx + 1).padStart(2, '0');
    if (mod.kind === 'interactive') {
      return { ...mod, code, chapter: { ...mod.chapter, code } };
    }
    return { ...mod, code };
  });
}

export function moduleTitle(mod: CourseModule): string {
  if (mod.kind === 'interactive') return mod.chapter.title || '互动章节';
  if (mod.kind === 'map-scene') return mod.scene.label || mod.scene.title || '地图讲解';
  return mod.stage.title || 'GIS 实操';
}

/** Validate a Unified Course v3 JSON payload and return a normalized UnifiedCourse. */
export function validateUnifiedCourse(raw: unknown, keepId?: string): UnifiedCourse {
  const obj = asRecord(raw, '统一课程');
  if (obj.schemaVersion !== 3 || obj.kind !== 'unified-course') {
    throw new Error('统一课程需包含 schemaVersion: 3 与 kind: "unified-course"。');
  }
  const title = asText(obj.title, '课程标题', 100);
  const subtitle = typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 240) : '';
  const attribution = typeof obj.attribution === 'string' ? obj.attribution.trim().slice(0, 300) : '';
  const updatedAt = typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
    ? obj.updatedAt
    : Date.now();

  // Validate optional shared GeoJSON layers
  const rawLayers = Array.isArray(obj.layers) ? obj.layers.slice(0, 32) : [];
  const layers: SavedLayer[] = [];
  const sceneLayers: SceneLayer[] = [];
  const layerIds = new Set<string>();
  for (let i = 0; i < rawLayers.length; i++) {
    const lyr = asRecord(rawLayers[i], `图层 ${i + 1}`);
    const lid = asText(lyr.id, `图层 ${i + 1} ID`, 80);
    const lname = asText(lyr.name, `图层 ${i + 1} 名称`, 80);
    if (layerIds.has(lid)) throw new Error(`图层 ID「${lid}」重复。`);
    const built = buildSceneLayer({ id: lid, name: lname, data: lyr.data });
    const colorSlot = typeof lyr.colorSlot === 'number' && Number.isInteger(lyr.colorSlot) && lyr.colorSlot >= 0
      ? lyr.colorSlot
      : i;
    layers.push({ ...savedLayerOf(built), colorSlot });
    sceneLayers.push(built);
    layerIds.add(lid);
  }
  const layerMap = new Map(sceneLayers.map((l) => [l.id, l]));

  if (!Array.isArray(obj.modules) || obj.modules.length === 0) {
    throw new Error('课程至少需要 1 个教学章节。');
  }

  const modules: CourseModule[] = obj.modules.slice(0, MAX_UNIFIED_MODULES).map((entry, idx) => {
    const m = asRecord(entry, `第 ${idx + 1} 节`);
    const kind = m.kind;
    const code = String(idx + 1).padStart(2, '0');
    const modId = typeof m.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 64) : `mod-${idx + 1}`;

    if (kind === 'interactive') {
      const proxyWb = validateWorkbenchCourse({
        schemaVersion: 2,
        kind: 'workbench',
        title,
        chapters: [m.chapter],
        quiz: [],
        glossary: [],
      });
      const chapter = { ...proxyWb.chapters[0], code };
      return { kind: 'interactive', id: modId, code, chapter };
    }

    if (kind === 'map-scene') {
      const parsedScenes = parseScenes([m.scene], layerIds);
      const scene = parsedScenes[0];
      const refErrors = checkSceneRefs([scene], sceneLayers);
      if (refErrors.length) throw new Error(refErrors[0]);
      return { kind: 'map-scene', id: modId, code, scene };
    }

    if (kind === 'gis-lab') {
      if (!layers.length) {
        throw new Error(`第 ${idx + 1} 节为 GIS 实操关卡，需至少包含 1 个 GeoJSON 图层。`);
      }
      const st = asRecord(m.stage, `第 ${idx + 1} 节实操关卡`);
      const { reviewSceneId: _ignoredReviewScene, ...stageRest } = st;
      const stageRaw = {
        ...stageRest,
        hints: Array.isArray(st.hints) ? st.hints : Array.isArray(st.steps) ? st.steps : [],
      };
      // Validate via v1 course config validator for complete structural parity
      const proxyV1 = validateCourseConfig({
        version: 1,
        title,
        attribution,
        layers: layers.map((l) => ({ id: l.id, name: l.name, data: l.data, colorSlot: l.colorSlot })),
        scenes: [],
        stages: [stageRaw],
      });
      const stage = proxyV1.stages[0];
      if (stage.attributeQuery) {
        const qLayer = layerMap.get(stage.attributeQuery.layerId);
        if (!qLayer || stage.attributeQuery.expectedFeatureIds.some((fid) => !findFeature(qLayer, fid))) {
          throw new Error(`「${stage.title}」的预期对象不在查询图层中。`);
        }
      }
      return { kind: 'gis-lab', id: modId, code, stage };
    }

    throw new Error(`第 ${idx + 1} 节模块类型不支持（需为 interactive / map-scene / gis-lab）。`);
  });

  // Validate quiz & glossary via v2 validator
  const proxyExtras = validateWorkbenchCourse({
    schemaVersion: 2,
    kind: 'workbench',
    title,
    chapters: [{
      id: '__placeholder',
      title: 'placeholder',
      question: 'placeholder',
      states: [{ id: 's1', title: 's1', conclusion: 'c', visual: { kind: 'bars', unit: '', items: [] } }],
    }],
    quiz: Array.isArray(obj.quiz) ? obj.quiz : [],
    glossary: Array.isArray(obj.glossary) ? obj.glossary : [],
    sections: obj.sections,
  });

  const resolvedId = keepId
    ?? (typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 80) : crypto.randomUUID());

  return {
    schemaVersion: 3,
    kind: 'unified-course',
    id: resolvedId,
    title,
    subtitle,
    attribution,
    updatedAt,
    layers,
    modules: renumberModules(modules),
    quiz: proxyExtras.quiz,
    glossary: proxyExtras.glossary,
    ...(proxyExtras.sections ? { sections: proxyExtras.sections } : {}),
    ...(obj.badge && typeof obj.badge === 'object' ? { badge: obj.badge as CustomCourseBadge } : {}),
  };
}

/** Migrate a legacy v1 GeoJSON CustomCourse into Unified Course v3. */
export function migrateV1ToUnified(v1: CustomCourse, freshId = false): UnifiedCourse {
  const modules: CourseModule[] = [];
  for (const scene of v1.scenes) {
    modules.push({
      kind: 'map-scene',
      id: `scene-${scene.id}`,
      code: String(modules.length + 1).padStart(2, '0'),
      scene: cloneJson(scene),
    });
  }
  for (let i = 0; i < v1.stages.length; i++) {
    modules.push({
      kind: 'gis-lab',
      id: `lab-${i + 1}`,
      code: String(modules.length + 1).padStart(2, '0'),
      stage: cloneJson(v1.stages[i]),
    });
  }
  return {
    schemaVersion: 3,
    kind: 'unified-course',
    id: freshId ? crypto.randomUUID() : v1.id,
    title: v1.title,
    subtitle: `${v1.layers.length} 个 GeoJSON 图层 · ${v1.scenes.length} 步地图讲解 · ${v1.stages.length} 关实操`,
    attribution: v1.attribution,
    updatedAt: Date.now(),
    layers: cloneJson(v1.layers),
    modules: renumberModules(modules),
    quiz: [],
    glossary: [],
    ...(v1.badge ? { badge: cloneJson(v1.badge) } : {}),
  };
}

/** Migrate a legacy v2 WorkbenchCourse into Unified Course v3. */
export function migrateV2ToUnified(v2: WorkbenchCourse, freshId = false): UnifiedCourse {
  const modules: CourseModule[] = v2.chapters.map((ch, idx) => ({
    kind: 'interactive',
    id: ch.id || `ch-${idx + 1}`,
    code: String(idx + 1).padStart(2, '0'),
    chapter: cloneJson(ch),
  }));
  return {
    schemaVersion: 3,
    kind: 'unified-course',
    id: freshId ? crypto.randomUUID() : v2.id,
    title: v2.title,
    subtitle: v2.subtitle,
    attribution: v2.attribution,
    updatedAt: Date.now(),
    layers: [],
    modules: renumberModules(modules),
    quiz: cloneJson(v2.quiz),
    glossary: cloneJson(v2.glossary),
    ...(v2.sections ? { sections: { ...v2.sections } } : {}),
  };
}

/** Build a Unified Course v3 draft directly from a Studio Recipe (zero LLM token cost). */
export function unifiedCourseFromStudioRecipe(recipe: Pick<StudioRecipe, 'title' | 'prompt' | 'steps' | 'layerNames'>): UnifiedCourse {
  const chapter = workbenchChapterFromStudioRecipe(recipe, 0);
  const layerHint = recipe.layerNames.length ? `涉及图层：${recipe.layerNames.join('、')}。` : '';
  return {
    schemaVersion: 3,
    kind: 'unified-course',
    id: crypto.randomUUID(),
    title: recipe.title.slice(0, 80) || 'Studio 空间分析微课',
    subtitle: `${layerHint}由 Studio 空间分析配方自动生成的交互式微课，可继续补充问题、GeoJSON 图层与随堂测验。`,
    attribution: '基于 AGISTutor Studio 空间分析配方整理',
    updatedAt: Date.now(),
    layers: [],
    modules: [
      {
        kind: 'interactive',
        id: chapter.id,
        code: '01',
        chapter,
      },
    ],
    quiz: [
      {
        id: `q-${Date.now().toString(36)}`,
        prompt: `在完成「${recipe.title.slice(0, 30)}」时，最关键的前置空间操作是什么？`,
        choices: [
          { id: 'a', label: recipe.steps[0]?.title || '数据检查与图层筛选' },
          { id: 'b', label: '跳过数据检查直接导出图片' },
        ],
        answer: 'a',
        explain: recipe.steps[0]?.teachingNote || recipe.steps[0]?.summary || '规范的空间分析流程应先确认图层与属性条件，再执行制图与导出。',
        chapterId: chapter.id,
      },
    ],
    glossary: [],
    sections: { showQuiz: true, showGlossary: false },
  };
}

/**
 * Universal package parser: accepts Unified v3, Legacy Workbench v2,
 * Legacy GeoJSON v1, or Studio `.recipe.json` and returns a normalized UnifiedCourse.
 */
export function parseAnyCoursePackage(raw: unknown, freshId = true): {
  course: UnifiedCourse;
  sourceFormat: 'v3' | 'v2' | 'v1' | 'studio-recipe';
} {
  if (isUnifiedCourseJson(raw)) {
    return {
      course: validateUnifiedCourse(raw, freshId ? crypto.randomUUID() : undefined),
      sourceFormat: 'v3',
    };
  }
  if (isWorkbenchCourseJson(raw)) {
    const wb = validateWorkbenchCourse(raw, freshId ? crypto.randomUUID() : undefined);
    return { course: migrateV2ToUnified(wb, false), sourceFormat: 'v2' };
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && (raw as Record<string, unknown>).version === 1) {
    const v1 = importCourse(raw, new Map());
    return { course: migrateV1ToUnified(v1, false), sourceFormat: 'v1' };
  }
  if (isStudioRecipeJson(raw)) {
    const obj = raw as Record<string, unknown>;
    const course = unifiedCourseFromStudioRecipe({
      title: String(obj.title ?? 'Studio 空间分析微课'),
      prompt: typeof obj.prompt === 'string' ? obj.prompt : '',
      steps: obj.steps as StudioRecipe['steps'],
      layerNames: Array.isArray(obj.layerNames) ? obj.layerNames.map(String) : [],
    });
    return { course, sourceFormat: 'studio-recipe' };
  }
  throw new Error('无法识别的课程包格式（支持统一课程 v3、工作台课 v2、GeoJSON 课 v1 或 Studio 配方 .json）。');
}

/** Convert a UnifiedCourse (or its lab stages) into a v1 CustomCourse view for the RustGIS Lab runner. */
export function unifiedToLabCourse(course: UnifiedCourse): CustomCourse {
  const scenes: LessonScene[] = [];
  const stages: Stage[] = [];
  for (const mod of course.modules) {
    if (mod.kind === 'map-scene') scenes.push(mod.scene);
    else if (mod.kind === 'gis-lab') stages.push(mod.stage);
  }
  return {
    id: course.id,
    title: course.title,
    attribution: course.attribution,
    layers: course.layers,
    scenes,
    stages,
    ...(course.badge ? { badge: course.badge } : {}),
  };
}

/** Serialize UnifiedCourse to JSON string and verify size <= 2 MiB. */
export function serializeUnifiedCourse(course: UnifiedCourse): string {
  const json = JSON.stringify(course, null, 2);
  if (new Blob([json]).size > MAX_UNIFIED_PACKAGE) {
    throw new Error('课程包超过 2 MiB 上限，请精简图片或 GeoJSON 要素数量后再保存/导出。');
  }
  return json;
}

export function cloneUnifiedCourse(course: UnifiedCourse, asCopy = false): UnifiedCourse {
  const copy = cloneJson(course);
  if (!asCopy) return copy;
  const suffix = '（副本）';
  const base = copy.title.length + suffix.length > 100
    ? copy.title.slice(0, 100 - suffix.length)
    : copy.title;
  return {
    ...copy,
    id: crypto.randomUUID(),
    title: `${base}${suffix}`,
    updatedAt: Date.now(),
  };
}

/* ------------------------------ Storage CRUD ------------------------------ */

function canUseStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function';
  } catch {
    return false;
  }
}

export function readUnifiedCourses(): UnifiedCourse[] {
  if (!canUseStorage()) return [];
  const result: UnifiedCourse[] = [];
  const seen = new Set<string>();

  try {
    const raw = localStorage.getItem(UNIFIED_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          try {
            const valid = validateUnifiedCourse(item);
            if (!seen.has(valid.id)) {
              seen.add(valid.id);
              result.push(valid);
            }
          } catch { /* skip corrupt record */ }
        }
      }
    }
  } catch { /* ignore */ }

  // Merge legacy v2 workbench courses and v1 GeoJSON courses non-destructively
  for (const wb of readLegacyV2Courses()) {
    if (!seen.has(wb.id)) {
      seen.add(wb.id);
      result.push(migrateV2ToUnified(wb, false));
    }
  }
  for (const v1 of readLegacyV1Courses()) {
    if (!seen.has(v1.id)) {
      seen.add(v1.id);
      result.push(migrateV1ToUnified(v1, false));
    }
  }

  return result;
}

function readOnlyV3Stored(): UnifiedCourse[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(UNIFIED_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry) => {
      try { return [validateUnifiedCourse(entry)]; } catch { return []; }
    });
  } catch {
    return [];
  }
}

export function saveUnifiedCourses(courses: UnifiedCourse[]): void {
  if (!canUseStorage()) return;
  localStorage.setItem(UNIFIED_STORAGE_KEY, JSON.stringify(courses));
}

export function upsertUnifiedCourse(course: UnifiedCourse): UnifiedCourse[] {
  const stamped: UnifiedCourse = { ...course, updatedAt: Date.now() };
  const existing = readOnlyV3Stored();
  const idx = existing.findIndex((item) => item.id === stamped.id);
  const next = idx >= 0
    ? existing.map((item, at) => (at === idx ? stamped : item))
    : [stamped, ...existing];
  saveUnifiedCourses(next);
  return readUnifiedCourses();
}

export function removeUnifiedCourse(id: string): UnifiedCourse[] {
  if (!canUseStorage()) return [];
  const nextV3 = readOnlyV3Stored().filter((item) => item.id !== id);
  saveUnifiedCourses(nextV3);
  // Also prune matching legacy v1/v2 records so deleted courses stay deleted
  try {
    const v2 = readLegacyV2Courses().filter((item) => item.id !== id);
    localStorage.setItem('agistutor:workbench-courses:v1', JSON.stringify(v2));
  } catch { /* ignore */ }
  try {
    const v1 = readLegacyV1Courses().filter((item) => item.id !== id);
    localStorage.setItem('agistutor:custom-courses:v1', JSON.stringify(v1));
  } catch { /* ignore */ }
  return readUnifiedCourses();
}

/* ----------------------------- Auto-Draft Slot ---------------------------- */

export function saveUnifiedDraft(course: UnifiedCourse): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(UNIFIED_DRAFT_KEY, JSON.stringify({ savedAt: Date.now(), course }));
  } catch { /* ignore quota exceeded for draft */ }
}

export function readUnifiedDraft(): { savedAt: number; course: UnifiedCourse } | null {
  if (!canUseStorage()) return null;
  try {
    const raw = localStorage.getItem(UNIFIED_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; course?: unknown };
    if (!parsed?.course) return null;
    const course = validateUnifiedCourse(parsed.course);
    return { savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(), course };
  } catch {
    return null;
  }
}

export function clearUnifiedDraft(): void {
  if (!canUseStorage()) return;
  try {
    localStorage.removeItem(UNIFIED_DRAFT_KEY);
  } catch { /* ignore */ }
}

/* ---------------------------- Scenario Templates -------------------------- */

export type UnifiedTemplateId = 'blank' | 'concept-quiz' | 'map-lab';

export function createUnifiedTemplate(template: UnifiedTemplateId): UnifiedCourse {
  const id = crypto.randomUUID();
  const now = Date.now();

  if (template === 'blank') {
    return {
      schemaVersion: 3,
      kind: 'unified-course',
      id,
      title: '未命名地理微课',
      subtitle: '自由组合互动展品、GeoJSON 地图讲解、RustGIS 实操关卡与随堂测验。',
      attribution: '教师自建教学内容',
      updatedAt: now,
      layers: [],
      modules: [
        {
          kind: 'interactive',
          id: 'mod-1',
          code: '01',
          chapter: {
            id: 'mod-1',
            code: '01',
            title: '核心对比',
            exhibitTitle: '定量对比展品',
            exhibitMeta: '柱状图 · 状态对比',
            question: '对比不同区域的关键指标，最显著的空间差异是什么？',
            missionPrompt: '点击下方按钮切换不同对比维度。',
            control: {
              kind: 'buttons',
              label: '切换维度',
              options: [
                { id: 'dim-a', label: '指标 A' },
                { id: 'dim-b', label: '指标 B' },
              ],
            },
            states: [
              {
                id: 'dim-a',
                title: '维度 A 的核心规律',
                tag: '基准对照',
                conclusion: '用 1–2 句话总结学生观察图表后应得出的地理结论。',
                metrics: [
                  { label: '最高值', value: '85' },
                  { label: '均值', value: '52' },
                ],
                visual: {
                  kind: 'bars',
                  unit: '%',
                  items: [
                    { label: '区域甲', value: 85, accent: true },
                    { label: '区域乙', value: 52 },
                    { label: '区域丙', value: 28 },
                  ],
                },
              },
              {
                id: 'dim-b',
                title: '维度 B 的对比特征',
                tag: '补充观察',
                conclusion: '切换选项后，左侧柱状图与右侧结论同步更新。',
                metrics: [
                  { label: '最高值', value: '72' },
                  { label: '均值', value: '48' },
                ],
                visual: {
                  kind: 'bars',
                  unit: '%',
                  items: [
                    { label: '区域甲', value: 40 },
                    { label: '区域乙', value: 72, accent: true },
                    { label: '区域丙', value: 32 },
                  ],
                },
              },
            ],
          },
        },
      ],
      quiz: [],
      glossary: [],
      sections: { showQuiz: true, showGlossary: false },
    };
  }

  if (template === 'concept-quiz') {
    return {
      schemaVersion: 3,
      kind: 'unified-course',
      id,
      title: '概念互动与公式微课',
      subtitle: '包含交互公式实验室、演化时间轴与随堂测验，适合零数据快速备课。',
      attribution: '教师自建教学内容',
      updatedAt: now,
      layers: [],
      modules: [
        {
          kind: 'interactive',
          id: 'mod-formula',
          code: '01',
          chapter: {
            id: 'mod-formula',
            code: '01',
            title: '公式实验室',
            exhibitTitle: 'NDVI 植被指数实时探索',
            exhibitMeta: '多滑条 · 实时求值',
            question: '近红外（nir）与红光（red）反射率如何共同决定 NDVI 数值？',
            states: [
              {
                id: 'ndvi-lab',
                title: '健康植被在近红外波段强反射、红光波段强吸收',
                tag: '遥感指数',
                conclusion: '拖动滑条调节两个波段反射率，观察 NDVI 在 -1 到 +1 之间的变化规律。',
                metrics: [
                  { label: '健康植被', value: '0.6 – 0.9' },
                  { label: '裸土 / 水体', value: '< 0.2' },
                ],
                visual: {
                  kind: 'formula',
                  expression: '(nir - red) / (nir + red)',
                  resultLabel: '归一化植被指数 NDVI',
                  minResult: -1,
                  maxResult: 1,
                  params: [
                    { id: 'p1', name: 'nir', label: '近红外反射率', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.65 },
                    { id: 'p2', name: 'red', label: '红光反射率', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.15 },
                  ],
                },
              },
            ],
          },
        },
        {
          kind: 'interactive',
          id: 'mod-timeline',
          code: '02',
          chapter: {
            id: 'mod-timeline',
            code: '02',
            title: '分析步骤',
            exhibitTitle: '遥感监测标准流程',
            exhibitMeta: '演化轨道 · 步骤拆解',
            question: '从原始影像到专题成果图，每一步解决了什么问题？',
            states: [
              {
                id: 'rs-flow',
                title: '三步完成地表植被遥感监测',
                tag: '流程拆解',
                conclusion: '点击左侧节点逐一查看预处理、指数计算与分级制图要点。',
                metrics: [{ label: '流程阶段', value: '3 步' }],
                visual: {
                  kind: 'timeline',
                  steps: [
                    { id: 's1', tag: '步骤 01', title: '辐射与大气校正', detail: '消除传感器误差与大气散射干扰，还原真实地表反射率。', metric: '预处理' },
                    { id: 's2', tag: '步骤 02', title: '波段运算提取 NDVI', detail: '利用近红外与红光波段归一化差值突出绿色植被覆盖。', metric: '指数计算' },
                    { id: 's3', tag: '步骤 03', title: '分级设色与专题制图', detail: '按阈值划分高/中/低覆盖等级，配图例与比例尺成图。', metric: '专题输出' },
                  ],
                },
              },
            ],
          },
        },
      ],
      quiz: [
        {
          id: 'q-ndvi',
          prompt: '当某地物近红外反射率显著高于红光反射率时，其 NDVI 最可能对应哪种地类？',
          choices: [
            { id: 'a', label: '长势良好的绿色植被' },
            { id: 'b', label: '深层清澈水体' },
            { id: 'c', label: '干燥沥青路面' },
          ],
          answer: 'a',
          explain: '健康植物叶绿素强烈吸收红光、细胞海绵组织强烈反射近红外光，因此 NDVI 接近 0.6–0.9。',
          chapterId: 'mod-formula',
        },
      ],
      glossary: [
        { term: 'NDVI（归一化植被指数）', detail: '公式为 (NIR - Red) / (NIR + Red)，取值 [-1, 1]，广泛用于监测植被长势与覆盖度。' },
      ],
      sections: { showQuiz: true, showGlossary: true },
    };
  }

  // map-lab: starter with a tiny built-in sample GeoJSON layer so teacher can immediately preview MapLibre + SQL lab
  const sampleLayer: SavedLayer = savedLayerOf(buildSceneLayer({
    id: 'sample-points',
    name: '校园观测点（示例）',
    data: {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', id: 'pt-1', properties: { name: '教学楼观测点', score: 92, category: '核心区' }, geometry: { type: 'Point', coordinates: [116.310, 39.992] } },
        { type: 'Feature', id: 'pt-2', properties: { name: '图书馆观测点', score: 86, category: '核心区' }, geometry: { type: 'Point', coordinates: [116.314, 39.994] } },
        { type: 'Feature', id: 'pt-3', properties: { name: '南门观测点', score: 58, category: '边缘区' }, geometry: { type: 'Point', coordinates: [116.312, 39.988] } },
      ],
    },
  }));
  sampleLayer.colorSlot = 0;

  return {
    schemaVersion: 3,
    kind: 'unified-course',
    id,
    title: 'GeoJSON 地图与实操微课',
    subtitle: '自带示例矢量图层，可替换为自己的 GeoJSON 数据，结合地图讲解与 RustGIS SQL 自动判题。',
    attribution: '教学用示例数据，可替换为自有 GeoJSON',
    updatedAt: now,
    layers: [sampleLayer],
    modules: [
      {
        kind: 'map-scene',
        id: 'mod-map-1',
        code: '01',
        scene: {
          id: 'scene-1',
          label: '空间分布',
          title: '观察观测点空间分布与属性表',
          body: '先在地图上浏览各观测点的空间位置，点击底部属性表行即可自动定位高亮。',
          question: '高分观测点（score >= 80）主要集中在哪个片区？',
          map: {
            layers: [{ id: sampleLayer.id, visible: true }],
            focus: [{ layerId: sampleLayer.id, featureId: 'pt-1' }],
            labels: [{ feature: { layerId: sampleLayer.id, featureId: 'pt-1' }, field: 'name' }],
          },
          table: {
            layerId: sampleLayer.id,
            featureIds: ['pt-1', 'pt-2', 'pt-3'],
            fields: ['name', 'category', 'score'],
          },
          transition: 'smooth',
        },
      },
      {
        kind: 'gis-lab',
        id: 'mod-lab-1',
        code: '02',
        stage: {
          title: '按属性筛选高分观测点',
          body: '进入 RustGIS 工作台，使用「按属性选择」筛选出 score >= 80 的观测点，完成后点击检查结果。',
          steps: [
            '点击任务栏中的「打开按属性查询」。',
            '在查询条件中输入 score >= 80 并执行选择。',
            '确认地图上高亮 2 个点后，点击「检查选择结果」。',
          ],
          layers: [{ id: sampleLayer.id, visible: true }],
          attributeQuery: {
            layerId: sampleLayer.id,
            where: 'score >= 80',
            expectedFeatureIds: ['pt-1', 'pt-2'],
          },
        },
      },
    ],
    quiz: [],
    glossary: [],
    sections: { showQuiz: true, showGlossary: false },
  };
}

/** Export helper for backward compatibility when constructing CourseConfig from UnifiedCourse. */
export function unifiedToCourseConfigJson(course: UnifiedCourse) {
  const labCourse = unifiedToLabCourse(course);
  const cfg: CourseConfig = {
    title: labCourse.title,
    attribution: labCourse.attribution,
    layers: labCourse.layers.map((l) => ({ id: l.id, name: l.name, data: l.data, colorSlot: l.colorSlot })),
    scenes: labCourse.scenes,
    stages: labCourse.stages,
  };
  return courseConfigToJson(cfg);
}

/**
 * Lightweight zero-eval local SQL WHERE predicate matcher for authoring convenience.
 * Lets teachers click "Auto-select matching features" after typing a WHERE clause
 * (supports =, !=, <>, >, >=, <, <=, LIKE, AND, OR with numeric or single-quoted string literals).
 */
export function evaluateSimpleWhere(
  props: Record<string, unknown>,
  where: string,
): boolean {
  const trimmed = where.trim();
  if (!trimmed) return false;

  const orParts = trimmed.split(/\s+OR\s+/i);
  return orParts.some((orClause) => {
    const andParts = orClause.split(/\s+AND\s+/i);
    return andParts.every((cond) => {
      const m = /^\s*["`]?([a-zA-Z0-9_\u4e00-\u9fff-]+)["`]?\s*(=|!=|<>|>=|<=|>|<|LIKE)\s*(.+?)\s*$/i.exec(cond);
      if (!m) return false;
      const [, field, rawOp, rawVal] = m;
      const op = rawOp.toUpperCase();
      const actual = props[field];
      if (actual === undefined || actual === null) return false;

      const strMatch = /^'(.*)'$/.exec(rawVal) ?? /^"(.*)"$/.exec(rawVal);
      if (strMatch) {
        const expectedStr = strMatch[1];
        const actualStr = String(actual);
        if (op === '=') return actualStr === expectedStr;
        if (op === '!=' || op === '<>') return actualStr !== expectedStr;
        if (op === 'LIKE') {
          const escaped = expectedStr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.');
          return new RegExp(`^${escaped}$`, 'i').test(actualStr);
        }
        return false;
      }

      const expectedNum = Number(rawVal);
      const actualNum = typeof actual === 'number' ? actual : Number(actual);
      if (!Number.isFinite(expectedNum) || !Number.isFinite(actualNum)) return false;
      if (op === '=') return actualNum === expectedNum;
      if (op === '!=' || op === '<>') return actualNum !== expectedNum;
      if (op === '>') return actualNum > expectedNum;
      if (op === '>=') return actualNum >= expectedNum;
      if (op === '<') return actualNum < expectedNum;
      if (op === '<=') return actualNum <= expectedNum;
      return false;
    });
  });
}
