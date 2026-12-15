import { CAPABILITY_DOMAINS, COURSES, type CapabilityDomain, type CaseId } from './curriculum.ts';

export type CourseMastery = {
  visitedSteps: number[];
  totalSteps: number;
  completedAt?: number;
  interactions?: string[];
};

export type SealIconKind =
  | 'compass'
  | 'globe'
  | 'tin'
  | 'conic'
  | 'prism'
  | 'hydro'
  | 'atlas'
  | 'level'
  | 'query'
  | 'kriging'
  | 'draft'
  | 'waypoint'
  | 'curator'
  | 'sink'
  | 'polar'
  | 'bilingual';

export type CustomCourseBadge = {
  title: string;
  code?: string;
  icon?: SealIconKind;
  summary?: string;
};

export type CustomCourseCompletion = {
  title: string;
  completedAt: number;
  badge?: CustomCourseBadge;
};

export type CurriculumProgressSnapshot = {
  version: 1;
  courses: Record<string, CourseMastery>;
  notifiedAchievements: string[];
  updatedAt: number;
  /** Persistent unlock timestamps (enables Sticky Unlock across future curriculum expansions). */
  unlockedAt?: Record<string, number>;
  /** User-curated up to 8 seal IDs pinned to the v4 exported learning archive plate. */
  pinnedSeals?: string[];
  /** Distinct EPSG scene IDs exported by the learner (for collection & polar secret). */
  exportedPlates?: string[];
  /** Completed custom courses (isolated namespace, never pollutes official mastery denominators). */
  customCompleted?: Record<string, CustomCourseCompletion>;
};

export type CaseStatusMap = Partial<Record<CaseId, 'not-started' | 'in-progress' | 'done'>>;

/** Strongly typed interaction signal tags emitted by interactive stages and tools. */
export const INTERACTION_TAGS = {
  SURVEY_CLOSED_ZERO: 'survey:closed-zero',
  REMOTE_NIR_CURTAIN: 'remote:nir-curtain',
  CUSTOM_PACKAGE_IO: 'custom:package-io',
  GEOSTAT_COMPARE: 'analysis:geostat-compare',
  D8_SINK_TRAPPED: 'web3d:d8-sink',
  ATLAS_POLAR_EXPORT: 'atlas:polar-export',
  BILINGUAL_STUDY: 'app:bilingual-study',
} as const;

export type InteractionTag = (typeof INTERACTION_TAGS)[keyof typeof INTERACTION_TAGS];

/** Dynamically derived from COURSES metadata so future interactive courses register automatically. */
export const INTERACTIVE_COURSE_IDS: readonly string[] = COURSES.filter((c) => c.interactive).map(
  (c) => c.id,
);

const INTERACTIVE_SET = new Set(INTERACTIVE_COURSE_IDS);

export function isInteractiveCourse(courseId: string): boolean {
  return INTERACTIVE_SET.has(courseId);
}

export const EARTH_STEPS = 11;

export function isCourseMastered(
  courseId: string,
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): boolean {
  const entry = snapshot.courses[courseId];
  if (courseId === 'earth') {
    return entry?.totalSteps === EARTH_STEPS &&
      Array.from({length: EARTH_STEPS}, (_, i) => i).every(i => entry.visitedSteps.includes(i));
  }
  if (entry && (entry.completedAt != null || (entry.totalSteps > 0 && entry.visitedSteps.length >= entry.totalSteps))) {
    return true;
  }
  if (courseId === 'gis' && caseStatus['building-area'] === 'done') return true;
  if (courseId === 'analysis' && caseStatus.aed === 'done') return true;
  return false;
}

export function courseProgressRatio(
  courseId: string,
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): number {
  if (isCourseMastered(courseId, snapshot, caseStatus)) return 1;
  const entry = snapshot.courses[courseId];
  if (courseId === 'earth' && entry?.totalSteps !== EARTH_STEPS) return 0;
  if (entry && entry.totalSteps > 0 && entry.visitedSteps.length > 0) {
    return Math.min(0.95, entry.visitedSteps.length / entry.totalSteps);
  }
  if (courseId === 'gis' && caseStatus['building-area'] === 'in-progress') return 0.4;
  if (courseId === 'analysis' && caseStatus.aed === 'in-progress') return 0.4;
  return 0;
}

export type CourseVisualState = 'mastered' | 'in-progress' | 'recommended' | 'unstarted';

export function courseVisualState(
  courseId: string,
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): CourseVisualState {
  if (isCourseMastered(courseId, snapshot, caseStatus)) return 'mastered';
  if (courseProgressRatio(courseId, snapshot, caseStatus) > 0) return 'in-progress';
  if (!isInteractiveCourse(courseId)) return 'unstarted';
  const course = COURSES.find((item) => item.id === courseId);
  if (!course) return 'unstarted';
  const interactivePrereqs = course.prerequisites.filter((id) => INTERACTIVE_SET.has(id));
  if (interactivePrereqs.length > 0 && interactivePrereqs.every((id) => isCourseMastered(id, snapshot, caseStatus))) {
    return 'recommended';
  }
  return 'unstarted';
}

export type AchievementCategory = 'milestone' | 'experiment' | 'explore' | 'secret';
export type AchievementVisibility = 'public' | 'secret';
export type AchievementCelebration = 'card' | 'ceremony';

export type AchievementId =
  | 'survey-starter'
  | 'core-bridge'
  | 'spatial-analyst'
  | 'full-atlas'
  | 'projection-breaker'
  | 'earth-explorer'
  | 'leveling-zero'
  | 'nir-eye'
  | 'd8-hydrologist'
  | 'spatial-querier'
  | 'geostat-kriger'
  | 'course-architect'
  | 'custom-voyager'
  | 'custom-curator'
  | 'dam-builder'
  | 'polar-voyager'
  | 'bilingual-cartographer';

export type AchievementProgress = {
  current: number;
  target: number;
};

type EvalContext = {
  snapshot: CurriculumProgressSnapshot;
  caseStatus: CaseStatusMap;
  mastered: (courseId: string) => boolean;
  hasInteraction: (courseId: string, tag: string) => boolean;
  customCompletedCount: number;
};

export type AchievementDef = {
  id: AchievementId;
  stampCode: string;
  title: string;
  /** Short 3-5 char label for the 78px circular seal. */
  shortName: string;
  category: AchievementCategory;
  visibility: AchievementVisibility;
  celebration: AchievementCelebration;
  icon: SealIconKind;
  /** Route shortcut to guide the learner directly to the relevant course/tool. */
  targetHref?: string;
  clue: string;
  description: string;
  evaluate: (ctx: EvalContext) => { unlocked: boolean; progress?: AchievementProgress };
};

export const legacyProjection: AchievementDef = {
  id: 'projection-breaker', stampCode: 'E-01', title: '球面破局者', shortName: '投影解构',
  category: 'experiment', visibility: 'public', celebration: 'card', icon: 'conic',
  clue: '旧版地球科学概论纪念印章', description: '已完成旧版地图投影对照',
  evaluate: ({snapshot}) => ({unlocked: snapshot.notifiedAchievements.includes('projection-breaker')}),
};

const CORE_INTERACTIVE_IDS = COURSES.filter((c) => c.stage === '核心' && c.interactive).map((c) => c.id);
const POLAR_SCENE_IDS = new Set(['21-epsg-3413-greenland', '23-epsg-3031-antarctica']);

/**
 * Master Achievement Vault (16 official cartographic verification seals).
 * Secret entries are masked in user-facing UI until triggered.
 */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // ── Milestones (M-01..M-04) ────────────────────────────────────────────────
  {
    id: 'survey-starter',
    stampCode: 'M-01',
    title: '基础入门',
    shortName: '基础入门',
    category: 'milestone',
    visibility: 'public',
    celebration: 'card',
    icon: 'compass',
    targetHref: '#/curriculum/earth',
    clue: '完成基础阶段两门互动课（地球科学概论与测量学）。',
    description: '认识地球系统与高程基准',
    evaluate: ({ mastered }) => {
      const done = Number(mastered('earth')) + Number(mastered('survey'));
      return { unlocked: done >= 2, progress: { current: done, target: 2 } };
    },
  },
  {
    id: 'core-bridge',
    stampCode: 'M-02',
    title: '核心贯通',
    shortName: '核心贯通',
    category: 'milestone',
    visibility: 'public',
    celebration: 'card',
    icon: 'globe',
    targetHref: '#/curriculum/gis',
    clue: '掌握核心阶段至少 3 门互动课程。',
    description: '打通地图学、GIS 原理与遥感/定位基础',
    evaluate: ({ mastered }) => {
      const done = CORE_INTERACTIVE_IDS.filter(mastered).length;
      return { unlocked: done >= 3, progress: { current: Math.min(3, done), target: 3 } };
    },
  },
  {
    id: 'spatial-analyst',
    stampCode: 'M-03',
    title: '空间分析师',
    shortName: '空间分析师',
    category: 'milestone',
    visibility: 'public',
    celebration: 'card',
    icon: 'tin',
    targetHref: '#/curriculum/analysis',
    clue: '完成 GIS 空间分析概念课或校园 AED 实操案例。',
    description: '掌握缓冲、裁剪与空间关系定量判断',
    evaluate: ({ mastered }) => ({ unlocked: mastered('analysis') }),
  },
  {
    id: 'full-atlas',
    stampCode: 'M-04',
    title: '全图鉴学者',
    shortName: '全图鉴学者',
    category: 'milestone',
    visibility: 'public',
    celebration: 'ceremony',
    icon: 'atlas',
    targetHref: '#/',
    clue: `掌握全部 ${INTERACTIVE_COURSE_IDS.length} 门已配交互舞台的主干课程。`,
    description: '完成当前全部主干交互课程图谱',
    evaluate: ({ mastered }) => {
      const done = INTERACTIVE_COURSE_IDS.filter(mastered).length;
      const total = INTERACTIVE_COURSE_IDS.length;
      return { unlocked: total > 0 && done >= total, progress: { current: done, target: total } };
    },
  },

  // ── Experiments (E-01..E-06) ───────────────────────────────────────────────
  {
    id: 'earth-explorer',
    stampCode: 'E-07',
    title: '地球探索者',
    shortName: '地球探索',
    category: 'experiment',
    visibility: 'public',
    celebration: 'card',
    icon: 'conic',
    targetHref: '#/curriculum/earth',
    clue: '浏览地球科学概论的全部 11 章。',
    description: '从岩石与地层读懂地球历史',
    evaluate: ({ mastered }) => ({ unlocked: mastered('earth') }),
  },
  {
    id: 'leveling-zero',
    stampCode: 'E-02',
    title: '水准闭合零误差',
    shortName: '水准归零',
    category: 'experiment',
    visibility: 'public',
    celebration: 'card',
    icon: 'level',
    targetHref: '#/curriculum/survey',
    clue: '在测量学水准舞台中完成闭合并通过误差验算。',
    description: '掌握两站高程接力与水准闭合差检验',
    evaluate: ({ mastered, hasInteraction }) => ({
      unlocked: mastered('survey') || hasInteraction('survey', INTERACTION_TAGS.SURVEY_CLOSED_ZERO),
    }),
  },
  {
    id: 'nir-eye',
    stampCode: 'E-03',
    title: '近红外之眼',
    shortName: '近红外之眼',
    category: 'experiment',
    visibility: 'public',
    celebration: 'card',
    icon: 'prism',
    targetHref: '#/curriculum/remote',
    clue: '在遥感舞台切换真彩/假彩并拖动分割帘完成判读。',
    description: '理解近红外波段在植被识别中的核心作用',
    evaluate: ({ mastered, hasInteraction }) => ({
      unlocked: mastered('remote') || hasInteraction('remote', INTERACTION_TAGS.REMOTE_NIR_CURTAIN),
    }),
  },
  {
    id: 'd8-hydrologist',
    stampCode: 'E-04',
    title: '汇水地形师',
    shortName: 'D8 水文师',
    category: 'experiment',
    visibility: 'public',
    celebration: 'card',
    icon: 'hydro',
    targetHref: '#/curriculum/web3d',
    clue: '完成三维地理信息系统的 DEM 地形与 D8 汇流步骤。',
    description: '理解高程网格坡向与水流汇集路径',
    evaluate: ({ mastered }) => ({ unlocked: mastered('web3d') }),
  },
  {
    id: 'spatial-querier',
    stampCode: 'E-05',
    title: '空间查询捕手',
    shortName: '空间查询',
    category: 'experiment',
    visibility: 'public',
    celebration: 'card',
    icon: 'query',
    targetHref: '#/curriculum/database',
    clue: '完成空间数据库原理的空间与属性组合筛选步骤。',
    description: '掌握空间范围与属性条件组合查询逻辑',
    evaluate: ({ mastered }) => ({ unlocked: mastered('database') }),
  },
  {
    id: 'geostat-kriger',
    stampCode: 'E-06',
    title: '地统计插值师',
    shortName: '克里金插值',
    category: 'experiment',
    visibility: 'public',
    celebration: 'card',
    icon: 'kriging',
    targetHref: '#/curriculum/analysis',
    clue: '在空间分析地统计舞台完成 IDW 与克里金曲面对照实验。',
    description: '理解距离反比加权与空间自相关最优估计差异',
    evaluate: ({ hasInteraction }) => ({
      unlocked: hasInteraction('analysis', INTERACTION_TAGS.GEOSTAT_COMPARE),
    }),
  },

  // ── Custom Courses & Exploration (X-01..X-03) ──────────────────────────────
  {
    id: 'course-architect',
    stampCode: 'X-01',
    title: '课程建构者',
    shortName: '课程建构',
    category: 'explore',
    visibility: 'public',
    celebration: 'card',
    icon: 'draft',
    targetHref: '#/courses',
    clue: '在「自定义课程」中成功导入或导出 1 份课程包。',
    description: '从学习者进阶为 GIS 练习设计者',
    evaluate: ({ hasInteraction }) => ({
      unlocked: hasInteraction('custom', INTERACTION_TAGS.CUSTOM_PACKAGE_IO),
    }),
  },
  {
    id: 'custom-voyager',
    stampCode: 'X-02',
    title: '客座旅人',
    shortName: '客座旅人',
    category: 'explore',
    visibility: 'public',
    celebration: 'card',
    icon: 'waypoint',
    targetHref: '#/courses',
    clue: '完整通关任意 1 门自定义课程或导入的专题包。',
    description: '在主干课程之外开辟自主专题探索路径',
    evaluate: ({ customCompletedCount }) => ({
      unlocked: customCompletedCount >= 1,
      progress: { current: Math.min(1, customCompletedCount), target: 1 },
    }),
  },
  {
    id: 'custom-curator',
    stampCode: 'X-03',
    title: '专题策展人',
    shortName: '专题策展',
    category: 'explore',
    visibility: 'secret',
    celebration: 'ceremony',
    icon: 'curator',
    targetHref: '#/courses',
    clue: '累计通关 3 门不同的自定义课程。',
    description: '跨越三套独立专题包，具备自主选题与实操迁移能力',
    evaluate: ({ customCompletedCount }) => ({
      unlocked: customCompletedCount >= 3,
      progress: { current: Math.min(3, customCompletedCount), target: 3 },
    }),
  },

  // ── Secret Cartographic Curiosities (F-01..F-03) ───────────────────────────
  {
    id: 'dam-builder',
    stampCode: 'F-01',
    title: '人造堰塞湖',
    shortName: '人造堰塞湖',
    category: 'secret',
    visibility: 'secret',
    celebration: 'ceremony',
    icon: 'sink',
    targetHref: '#/curriculum/web3d',
    clue: '在 D8 地形汇流舞台手动挖出一个内部闭合洼地并截留水流。',
    description: '亲手构造闭合洼地，验证 DEM 填洼预处理为何不可或缺',
    evaluate: ({ hasInteraction }) => ({
      unlocked: hasInteraction('web3d', INTERACTION_TAGS.D8_SINK_TRAPPED),
    }),
  },
  {
    id: 'polar-voyager',
    stampCode: 'F-02',
    title: '极地巡航',
    shortName: '极地巡航',
    category: 'secret',
    visibility: 'secret',
    celebration: 'ceremony',
    icon: 'polar',
    targetHref: '#/',
    clue: '在学习档案图谱中使用极地投影底图（格陵兰或南极）完成高清导出。',
    description: '以极方位球面投影收官一份极地档案图幅',
    evaluate: ({ snapshot, hasInteraction }) => {
      const exportedPolar = (snapshot.exportedPlates ?? []).some((id) => POLAR_SCENE_IDS.has(id));
      return {
        unlocked: exportedPolar || hasInteraction('custom', INTERACTION_TAGS.ATLAS_POLAR_EXPORT),
      };
    },
  },
  {
    id: 'bilingual-cartographer',
    stampCode: 'F-03',
    title: '双语制图员',
    shortName: '双语制图',
    category: 'secret',
    visibility: 'secret',
    celebration: 'ceremony',
    icon: 'bilingual',
    targetHref: '#/',
    clue: '切换中英文界面并继续完成课程探索。',
    description: '在中英文地理信息术语体系间自由切换',
    evaluate: ({ hasInteraction }) => ({
      unlocked: hasInteraction('custom', INTERACTION_TAGS.BILINGUAL_STUDY),
    }),
  },
];

function buildEvalContext(snapshot: CurriculumProgressSnapshot, caseStatus: CaseStatusMap): EvalContext {
  const mastered = (id: string) => isCourseMastered(id, snapshot, caseStatus);
  const hasInteraction = (courseId: string, tag: string) =>
    Boolean(snapshot.courses[courseId]?.interactions?.includes(tag));
  const customCompletedCount = Object.keys(snapshot.customCompleted ?? {}).length;
  return { snapshot, caseStatus, mastered, hasInteraction, customCompletedCount };
}

export type EvaluatedAchievement = {
  def: AchievementDef;
  unlocked: boolean;
  unlockedAt?: number;
  progress?: AchievementProgress;
};

/** Evaluate every official achievement with Sticky Unlock + optional sub-progress. */
export function evaluateAchievementDetails(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): EvaluatedAchievement[] {
  const ctx = buildEvalContext(snapshot, caseStatus);
  const stickyMap = snapshot.unlockedAt ?? {};
  const defs = stickyMap[legacyProjection.id] || snapshot.notifiedAchievements.includes(legacyProjection.id)
    ? [...ACHIEVEMENTS, legacyProjection] : ACHIEVEMENTS;
  return defs.map((def) => {
    const res = def.evaluate(ctx);
    const stickyTime = stickyMap[def.id];
    const unlocked = res.unlocked || (def.id !== 'earth-explorer' && stickyTime != null);
    return {
      def,
      unlocked,
      unlockedAt: stickyTime,
      progress: res.progress,
    };
  });
}

export function evaluateAchievements(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): AchievementId[] {
  return evaluateAchievementDetails(snapshot, caseStatus)
    .filter((item) => item.unlocked)
    .map((item) => item.def.id);
}

export function achievementById(id: string): AchievementDef | undefined {
  if (id === legacyProjection.id) return legacyProjection;
  return ACHIEVEMENTS.find((item) => item.id === id);
}

export type RadarAxis = {
  id: CapabilityDomain;
  label: string;
  score: number;
  mastered: number;
  total: number;
};

export function computeRadarAxes(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): RadarAxis[] {
  return CAPABILITY_DOMAINS.map((domain) => {
    const courseIds = COURSES.filter((c) => c.interactive && c.domain === domain.id).map((c) => c.id);
    const total = courseIds.length;
    let mastered = 0;
    let ratioSum = 0;
    for (const id of courseIds) {
      if (isCourseMastered(id, snapshot, caseStatus)) mastered += 1;
      ratioSum += courseProgressRatio(id, snapshot, caseStatus);
    }
    return {
      id: domain.id,
      label: domain.label,
      score: total > 0 ? ratioSum / total : 0,
      mastered,
      total,
    };
  });
}

export function countMasteredCourses(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): { mastered: number; interactiveTotal: number; totalCourses: number } {
  const mastered = INTERACTIVE_COURSE_IDS.filter((id) => isCourseMastered(id, snapshot, caseStatus)).length;
  return {
    mastered,
    interactiveTotal: INTERACTIVE_COURSE_IDS.length,
    totalCourses: COURSES.length,
  };
}
