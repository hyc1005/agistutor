import type { QuizQuestion } from './ui/ExercismQuiz';

/** 5 道自测题，严格 1 对 1 对应 01–05 节，支持一键回看。 */
export function gisQuiz(setChapterIdx: (index: number) => void): readonly QuizQuestion[] {
  return [
    {
      id: 'q-components',
      chapterTag: '01 · GIS 组成与空间数据',
      onReviewChapter: () => setChapterIdx(0),
      prompt: '1. GIS 把地图变成可查询的空间数据库，核心是把哪两件事绑在一起？',
      choices: [
        { id: 'pos-attr', label: '位置（几何）与属性（表格字段）一一绑定' },
        { id: 'color-font', label: '配色方案与字体字号' },
        { id: 'print-paper', label: '打印纸张尺寸与装订方式' },
      ],
      answer: 'pos-attr',
      explain: 'GIS 的对象同时有“在哪”（坐标/几何）和“是什么”（属性表一行）。缺一边就只剩底图或普通表格。',
    },
    {
      id: 'q-vector',
      chapterTag: '02 · 矢量数据模型',
      onReviewChapter: () => setChapterIdx(1),
      prompt: '2. 校园里急救点、步道、教学楼轮廓，分别最适合用哪类矢量几何？',
      choices: [
        { id: 'plp', label: '点、线、面（Polygon）' },
        { id: 'rrr', label: '全部用栅格像元近似' },
        { id: 'ttt', label: '全部用纯文本描述，不存坐标' },
      ],
      answer: 'plp',
      explain: '点记离散位置，线记走向与连通，面记占地范围；同类地物放同一图层，方便统一符号化与计算。',
    },
    {
      id: 'q-raster',
      chapterTag: '03 · 栅格数据模型',
      onReviewChapter: () => setChapterIdx(2),
      prompt: '3. 把同一栋楼的矢量轮廓栅格化时，像元边长从 2 m 改成 20 m，最直接的变化是？',
      choices: [
        { id: 'coarser', label: '格网变稀、边界台阶变大，混合像元更多' },
        { id: 'topology', label: '拓扑邻接关系自动消失' },
        { id: 'attrs', label: '属性表字段名全部清空' },
      ],
      answer: 'coarser',
      explain: '分辨率变粗时，一个像元可能同时盖住楼内外，边界呈锯齿；矢量拓扑本身不依赖栅格格网。',
    },
    {
      id: 'q-query',
      chapterTag: '04 · 空间查询',
      onReviewChapter: () => setChapterIdx(3),
      prompt: '4. “选出占地面积 ≥ 2000 m² 且落在南区多边形内的建筑”，这属于？',
      choices: [
        { id: 'combo', label: '属性条件与空间关系条件的组合查询' },
        { id: 'style', label: '只改符号颜色的符号化操作' },
        { id: 'project', label: '地图投影变换' },
      ],
      answer: 'combo',
      explain: '面积阈值筛属性，落在南区内筛空间关系（如 Within / Intersects）；GIS 查询经常两者一起用。',
    },
    {
      id: 'q-overlay',
      chapterTag: '05 · 图层叠加',
      onReviewChapter: () => setChapterIdx(4),
      prompt: '5. 要回答“哪些建筑同时落在教学用地且进入积水风险区”，最贴切的操作是？',
      choices: [
        { id: 'intersect', label: '把用地图层与积水区图层叠加求交，再与建筑做空间筛选' },
        { id: 'buffer-only', label: '只对建筑做缓冲区，不看用地类型' },
        { id: 'hide-layers', label: '把所有图层透明度调到 0' },
      ],
      answer: 'intersect',
      explain: '叠加（叠置）把多图层的空间范围与属性带到同一套结果几何上；求交能保留“同时满足”的区域。',
    },
  ];
}
