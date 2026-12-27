import { MAX_UNIFIED_MODULES, renumberModules, validateUnifiedCourse } from '../unified-course.ts';

export type CourseSnippetKind =
  | 'geo-sketch'
  | 'formula'
  | 'compare-matrix'
  | 'profile-chart'
  | 'timeline'
  | 'bars'
  | 'map-scene'
  | 'gis-lab'
  | 'quiz';

export interface CourseSnippetMeta {
  kind: CourseSnippetKind;
  label: string;
  shortLabel: string;
  requiresLayer?: boolean;
}

export const COURSE_SNIPPETS: readonly CourseSnippetMeta[] = [
  { kind: 'geo-sketch', label: '空间几何示意画布（SVG）', shortLabel: '+ 几何示意' },
  { kind: 'formula', label: '公式实验室（含阈值分级）', shortLabel: '+ 公式' },
  { kind: 'compare-matrix', label: '多维对照矩阵', shortLabel: '+ 矩阵' },
  { kind: 'profile-chart', label: '二维剖面/曲线图', shortLabel: '+ 曲线' },
  { kind: 'timeline', label: '演化步骤轨道', shortLabel: '+ 时间轴' },
  { kind: 'bars', label: '定量柱状对比', shortLabel: '+ 柱状图' },
  { kind: 'map-scene', label: 'GeoJSON 实景地图讲解', shortLabel: '+ 地图节', requiresLayer: true },
  { kind: 'gis-lab', label: 'RustGIS SQL 实操关卡', shortLabel: '+ SQL 关', requiresLayer: true },
  { kind: 'quiz', label: '随堂自测题', shortLabel: '+ 自测题' },
];

export function insertSnippetIntoCourseJson(
  rawJson: string,
  kind: CourseSnippetKind,
): { ok: true; json: string; summary: string } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      error: `当前 JSON 存在语法错误，请先修复后再插入片段：${err instanceof Error ? err.message : '无法解析 JSON'}`,
    };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '课程 JSON 根节点应为对象。' };
  }

  const course = structuredClone(parsed) as Record<string, unknown>;
  const modules = Array.isArray(course.modules) ? [...course.modules] : [];
  const layers = Array.isArray(course.layers) ? course.layers : [];
  const quiz = Array.isArray(course.quiz) ? [...course.quiz] : [];

  if (kind === 'quiz') {
    const qIndex = quiz.length + 1;
    const firstMod = modules[0] as Record<string, unknown> | undefined;
    const linkedId = typeof firstMod?.id === 'string' ? firstMod.id : undefined;
    quiz.push({
      id: `q-${Date.now().toString(36)}-${qIndex}`,
      prompt: `（第 ${qIndex} 题）请结合本课核心概念判断以下哪项描述最准确？`,
      choices: [
        { id: 'a', label: '选项 A（正确答案示例）' },
        { id: 'b', label: '选项 B（干扰项示例）' },
        { id: 'c', label: '选项 C（干扰项示例）' },
      ],
      answer: 'a',
      explain: '在这里写 1–2 句简明解析，帮助学生理解为何选 A。',
      ...(linkedId ? { chapterId: linkedId } : {}),
    });
    course.quiz = quiz;
    course.sections = {
      ...(course.sections && typeof course.sections === 'object' ? (course.sections as Record<string, unknown>) : {}),
      showQuiz: true,
    };
    return {
      ok: true,
      json: JSON.stringify(course, null, 2),
      summary: `已追加第 ${quiz.length} 道随堂自测题`,
    };
  }

  if (modules.length >= MAX_UNIFIED_MODULES) {
    return { ok: false, error: `课程章节已达上限（${MAX_UNIFIED_MODULES} 节），请先删减后再插入。` };
  }

  const nextIdx = modules.length + 1;
  const code = String(nextIdx).padStart(2, '0');
  const modId = `mod-${kind}-${nextIdx}`;

  if (kind === 'map-scene' || kind === 'gis-lab') {
    const firstLayer = layers[0] as Record<string, unknown> | undefined;
    const layerId = typeof firstLayer?.id === 'string' ? firstLayer.id : '';
    if (!layerId) {
      return {
        ok: false,
        error: `插入 ${kind === 'map-scene' ? '地图讲解节' : 'SQL 实操关'} 前，请先在「元信息与图层」中上传或挂载至少 1 个 GeoJSON 图层。`,
      };
    }
    const rawData = firstLayer?.data as { features?: Array<{ id?: string | number; properties?: Record<string, unknown> }> } | undefined;
    const feats = Array.isArray(rawData?.features) ? rawData.features : [];
    const firstFeatId = feats[0]?.id ?? 'feat-1';
    const propKeys = Object.keys(feats[0]?.properties ?? {}).slice(0, 3);

    if (kind === 'map-scene') {
      modules.push({
        kind: 'map-scene',
        id: modId,
        code,
        scene: {
          id: `scene-${nextIdx}`,
          label: '地图讲解',
          title: '空间分布与属性观察',
          body: '浏览左侧实景 GeoJSON 图层，观察目标要素的空间格局与属性差异。',
          question: '图中重点要素主要集中在哪个区域？',
          map: {
            layers: [{ id: layerId, visible: true }],
            focus: [{ layerId, featureId: firstFeatId }],
          },
          ...(propKeys.length > 0
            ? {
                table: {
                  layerId,
                  featureIds: feats.slice(0, 6).map((f, i) => f.id ?? i),
                  fields: propKeys,
                },
              }
            : {}),
          transition: 'smooth',
        },
      });
    } else {
      const samplePropKey = propKeys[0];
      const sampleVal = samplePropKey ? feats[0]?.properties?.[samplePropKey] : undefined;
      const where = typeof sampleVal === 'number'
        ? `${samplePropKey} >= ${sampleVal}`
        : typeof sampleVal === 'string'
          ? `${samplePropKey} = '${sampleVal}'`
          : undefined;
      modules.push({
        kind: 'gis-lab',
        id: modId,
        code,
        stage: {
          title: '属性筛选实操关卡',
          body: '进入本地 RustGIS 工作台，按条件筛选目标要素并点击检查结果。',
          steps: [
            '打开「按属性选择」工具。',
            where ? `输入筛选条件 ${where} 并执行选择。` : '按题目要求选择目标要素。',
            '确认高亮要素数量无误后点击「检查结果」。',
          ],
          layers: [{ id: layerId, visible: true }],
          ...(where
            ? {
                attributeQuery: {
                  layerId,
                  where,
                  expectedFeatureIds: [firstFeatId],
                },
              }
            : {}),
        },
      });
    }
  } else if (kind === 'geo-sketch') {
    modules.push({
      kind: 'interactive',
      id: modId,
      code,
      chapter: {
        id: modId,
        code,
        title: '几何机理示意',
        exhibitTitle: '泰森多边形（Voronoi）最近邻剖分',
        exhibitMeta: '空间几何示意画布',
        question: '多边形边界与相邻控制点连线之间存在怎样的几何关系？',
        states: [
          {
            id: 'sketch-state',
            title: '相邻控制点的垂直平分线围成各自最近邻服务区',
            tag: '几何机理',
            conclusion: '点击画布上的控制点查看服务区说明；每个多边形内任意点离对应控制点最近。',
            metrics: [
              { label: '控制点数', value: '3 个' },
              { label: '边界性质', value: '垂直平分线' },
            ],
            visual: {
              kind: 'geo-sketch',
              caption: '虚线为相邻控制点连线，实线为垂直平分线构成的泰森多边形边界。',
              polygons: [
                { id: 'v1', points: [[4, 6], [52, 6], [46, 54], [4, 64]], label: 'A 区', tone: 'accent' },
                { id: 'v2', points: [[52, 6], [96, 6], [96, 68], [46, 54]], label: 'B 区', tone: 'secondary' },
                { id: 'v3', points: [[4, 64], [46, 54], [96, 68], [96, 94], [4, 94]], label: 'C 区', tone: 'muted' },
              ],
              lines: [
                { id: 'l1', points: [[26, 28], [72, 30]], dashed: true, label: '点连线', tone: 'muted' },
                { id: 'l2', points: [[52, 6], [47.5, 43], [46, 54]], label: '中垂线', tone: 'accent' },
              ],
              points: [
                { id: 'p1', x: 26, y: 28, label: '站点 A', detail: '西北控制点：A 区内任意位置距站点 A 最近。', tone: 'accent' },
                { id: 'p2', x: 72, y: 30, label: '站点 B', detail: '东北控制点：与站点 A 以中垂线为界。', tone: 'secondary' },
                { id: 'p3', x: 48, y: 78, label: '站点 C', detail: '南部控制点：服务区覆盖南部全部区域。', tone: 'muted' },
              ],
            },
          },
        ],
      },
    });
  } else if (kind === 'formula') {
    modules.push({
      kind: 'interactive',
      id: modId,
      code,
      chapter: {
        id: modId,
        code,
        title: '公式实验室',
        exhibitTitle: 'NDVI 植被指数探索',
        exhibitMeta: '多滑条公式实验室',
        question: '近红外与红光反射率如何共同决定 NDVI 指数区间？',
        states: [
          {
            id: 'ndvi-state',
            title: '实时调节波段观察地类分级',
            tag: '公式实验',
            conclusion: '拖动滑条改变反射率，观察结果数值与右侧分级徽章的变化。',
            metrics: [
              { label: '健康植被', value: '0.6 – 0.9' },
              { label: '裸土/水体', value: '< 0.2' },
            ],
            visual: {
              kind: 'formula',
              expression: '(nir - red) / (nir + red)',
              resultLabel: 'NDVI 植被指数',
              minResult: -1,
              maxResult: 1,
              params: [
                { id: 'p1', name: 'nir', label: '近红外反射率', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.65 },
                { id: 'p2', name: 'red', label: '红光反射率', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.14 },
              ],
              bands: [
                { max: 0, label: '水体 / 冰雪', tone: 'neutral' },
                { max: 0.2, label: '裸土 / 建筑', tone: 'warn' },
                { max: 1, label: '健康植被', tone: 'good' },
              ],
            },
          },
        ],
      },
    });
  } else if (kind === 'compare-matrix') {
    modules.push({
      kind: 'interactive',
      id: modId,
      code,
      chapter: {
        id: modId,
        code,
        title: '多维对照矩阵',
        exhibitTitle: '地图投影特性对比',
        exhibitMeta: '多维对照矩阵',
        question: '不同地图投影在面积与角度保真上应如何取舍？',
        states: [
          {
            id: 'matrix-state',
            title: '按专题目标选择最合适的投影',
            tag: '方案选型',
            conclusion: '点击表格行高亮对比；面积统计优先选等面积投影，在线导航优先选等角投影。',
            metrics: [{ label: '对比维度', value: '3 项' }],
            visual: {
              kind: 'compare-matrix',
              columns: [
                { id: 'area', label: '面积保真' },
                { id: 'angle', label: '角度保真' },
                { id: 'use', label: '典型场景' },
              ],
              rows: [
                { id: 'r1', label: 'Web Mercator', values: { area: '高纬严重放大', angle: '等角', use: '瓦片底图与导航' }, badge: 'Web 常用' },
                { id: 'r2', label: 'Albers 等面积', values: { area: '严格等面积', angle: '轻微变形', use: '区域耕地/人口统计' }, highlight: true, badge: '专题推荐' },
                { id: 'r3', label: 'Equal Earth', values: { area: '全球等面积', angle: '折中均衡', use: '全球宏观专题制图' } },
              ],
              footnote: '提示：没有一种投影能同时保持全球面积、角度与距离全部不变形。',
            },
          },
        ],
      },
    });
  } else if (kind === 'profile-chart') {
    modules.push({
      kind: 'interactive',
      id: modId,
      code,
      chapter: {
        id: modId,
        code,
        title: '二维剖面曲线',
        exhibitTitle: '地形高程剖面变化',
        exhibitMeta: '二维剖面/曲线图',
        question: '沿采样剖面线从谷底到山脊，高程与坡度如何变化？',
        states: [
          {
            id: 'profile-state',
            title: '点击曲线节点读取各处高程',
            tag: '剖面分析',
            conclusion: '2–4 km 段高程抬升最陡，进入林线区间后坡度趋缓。',
            metrics: [
              { label: '最大高差', value: '390 m' },
              { label: '剖面长度', value: '6 km' },
            ],
            visual: {
              kind: 'profile-chart',
              xLabel: '剖面距离',
              yLabel: '海拔高程',
              yUnit: 'm',
              bands: [{ label: '亚高山林带', min: 320, max: 460 }],
              series: [
                {
                  id: 'elev',
                  label: '地表高程',
                  color: 'accent',
                  points: [
                    { x: '0km', y: 120, note: '河谷冲积平原' },
                    { x: '2km', y: 210, note: '缓坡台地' },
                    { x: '4km', y: 440, note: '陡坡林带' },
                    { x: '6km', y: 510, note: '山脊观测点' },
                  ],
                },
              ],
            },
          },
        ],
      },
    });
  } else if (kind === 'timeline') {
    modules.push({
      kind: 'interactive',
      id: modId,
      code,
      chapter: {
        id: modId,
        code,
        title: '演化步骤轨',
        exhibitTitle: '空间分析标准流程',
        exhibitMeta: '演化步骤轨道',
        question: '从原始数据到专题地图输出，每一步的关键控制点是什么？',
        states: [
          {
            id: 'timeline-state',
            title: '三步完成规范的空间分析流程',
            tag: '流程复盘',
            conclusion: '依次点击左侧步骤节点查看数据检查、分析建模与成图输出要点。',
            metrics: [{ label: '流程节点', value: '3 步' }],
            visual: {
              kind: 'timeline',
              steps: [
                { id: 's1', tag: '步骤 01', title: '坐标系与属性核查', detail: '确认图层 CRS、字段类型与缺失值，避免后续分析口径漂移。', metric: '数据准备' },
                { id: 's2', tag: '步骤 02', title: '空间筛选与叠加', detail: '使用属性查询、缓冲区或叠置分析提取目标区域。', metric: '空间建模' },
                { id: 's3', tag: '步骤 03', title: '符号化与版面成图', detail: '选择语义色带、图例、比例尺与指北针输出专题图。', metric: '专题输出' },
              ],
            },
          },
        ],
      },
    });
  } else {
    // bars
    modules.push({
      kind: 'interactive',
      id: modId,
      code,
      chapter: {
        id: modId,
        code,
        title: '定量对比',
        exhibitTitle: '区域指标柱状对比',
        exhibitMeta: '定量柱状对比',
        question: '不同片区的核心指标存在怎样的空间分异？',
        states: [
          {
            id: 'bars-state',
            title: '核心区与边缘区指标对比',
            tag: '定量观测',
            conclusion: '核心区数值明显高于过渡带与边缘区，呈现梯度递减规律。',
            metrics: [{ label: '峰值', value: '86 %' }],
            visual: {
              kind: 'bars',
              unit: '%',
              items: [
                { label: '核心区', value: 86, accent: true },
                { label: '过渡带', value: 58 },
                { label: '边缘区', value: 31 },
              ],
            },
          },
        ],
      },
    });
  }

  course.modules = modules;
  try {
    const validated = validateUnifiedCourse(course);
    const normalized = { ...validated, modules: renumberModules(validated.modules) };
    return {
      ok: true,
      json: JSON.stringify(normalized, null, 2),
      summary: `已插入第 ${normalized.modules.length} 节（${COURSE_SNIPPETS.find((s) => s.kind === kind)?.label ?? kind}）`,
    };
  } catch (err) {
    return {
      ok: true,
      json: JSON.stringify(course, null, 2),
      summary: `已插入片段（提示：${err instanceof Error ? err.message : '请检查字段'}）`,
    };
  }
}
