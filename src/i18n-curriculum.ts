import {
  casePhase,
  casesForCourse,
  practiceRoutes,
  readCaseProgress,
  type CaseId,
  type CasePhase,
  type CaseProgress,
  type CourseStage,
  type CourseStatus,
  type CurriculumCase,
  type CurriculumCourse,
} from './curriculum.ts';
import type { AchievementDef, AchievementId } from './achievements.ts';
import type { Locale } from './i18n.ts';

export const STAGE_EN: Record<CourseStage, string> = {
  基础: 'Foundations',
  核心: 'Core',
  拓展: 'Extension',
  实战: 'Practice',
};

export const COURSE_EN: Record<
  string,
  { name: string; summary: string; goals: readonly string[]; note?: string }
> = {
  earth: {
    name: 'Earth Science',
    summary: 'Explore Earth systems across eleven chapters, from rock evidence to planetary evolution.',
    goals: ['Use modern processes to interpret geologic evidence', 'Identify Earth layers, rocks, minerals and ages', 'Connect geology, resources and evolution'],
    note: 'Eleven chapters with experiments and self-checks.',
  },
  survey: {
    name: 'Surveying',
    summary: 'Coordinates, distance, elevation, and closed-loop leveling error checks.',
    goals: [
      'Distinguish elevation, height difference, and building height',
      'Carry elevation across two stations with backsight and foresight readings',
      'Check closure error and explain common surveying errors',
    ],
  },
  gnss: {
    name: 'Satellite Navigation',
    summary: 'Range trilateration, clock-bias solving, and satellite geometry (DOP).',
    goals: [
      'Explain positioning through range-circle trilateration',
      'Compare how satellite geometry affects positioning accuracy',
      'Identify faulty observations and common error sources',
    ],
  },
  programming: {
    name: 'GIS Programming',
    summary: 'Python fundamentals—variables, branching, and loops—for spatial workflows.',
    goals: [
      'Read and write basic output statements',
      'Store intermediate values in variables',
      'Complete a small task with conditionals or loops',
    ],
  },
  structures: {
    name: 'Data Structures',
    summary: 'Stacks, queues, heaps, and graphs behind spatial indexing and shortest paths.',
    goals: [
      'Distinguish the behavior of stacks, queues, and min-heaps',
      'Trace edge relaxation in Dijkstra’s shortest-path algorithm',
      'Explain non-negative edge weights and unreachable boundaries',
    ],
  },
  cartography: {
    name: 'Cartography',
    summary: 'Communicate spatial information clearly via symbols, color ramps, legends, and scale.',
    goals: [
      'Choose distinct symbols for categorical features',
      'Design ordered color scales for quantitative data',
      'Document reading rules with legends and scale bars',
    ],
  },
  gis: {
    name: 'GIS Fundamentals',
    summary: 'Vector & raster layers, attribute tables, and overlays linking place with data.',
    goals: [
      'Distinguish point, line, and polygon layers and their uses',
      'See how geometry and attributes jointly describe each feature',
      'Combine layers to answer a concrete geographic question',
    ],
  },
  database: {
    name: 'Spatial Databases',
    summary: 'PostgreSQL / PostGIS: combine SQL predicates and spatial indexes to filter features.',
    goals: [
      'Explain search center, radius, and candidate sets in spatial queries',
      'Combine distance and attribute filters in one query',
      'Verify whether returned features satisfy coverage criteria',
    ],
  },
  remote: {
    name: 'Remote Sensing',
    summary: 'Interpret multispectral imagery through band combinations, radiometry, and classification.',
    goals: [
      'Explain spectral bands in multispectral satellite imagery',
      'Interpret true-color and standard false-color band combinations',
      'Recognize sensor artifacts, cloud cover, and data limitations',
    ],
    note: 'Compare bands on a real Landsat 7 scene, with an optional RustGIS desktop reproduction.',
  },
  analysis: {
    name: 'Spatial Analysis',
    summary: 'From buffers, clipping, and distance measurement to quantitative spatial judgment.',
    goals: [
      'Use buffers to express distance zones around features',
      'Use clip to restrict analysis to a target boundary',
      'Distinguish straight-line coverage from walkable network reach',
    ],
  },
  development: {
    name: 'WebGIS Development',
    summary: 'Build interactive web maps with frontend SDKs and open GIS services (WMS / GeoJSON).',
    goals: [
      'Separate data, input, processing, and map presentation stages',
      'Describe a conditional query workflow via configuration',
      'Understand package export and reload in web mapping apps',
    ],
  },
  web3d: {
    name: '3D GIS & Terrain',
    summary: 'Explore DEM elevation grids, slope/aspect, D8 flow routing, and 3D building volumes.',
    goals: [
      'Extrude buildings into 3D volumes using height attributes',
      'Adjust camera angles to inspect elevation and occlusion',
      'Distinguish underlying data loading from visual layer display',
    ],
  },
  software: {
    name: 'GIS Practice',
    summary: 'Integrate spatial data management, analysis, cartography, and reproducible delivery.',
    goals: [
      'Combine Buffer and Clip into a reproducible analysis workflow',
      'Audit output layers and processing history',
      'Save and reopen a project to verify deliverables',
    ],
  },
  '3s': {
    name: 'Integrated 3S',
    summary: 'Combine GIS, Remote Sensing, and GNSS for natural resource and ecological monitoring.',
    goals: [
      'Explain the distinct roles of GIS, RS, and GNSS',
      'Describe a coordinated workflow integrating all three',
      'Identify real-world data and field requirements for 3S projects',
    ],
    note: 'Course overview only; no interactive stage or completion check is required yet.',
  },
};

export const CASE_EN: Record<CaseId, { title: string; summary: string }> = {
  'building-area': {
    title: 'Campus Building Footprints',
    summary: 'Query two campus buildings by attribute, calculate footprint area, and compare them in the table.',
  },
  aed: {
    title: 'Campus AED Coverage Analysis',
    summary: 'Use a 300 m buffer and clip to analyze coverage, and contrast straight-line reach with walking routes.',
  },
};

export const ACHIEVEMENT_EN: Record<
  AchievementId,
  { title: string; clue: string; description: string }
> = {
  'survey-starter': {
    title: 'Foundations Complete',
    clue: 'Complete both interactive foundation courses (Earth Science and Surveying).',
    description: 'Built core intuition for Earth systems and elevation datums',
  },
  'core-bridge': {
    title: 'Core Connected',
    clue: 'Master at least 3 interactive courses in the Core stage.',
    description: 'Connected cartography, GIS principles, remote sensing, and GNSS',
  },
  'spatial-analyst': {
    title: 'Spatial Analyst',
    clue: 'Complete the Spatial Analysis concept lesson or the Campus AED lab.',
    description: 'Mastered buffering, clipping, and quantitative spatial reasoning',
  },
  'full-atlas': {
    title: 'Complete Atlas',
    clue: 'Master all 11 interactive backbone courses in the curriculum.',
    description: 'Completed every interactive backbone course in AGISTutor',
  },
  'projection-breaker': {
    title: 'Projection Mythbuster',
    clue: 'Legacy Earth Science seal',
    description: 'Completed the former map projection lesson',
  },
  'earth-explorer': {
    title: 'Earth Explorer',
    clue: 'Visit all eleven chapters of Earth Science.',
    description: 'Explored the history of our planet',
  },
  'leveling-zero': {
    title: 'Zero Closure Error',
    clue: 'Complete the leveling loop and closure check in Surveying.',
    description: 'Mastered two-station elevation transfer and closure verification',
  },
  'nir-eye': {
    title: 'Near-Infrared Eye',
    clue: 'Drag the true/false-color comparison curtain in Remote Sensing.',
    description: 'Used the NIR band to separate healthy vegetation from soil and water',
  },
  'd8-hydrologist': {
    title: 'Watershed Mapper',
    clue: 'Complete the DEM terrain and D8 flow routing steps in 3D GIS & Terrain.',
    description: 'Traced aspect, flow direction, and accumulation on elevation grids',
  },
  'spatial-querier': {
    title: 'Spatial Query Hunter',
    clue: 'Complete the spatial + attribute filtering workflow in Spatial Databases.',
    description: 'Combined spatial proximity and attribute conditions cleanly',
  },
  'geostat-kriger': {
    title: 'Geostatistics Interpolator',
    clue: 'Compare IDW and Ordinary Kriging surfaces in the Spatial Analysis lab.',
    description: 'Contrasted inverse-distance weighting with Kriging variance estimation',
  },
  'course-architect': {
    title: 'Course Architect',
    clue: 'Import or export 1 custom course package in Custom Courses.',
    description: 'Stepped from learner to designer of interactive GIS exercises',
  },
  'custom-voyager': {
    title: 'Guest Voyager',
    clue: 'Complete any 1 custom or imported topic course.',
    description: 'Charted an independent path beyond the core curriculum',
  },
  'custom-curator': {
    title: 'Topic Curator',
    clue: 'Complete 3 distinct custom courses.',
    description: 'Completed three independent topic packages across domains',
  },
  'dam-builder': {
    title: 'Artificial Impoundment',
    clue: 'Dig an interior sink pit in the D8 terrain stage and trap flow.',
    description: 'Constructed a closed depression to verify why DEM pit-filling matters',
  },
  'polar-voyager': {
    title: 'Polar Expedition',
    clue: 'Export a high-res learning archive using a polar projection plate (Greenland or Antarctica).',
    description: 'Sealed a cartographic dossier framed in polar stereographic projection',
  },
  'bilingual-cartographer': {
    title: 'Bilingual Cartographer',
    clue: 'Switch between Chinese and English interfaces during exploration.',
    description: 'Navigated geographic information concepts across both languages',
  },
};

export const RADAR_LABEL_EN: Record<string, string> = {
  geodesy: 'Geodesy',
  sensing: 'Sensing & Map',
  analysis: 'Data & Analysis',
  engineering: 'Algo & Eng',
};

export function localizedStage(stage: CourseStage, locale: Locale): string {
  return locale === 'en' ? STAGE_EN[stage] : stage;
}

export function localizedCourse(course: CurriculumCourse, locale: Locale) {
  if (locale === 'zh') {
    return {
      name: course.name,
      summary: course.summary,
      goals: course.goals,
      note: course.note,
    };
  }
  const entry = COURSE_EN[course.id];
  return {
    name: entry?.name ?? course.en,
    summary: entry?.summary ?? course.summary,
    goals: entry?.goals ?? course.goals,
    note: entry?.note ?? course.note,
  };
}

export function localizedCase(item: CurriculumCase, locale: Locale) {
  if (locale === 'zh') return { title: item.title, summary: item.summary };
  const entry = CASE_EN[item.id];
  return { title: entry?.title ?? item.title, summary: entry?.summary ?? item.summary };
}

export function localizedAchievement(def: AchievementDef, locale: Locale) {
  if (locale === 'zh') {
    return { title: def.title, clue: def.clue, description: def.description };
  }
  const entry = ACHIEVEMENT_EN[def.id];
  return entry ?? { title: def.title, clue: def.clue, description: def.description };
}

export function localizedRadarLabel(id: string, fallback: string, locale: Locale): string {
  return locale === 'en' ? (RADAR_LABEL_EN[id] ?? fallback) : fallback;
}

export function localizedStatusLabel(status: CourseStatus, locale: Locale): string {
  if (locale === 'zh') {
    if (status === 'open') return '含实操已开放';
    if (status === 'interactive') return '交互课已开放';
    if (status === 'intro') return '仅介绍';
    return '规划中';
  }
  if (status === 'open') return 'Lab Open';
  if (status === 'interactive') return 'Interactive';
  if (status === 'intro') return 'Overview';
  return 'Planned';
}

export function localizedCasePhaseLabel(phase: CasePhase, locale: Locale): string {
  if (locale === 'zh') {
    if (phase === 'done') return '已完成';
    return phase === 'in-progress' ? '学习中' : '未开始';
  }
  if (phase === 'done') return 'Completed';
  return phase === 'in-progress' ? 'In Progress' : 'Not Started';
}

export function localizedCaseActionLabel(
  progress: CaseProgress | null,
  item: CurriculumCase,
  locale: Locale,
): string {
  const phase = casePhase(progress, item);
  if (locale === 'zh') {
    if (phase === 'done') return '回顾案例';
    return phase === 'in-progress' ? '继续学习' : '开始案例';
  }
  if (phase === 'done') return 'Review Case';
  return phase === 'in-progress' ? 'Continue' : 'Start Case';
}

export function localizedCourseStatus(course: CurriculumCourse, locale: Locale): string {
  const item = casesForCourse(course.id)[0];
  if (item) {
    return localizedStatusLabel(course.status, locale);
  }
  if (course.id === 'earth') return locale === 'en' ? 'Interactive' : '交互课已开放';
  if (course.id === 'cartography') return locale === 'en' ? 'Try Lab' : '可试用';
  const hasInteractive = Boolean(
    ['remote', 'survey', 'gnss', 'database', 'development', 'web3d', 'software'].includes(course.id),
  );
  if (hasInteractive) return locale === 'en' ? 'Interactive' : '可自练';
  return locale === 'en' ? 'Overview' : '课程介绍';
}

export function localizedHasPracticeText(courseId: string, locale: Locale): string {
  const hasPractice = Boolean(practiceRoutes[courseId]);
  if (locale === 'en') {
    return hasPractice ? 'With RustGIS Lab' : 'Interactive Concept';
  }
  return hasPractice ? '含 RustGIS 实操' : '交互概念';
}

export function readLocalizedCaseAction(course: CurriculumCourse, locale: Locale) {
  const item = casesForCourse(course.id)[0];
  if (item) {
    const progress = readCaseProgress(item);
    return {
      label: localizedCaseActionLabel(progress, item, locale),
      status: localizedStatusLabel(course.status, locale),
    };
  }
  return {
    label: locale === 'en' ? 'Explore Course' : '开始学习',
    status: localizedCourseStatus(course, locale),
  };
}
