import { COURSES, type CaseId } from './curriculum.ts';

export type CourseMastery = {
  visitedSteps: number[];
  totalSteps: number;
  completedAt?: number;
  interactions?: string[];
};

export type CurriculumProgressSnapshot = {
  version: 1;
  courses: Record<string, CourseMastery>;
  notifiedAchievements: string[];
  updatedAt: number;
};

export type CaseStatusMap = Partial<Record<CaseId, 'not-started' | 'in-progress' | 'done'>>;

/** The 11 backbone courses that currently have interactive concept stages. */
export const INTERACTIVE_COURSE_IDS: readonly string[] = [
  'earth',
  'survey',
  'gnss',
  'cartography',
  'gis',
  'database',
  'remote',
  'analysis',
  'development',
  'web3d',
  'software',
];

const INTERACTIVE_SET = new Set(INTERACTIVE_COURSE_IDS);

export function isInteractiveCourse(courseId: string): boolean {
  return INTERACTIVE_SET.has(courseId);
}

export function isCourseMastered(
  courseId: string,
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): boolean {
  const entry = snapshot.courses[courseId];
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

export type AchievementCategory = 'milestone' | 'experiment' | 'explore';

export type AchievementId =
  | 'survey-starter'
  | 'core-bridge'
  | 'spatial-analyst'
  | 'full-atlas'
  | 'projection-breaker'
  | 'leveling-zero'
  | 'nir-eye'
  | 'd8-hydrologist'
  | 'spatial-querier'
  | 'course-architect';

export type AchievementDef = {
  id: AchievementId;
  stampCode: string;
  title: string;
  category: AchievementCategory;
  clue: string;
  description: string;
};

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'survey-starter',
    stampCode: 'M-01',
    title: '基础入门',
    category: 'milestone',
    clue: '完成基础阶段两门互动课（地球科学概论与测量学）。',
    description: '建立球面投影与高程基准认知',
  },
  {
    id: 'core-bridge',
    stampCode: 'M-02',
    title: '核心贯通',
    category: 'milestone',
    clue: '掌握核心阶段至少 3 门互动课程。',
    description: '打通地图学、GIS 原理与遥感/定位基础',
  },
  {
    id: 'spatial-analyst',
    stampCode: 'M-03',
    title: '空间分析师',
    category: 'milestone',
    clue: '完成 GIS 空间分析概念课或校园 AED 实操案例。',
    description: '掌握缓冲、裁剪与空间关系定量判断',
  },
  {
    id: 'full-atlas',
    stampCode: 'M-04',
    title: '全图鉴学者',
    category: 'milestone',
    clue: '掌握全部 11 门已配交互舞台的主干课程。',
    description: '完成当前全部主干交互课程图谱',
  },
  {
    id: 'projection-breaker',
    stampCode: 'E-01',
    title: '球面破局者',
    category: 'experiment',
    clue: '在地球科学概论中走完地图投影对照全部步骤。',
    description: '破除“格陵兰比非洲大”的平面视觉错觉',
  },
  {
    id: 'leveling-zero',
    stampCode: 'E-02',
    title: '水准闭合零误差',
    category: 'experiment',
    clue: '在测量学水准舞台中完成闭合并通过误差验算。',
    description: '掌握两站高程接力与水准闭合差检验',
  },
  {
    id: 'nir-eye',
    stampCode: 'E-03',
    title: '近红外之眼',
    category: 'experiment',
    clue: '在遥感舞台切换真彩/假彩并拖动分割帘完成判读。',
    description: '理解近红外波段在植被识别中的核心作用',
  },
  {
    id: 'd8-hydrologist',
    stampCode: 'E-04',
    title: '汇水地形师',
    category: 'experiment',
    clue: '完成三维地理信息系统的 DEM 地形与 D8 汇流步骤。',
    description: '理解高程网格坡向与水流汇集路径',
  },
  {
    id: 'spatial-querier',
    stampCode: 'E-05',
    title: '空间查询捕手',
    category: 'experiment',
    clue: '完成空间数据库原理的空间与属性组合筛选步骤。',
    description: '掌握空间范围与属性条件组合查询逻辑',
  },
  {
    id: 'course-architect',
    stampCode: 'X-01',
    title: '课程建构者',
    category: 'explore',
    clue: '在「自定义课程」中成功导入或导出 1 份课程包。',
    description: '从学习者进阶为 GIS 练习设计者',
  },
];

function hasInteraction(snapshot: CurriculumProgressSnapshot, courseId: string, tag: string): boolean {
  return Boolean(snapshot.courses[courseId]?.interactions?.includes(tag));
}

export function evaluateAchievements(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): AchievementId[] {
  const unlocked: AchievementId[] = [];
  const mastered = (id: string) => isCourseMastered(id, snapshot, caseStatus);

  const coreInteractive = ['gnss', 'cartography', 'gis', 'remote'];
  const coreMasteredCount = coreInteractive.filter(mastered).length;
  const totalInteractiveMastered = INTERACTIVE_COURSE_IDS.filter(mastered).length;

  if (mastered('earth') && mastered('survey')) unlocked.push('survey-starter');
  if (coreMasteredCount >= 3) unlocked.push('core-bridge');
  if (mastered('analysis')) unlocked.push('spatial-analyst');
  if (totalInteractiveMastered === INTERACTIVE_COURSE_IDS.length) unlocked.push('full-atlas');

  if (mastered('earth')) unlocked.push('projection-breaker');
  if (mastered('survey') || hasInteraction(snapshot, 'survey', 'survey:closed-zero')) unlocked.push('leveling-zero');
  if (hasInteraction(snapshot, 'remote', 'remote:nir-curtain') || mastered('remote')) unlocked.push('nir-eye');
  if (mastered('web3d')) unlocked.push('d8-hydrologist');
  if (mastered('database')) unlocked.push('spatial-querier');
  if (hasInteraction(snapshot, 'custom', 'custom:package-io')) unlocked.push('course-architect');

  return unlocked;
}

export function achievementById(id: AchievementId): AchievementDef | undefined {
  return ACHIEVEMENTS.find((item) => item.id === id);
}

export type RadarAxis = {
  id: string;
  label: string;
  score: number;
  mastered: number;
  total: number;
};

const RADAR_DOMAINS: readonly { id: string; label: string; courseIds: readonly string[] }[] = [
  { id: 'foundations', label: '基础通识', courseIds: ['earth', 'survey'] },
  { id: 'core', label: '核心原理', courseIds: ['gnss', 'cartography', 'gis', 'remote'] },
  { id: 'analysis', label: '分析与数据', courseIds: ['database', 'analysis', 'web3d'] },
  { id: 'practice', label: '开发与实战', courseIds: ['development', 'software'] },
];

export function computeRadarAxes(
  snapshot: CurriculumProgressSnapshot,
  caseStatus: CaseStatusMap = {},
): RadarAxis[] {
  return RADAR_DOMAINS.map((domain) => {
    const total = domain.courseIds.length;
    let mastered = 0;
    let ratioSum = 0;
    for (const id of domain.courseIds) {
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
