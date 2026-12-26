import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { AGISTutorCourseSDK } from './course-sdk';
import {
  emptyWorkbenchCourse,
  MAX_WORKBENCH_PACKAGE,
  upsertWorkbenchCourse,
  validateWorkbenchCourse,
  workbenchChapterFromStudioRecipe,
  type DiagramPreset,
  type WorkbenchChapter,
  type WorkbenchCourse,
  type WorkbenchState,
} from './workbench-course';
import { cloneWorkbenchCourse, earthWorkbenchShowcase } from './earth-workbench-showcase';
import { WorkbenchCourseRenderer } from './workbench-course-renderer';

type EditorTab = 'chapters' | 'quiz' | 'glossary' | 'meta' | 'sdk';

const DIAGRAM_PRESETS: { value: DiagramPreset; label: string }[] = [
  { value: 'subduction', label: '洋陆俯冲剖面' },
  { value: 'collision', label: '陆陆碰撞造山剖面' },
  { value: 'ridge', label: '大洋中脊拉张剖面' },
  { value: 'transform', label: '转换断层走滑示意' },
  { value: 'depth-profile', label: '震源深度贝尼奥夫带剖面（随滑条联动）' },
  { value: 'earth-layers', label: '地球内部圈层与 P/S 波透视' },
];

type TemplateKind = 'buttons' | 'select' | 'slider' | 'bars' | 'swipe' | 'formula' | 'hotspot' | 'timeline';

function createTemplateChapter(kind: TemplateKind, index: number): WorkbenchChapter {
  const code = String(index + 1).padStart(2, '0');
  const id = `ch-${Date.now().toString(36)}-${index + 1}`;

  if (kind === 'swipe') {
    return {
      id,
      code,
      title: '双图卷帘',
      exhibitTitle: '双图卷帘对照舞台',
      exhibitMeta: '自由组件 · 卷帘滑条',
      question: '左右拖动卷帘对比两个时期的空间变化，最显著的差异在哪里？',
      states: [
        {
          id: 'swipe-main',
          title: '双时相 / 双波段卷帘对比',
          tag: '自由组件',
          conclusion: '在下方编辑器填入或替换左右图片地址，即可构建任意遥感、规划或制图前后对比。',
          metrics: [
            { label: '左图', value: '变化前' },
            { label: '右图', value: '变化后' },
          ],
          visual: {
            kind: 'swipe',
            beforeSrc: '',
            afterSrc: '',
            beforeLabel: '2015 年底图',
            afterLabel: '2025 年底图',
            defaultSplit: 50,
          },
        },
      ],
    };
  }

  if (kind === 'formula') {
    return {
      id,
      code,
      title: '公式实验室',
      exhibitTitle: 'NDVI 植被指数参数实验室',
      exhibitMeta: '自由组件 · 多滑条实时公式',
      question: '调节近红外（nir）与红光（red）反射率时，NDVI 如何响应植被健康度？',
      states: [
        {
          id: 'formula-main',
          title: '自定义数学公式实时探索',
          tag: '安全求值',
          conclusion: '支持自由编辑四则运算与 sqrt/sin/cos/log/pow 表达式，1–3 个滑条实时计算结果。',
          metrics: [
            { label: '典型健康植被', value: '0.6 – 0.9' },
            { label: '水体 / 裸土', value: '< 0.2' },
          ],
          visual: {
            kind: 'formula',
            expression: '(nir - red) / (nir + red)',
            resultLabel: '归一化植被指数 NDVI',
            minResult: -1,
            maxResult: 1,
            params: [
              { id: 'p1', name: 'nir', label: '近红外反射率', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.65 },
              { id: 'p2', name: 'red', label: '红光反射率', min: 0.05, max: 0.95, step: 0.05, defaultValue: 0.15 },
            ],
          },
        },
      ],
    };
  }

  if (kind === 'hotspot') {
    return {
      id,
      code,
      title: '交互热点图',
      exhibitTitle: '自定义底图与交互热点标注',
      exhibitMeta: '自由组件 · 点选探查',
      question: '点击画布上的编号热点，识别不同空间要素的特征与功能。',
      states: [
        {
          id: 'hotspot-main',
          title: '可点击热点要素导览',
          tag: '自由标注',
          conclusion: '可上传任意底图或保留坐标网格，自由设置各热点百分比坐标与解说卡片。',
          metrics: [{ label: '热点数', value: '3 个' }],
          visual: {
            kind: 'hotspot',
            alt: '自定义热点导览底图',
            pins: [
              { id: 'pin-1', xPct: 26, yPct: 38, label: '核心区 A', detail: '可替换为校园主楼、流域上游或城市中心区解说。', metric: '高密度' },
              { id: 'pin-2', xPct: 58, yPct: 52, label: '过渡带 B', detail: '展示缓冲区、交通廊道或生态过渡带特征。', metric: '中密度' },
              { id: 'pin-3', xPct: 78, yPct: 30, label: '观测点 C', detail: '适合标注传感器、控制点或典型地貌标本。', metric: '控制点' },
            ],
          },
        },
      ],
    };
  }

  if (kind === 'timeline') {
    return {
      id,
      code,
      title: '演化时间轴',
      exhibitTitle: '空间过程与演化步骤轨',
      exhibitMeta: '自由组件 · 节点状态机',
      question: '按顺序点击各个演化节点，梳理空间格局或分析流程如何逐步推进？',
      states: [
        {
          id: 'timeline-main',
          title: '多阶段演化过程交互轨道',
          tag: '流程拆解',
          conclusion: '适用于水文/地貌/城市演化或 GIS 分析步骤拆解，也支持从 Studio 配方一键导入。',
          metrics: [{ label: '阶段数', value: '3 阶段' }],
          visual: {
            kind: 'timeline',
            steps: [
              { id: 's1', tag: '阶段 01', title: '数据采集与预处理', detail: '统一坐标系、检查拓扑与缺失属性，奠定空间分析底座。', metric: 'CRS 对齐' },
              { id: 's2', tag: '阶段 02', title: '空间叠加与定量分级', detail: '通过定义查询筛选研究区，并按自然断点或分位数完成分级设色。', metric: '5 级分类' },
              { id: 's3', tag: '阶段 03', title: '出版整饰与视觉自检', detail: '校核图例可读性、比例尺与留白，导出高清专题成图。', metric: 'A4 出版' },
            ],
          },
        },
      ],
    };
  }

  if (kind === 'select') {
    return {
      id,
      code,
      title: '下拉框章节',
      exhibitTitle: '地球圈层透视展品',
      exhibitMeta: '定制下拉框 · 状态联动',
      question: '切换不同圈层选项时，左侧剖面与右侧读数如何变化？',
      missionPrompt: '打开下拉框切换不同选项，观察对应结论与指标。',
      control: {
        kind: 'select',
        label: '选择目标圈层',
        options: [
          { id: 'crust', label: '地壳', meta: '0–35 km' },
          { id: 'outer-core', label: '液态外核', meta: '2,891–5,150 km' },
        ],
      },
      states: [
        {
          id: 'crust',
          title: '地壳：刚性岩石表层',
          tag: '固态',
          conclusion: '地壳位于莫霍面之上，P 波与 S 波均可顺利通过。',
          metrics: [{ label: '深度', value: '0–35 km' }, { label: 'S 波', value: '可通过' }],
          visual: { kind: 'diagram', preset: 'earth-layers', focus: 'crust' },
        },
        {
          id: 'outer-core',
          title: '液态外核：阻断 S 波',
          tag: '液态铁镍',
          conclusion: '横波在 2,891 km 古登堡面完全消失，直接证明外核为液态。',
          metrics: [{ label: '深度', value: '2,891–5,150 km' }, { label: 'S 波', value: '完全阻断' }],
          visual: { kind: 'diagram', preset: 'earth-layers', focus: 'outer-core' },
        },
      ],
    };
  }

  if (kind === 'slider') {
    return {
      id,
      code,
      title: '滑条章节',
      exhibitTitle: '震源深度连续探索',
      exhibitMeta: '精密滑条 · 深度联动',
      question: '随着震源深度从浅层增加到 600 km，发震机理发生了什么变化？',
      missionPrompt: '拖动精密滑条体验浅源与深源区间切换。',
      control: {
        kind: 'slider',
        label: '调节震源深度',
        min: 10,
        max: 650,
        step: 10,
        unit: 'km',
        defaultValue: 40,
        stops: [
          { max: 70, stateId: 'shallow', badge: '浅源' },
          { max: 650, stateId: 'deep', badge: '中深源' },
        ],
      },
      states: [
        {
          id: 'shallow',
          title: '浅源区间（≤ 70 km）',
          tag: '脆性破裂',
          conclusion: '地壳与岩石圈顶部脆性破裂，全类型板块边界均有分布。',
          metrics: [{ label: '深度', value: '< 70 km' }, { label: '占比', value: '85%+' }],
          visual: { kind: 'diagram', preset: 'depth-profile', depthKm: 40 },
        },
        {
          id: 'deep',
          title: '中深源区间（> 70 km）',
          tag: '俯冲板片',
          conclusion: '仅冷俯冲板片内部因脱水脆化与相变失稳继续发震。',
          metrics: [{ label: '深度', value: '70–660 km' }, { label: '环境', value: '俯冲带' }],
          visual: { kind: 'diagram', preset: 'depth-profile', depthKm: 420 },
        },
      ],
    };
  }

  if (kind === 'bars') {
    return {
      id,
      code,
      title: '定量对比',
      exhibitTitle: '构造指标柱状对照',
      exhibitMeta: '柱状图舞台 · 按钮切换',
      question: '不同构造带的运动速率差距有多大？',
      missionPrompt: '切换按钮对比不同定量指标。',
      control: {
        kind: 'buttons',
        label: '选择指标',
        options: [{ id: 'rate', label: '板块速率 (cm/yr)' }],
      },
      states: [
        {
          id: 'rate',
          title: '俯冲带运动速率显著高于大洋中脊',
          tag: '定量对照',
          conclusion: '负浮力拖曳使太平洋俯冲速率达到北大西洋中脊的 3 倍以上。',
          metrics: [{ label: '最高值', value: '8.5 cm/yr' }, { label: '最低值', value: '2.5 cm/yr' }],
          visual: {
            kind: 'bars',
            unit: 'cm/yr',
            items: [
              { label: '西太平洋俯冲带', value: 8.5, accent: true },
              { label: '喜马拉雅碰撞带', value: 4.5 },
              { label: '北大西洋中脊', value: 2.5 },
            ],
          },
        },
      ],
    };
  }

  return {
    id,
    code,
    title: '按钮对比',
    exhibitTitle: '板块边界构造剖面',
    exhibitMeta: '分段按钮 · 剖面联动',
    question: '俯冲带与大洋中脊的地质过程有何本质差异？',
    missionPrompt: '点击下方按钮对比两类边界。',
    control: {
      kind: 'buttons',
      label: '切换边界类型',
      options: [
        { id: 'subduction', label: '洋陆俯冲' },
        { id: 'ridge', label: '大洋中脊' },
      ],
    },
    states: [
      {
        id: 'subduction',
        title: '洋陆俯冲：消亡旧洋壳',
        tag: '汇聚边界',
        conclusion: '致密洋壳俯冲进入地幔，形成海沟、岛弧火山与深源地震。',
        metrics: [{ label: '速率', value: '8.5 cm/yr' }, { label: '深震上限', value: '660 km' }],
        visual: { kind: 'diagram', preset: 'subduction' },
      },
      {
        id: 'ridge',
        title: '大洋中脊：生成新洋壳',
        tag: '离散边界',
        conclusion: '地幔物质上涌拉张形成新洋壳，地震几乎全浅于 15 km。',
        metrics: [{ label: '速率', value: '2.5 cm/yr' }, { label: '典型震深', value: '10 km' }],
        visual: { kind: 'diagram', preset: 'ridge' },
      },
    ],
  };
}

export default function WorkbenchCourseEditor({
  initial,
  onExit,
}: {
  initial?: WorkbenchCourse;
  onExit: () => void;
}) {
  const [course, setCourse] = useState<WorkbenchCourse>(() => initial ?? emptyWorkbenchCourse());
  const [tab, setTab] = useState<EditorTab>('chapters');
  const [chapterIdx, setChapterIdx] = useState(0);
  const [stateIdx, setStateIdx] = useState(0);
  const [savedId, setSavedId] = useState('');
  const [showPreview, setShowPreview] = useState(true);
  const recipeInputRef = useRef<HTMLInputElement>(null);

  const safeChapterIdx = Math.min(chapterIdx, Math.max(0, course.chapters.length - 1));
  const activeChapter = course.chapters[safeChapterIdx];
  const safeStateIdx = activeChapter ? Math.min(stateIdx, Math.max(0, activeChapter.states.length - 1)) : 0;
  const activeState = activeChapter?.states[safeStateIdx];

  function patchCourse(mutator: (prev: WorkbenchCourse) => WorkbenchCourse) {
    setCourse((prev) => mutator(prev));
    setSavedId('');
  }

  function patchChapter(idx: number, mutator: (ch: WorkbenchChapter) => WorkbenchChapter) {
    patchCourse((prev) => ({
      ...prev,
      chapters: prev.chapters.map((ch, at) => (at === idx ? mutator(ch) : ch)),
    }));
  }

  function patchState(chIdx: number, stIdx: number, mutator: (st: WorkbenchState) => WorkbenchState) {
    patchChapter(chIdx, (ch) => ({
      ...ch,
      states: ch.states.map((st, at) => (at === stIdx ? mutator(st) : st)),
    }));
  }

  function insertChapter(kind: TemplateKind) {
    if (course.chapters.length >= 12) {
      toast.error('最多支持 12 个交互章节，请先删除不需要的章节后再新增');
      return;
    }
    const nextIdx = course.chapters.length;
    const created = createTemplateChapter(kind, nextIdx);
    patchCourse((prev) => ({ ...prev, chapters: [...prev.chapters, created] }));
    setChapterIdx(nextIdx);
    setStateIdx(0);
    setTab('chapters');
    toast.success(`已插入「${created.title}」章节`);
  }

  async function importStudioRecipeFile(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > MAX_WORKBENCH_PACKAGE) {
        throw new Error('配方文件超过 2 MB 体积上限');
      }
      if (course.chapters.length >= 12) {
        throw new Error('最多支持 12 个交互章节，请先删减后再导入 Studio 配方');
      }
      const text = await file.text();
      const parsed = JSON.parse(text);
      const nextIdx = course.chapters.length;
      const created = workbenchChapterFromStudioRecipe(parsed, nextIdx);
      patchCourse((prev) => ({ ...prev, chapters: [...prev.chapters, created] }));
      setChapterIdx(nextIdx);
      setStateIdx(0);
      setTab('chapters');
      toast.success(`已将 Studio 配方「${created.title}」转为交互章节`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '无法解析 Studio 配方文件');
    } finally {
      if (recipeInputRef.current) recipeInputRef.current.value = '';
    }
  }

  function switchControlKind(kind: 'none' | 'buttons' | 'select' | 'slider') {
    if (!activeChapter) return;
    const currentKind = activeChapter.control?.kind ?? 'none';
    if (currentKind === kind) return;
    patchChapter(safeChapterIdx, (ch) => {
      if (kind === 'none') {
        const next = { ...ch };
        delete next.control;
        return next;
      }
      const prevLabel = ch.control?.label ?? '';
      if (kind === 'slider') {
        const stops = ch.states.map((st, i) => ({
          max: Math.round(((i + 1) / ch.states.length) * 650),
          stateId: st.id,
          badge: st.tag ?? st.title.slice(0, 8),
        }));
        return {
          ...ch,
          control: {
            kind: 'slider',
            label: prevLabel || '参数调节',
            min: 10,
            max: 650,
            step: 10,
            unit: 'km',
            defaultValue: 40,
            stops,
          },
        };
      }
      const options = ch.states.map((st) => ({
        id: st.id,
        label: st.title.slice(0, 14),
        ...(kind === 'select' && st.tag ? { meta: st.tag } : {}),
      }));
      return {
        ...ch,
        control: kind === 'select'
          ? { kind: 'select', label: prevLabel || '选择状态', options }
          : { kind: 'buttons', label: prevLabel || '切换状态', options: options.map(({ id, label }) => ({ id, label })) },
      };
    });
  }

  function saveCourse() {
    try {
      const validated = validateWorkbenchCourse(course, course.id);
      upsertWorkbenchCourse(validated);
      setSavedId(validated.id);
      toast.success(`已保存工作台课程「${validated.title}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '保存失败，请检查必填项');
    }
  }

  function exportJson() {
    try {
      const validated = validateWorkbenchCourse(course, course.id);
      const blob = new Blob([JSON.stringify(validated, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `agistutor-workbench-${validated.id}.json`;
      a.click();
      toast.success('已导出标准工作台课程包 (.json)');
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导出失败');
    }
  }

  return (
    <main className="layout wb-editor">
      <div className="wb-editor-head">
        <div>
          <a className="back" href="#/courses" onClick={(e) => { e.preventDefault(); onExit(); }}>← 返回自定义课程目录</a>
          <h1>{course.title || '新建工作台课程'}</h1>
          <p className="small-note">
            直接复用 AGISTutor 内置课程的锁高双栏工作台、分段按钮、下拉框（CustomSelect）、精密滑条（TactileSlider）与随堂自测组件，上方实时所见即所得。
          </p>
        </div>
        <div className="wb-editor-actions">
          <button
            type="button"
            className="button compact"
            onClick={() => {
              setCourse(cloneWorkbenchCourse(earthWorkbenchShowcase, true));
              setChapterIdx(0);
              setStateIdx(0);
              setSavedId('');
              toast.success('已载入《地球科学概论》工作台样板');
            }}
          >
            载入地概工作台样板
          </button>
          <button type="button" className="button compact" onClick={() => setShowPreview((v) => !v)}>
            {showPreview ? '收起实时预览' : '展开实时预览'}
          </button>
          <button type="button" className="button compact" onClick={exportJson}>导出课程包 (.json)</button>
          <button type="button" className="button primary compact" onClick={saveCourse}>保存课程</button>
        </div>
      </div>

      {savedId && (
        <div className="showcase-banner" role="status">
          <span>课程已保存到本机浏览器！现在可以以完整学生视角打开体验。</span>
          <a href={`#/workbench-course/${savedId}`}>立即打开学生视角 →</a>
        </div>
      )}

      {showPreview && (
        <section className="wb-live-stage" aria-label="工作台所见即所得实时预览">
          <div className="wb-live-stage-bar">
            <span className="eyebrow">所见即所得实时预览（可直接点击按钮 / 下拉框 / 拖动滑条测试效果）</span>
            <span className="status-chip">{course.chapters.length} 节交互 · {course.quiz.length} 道自测题</span>
          </div>
          <WorkbenchCourseRenderer
            course={course}
            activeChapterIndex={safeChapterIdx}
            onChapterChange={(idx) => {
              if (idx < course.chapters.length) {
                setChapterIdx(idx);
                setStateIdx(0);
              }
            }}
            preview
          />
        </section>
      )}

      <section className="wb-editor-workspace" aria-label="工作台可视化编辑区">
        <div className="wb-editor-tabs" role="tablist">
          {([
            ['chapters', `交互章节 (${course.chapters.length})`],
            ['quiz', `随堂自测 (${course.quiz.length})`],
            ['glossary', `概念速查 (${course.glossary.length})`],
            ['meta', '课程基本信息'],
            ['sdk', '开放组件与安全 API 清单'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              className={`button compact${tab === key ? ' primary' : ''}`}
              onClick={() => setTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'chapters' && activeChapter && activeState && (
          <div className="wb-editor-grid">
            <div className="wb-editor-col">
              <div className="wb-section-head">
                <h2>1. 自由积木组件库与章节列表</h2>
                <div className="wb-quick-inserts">
                  <button type="button" className="button compact" onClick={() => insertChapter('swipe')}>+ 双图卷帘</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('formula')}>+ 公式实验室</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('hotspot')}>+ 交互热点图</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('timeline')}>+ 演化时间轴</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('bars')}>+ 柱状图节</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('buttons')}>+ 分段按钮节</button>
                  <input
                    ref={recipeInputRef}
                    type="file"
                    accept=".json"
                    hidden
                    onChange={(e) => void importStudioRecipeFile(e.currentTarget.files?.[0])}
                  />
                  <button type="button" className="button compact" onClick={() => recipeInputRef.current?.click()}>
                    导入 Studio 配方
                  </button>
                </div>
              </div>

              <div className="scene-tabs">
                {course.chapters.map((ch, idx) => (
                  <span key={ch.id} className={idx === safeChapterIdx ? 'scene-tab active' : 'scene-tab'}>
                    <button type="button" onClick={() => { setChapterIdx(idx); setStateIdx(0); }}>
                      {ch.code}. {ch.title}
                    </button>
                    {course.chapters.length > 1 && (
                      <button
                        type="button"
                        aria-label={`删除 ${ch.title}`}
                        onClick={() => {
                          patchCourse((prev) => ({
                            ...prev,
                            chapters: prev.chapters
                              .filter((_, at) => at !== idx)
                              .map((item, i) => ({ ...item, code: String(i + 1).padStart(2, '0') })),
                          }));
                          setChapterIdx(Math.max(0, idx - 1));
                          setStateIdx(0);
                        }}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <div className="form-grid">
                <label className="field">
                  <span>章节短标题</span>
                  <input
                    value={activeChapter.title}
                    maxLength={20}
                    onChange={(e) => patchChapter(safeChapterIdx, (ch) => ({ ...ch, title: e.currentTarget.value }))}
                  />
                </label>
                <label className="field">
                  <span>左侧展品标题</span>
                  <input
                    value={activeChapter.exhibitTitle}
                    maxLength={40}
                    onChange={(e) => patchChapter(safeChapterIdx, (ch) => ({ ...ch, exhibitTitle: e.currentTarget.value }))}
                  />
                </label>
              </div>

              <label className="field">
                <span>启发式核心问题（右栏顶部醒目提问）</span>
                <input
                  value={activeChapter.question}
                  maxLength={140}
                  onChange={(e) => patchChapter(safeChapterIdx, (ch) => ({ ...ch, question: e.currentTarget.value }))}
                />
              </label>

              <div className="wb-control-picker">
                <span className="wb-control-label">右侧交互控件（可选；自由画布组件可设为「无」）</span>
                <div className="chapter-readout-buttons">
                  <button
                    type="button"
                    className={`button compact${!activeChapter.control ? ' primary' : ''}`}
                    onClick={() => switchControlKind('none')}
                  >
                    无（仅画布直接交互）
                  </button>
                  <button
                    type="button"
                    className={`button compact${activeChapter.control?.kind === 'buttons' ? ' primary' : ''}`}
                    onClick={() => switchControlKind('buttons')}
                  >
                    分段按钮组
                  </button>
                  <button
                    type="button"
                    className={`button compact${activeChapter.control?.kind === 'select' ? ' primary' : ''}`}
                    onClick={() => switchControlKind('select')}
                  >
                    项目下拉框
                  </button>
                  <button
                    type="button"
                    className={`button compact${activeChapter.control?.kind === 'slider' ? ' primary' : ''}`}
                    onClick={() => switchControlKind('slider')}
                  >
                    精密滑条
                  </button>
                </div>
              </div>

              {activeChapter.control && (
                <label className="field">
                  <span>控件引导标签</span>
                  <input
                    value={activeChapter.control.label}
                    maxLength={40}
                    onChange={(e) => {
                      const label = e.currentTarget.value;
                      patchChapter(safeChapterIdx, (ch) => (ch.control ? { ...ch, control: { ...ch.control, label } } : ch));
                    }}
                  />
                </label>
              )}
            </div>

            <div className="wb-editor-col">
              <div className="wb-section-head">
                <h2>2. 编辑各交互状态的结论、指标与左侧舞台</h2>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => {
                    const nextId = `st-${Date.now().toString(36)}`;
                    const nextState: WorkbenchState = {
                      id: nextId,
                      title: '新增对比状态',
                      tag: '自定义状态',
                      conclusion: '切换至此状态时显示的科学结论。',
                      metrics: [{ label: '指标 1', value: '100' }],
                      visual: { kind: 'diagram', preset: 'subduction' },
                    };
                    patchChapter(safeChapterIdx, (ch) => {
                      const states = [...ch.states, nextState];
                      if (!ch.control) return { ...ch, states };
                      if (ch.control.kind === 'buttons') {
                        return { ...ch, states, control: { ...ch.control, options: [...ch.control.options, { id: nextId, label: '新状态' }] } };
                      }
                      if (ch.control.kind === 'select') {
                        return { ...ch, states, control: { ...ch.control, options: [...ch.control.options, { id: nextId, label: '新选项', meta: '自定义' }] } };
                      }
                      return { ...ch, states, control: { ...ch.control, stops: [...ch.control.stops, { max: ch.control.max, stateId: nextId, badge: '新区间' }] } };
                    });
                    setStateIdx(activeChapter.states.length);
                  }}
                >
                  + 添加状态
                </button>
              </div>

              <div className="scene-tabs">
                {activeChapter.states.map((st, idx) => (
                  <span key={st.id} className={idx === safeStateIdx ? 'scene-tab active' : 'scene-tab'}>
                    <button type="button" onClick={() => setStateIdx(idx)}>
                      {idx + 1}. {st.title.slice(0, 12)}
                    </button>
                    {activeChapter.states.length > 1 && (
                      <button
                        type="button"
                        aria-label={`删除状态 ${st.title}`}
                        onClick={() => {
                          patchChapter(safeChapterIdx, (ch) => {
                            const states = ch.states.filter((_, at) => at !== idx);
                            if (!ch.control) return { ...ch, states };
                            if (ch.control.kind === 'buttons' || ch.control.kind === 'select') {
                              const nextOpts = ch.control.options.filter((o) => o.id !== st.id);
                              return {
                                ...ch,
                                states,
                                control: {
                                  ...ch.control,
                                  options: nextOpts.length ? nextOpts : [{ id: states[0].id, label: states[0].title.slice(0, 14) }],
                                },
                              };
                            }
                            const nextStops = ch.control.stops.filter((s) => s.stateId !== st.id);
                            return {
                              ...ch,
                              states,
                              control: {
                                ...ch.control,
                                stops: nextStops.length ? nextStops : [{ max: ch.control.max, stateId: states[0].id }],
                              },
                            };
                          });
                          setStateIdx(Math.max(0, idx - 1));
                        }}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>

              <div className="form-grid">
                <label className="field">
                  <span>状态结论标题</span>
                  <input
                    value={activeState.title}
                    maxLength={80}
                    onChange={(e) => patchState(safeChapterIdx, safeStateIdx, (st) => ({ ...st, title: e.currentTarget.value }))}
                  />
                </label>
                <label className="field">
                  <span>右侧小标签（可选）</span>
                  <input
                    value={activeState.tag ?? ''}
                    maxLength={32}
                    onChange={(e) => patchState(safeChapterIdx, safeStateIdx, (st) => ({ ...st, tag: e.currentTarget.value || undefined }))}
                  />
                </label>
              </div>

              <label className="field">
                <span>科学结论（1–2 句）</span>
                <textarea
                  rows={3}
                  value={activeState.conclusion}
                  onChange={(e) => patchState(safeChapterIdx, safeStateIdx, (st) => ({ ...st, conclusion: e.currentTarget.value }))}
                />
              </label>

              <div className="wb-metrics-editor">
                <span className="wb-control-label">实时读数指标（最多 3 项）</span>
                <div className="wb-metrics-rows">
                  {activeState.metrics.map((metric, mi) => (
                    <div key={mi} className="pending-row">
                      <input
                        aria-label={`指标 ${mi + 1} 名称`}
                        value={metric.label}
                        placeholder="指标名"
                        onChange={(e) => {
                          const label = e.currentTarget.value;
                          patchState(safeChapterIdx, safeStateIdx, (st) => ({
                            ...st,
                            metrics: st.metrics.map((m, at) => (at === mi ? { ...m, label } : m)),
                          }));
                        }}
                      />
                      <input
                        aria-label={`指标 ${mi + 1} 数值`}
                        value={metric.value}
                        placeholder="数值"
                        onChange={(e) => {
                          const value = e.currentTarget.value;
                          patchState(safeChapterIdx, safeStateIdx, (st) => ({
                            ...st,
                            metrics: st.metrics.map((m, at) => (at === mi ? { ...m, value } : m)),
                          }));
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {activeState.visual.kind === 'diagram' && (
                <label className="field">
                  <span>左侧内置科学图解预设</span>
                  <select
                    value={activeState.visual.preset}
                    onChange={(e) => {
                      const preset = e.currentTarget.value as DiagramPreset;
                      patchState(safeChapterIdx, safeStateIdx, (st) => ({
                        ...st,
                        visual: st.visual.kind === 'diagram' ? { ...st.visual, preset } : { kind: 'diagram', preset },
                      }));
                    }}
                  >
                    {DIAGRAM_PRESETS.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </label>
              )}

              {activeState.visual.kind === 'swipe' && (
                <div className="form-grid">
                  <label className="field">
                    <span>左图标签</span>
                    <input
                      value={activeState.visual.beforeLabel}
                      onChange={(e) => {
                        const beforeLabel = e.currentTarget.value;
                        patchState(safeChapterIdx, safeStateIdx, (st) =>
                          st.visual.kind === 'swipe' ? { ...st, visual: { ...st.visual, beforeLabel } } : st,
                        );
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>右图标签</span>
                    <input
                      value={activeState.visual.afterLabel}
                      onChange={(e) => {
                        const afterLabel = e.currentTarget.value;
                        patchState(safeChapterIdx, safeStateIdx, (st) =>
                          st.visual.kind === 'swipe' ? { ...st, visual: { ...st.visual, afterLabel } } : st,
                        );
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>左图 URL（可选）</span>
                    <input
                      value={activeState.visual.beforeSrc}
                      placeholder="https://... 或留空使用示意底图"
                      onChange={(e) => {
                        const beforeSrc = e.currentTarget.value;
                        patchState(safeChapterIdx, safeStateIdx, (st) =>
                          st.visual.kind === 'swipe' ? { ...st, visual: { ...st.visual, beforeSrc } } : st,
                        );
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>右图 URL（可选）</span>
                    <input
                      value={activeState.visual.afterSrc}
                      placeholder="https://... 或留空使用示意底图"
                      onChange={(e) => {
                        const afterSrc = e.currentTarget.value;
                        patchState(safeChapterIdx, safeStateIdx, (st) =>
                          st.visual.kind === 'swipe' ? { ...st, visual: { ...st.visual, afterSrc } } : st,
                        );
                      }}
                    />
                  </label>
                </div>
              )}

              {activeState.visual.kind === 'formula' && (
                <div className="wb-simple-list">
                  <div className="form-grid">
                    <label className="field">
                      <span>安全数学表达式（支持变量名与四则/sqrt/sin/log）</span>
                      <input
                        value={activeState.visual.expression}
                        onChange={(e) => {
                          const expression = e.currentTarget.value;
                          patchState(safeChapterIdx, safeStateIdx, (st) =>
                            st.visual.kind === 'formula' ? { ...st, visual: { ...st.visual, expression } } : st,
                          );
                        }}
                      />
                    </label>
                    <label className="field">
                      <span>结果名称</span>
                      <input
                        value={activeState.visual.resultLabel}
                        onChange={(e) => {
                          const resultLabel = e.currentTarget.value;
                          patchState(safeChapterIdx, safeStateIdx, (st) =>
                            st.visual.kind === 'formula' ? { ...st, visual: { ...st.visual, resultLabel } } : st,
                          );
                        }}
                      />
                    </label>
                    <label className="field">
                      <span>结果单位（可选）</span>
                      <input
                        value={activeState.visual.resultUnit ?? ''}
                        placeholder="如 m / %"
                        onChange={(e) => {
                          const resultUnit = e.currentTarget.value.trim() || undefined;
                          patchState(safeChapterIdx, safeStateIdx, (st) =>
                            st.visual.kind === 'formula' ? { ...st, visual: { ...st.visual, resultUnit } } : st,
                          );
                        }}
                      />
                    </label>
                    <div className="pending-row">
                      <label className="field">
                        <span>量程下限</span>
                        <input
                          type="number"
                          value={activeState.visual.minResult ?? 0}
                          onChange={(e) => {
                            const minResult = Number(e.currentTarget.value);
                            if (!Number.isFinite(minResult)) return;
                            patchState(safeChapterIdx, safeStateIdx, (st) =>
                              st.visual.kind === 'formula' ? { ...st, visual: { ...st.visual, minResult } } : st,
                            );
                          }}
                        />
                      </label>
                      <label className="field">
                        <span>量程上限</span>
                        <input
                          type="number"
                          value={activeState.visual.maxResult ?? 100}
                          onChange={(e) => {
                            const maxResult = Number(e.currentTarget.value);
                            if (!Number.isFinite(maxResult)) return;
                            patchState(safeChapterIdx, safeStateIdx, (st) =>
                              st.visual.kind === 'formula' ? { ...st, visual: { ...st.visual, maxResult } } : st,
                            );
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div className="wb-section-head">
                    <span className="wb-control-label">公式滑条参数（1–3 个）</span>
                    {activeState.visual.params.length < 3 && (
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => {
                          patchState(safeChapterIdx, safeStateIdx, (st) => {
                            if (st.visual.kind !== 'formula' || st.visual.params.length >= 3) return st;
                            const n = st.visual.params.length + 1;
                            return {
                              ...st,
                              visual: {
                                ...st.visual,
                                params: [
                                  ...st.visual.params,
                                  { id: `p${Date.now().toString(36)}`, name: `x${n}`, label: `参数 ${n}`, min: 0, max: 100, step: 1, defaultValue: 50 },
                                ],
                              },
                            };
                          });
                        }}
                      >
                        + 添加参数
                      </button>
                    )}
                  </div>
                  {activeState.visual.params.map((p, pi, list) => (
                    <div key={p.id} className="wb-card-item">
                      <div className="form-grid">
                        <label className="field">
                          <span>变量名</span>
                          <input
                            value={p.name}
                            onChange={(e) => {
                              const name = e.currentTarget.value.replace(/[^a-zA-Z0-9_]/g, '');
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'formula'
                                  ? { ...st, visual: { ...st.visual, params: st.visual.params.map((it, at) => (at === pi ? { ...it, name: name || it.name } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>显示名称</span>
                          <input
                            value={p.label}
                            onChange={(e) => {
                              const label = e.currentTarget.value;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'formula'
                                  ? { ...st, visual: { ...st.visual, params: st.visual.params.map((it, at) => (at === pi ? { ...it, label } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                      </div>
                      <div className="pending-row">
                        <label className="field">
                          <span>最小值</span>
                          <input
                            type="number"
                            step="any"
                            value={p.min}
                            onChange={(e) => {
                              const min = Number(e.currentTarget.value);
                              if (!Number.isFinite(min)) return;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'formula'
                                  ? { ...st, visual: { ...st.visual, params: st.visual.params.map((it, at) => (at === pi ? { ...it, min } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>最大值</span>
                          <input
                            type="number"
                            step="any"
                            value={p.max}
                            onChange={(e) => {
                              const max = Number(e.currentTarget.value);
                              if (!Number.isFinite(max)) return;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'formula'
                                  ? { ...st, visual: { ...st.visual, params: st.visual.params.map((it, at) => (at === pi ? { ...it, max } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>步长</span>
                          <input
                            type="number"
                            step="any"
                            value={p.step}
                            onChange={(e) => {
                              const step = Number(e.currentTarget.value);
                              if (!Number.isFinite(step) || step <= 0) return;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'formula'
                                  ? { ...st, visual: { ...st.visual, params: st.visual.params.map((it, at) => (at === pi ? { ...it, step } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>默认值</span>
                          <input
                            type="number"
                            step="any"
                            value={p.defaultValue}
                            onChange={(e) => {
                              const defaultValue = Number(e.currentTarget.value);
                              if (!Number.isFinite(defaultValue)) return;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'formula'
                                  ? { ...st, visual: { ...st.visual, params: st.visual.params.map((it, at) => (at === pi ? { ...it, defaultValue } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                      </div>
                      {list.length > 1 && (
                        <button
                          type="button"
                          className="button compact"
                          onClick={() => {
                            patchState(safeChapterIdx, safeStateIdx, (st) =>
                              st.visual.kind === 'formula'
                                ? { ...st, visual: { ...st.visual, params: st.visual.params.filter((_, at) => at !== pi) } }
                                : st,
                            );
                          }}
                        >
                          删除参数
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {activeState.visual.kind === 'hotspot' && (
                <div className="wb-simple-list">
                  <label className="field">
                    <span>自定义底图 / SVG 地址（可选，留空显示坐标点阵）</span>
                    <input
                      value={activeState.visual.src ?? ''}
                      placeholder="https://..."
                      onChange={(e) => {
                        const src = e.currentTarget.value.trim() || undefined;
                        patchState(safeChapterIdx, safeStateIdx, (st) =>
                          st.visual.kind === 'hotspot' ? { ...st, visual: { ...st.visual, src } } : st,
                        );
                      }}
                    />
                  </label>
                  <div className="wb-section-head">
                    <span className="wb-control-label">交互热点列表（最多 12 个）</span>
                    {activeState.visual.pins.length < 12 && (
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => {
                          patchState(safeChapterIdx, safeStateIdx, (st) => {
                            if (st.visual.kind !== 'hotspot' || st.visual.pins.length >= 12) return st;
                            const n = st.visual.pins.length + 1;
                            return {
                              ...st,
                              visual: {
                                ...st.visual,
                                pins: [
                                  ...st.visual.pins,
                                  { id: `pin-${Date.now().toString(36)}`, xPct: 50, yPct: 50, label: `热点 ${n}`, detail: '点击此热点时展示的要素解说。', metric: '' },
                                ],
                              },
                            };
                          });
                        }}
                      >
                        + 添加热点
                      </button>
                    )}
                  </div>
                  {activeState.visual.pins.map((pin, pi, list) => (
                    <div key={pin.id} className="wb-card-item">
                      <div className="form-grid">
                        <label className="field">
                          <span>热点 #{pi + 1} 标题</span>
                          <input
                            value={pin.label}
                            onChange={(e) => {
                              const label = e.currentTarget.value;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'hotspot'
                                  ? { ...st, visual: { ...st.visual, pins: st.visual.pins.map((it, at) => (at === pi ? { ...it, label } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>指标徽标（可选）</span>
                          <input
                            value={pin.metric ?? ''}
                            onChange={(e) => {
                              const metric = e.currentTarget.value || undefined;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'hotspot'
                                  ? { ...st, visual: { ...st.visual, pins: st.visual.pins.map((it, at) => (at === pi ? { ...it, metric } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                      </div>
                      <div className="pending-row">
                        <label className="field">
                          <span>X 位置 (%)</span>
                          <input
                            type="number"
                            min={4}
                            max={96}
                            value={pin.xPct}
                            onChange={(e) => {
                              const xPct = Math.max(4, Math.min(96, Number(e.currentTarget.value) || 50));
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'hotspot'
                                  ? { ...st, visual: { ...st.visual, pins: st.visual.pins.map((it, at) => (at === pi ? { ...it, xPct } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>Y 位置 (%)</span>
                          <input
                            type="number"
                            min={6}
                            max={94}
                            value={pin.yPct}
                            onChange={(e) => {
                              const yPct = Math.max(6, Math.min(94, Number(e.currentTarget.value) || 50));
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'hotspot'
                                  ? { ...st, visual: { ...st.visual, pins: st.visual.pins.map((it, at) => (at === pi ? { ...it, yPct } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                      </div>
                      <label className="field">
                        <span>热点解说</span>
                        <input
                          value={pin.detail}
                          onChange={(e) => {
                            const detail = e.currentTarget.value;
                            patchState(safeChapterIdx, safeStateIdx, (st) =>
                              st.visual.kind === 'hotspot'
                                ? { ...st, visual: { ...st.visual, pins: st.visual.pins.map((it, at) => (at === pi ? { ...it, detail } : it)) } }
                                : st,
                            );
                          }}
                        />
                      </label>
                      {list.length > 1 && (
                        <button
                          type="button"
                          className="button compact"
                          onClick={() => {
                            patchState(safeChapterIdx, safeStateIdx, (st) =>
                              st.visual.kind === 'hotspot'
                                ? { ...st, visual: { ...st.visual, pins: st.visual.pins.filter((_, at) => at !== pi) } }
                                : st,
                            );
                          }}
                        >
                          删除热点
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {activeState.visual.kind === 'timeline' && (
                <div className="wb-simple-list">
                  <div className="wb-section-head">
                    <span className="wb-control-label">演化阶段节点（1–8 个）</span>
                    {activeState.visual.steps.length < 8 && (
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => {
                          patchState(safeChapterIdx, safeStateIdx, (st) => {
                            if (st.visual.kind !== 'timeline' || st.visual.steps.length >= 8) return st;
                            const n = st.visual.steps.length + 1;
                            return {
                              ...st,
                              visual: {
                                ...st.visual,
                                steps: [
                                  ...st.visual.steps,
                                  { id: `step-${Date.now().toString(36)}`, tag: `阶段 ${String(n).padStart(2, '0')}`, title: `新演化阶段 ${n}`, detail: '描述该阶段的空间演变特征或操作步骤。' },
                                ],
                              },
                            };
                          });
                        }}
                      >
                        + 添加阶段
                      </button>
                    )}
                  </div>
                  {activeState.visual.steps.map((step, si, list) => (
                    <div key={step.id} className="wb-card-item">
                      <div className="form-grid">
                        <label className="field">
                          <span>节点标签</span>
                          <input
                            value={step.tag}
                            onChange={(e) => {
                              const tag = e.currentTarget.value;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'timeline'
                                  ? { ...st, visual: { ...st.visual, steps: st.visual.steps.map((it, at) => (at === si ? { ...it, tag } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        <label className="field">
                          <span>节点标题</span>
                          <input
                            value={step.title}
                            onChange={(e) => {
                              const title = e.currentTarget.value;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'timeline'
                                  ? { ...st, visual: { ...st.visual, steps: st.visual.steps.map((it, at) => (at === si ? { ...it, title } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                      </div>
                      <label className="field">
                        <span>节点说明</span>
                        <input
                          value={step.detail}
                          onChange={(e) => {
                            const detail = e.currentTarget.value;
                            patchState(safeChapterIdx, safeStateIdx, (st) =>
                              st.visual.kind === 'timeline'
                                ? { ...st, visual: { ...st.visual, steps: st.visual.steps.map((it, at) => (at === si ? { ...it, detail } : it)) } }
                                : st,
                            );
                          }}
                        />
                      </label>
                      <div className="pending-row">
                        <label className="field">
                          <span>指标/指令徽标（可选）</span>
                          <input
                            value={step.metric ?? ''}
                            onChange={(e) => {
                              const metric = e.currentTarget.value || undefined;
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'timeline'
                                  ? { ...st, visual: { ...st.visual, steps: st.visual.steps.map((it, at) => (at === si ? { ...it, metric } : it)) } }
                                  : st,
                              );
                            }}
                          />
                        </label>
                        {list.length > 1 && (
                          <button
                            type="button"
                            className="button compact"
                            onClick={() => {
                              patchState(safeChapterIdx, safeStateIdx, (st) =>
                                st.visual.kind === 'timeline'
                                  ? { ...st, visual: { ...st.visual, steps: st.visual.steps.filter((_, at) => at !== si) } }
                                  : st,
                              );
                            }}
                          >
                            删除阶段
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'quiz' && (
          <div className="wb-simple-list">
            <div className="wb-section-head">
              <h2>随堂自测题（自动生成工作台最后一节）</h2>
              <button
                type="button"
                className="button compact"
                onClick={() => patchCourse((prev) => ({
                  ...prev,
                  quiz: [
                    ...prev.quiz,
                    {
                      id: `q-${Date.now().toString(36)}`,
                      prompt: '新自测题干',
                      choices: [
                        { id: 'a', label: '选项 A（正确）' },
                        { id: 'b', label: '选项 B' },
                      ],
                      answer: 'a',
                      explain: '在这里写简洁明了的答案解析。',
                      chapterId: prev.chapters[0]?.id,
                    },
                  ],
                }))}
              >
                + 添加题目
              </button>
            </div>
            {course.quiz.map((q, qi) => (
              <div key={q.id} className="wb-card-item">
                <label className="field">
                  <span>第 {qi + 1} 题题干</span>
                  <input
                    value={q.prompt}
                    onChange={(e) => {
                      const prompt = e.currentTarget.value;
                      patchCourse((prev) => ({ ...prev, quiz: prev.quiz.map((item, at) => (at === qi ? { ...item, prompt } : item)) }));
                    }}
                  />
                </label>
                <label className="field">
                  <span>答案解析</span>
                  <input
                    value={q.explain}
                    onChange={(e) => {
                      const explain = e.currentTarget.value;
                      patchCourse((prev) => ({ ...prev, quiz: prev.quiz.map((item, at) => (at === qi ? { ...item, explain } : item)) }));
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => patchCourse((prev) => ({ ...prev, quiz: prev.quiz.filter((_, at) => at !== qi) }))}
                >
                  删除该题
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'glossary' && (
          <div className="wb-simple-list">
            <div className="wb-section-head">
              <h2>概念速查手风琴（显示在工作台底部）</h2>
              <button
                type="button"
                className="button compact"
                onClick={() => patchCourse((prev) => ({
                  ...prev,
                  glossary: [...prev.glossary, { term: '新术语', detail: '用 1–2 句话解释这个核心概念。' }],
                }))}
              >
                + 添加术语
              </button>
            </div>
            {course.glossary.map((g, gi) => (
              <div key={gi} className="wb-card-item form-grid">
                <label className="field">
                  <span>术语名称</span>
                  <input
                    value={g.term}
                    onChange={(e) => {
                      const term = e.currentTarget.value;
                      patchCourse((prev) => ({ ...prev, glossary: prev.glossary.map((item, at) => (at === gi ? { ...item, term } : item)) }));
                    }}
                  />
                </label>
                <label className="field">
                  <span>解释说明</span>
                  <input
                    value={g.detail}
                    onChange={(e) => {
                      const detail = e.currentTarget.value;
                      patchCourse((prev) => ({ ...prev, glossary: prev.glossary.map((item, at) => (at === gi ? { ...item, detail } : item)) }));
                    }}
                  />
                </label>
                <button
                  type="button"
                  className="button compact"
                  onClick={() => patchCourse((prev) => ({ ...prev, glossary: prev.glossary.filter((_, at) => at !== gi) }))}
                >
                  删除术语
                </button>
              </div>
            ))}
          </div>
        )}

        {tab === 'meta' && (
          <div className="wb-simple-list">
            <label className="field">
              <span>课程大标题</span>
              <input value={course.title} maxLength={100} onChange={(e) => patchCourse((prev) => ({ ...prev, title: e.currentTarget.value }))} />
            </label>
            <label className="field">
              <span>课程副标题</span>
              <textarea rows={2} value={course.subtitle} maxLength={240} onChange={(e) => patchCourse((prev) => ({ ...prev, subtitle: e.currentTarget.value }))} />
            </label>
            <label className="field">
              <span>数据来源与署名</span>
              <input value={course.attribution} maxLength={300} onChange={(e) => patchCourse((prev) => ({ ...prev, attribution: e.currentTarget.value }))} />
            </label>
            <div className="wb-section-toggles">
              <span className="wb-control-label">可选板块开关（不想要可直接隐藏）</span>
              <div className="chapter-readout-buttons">
                <button
                  type="button"
                  className={`button compact${course.sections?.showQuiz !== false ? ' primary' : ''}`}
                  onClick={() => patchCourse((prev) => ({
                    ...prev,
                    sections: { ...prev.sections, showQuiz: prev.sections?.showQuiz === false },
                  }))}
                >
                  {course.sections?.showQuiz !== false ? '已开启：随堂自测' : '已隐藏：随堂自测'}
                </button>
                <button
                  type="button"
                  className={`button compact${course.sections?.showGlossary !== false ? ' primary' : ''}`}
                  onClick={() => patchCourse((prev) => ({
                    ...prev,
                    sections: { ...prev.sections, showGlossary: prev.sections?.showGlossary === false },
                  }))}
                >
                  {course.sections?.showGlossary !== false ? '已开启：概念速查' : '已隐藏：概念速查'}
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'sdk' && (
          <div className="wb-sdk-catalog">
            <p className="detail-plain">
              以下组件与安全 API 已通过 <code>window.AGISTutorCourseSDK</code>（v{AGISTutorCourseSDK.version}）与 <code>src/course-sdk</code> 统一开放，默认自带项目亮/暗双主题样式，严格隔离 API Key 与私有存储：
            </p>
            <div className="wb-sdk-grid">
              {AGISTutorCourseSDK.catalog.map((entry) => (
                <article key={entry.id} className="wb-sdk-card">
                  <div className="wb-sdk-card-head">
                    <strong>{entry.name}</strong>
                    <span className="status-chip">{entry.kind === 'component' ? '默认样式组件' : '安全公开 API'}</span>
                  </div>
                  <p>{entry.summary}</p>
                  <p className="small-note">适用场景：{entry.usage}</p>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
