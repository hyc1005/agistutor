import { ChapterReadout } from '../ui/ChapterReadout';
import { CourseChapterDeck } from '../ui/CourseChapterDeck';
import { UiDisclosure } from '../ui/Disclosure';
import { EditorialPlate } from '../ui/EditorialPlate';
import { ExercismQuiz } from '../ui/ExercismQuiz';
import { ExhibitFrame } from '../ui/ExhibitFrame';
import { SpecimenPreview } from '../ui/SpecimenPreview';
import { TactileSlider } from '../ui/TactileSlider';
import { TactileTabs } from '../ui/TactileTabs';
import { CustomSelect, type CustomSelectOption } from '../agent/ui/CustomSelect';
import SceneMap from '../scene-map';
import { getLocale, pickText } from '../i18n';
import { updateAgentContext } from '../agent-context';
import { assetUrl } from '../base-url';
import { evaluateSafeFormula } from '../workbench-course';
import { validateUnifiedCourse } from '../unified-course';
import { COURSE_AUTHORING_TOOLS } from '../course-authoring/schema';

export type PublicDatasetId = 'pb2002-boundaries' | 'usgs-2025-m5' | 'world-110m' | 'uc-davis';

const PUBLIC_DATASETS: Record<PublicDatasetId, { id: PublicDatasetId; label: string; path: string; description: string }> = {
  'pb2002-boundaries': {
    id: 'pb2002-boundaries',
    label: 'PB2002 全球板块边界',
    path: 'data/earth/pb2002-boundaries.json',
    description: 'Bird (2003) 全球俯冲带、大洋中脊与转换断层线段',
  },
  'usgs-2025-m5': {
    id: 'usgs-2025-m5',
    label: 'USGS 2025 M≥5.0 地震目录',
    path: 'data/earth/usgs-2025-m5.json',
    description: '包含经纬度、震源深度与震级的真实全球地震点位',
  },
  'world-110m': {
    id: 'world-110m',
    label: '全球陆地轮廓（110m TopoJSON）',
    path: 'data/world-110m.topo.json',
    description: '轻量世界陆地矢量底图',
  },
  'uc-davis': {
    id: 'uc-davis',
    label: '校园建筑与步道 GeoJSON',
    path: 'data/uc-davis.geojson',
    description: '教学用开放街道地图校园矢量示例',
  },
};

export type SegmentedButtonOption<T extends string = string> = {
  value: T;
  label: string;
};

/**
 * 项目默认分段按钮组封装：直接使用内置课程工作台的按钮样式（日/夜双主题自动适配）。
 */
export function SegmentedButtons<T extends string = string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: readonly SegmentedButtonOption<T>[];
  onChange: (next: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div className="chapter-readout-buttons" role="group" aria-label={ariaLabel}>
      {options.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            className={active ? 'button compact primary' : 'button compact'}
            aria-pressed={active}
            onClick={() => onChange(item.value)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function getTheme(): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'light';
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

export function onThemeChange(listener: (theme: 'light' | 'dark') => void): () => void {
  if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return () => {};
  const observer = new MutationObserver(() => listener(getTheme()));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

export function listPublicDatasets() {
  return Object.values(PUBLIC_DATASETS).map(({ id, label, description }) => ({ id, label, description }));
}

export async function loadPublicDataset(id: PublicDatasetId): Promise<unknown> {
  const entry = PUBLIC_DATASETS[id];
  if (!entry) throw new Error(`未开放的数据集：${String(id)}`);
  const response = await fetch(assetUrl(entry.path));
  if (!response.ok) throw new Error(`读取数据集失败（HTTP ${response.status}）`);
  return response.json();
}

export function reportTeachingContext(payload: {
  courseId: string;
  courseTitle: string;
  chapterTitle: string;
  summary: string;
}) {
  updateAgentContext({
    route: typeof location !== 'undefined' ? location.hash || '#/courses' : '#/courses',
    courseId: payload.courseId.slice(0, 80),
    chapterTitle: `${payload.courseTitle.slice(0, 60)} · ${payload.chapterTitle.slice(0, 60)}`,
    activeMedia: null,
    activityState: { summary: payload.summary.slice(0, 400) },
  });
}

export type SdkCatalogEntry = {
  id: string;
  name: string;
  tag?: string;
  kind: 'component' | 'primitive' | 'api';
  summary: string;
  usage: string;
};

export const COURSE_SDK_CATALOG: readonly SdkCatalogEntry[] = [
  { id: 'CourseChapterDeck', name: 'CourseChapterDeck', tag: '#课程骨架', kind: 'component', summary: '60:40 锁高双栏标准课程工作台（含章节胶囊、进度计数与探索任务条）', usage: '内置《地球科学概论》同款整页工作台骨架' },
  { id: 'ExhibitFrame', name: 'ExhibitFrame', tag: '#展品外壳', kind: 'component', summary: '左侧展品外壳（编号、展品标题、左上仪表读数、底部图例栏）', usage: '包裹左侧地图、曲线、矩阵或柱状图舞台' },
  { id: 'ChapterReadout', name: 'ChapterReadout', tag: '#结论读数', kind: 'component', summary: '右侧 5 槽位结论读数卡（启发问题、标题、结论、≤3 指标、控件区）', usage: '统一呈现科学结论与实时读数' },
  { id: 'SegmentedButtons', name: 'SegmentedButtons', tag: '#分段按钮', kind: 'component', summary: '默认样式分段切换按钮组（自动适配亮/暗双主题）', usage: '适合 2–5 个离散地质/地理状态一键切换' },
  { id: 'CustomSelect', name: 'CustomSelect', tag: '#下拉菜单', kind: 'component', summary: '项目同款下拉选择框（支持键盘导航与附属标签）', usage: '适合多层级/多分类（如圈层、投影、地貌类型）选择' },
  { id: 'TactileSlider', name: 'TactileSlider', tag: '#精密滑条', kind: 'component', summary: '精密游标参数滑条（无浏览器原生圆点，自动等宽读数）', usage: '适合震源深度、海拔、波段反射率等连续数值调节' },
  { id: 'SceneMap', name: 'SceneMap', tag: '#实景地图', kind: 'component', summary: 'MapLibre 受控 GeoJSON 矢量地图舞台（支持焦点高亮、标注与图例）', usage: '对应模块 kind="map-scene"，直连课程图层' },
  { id: 'ExercismQuiz', name: 'ExercismQuiz', tag: '#单题自测', kind: 'component', summary: '单题专注自测流（支持 1-对-1 回跳对应章节复习）', usage: '自动生成课程最后一节随堂自测' },
  { id: 'UiDisclosure', name: 'UiDisclosure', tag: '#折叠速查', kind: 'component', summary: '折叠式概念速查手风琴', usage: '在课程底部沉淀核心术语与定量指标' },
  { id: 'visual-geo-sketch', name: 'visual.kind = "geo-sketch"', tag: '#几何示意', kind: 'primitive', summary: '受控 SVG 空间几何画布（0-100 坐标，支持多边形/中垂线/可点击控制点）', usage: '适合泰森多边形、缓冲区、三角网、叠置等空间机理图解' },
  { id: 'visual-formula', name: 'visual.kind = "formula"', tag: '#公式实验室', kind: 'primitive', summary: '多滑条安全数学表达式实验室（零 eval，支持 bands 阈值分级徽章）', usage: '适合 NDVI、坡度、比例尺、人口密度等实时计算探索' },
  { id: 'visual-compare-matrix', name: 'visual.kind = "compare-matrix"', tag: '#对照矩阵', kind: 'primitive', summary: '纯数据多维对照表（支持行高亮与结论徽章，零外部图片依赖）', usage: '适合投影对比、矢量 vs 栅格、空间分析方法选型' },
  { id: 'visual-profile-chart', name: 'visual.kind = "profile-chart"', tag: '#剖面曲线', kind: 'primitive', summary: '纯 SVG 二维曲线图（支持多序列、阈值参考带与点击节点读数）', usage: '适合地形剖面、气温降水气候图、光谱反射曲线' },
  { id: 'visual-timeline', name: 'visual.kind = "timeline"', tag: '#演化轨道', kind: 'primitive', summary: '分步演化/空间分析步骤轨道（与 Studio .recipe.json 互通）', usage: '适合地貌演化、遥感/GIS 作业流程复盘' },
  { id: 'theme-locale', name: 'getTheme / onThemeChange / pickText', kind: 'api', summary: '亮暗双主题与中英双语安全只读 API', usage: '自动跟随全站 Light Studio / Obsidian Dark 切换' },
  { id: 'public-datasets', name: 'listPublicDatasets / loadPublicDataset', kind: 'api', summary: '白名单只读公共教学数据读取（uc-davis / usgs-2025-m5 / pb2002-boundaries）', usage: '无需自行找数据，直接读取内置真实地学数据' },
  { id: 'course-validators', name: 'validateUnifiedCourse / evaluateSafeFormula', kind: 'api', summary: 'Unified Course v3 课程包校验器与零 eval 安全公式求值器', usage: '外部制作或调试 .json 课程包时用于本地自检' },
  { id: 'teaching-context', name: 'reportTeachingContext', kind: 'api', summary: '向右侧 AI 地理助教安全上报当前章节与活动读数', usage: '让自建课程无缝支持 AI 助教划词与上下文问答' },
];

export const AGISTutorCourseSDK = Object.freeze({
  version: '1.1.0',
  components: Object.freeze({
    CourseChapterDeck,
    ChapterReadout,
    ExhibitFrame,
    SegmentedButtons,
    CustomSelect,
    TactileSlider,
    TactileTabs,
    SceneMap,
    ExercismQuiz,
    EditorialPlate,
    SpecimenPreview,
    UiDisclosure,
  }),
  api: Object.freeze({
    getTheme,
    onThemeChange,
    getLocale,
    pickText,
    listPublicDatasets,
    loadPublicDataset,
    validateUnifiedCourse,
    evaluateSafeFormula,
    reportTeachingContext,
  }),
  toolSchemas: COURSE_AUTHORING_TOOLS,
  catalog: COURSE_SDK_CATALOG,
});

export type { CustomSelectOption };

declare global {
  interface Window {
    AGISTutorCourseSDK?: typeof AGISTutorCourseSDK;
  }
}

if (typeof window !== 'undefined' && !window.AGISTutorCourseSDK) {
  Object.defineProperty(window, 'AGISTutorCourseSDK', {
    value: AGISTutorCourseSDK,
    writable: false,
    configurable: false,
  });
}
