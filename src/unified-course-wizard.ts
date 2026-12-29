import { evaluateSimpleWhere, moduleTitle, type CourseModule, type UnifiedCourse } from './unified-course.ts';

export type WizardPage =
  | {
      kind: 'cover';
      key: 'cover';
      code: string;
      label: string;
      filled: boolean;
    }
  | {
      kind: 'module';
      key: string;
      moduleIndex: number;
      moduleId: string;
      code: string;
      moduleKind: CourseModule['kind'];
      label: string;
      filled: boolean;
    }
  | {
      kind: 'extras';
      key: 'extras';
      code: string;
      label: string;
      filled: boolean;
    }
  | {
      kind: 'publish';
      key: 'publish';
      code: string;
      label: string;
      filled: boolean;
    };

export const COVER_KEY = 'cover';
export const EXTRAS_KEY = 'extras';
export const PUBLISH_KEY = 'publish';
export const LAST_EDITED_COURSE_KEY = 'agistutor:last-edited-course:v1';

export function modulePageKey(moduleId: string): string {
  return `mod:${moduleId}`;
}

export function isModuleFilled(mod: CourseModule): boolean {
  if (mod.kind === 'interactive') {
    const ch = mod.chapter;
    const st = ch.states[0];
    return Boolean(ch.title.trim() && ch.question.trim() && st?.title.trim() && st?.conclusion.trim());
  }
  if (mod.kind === 'map-scene') {
    return Boolean(mod.scene.title.trim() && mod.scene.body.trim() && mod.scene.map.layers.some((l) => l.visible));
  }
  return Boolean(mod.stage.title.trim() && mod.stage.body.trim() && mod.stage.steps.length > 0);
}

/**
 * Flatten a UnifiedCourse v3 into linear wizard pages:
 * Cover & Data -> Module 01..NN -> Quiz & Glossary -> Preview & Publish.
 */
export function flattenCoursePages(course: UnifiedCourse): WizardPage[] {
  const pages: WizardPage[] = [
    {
      kind: 'cover',
      key: COVER_KEY,
      code: '封面',
      label: '课程封面与数据',
      filled: Boolean(course.title.trim() && course.title.trim() !== '未命名地理微课'),
    },
  ];

  course.modules.forEach((mod, idx) => {
    pages.push({
      kind: 'module',
      key: modulePageKey(mod.id),
      moduleIndex: idx,
      moduleId: mod.id,
      code: mod.code,
      moduleKind: mod.kind,
      label: moduleTitle(mod),
      filled: isModuleFilled(mod),
    });
  });

  pages.push({
    kind: 'extras',
    key: EXTRAS_KEY,
    code: '自测',
    label: '自测与速查',
    filled: course.quiz.length > 0 || course.glossary.length > 0,
  });

  const allModulesReady = course.modules.length > 0 && course.modules.every(isModuleFilled);
  pages.push({
    kind: 'publish',
    key: PUBLISH_KEY,
    code: '发布',
    label: '预览与发布',
    filled: allModulesReady && Boolean(course.title.trim()),
  });

  return pages;
}

export interface ReadinessCheckItem {
  id: string;
  ok: boolean;
  tone: 'ok' | 'warn' | 'info';
  text: string;
}

export interface CourseReadiness {
  doneModules: number;
  totalModules: number;
  donePages: number;
  totalPages: number;
  checks: ReadinessCheckItem[];
}

export function courseReadiness(course: UnifiedCourse): CourseReadiness {
  const doneModules = course.modules.filter(isModuleFilled).length;
  const totalModules = course.modules.length;
  const mapCount = course.modules.filter((m) => m.kind === 'map-scene').length;
  const labMods = course.modules.filter((m): m is Extract<CourseModule, { kind: 'gis-lab' }> => m.kind === 'gis-lab');

  const checks: ReadinessCheckItem[] = [
    {
      id: 'title',
      ok: Boolean(course.title.trim()),
      tone: course.title.trim() ? 'ok' : 'warn',
      text: course.title.trim() ? `课程标题已填写（${course.title.trim().slice(0, 20)}${course.title.trim().length > 20 ? '…' : ''}）` : '请补充课程标题',
    },
    {
      id: 'modules',
      ok: doneModules === totalModules && totalModules > 0,
      tone: doneModules === totalModules && totalModules > 0 ? 'ok' : 'warn',
      text: `教学章节已完善 ${doneModules} / ${totalModules} 节`,
    },
  ];

  if (mapCount > 0 || labMods.length > 0 || course.layers.length > 0) {
    checks.push({
      id: 'layers',
      ok: course.layers.length > 0,
      tone: course.layers.length > 0 ? 'ok' : 'warn',
      text: course.layers.length > 0
        ? `已挂载 ${course.layers.length} 个 GeoJSON 图层（供 ${mapCount} 节地图 + ${labMods.length} 关实操）`
        : '包含地图或实操节，但尚未挂载 GeoJSON 图层',
    });
  }

  // Verify SQL lab match health
  for (const lab of labMods) {
    const aq = lab.stage.attributeQuery;
    if (!aq) continue;
    const layer = course.layers.find((l) => l.id === aq.layerId);
    const hits = layer
      ? (layer.data?.features ?? []).filter((f) => evaluateSimpleWhere(f.properties ?? {}, aq.where)).length
      : 0;
    checks.push({
      id: `sql:${lab.id}`,
      ok: hits > 0,
      tone: hits > 0 ? 'ok' : 'warn',
      text: hits > 0
        ? `第 ${lab.code} 节 SQL 判题有效（命中 ${hits} 个要素）`
        : `第 ${lab.code} 节 SQL 条件「${aq.where || '空'}」当前命中 0 个要素`,
    });
  }

  checks.push({
    id: 'extras',
    ok: course.quiz.length > 0 || course.glossary.length > 0,
    tone: course.quiz.length > 0 || course.glossary.length > 0 ? 'ok' : 'info',
    text: course.quiz.length > 0 || course.glossary.length > 0
      ? `随堂自测 ${course.quiz.length} 题 · 概念速查 ${course.glossary.length} 条`
      : '未添加自测与术语（可选项，随时可补充）',
  });

  const pages = flattenCoursePages(course);
  const donePages = pages.filter((p) => p.kind !== 'publish' && p.filled).length;
  const totalPages = Math.max(1, pages.length - 1);

  return { doneModules, totalModules, donePages, totalPages, checks };
}

export function rememberLastEditedCourse(courseId: string): void {
  try {
    if (typeof localStorage !== 'undefined' && courseId.trim()) {
      localStorage.setItem(LAST_EDITED_COURSE_KEY, courseId.trim());
    }
  } catch { /* ignore */ }
}

export function readLastEditedCourseId(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const val = localStorage.getItem(LAST_EDITED_COURSE_KEY);
    return val && val.trim() ? val.trim() : null;
  } catch {
    return null;
  }
}

export function clearLastEditedCourse(courseId?: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!courseId || localStorage.getItem(LAST_EDITED_COURSE_KEY) === courseId) {
      localStorage.removeItem(LAST_EDITED_COURSE_KEY);
    }
  } catch { /* ignore */ }
}
