/**
 * The professional curriculum shown on the learning home. This registry is
 * independent from the retired prototype: it borrows course names, categories
 * and prerequisite relationships, but only the two cases in `CASES` are open.
 */

export type CourseStage = '基础' | '核心' | '拓展' | '实战';
export type CourseStatus = 'open' | 'interactive' | 'planned' | 'intro';
export type CourseMaturity = 'benchmark' | 'complete' | 'draft';
export type CaseId = 'aed' | 'building-area';
export type CapabilityDomain = 'geodesy' | 'sensing' | 'analysis' | 'engineering';

export const CAPABILITY_DOMAINS: readonly {
  id: CapabilityDomain;
  label: string;
  enLabel: string;
  summary: string;
}[] = [
  { id: 'geodesy', label: '测绘与基准', enLabel: 'Geodesy & Reference', summary: '地球结构、高程测量与卫星空间基准' },
  { id: 'sensing', label: '遥感与制图', enLabel: 'Sensing & Cartography', summary: '多光谱判读、地图符号表达与三维地形' },
  { id: 'analysis', label: '数据与分析', enLabel: 'Data & Analysis', summary: '空间数据模型、空间数据库与定量分析' },
  { id: 'engineering', label: '算法与工程', enLabel: 'Algorithms & Engineering', summary: '程序结构、WebGIS 开发与综合工程实践' },
];

export const STAGES: readonly CourseStage[] = ['基础', '核心', '拓展', '实战'];

export const STAGE_META: Record<CourseStage, { en: string; note: string }> = {
  基础: { en: 'Foundations', note: '数学、地球科学与程序基础' },
  核心: { en: 'Core', note: '地图、数据与空间思维' },
  拓展: { en: 'Extension', note: '分析、开发与三维网络' },
  实战: { en: 'Practice', note: '综合地理信息实践' },
};

export type CurriculumCase = {
  id: CaseId;
  courseId: string;
  title: string;
  summary: string;
  /** Route through the existing lesson player. */
  learnHref: string;
  /** Route into the existing RustGIS lab. */
  labHref: string;
  /** Existing localStorage key; the course route must not migrate it. */
  progressKey: string;
  scenes: number;
  labSteps: number;
};

export const CASES: readonly CurriculumCase[] = [
  {
    id: 'building-area',
    courseId: 'gis',
    title: '校园建筑占地面积',
    summary: '用属性条件选出两栋建筑，计算几何面积，并在属性表里比较占地。',
    learnHref: '#/learn/building-area',
    labHref: '#/lab/building-area',
    progressKey: 'agistutor:building-area-v1:progress',
    scenes: 3,
    labSteps: 3,
  },
  {
    id: 'aed',
    courseId: 'analysis',
    title: '校园 AED 覆盖分析',
    summary: '用 300 米缓冲区与裁剪回答服务范围问题，并区分覆盖和步行可达。',
    learnHref: '#/learn',
    labHref: '#/lab',
    progressKey: 'agistutor:uc-davis-central-v1:progress',
    scenes: 4,
    labSteps: 4,
  },
];

export type CurriculumCourse = {
  id: string;
  name: string;
  en: string;
  stage: CourseStage;
  domain: CapabilityDomain;
  /** Whether this course currently ships an interactive concept stage counted in mastery. */
  interactive?: boolean;
  /** 中文课程审阅通过后再启用英文内容。 */
  chineseOnly?: boolean;
  chapterCount?: number;
  summary: string;
  goals: readonly string[];
  prerequisites: readonly string[];
  status: CourseStatus;
  maturity: CourseMaturity;
  caseIds: readonly CaseId[];
  /** Supplementary status note shown on the detail page. */
  note?: string;
};

export const COURSES: readonly CurriculumCourse[] = [
  {
    id: 'earth',
    name: '地球科学概论',
    en: 'Earth Science',
    stage: '基础',
    domain: 'geodesy',
    interactive: true,
    summary: '从外部圈层、内部结构到岩浆变质、板块俯冲与 46 亿年地质年代',
    goals: ['说明大气、水、生物与岩石圈的能量与水循环耦合', '用地震波界面解释地壳、地幔、液态外核与固态内核', '区分岩浆岩与变质岩成因，理解俯冲带贝尼奥夫地震与地质年代尺度'],
    prerequisites: [],
    status: 'interactive',
    maturity: 'benchmark',
    caseIds: [],
    note: '6 节互动课程，覆盖外部圈层、3D 内部剖切、真实岩石标本、3D 全球地震带与 24 小时地质时钟。',
  },
  // 基础地理课程与测量、编程课程同属基础阶段。
  {
    id: 'human',
    name: '人文地理',
    en: 'Human Geography',
    stage: '基础',
    domain: 'analysis',
    summary: '从城市及周边地区出发，分析人口、聚落、产业和公共服务的空间分布。',
    goals: ['比较人口与聚落的空间格局', '解释区位与交通对服务可达性的影响', '设计人文地理调查方案'],
    prerequisites: [],
    status: 'interactive',
    interactive: true,
    chapterCount: 9,
    chineseOnly: true,
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'survey',
    name: '测量学',
    en: 'Surveying',
    stage: '基础',
    domain: 'geodesy',
    interactive: true,
    summary: '理解坐标、距离与高程，建立空间测量、误差检查的基本概念。',
    goals: ['区分高程、高差与楼高', '用后视和前视完成两站高程传递', '检查闭合差并解释常见测量误差'],
    prerequisites: [],
    status: 'interactive',
    maturity: 'complete',
    caseIds: [],
  },
  {
    id: 'gnss',
    name: '卫星导航定位原理与应用',
    en: 'Satellite Navigation',
    stage: '核心',
    domain: 'geodesy',
    interactive: true,
    summary: '了解卫星定位如何通过测距交会与钟差解算，为地图与测量提供精确空间基准。',
    goals: ['用距离交会解释定位的基本思路', '比较观测几何对定位精度的影响', '识别坏观测与常见误差来源'],
    prerequisites: ['survey'],
    status: 'interactive',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'programming',
    name: 'GIS 程序设计基础',
    en: 'GIS Programming',
    stage: '基础',
    domain: 'engineering',
    interactive: false,
    summary: '以 Python 为工具建立变量、条件与循环基础，为空间数据处理与开发打底。',
    goals: ['读懂并写出简单的输出语句', '使用变量保存中间结果', '用条件或循环完成一个小任务'],
    prerequisites: [],
    status: 'interactive',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'structures',
    name: '数据结构基础',
    en: 'Data Structures',
    stage: '核心',
    domain: 'engineering',
    interactive: false,
    summary: '认识栈、队列、堆与图/网结构，理解空间索引与最优路径算法如何组织数据。',
    goals: ['区分栈、队列与最小堆的行为', '说明 Dijkstra 算法中的松弛过程', '解释非负边权、不可达等边界条件'],
    prerequisites: ['programming'],
    status: 'interactive',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'cartography',
    name: '地图学',
    en: 'Cartography',
    stage: '核心',
    domain: 'sensing',
    interactive: true,
    summary: '通过符号、配色、地图类型、图例与比例尺，准确表达空间信息。',
    goals: ['为分类数据选择容易区分的符号', '为数值数据设计有顺序的分级设色', '用图例和比例尺说明读图规则'],
    prerequisites: ['earth', 'survey'],
    status: 'open',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'gis',
    name: '地理信息系统原理',
    en: 'GIS Fundamentals',
    stage: '核心',
    domain: 'analysis',
    interactive: true,
    summary: '连接空间数据、分析方法与实际地理问题，理解矢量/栅格图层、属性表与叠加。',
    goals: ['区分点、线、面图层及其适用场景', '理解位置与属性如何共同描述一个对象', '通过图层叠加回答一个具体问题'],
    prerequisites: ['earth', 'survey'],
    status: 'open',
    maturity: 'complete',
    caseIds: ['building-area'],
  },
  {
    id: 'database',
    name: '空间数据库原理',
    en: 'Spatial Databases',
    stage: '拓展',
    domain: 'analysis',
    interactive: true,
    summary: '基于 PostgreSQL / PostGIS：用 SQL 与空间索引组合筛选地理对象。',
    goals: ['解释空间查询中的中心、半径与候选集', '组合距离条件与属性条件完成筛选', '判断查询结果是否满足覆盖目标'],
    prerequisites: ['gis', 'structures'],
    status: 'open',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'remote',
    name: '遥感原理与图像处理',
    en: 'Remote Sensing',
    stage: '核心',
    domain: 'sensing',
    interactive: true,
    summary: '从多光谱影像中识别地物，理解波段组合、辐射定标与监督分类。',
    goals: ['说明波段与多光谱影像的关系', '解释常见波段组合的用途', '认识影像判读的局限与数据要求'],
    prerequisites: ['earth'],
    status: 'open',
    maturity: 'complete',
    caseIds: [],
    note: '使用同一景真实影像比较波段，另有浏览器内 RustGIS 复现。',
  },
  {
    id: 'analysis',
    name: 'GIS 空间分析',
    en: 'Spatial Analysis',
    stage: '拓展',
    domain: 'analysis',
    interactive: true,
    summary: '从缓冲区、裁剪与距离量算到莫兰指数与地统计插值，把空间关系转化为定量判断。',
    goals: ['用缓冲区表达与某点的距离范围', '用裁剪把分析限制在目标区域内', '区分覆盖范围与步行可达，并解释结果边界'],
    prerequisites: ['gis', 'cartography'],
    status: 'open',
    maturity: 'complete',
    caseIds: ['aed'],
  },
  {
    id: 'development',
    name: 'WebGIS 设计与开发',
    en: 'WebGIS Development',
    stage: '拓展',
    domain: 'engineering',
    interactive: true,
    summary: '结合前端地图 SDK 与开源 GIS 服务生态（WMS / GeoJSON），构建可交互网页地图应用。',
    goals: ['拆分数据、输入、处理与展示四个环节', '用配置描述一个带条件的查询应用', '理解导出与重载在应用中的作用'],
    prerequisites: ['gis', 'structures', 'programming'],
    status: 'interactive',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'web3d',
    name: '三维地理信息系统',
    en: '3D GIS & Terrain',
    stage: '拓展',
    domain: 'sensing',
    interactive: true,
    summary: '基于 DEM 高程网格与三维场景，探索地形坡度、D8 汇流分析与三维体量表达。',
    goals: ['用高度属性把建筑拉伸成三维体量', '调整视角观察体量与遮挡关系', '区分数据加载与图层显示'],
    prerequisites: ['gis', 'survey', 'remote'],
    status: 'interactive',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: 'software',
    name: 'GIS 软件实习',
    en: 'GIS Practice',
    stage: '实战',
    domain: 'engineering',
    interactive: true,
    summary: '综合运用空间数据管理、空间分析、制图表达与 Web 发布能力，完成一份完整成果。',
    goals: ['组合 Buffer 与 Clip 完成一次空间分析', '核对输出图层与分析历史', '保存工程并重新打开检查结果'],
    prerequisites: ['analysis', 'database', 'cartography', 'development'],
    status: 'open',
    maturity: 'draft',
    caseIds: [],
  },
  {
    id: '3s',
    name: '3S 综合实习',
    en: 'Integrated 3S',
    stage: '实战',
    domain: 'sensing',
    interactive: false,
    summary: '结合 GIS、遥感与卫星导航，面向自然资源与生态监测完成综合地理信息实践。',
    goals: ['说明 GIS、RS、GNSS 各自解决的问题', '描述三者协同完成一次实践的工作流', '认识真实综合实践所需的数据与条件'],
    prerequisites: ['analysis', 'remote', 'gnss', 'web3d'],
    status: 'interactive',
    maturity: 'draft',
    caseIds: [],
    note: '提供 3S 协同链路交互演练与自测题。',
  },
];

export function courseById(id: string) {
  return COURSES.find((course) => course.id === id) ?? null;
}

export function coursesInStage(stage: CourseStage) {
  return COURSES.filter((course) => course.stage === stage);
}

export function casesForCourse(courseId: string) {
  return CASES.filter((item) => item.courseId === courseId);
}

export function caseById(id: CaseId) {
  return CASES.find((item) => item.id === id) ?? null;
}

export function statusLabel(status: CourseStatus) {
  if (status === 'open') return '含实操已开放';
  if (status === 'interactive') return '交互课已开放';
  if (status === 'intro') return '仅介绍';
  return '规划中';
}

export function maturityLabel(maturity: CourseMaturity) {
  if (maturity === 'benchmark') return '标杆';
  if (maturity === 'complete') return '完整';
  return '初版';
}

export function statusDescription(course: CurriculumCourse) {
  if (course.id === 'earth') return '提供地图投影讲解与互动案例。完成案例不代表修完整门课程。';
  if (course.status === 'open') {
    const count = casesForCourse(course.id).length;
    if (count > 0) {
      return `已关联 ${count} 个可直接学习的案例。完成案例只代表这个案例完成，不代表修完整门课程。`;
    }
    return course.note ?? '提供交互概念舞台与浏览器内 RustGIS 实操。';
  }
  if (course.status === 'interactive') {
    return course.note ?? '提供交互概念舞台与自测练习，可直接开始学习。';
  }
  if (course.status === 'intro') return course.note ?? '仅提供课程介绍，暂不设体验环节。';
  return course.note ?? '课程介绍已提供；实验仍在规划中，暂不提供开始入口。';
}

/** Derive track course IDs from a CapabilityDomain plus its transitive prerequisite closure. */
export function domainTrackCourseIds(
  domain: CapabilityDomain,
  courses: readonly CurriculumCourse[] = COURSES,
): string[] {
  const byId = new Map(courses.map((c) => [c.id, c]));
  const included = new Set<string>();
  const addWithPrereqs = (id: string) => {
    if (included.has(id)) return;
    included.add(id);
    const course = byId.get(id);
    if (!course) return;
    for (const pre of course.prerequisites) addWithPrereqs(pre);
  };
  for (const course of courses) {
    if (course.domain === domain) addWithPrereqs(course.id);
  }
  return courses.filter((c) => included.has(c.id)).map((c) => c.id);
}

export type CaseProgress = { page: 'learn' | 'lab'; scene: number; step: number; updatedAt?: number };
export type CasePhase = 'not-started' | 'in-progress' | 'done';

export function casePhase(progress: CaseProgress | null, item: CurriculumCase): CasePhase {
  if (!progress) return 'not-started';
  return progress.step >= item.labSteps ? 'done' : 'in-progress';
}

export function caseHref(progress: CaseProgress | null, item: CurriculumCase) {
  if (casePhase(progress, item) === 'done') return item.learnHref;
  return progress?.page === 'lab' ? item.labHref : item.learnHref;
}

export function caseActionLabel(progress: CaseProgress | null, item: CurriculumCase) {
  const phase = casePhase(progress, item);
  if (phase === 'done') return '回顾案例';
  return phase === 'in-progress' ? '继续学习' : '开始案例';
}

export function casePhaseLabel(phase: CasePhase) {
  if (phase === 'done') return '已完成';
  return phase === 'in-progress' ? '学习中' : '未开始';
}

/** Read-only view of the existing lesson progress; nothing is migrated. */
export function readCaseProgress(item: CurriculumCase): CaseProgress | null {
  try {
    const value = JSON.parse(localStorage.getItem(item.progressKey) ?? 'null');
    if ((value?.page === 'learn' || value?.page === 'lab')
      && Number.isInteger(value.scene) && value.scene >= 0 && value.scene < item.scenes
      && Number.isInteger(value.step) && value.step >= 0 && value.step <= item.labSteps) {
      return { page: value.page, scene: value.scene, step: value.step, updatedAt: Number.isFinite(value.updatedAt) ? value.updatedAt : undefined };
    }
  } catch { /* Unreadable progress starts the card as not started. */ }
  return null;
}

/** Missing prerequisites and cycles; used by the registry test and detail page. */
export function prerequisiteProblems(courses: readonly CurriculumCourse[] = COURSES) {
  const problems: string[] = [];
  const byId = new Map(courses.map((course) => [course.id, course]));
  for (const course of courses) {
    for (const prerequisite of course.prerequisites) {
      if (!byId.has(prerequisite)) problems.push(`${course.id} 的先修 ${prerequisite} 不存在`);
    }
  }
  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string, trail: string[]) => {
    const current = state.get(id);
    if (current === 'visiting') {
      problems.push(`先修关系存在循环：${[...trail, id].join(' → ')}`);
      return;
    }
    if (current === 'done') return;
    state.set(id, 'visiting');
    for (const prerequisite of byId.get(id)?.prerequisites ?? []) visit(prerequisite, [...trail, id]);
    state.set(id, 'done');
  };
  for (const course of courses) visit(course.id, []);
  return problems;
}

export const practiceRoutes: Readonly<Record<string, string>> = {
  gis: '#/lab/building-area', analysis: '#/lab',
  database: '#/database/lab', remote: '#/remote/lab', cartography: '#/cartography/lab', software: '#/software/lab',
};

const tasks: Record<string,string> = {remote:'比较同一片农田',survey:'计算两站高程',gnss:'确定候选位置',database:'筛选巡检设施',development:'设计设施查询流程',web3d:'辨认坡向',software:'复查校园分析成果'};
export function courseAction(course: CurriculumCourse) {
  const item = casesForCourse(course.id)[0];
  if (item) {
    const progress = readCaseProgress(item);
    return {label:caseActionLabel(progress,item), href:caseHref(progress,item), device:'概念讲解 · 电脑实操', status:statusLabel(course.status)};
  }
  if (course.chapterCount) return {
    label: '开始学习', href: '#/curriculum/' + course.id,
    device: course.chapterCount + ' 节 · 交互课', status: '交互课已开放',
  };
  if (course.id === 'earth') return {label:'开始学习',href:'#/curriculum/earth',device:'6 节 · 交互实验',status:'交互课已开放'};
  if (course.id === 'cartography') return {label:'进入试用练习',href:'#/cartography/lab',device:'校园符号与布局 · 电脑实操',status:'可试用'};
  return {label:tasks[course.id] || '阅读课程目标',href:'',device:practiceRoutes[course.id] ? '概念讲解 · 电脑实操' : '概念讲解',status:tasks[course.id] ? '可自练' : '课程介绍'};
}
