import { useState } from 'react';
import { toast } from 'sonner';
import { AGISTutorCourseSDK } from './course-sdk';
import {
  emptyWorkbenchCourse,
  upsertWorkbenchCourse,
  validateWorkbenchCourse,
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

function createTemplateChapter(kind: 'buttons' | 'select' | 'slider' | 'bars', index: number): WorkbenchChapter {
  const code = String(index + 1).padStart(2, '0');
  const id = `ch-${Date.now().toString(36)}-${index + 1}`;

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

  function insertChapter(kind: 'buttons' | 'select' | 'slider' | 'bars') {
    const nextIdx = course.chapters.length;
    const created = createTemplateChapter(kind, nextIdx);
    patchCourse((prev) => ({ ...prev, chapters: [...prev.chapters, created] }));
    setChapterIdx(nextIdx);
    setStateIdx(0);
    setTab('chapters');
    toast.success(`已插入「${created.title}」章节`);
  }

  function switchControlKind(kind: 'buttons' | 'select' | 'slider') {
    if (!activeChapter) return;
    if (activeChapter.control.kind === kind) return;
    patchChapter(safeChapterIdx, (ch) => {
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
            label: ch.control.label || '参数调节',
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
          ? { kind: 'select', label: ch.control.label || '选择状态', options }
          : { kind: 'buttons', label: ch.control.label || '切换状态', options: options.map(({ id, label }) => ({ id, label })) },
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
                <h2>1. 选择或插入章节</h2>
                <div className="wb-quick-inserts">
                  <button type="button" className="button compact" onClick={() => insertChapter('buttons')}>+ 分段按钮节</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('select')}>+ 下拉框节</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('slider')}>+ 精密滑条节</button>
                  <button type="button" className="button compact" onClick={() => insertChapter('bars')}>+ 柱状图节</button>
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
                <span className="wb-control-label">本节交互控件类型（默认内置项目同款样式）</span>
                <div className="chapter-readout-buttons">
                  <button
                    type="button"
                    className={`button compact${activeChapter.control.kind === 'buttons' ? ' primary' : ''}`}
                    onClick={() => switchControlKind('buttons')}
                  >
                    分段按钮组
                  </button>
                  <button
                    type="button"
                    className={`button compact${activeChapter.control.kind === 'select' ? ' primary' : ''}`}
                    onClick={() => switchControlKind('select')}
                  >
                    项目下拉框 (CustomSelect)
                  </button>
                  <button
                    type="button"
                    className={`button compact${activeChapter.control.kind === 'slider' ? ' primary' : ''}`}
                    onClick={() => switchControlKind('slider')}
                  >
                    精密游标滑条 (TactileSlider)
                  </button>
                </div>
              </div>

              <label className="field">
                <span>控件引导标签</span>
                <input
                  value={activeChapter.control.label}
                  maxLength={40}
                  onChange={(e) => {
                    const label = e.currentTarget.value;
                    patchChapter(safeChapterIdx, (ch) => ({ ...ch, control: { ...ch.control, label } }));
                  }}
                />
              </label>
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
