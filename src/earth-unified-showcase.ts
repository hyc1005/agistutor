import { findBuiltinShowcaseCourse, EARTH_SHOWCASE_ID } from './earth-custom-showcase.ts';
import { earthWorkbenchShowcase } from './earth-workbench-showcase.ts';
import { renumberModules, type CourseModule, type UnifiedCourse } from './unified-course.ts';

export const EARTH_UNIFIED_SHOWCASE_ID = 'showcase-earth-unified';

let cachedUnifiedShowcase: UnifiedCourse | null = null;

/**
 * Official Unified Course v3 Showcase:
 * Combines interactive Earth Science workbench modules, a real GeoJSON MapLibre scene
 * (PB2002 plate boundaries + USGS earthquakes), a RustGIS SQL auto-graded lab stage,
 * and an interactive quiz + glossary in one cohesive lesson.
 */
export function getEarthUnifiedShowcase(): UnifiedCourse {
  if (cachedUnifiedShowcase) return cachedUnifiedShowcase;

  const geoCourse = findBuiltinShowcaseCourse(EARTH_SHOWCASE_ID);
  const wbChapters = earthWorkbenchShowcase.chapters;

  const modules: CourseModule[] = [];

  // 01: Interactive segmented buttons — Plate boundary cross-sections
  if (wbChapters[0]) {
    modules.push({
      kind: 'interactive',
      id: 'uni-plate-regimes',
      code: '01',
      chapter: structuredClone(wbChapters[0]),
    });
  }

  // 02: Interactive tactile slider — Earthquake depth & Wadati-Benioff zone
  if (wbChapters[1]) {
    modules.push({
      kind: 'interactive',
      id: 'uni-quake-depth',
      code: '02',
      chapter: structuredClone(wbChapters[1]),
    });
  }

  // 03: Real GeoJSON MapLibre scene — West Pacific subduction & deep quakes
  if (geoCourse && geoCourse.scenes.length > 0) {
    const pickedScene = geoCourse.scenes[1] ?? geoCourse.scenes[0];
    modules.push({
      kind: 'map-scene',
      id: 'uni-real-map',
      code: '03',
      scene: structuredClone(pickedScene),
    });
  }

  // 04: Real RustGIS WASM SQL auto-check lab — Filter deep earthquakes (depth_km >= 300)
  if (geoCourse && geoCourse.stages.length > 0) {
    const sqlStage = geoCourse.stages.find((s) => s.attributeQuery) ?? geoCourse.stages[0];
    modules.push({
      kind: 'gis-lab',
      id: 'uni-sql-lab',
      code: '04',
      stage: structuredClone(sqlStage),
    });
  }

  cachedUnifiedShowcase = {
    schemaVersion: 3,
    kind: 'unified-course',
    id: EARTH_UNIFIED_SHOWCASE_ID,
    title: '地球科学概论 · 板块构造、深震地图与 SQL 实操（官方综合样板）',
    subtitle: '一门课完整示范 AGISTutor 统一课程能力：互动剖面 + 滑条探索 + 真实 GeoJSON 地图讲解 + RustGIS SQL 自动判题 + 随堂自测。',
    attribution: '基于 Bird (2003) PB2002 全球板块边界与 USGS 2025 M≥5.0 地震目录构建，支持一键复制改写与导出分享。',
    updatedAt: 1766707200000,
    layers: geoCourse ? structuredClone(geoCourse.layers) : [],
    modules: renumberModules(modules),
    quiz: structuredClone(earthWorkbenchShowcase.quiz.slice(0, 3)).map((q, idx) => ({
      ...q,
      chapterId: idx === 0 ? 'uni-plate-regimes' : 'uni-quake-depth',
    })),
    glossary: structuredClone(earthWorkbenchShowcase.glossary.slice(0, 4)),
    sections: { showQuiz: true, showGlossary: true },
  };

  return cachedUnifiedShowcase;
}

export function findBuiltinUnifiedShowcase(id: string): UnifiedCourse | null {
  if (id === EARTH_UNIFIED_SHOWCASE_ID) return getEarthUnifiedShowcase();
  return null;
}
