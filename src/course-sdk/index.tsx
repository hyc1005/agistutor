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
import { getLocale, pickText } from '../i18n';
import { updateAgentContext } from '../agent-context';
import { assetUrl } from '../base-url';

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
  kind: 'component' | 'api';
  summary: string;
  usage: string;
};

export const COURSE_SDK_CATALOG: readonly SdkCatalogEntry[] = [
  { id: 'CourseChapterDeck', name: 'CourseChapterDeck', kind: 'component', summary: '60:40 锁高双栏标准课程工作台（含章节胶囊、进度计数与探索任务条）', usage: '内置《地球科学概论》同款整页工作台骨架' },
  { id: 'ExhibitFrame', name: 'ExhibitFrame', kind: 'component', summary: '左侧展品外壳（编号、展品标题、左上仪表读数、底部图例栏）', usage: '包裹左侧剖面图、柱状对比图或图片舞台' },
  { id: 'ChapterReadout', name: 'ChapterReadout', kind: 'component', summary: '右侧 5 槽位结论读数卡（启发问题、标题、结论、≤3 指标、控件区）', usage: '统一呈现科学结论与实时读数' },
  { id: 'SegmentedButtons', name: 'SegmentedButtons', kind: 'component', summary: '默认样式分段切换按钮组（自动适配亮/暗双主题）', usage: '适合 2–5 个离散地质状态/类型一键切换' },
  { id: 'CustomSelect', name: 'CustomSelect', kind: 'component', summary: '项目同款下拉选择框（支持键盘导航与附属标签）', usage: '适合多层级/多分类（如圈层、矿物、投影）选择' },
  { id: 'TactileSlider', name: 'TactileSlider', kind: 'component', summary: '精密游标参数滑条（无丑陋浏览器原生圆点）', usage: '适合震源深度、海拔、时间尺度等连续数值调节' },
  { id: 'ExercismQuiz', name: 'ExercismQuiz', kind: 'component', summary: '单题专注自测流（支持 1-对-1 回跳对应章节复习）', usage: '自动生成课程最后一节随堂自测' },
  { id: 'UiDisclosure', name: 'UiDisclosure', kind: 'component', summary: '折叠式概念速查手风琴', usage: '在课程底部沉淀核心术语与定量指标' },
  { id: 'theme-locale', name: 'getTheme / onThemeChange / pickText', kind: 'api', summary: '亮暗双主题与中英双语安全只读 API', usage: '自动跟随全站 Light Studio / Obsidian Dark 切换' },
  { id: 'public-datasets', name: 'listPublicDatasets / loadPublicDataset', kind: 'api', summary: '白名单只读公共教学数据读取（PB2002 / USGS / World / Campus）', usage: '无需自行找数据，直接读取内置真实地学数据' },
  { id: 'teaching-context', name: 'reportTeachingContext', kind: 'api', summary: '向右侧 AI 地理助教安全上报当前章节与活动读数', usage: '让自建课程无缝支持 AI 助教划词与上下文问答' },
];

export const AGISTutorCourseSDK = Object.freeze({
  version: '1.0.0',
  components: Object.freeze({
    CourseChapterDeck,
    ChapterReadout,
    ExhibitFrame,
    SegmentedButtons,
    CustomSelect,
    TactileSlider,
    TactileTabs,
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
    reportTeachingContext,
  }),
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
