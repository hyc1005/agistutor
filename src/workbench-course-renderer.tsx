import { useEffect, useMemo, useState } from 'react';
import { AGISTutorCourseSDK } from './course-sdk';
import type { CourseChapter } from './ui/CourseChapterDeck';
import type { QuizQuestion } from './ui/ExercismQuiz';
import type { WorkbenchChapter, WorkbenchCourse, WorkbenchState, WorkbenchVisual } from './workbench-course';

const {
  CourseChapterDeck,
  ChapterReadout,
  ExhibitFrame,
  SegmentedButtons,
  CustomSelect,
  TactileSlider,
  ExercismQuiz,
  UiDisclosure,
} = AGISTutorCourseSDK.components;

function resolveSliderStateId(chapter: WorkbenchChapter, value: number): string {
  if (chapter.control.kind !== 'slider') return chapter.states[0]?.id ?? '';
  for (const stop of chapter.control.stops) {
    if (value <= stop.max) return stop.stateId;
  }
  return chapter.control.stops[chapter.control.stops.length - 1]?.stateId ?? chapter.states[0]?.id ?? '';
}

function DiagramStage({
  visual,
  liveDepthKm,
}: {
  visual: Extract<WorkbenchVisual, { kind: 'diagram' }>;
  liveDepthKm?: number;
}) {
  const { preset, focus } = visual;
  const depth = liveDepthKm ?? visual.depthKm ?? 35;

  if (preset === 'subduction') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="洋陆俯冲构造剖面图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <rect x="0" y="96" width="220" height="34" className="wbd-ocean" />
        <path d="M0,130 L175,130 Q205,132 232,165 L350,285 L312,285 L205,172 Q188,154 166,154 L0,154 Z" className="wbd-ocean-crust" />
        <path d="M210,126 L262,102 L292,66 L316,102 L480,104 L480,174 L245,174 Z" className="wbd-cont-crust" />
        <path d="M0,154 L166,154 L312,285 L0,285 Z" className="wbd-mantle" />
        <path d="M245,174 L480,174 L480,285 L350,285 Z" className="wbd-mantle" />
        <path d="M285,180 Q292,135 292,72" className="wbd-magma" fill="none" />
        <circle cx="204" cy="146" r="6" className="wbd-quake" />
        <circle cx="246" cy="186" r="5.5" className="wbd-quake-mid" />
        <circle cx="292" cy="232" r="6.5" className="wbd-quake-deep" />
        <circle cx="326" cy="264" r="6.5" className="wbd-quake-deep" />
        <text x="64" y="118" className="wbd-text">大洋板块 →</text>
        <text x="195" y="118" textAnchor="middle" className="wbd-text-accent">深海沟</text>
        <text x="292" y="54" textAnchor="middle" className="wbd-text">岛弧火山</text>
        <text x="392" y="142" textAnchor="middle" className="wbd-text">大陆岩石圈</text>
        <text x="396" y="256" textAnchor="middle" className="wbd-text-muted">贝尼奥夫深源震带</text>
      </svg>
    );
  }

  if (preset === 'collision') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="陆陆碰撞造山剖面图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <path d="M0,136 L145,136 L186,98 L224,62 L256,88 L294,74 L344,116 L480,124 L480,210 L265,232 L175,212 L0,188 Z" className="wbd-cont-crust" />
        <path d="M0,188 L175,212 L265,232 L480,210 L480,285 L0,285 Z" className="wbd-mantle" />
        <path d="M168,132 L212,186 M218,96 L258,196 M266,104 L298,192" className="wbd-fault" fill="none" />
        <circle cx="194" cy="148" r="6" className="wbd-quake" />
        <circle cx="242" cy="138" r="5.5" className="wbd-quake" />
        <circle cx="278" cy="166" r="5" className="wbd-quake-mid" />
        <text x="68" y="124" className="wbd-text">印度板块 →</text>
        <text x="386" y="112" className="wbd-text">← 欧亚板块</text>
        <text x="234" y="48" textAnchor="middle" className="wbd-text-accent">喜马拉雅山脉 · 青藏高原</text>
        <text x="238" y="218" textAnchor="middle" className="wbd-text">加厚陆壳山根（~70 km）</text>
      </svg>
    );
  }

  if (preset === 'ridge') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="大洋中脊拉张剖面图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <rect x="0" y="74" width="480" height="72" className="wbd-ocean" />
        <path d="M0,146 L160,140 L214,116 L232,128 L248,128 L266,116 L320,140 L480,146 L480,174 L268,166 L240,152 L212,166 L0,174 Z" className="wbd-ocean-crust" />
        <path d="M0,174 L212,166 L240,152 L268,166 L480,174 L480,285 L0,285 Z" className="wbd-mantle" />
        <path d="M240,276 L240,134" className="wbd-magma" fill="none" />
        <path d="M222,192 L240,150 L258,192" className="wbd-magma" fill="none" />
        <circle cx="240" cy="138" r="6" className="wbd-quake" />
        <circle cx="222" cy="144" r="4.5" className="wbd-quake" />
        <circle cx="258" cy="144" r="4.5" className="wbd-quake" />
        <text x="116" y="106" textAnchor="middle" className="wbd-text">← 板块扩张</text>
        <text x="364" y="106" textAnchor="middle" className="wbd-text">板块扩张 →</text>
        <text x="240" y="96" textAnchor="middle" className="wbd-text-accent">中央裂谷（浅源震 ~10 km）</text>
        <text x="240" y="256" textAnchor="middle" className="wbd-text-muted">软流圈减压上涌生成新洋壳</text>
      </svg>
    );
  }

  if (preset === 'transform') {
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="转换断层水平错动示意图">
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <polygon points="48,72 232,72 214,244 30,244" className="wbd-cont-crust" />
        <polygon points="248,56 446,56 428,228 230,228" className="wbd-ocean-crust" />
        <line x1="240" y1="42" x2="220" y2="258" className="wbd-fault-accent" />
        <path d="M126,184 L138,116" className="wbd-motion" />
        <path d="M350,104 L338,172" className="wbd-motion" />
        <circle cx="231" cy="148" r="7" className="wbd-quake" />
        <circle cx="226" cy="196" r="5" className="wbd-quake" />
        <text x="132" y="98" textAnchor="middle" className="wbd-text">板块 A（北移）</text>
        <text x="348" y="204" textAnchor="middle" className="wbd-text">板块 B（南移）</text>
        <text x="240" y="34" textAnchor="middle" className="wbd-text-accent">走滑转换断层（纯水平剪切）</text>
      </svg>
    );
  }

  if (preset === 'depth-profile') {
    const clamped = Math.max(10, Math.min(650, depth));
    const t = (clamped - 10) / 640;
    const focusX = 112 + t * 238;
    const focusY = 58 + t * 204;
    const bandColor = clamped <= 70 ? 'wbd-quake' : clamped <= 300 ? 'wbd-quake-mid' : 'wbd-quake-deep';
    return (
      <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label={`震源深度 ${clamped} km 俯冲剖面`}>
        <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
        <rect x="44" y="48" width="412" height="30" className="wbd-band-shallow" />
        <rect x="44" y="78" width="412" height="82" className="wbd-band-mid" />
        <rect x="44" y="160" width="412" height="110" className="wbd-band-deep" />
        <line x1="44" y1="78" x2="456" y2="78" className="wbd-dash" />
        <line x1="44" y1="160" x2="456" y2="160" className="wbd-dash" />
        <line x1="44" y1="270" x2="456" y2="270" className="wbd-dash" />
        <path d="M52,52 L116,52 L366,268 L334,268 L104,70 L52,70 Z" className="wbd-ocean-crust" />
        <line x1="44" y1={focusY} x2="456" y2={focusY} className="wbd-depth-cursor" />
        <circle cx={focusX} cy={focusY} r="13" className="wbd-pulse" />
        <circle cx={focusX} cy={focusY} r="6.5" className={bandColor} />
        <rect x={Math.min(344, focusX + 14)} y={Math.max(26, focusY - 14)} width="98" height="24" rx="6" className="wbd-badge-bg" />
        <text x={Math.min(393, focusX + 63)} y={Math.max(42, focusY + 2)} textAnchor="middle" className="wbd-text-accent">
          {clamped} km
        </text>
        <text x="52" y="68" className="wbd-text-mini">浅源 0–70 km</text>
        <text x="52" y="124" className="wbd-text-mini">中源 70–300 km</text>
        <text x="52" y="218" className="wbd-text-mini">深源 300–660 km（过渡带）</text>
        <text x="450" y="286" textAnchor="end" className="wbd-text-muted">660 km 下地幔边界</text>
      </svg>
    );
  }

  // earth-layers concentric cutaway
  const layers = [
    { id: 'crust', r: 122, label: '地壳', cls: 'wbd-layer-crust' },
    { id: 'mantle', r: 112, label: '地幔', cls: 'wbd-layer-mantle' },
    { id: 'outer-core', r: 64, label: '液态外核', cls: 'wbd-layer-outer' },
    { id: 'inner-core', r: 30, label: '固态内核', cls: 'wbd-layer-inner' },
  ] as const;

  return (
    <svg className="wb-diagram-svg" viewBox="0 0 480 300" role="img" aria-label="地球内部圈层与地震波传播剖面">
      <rect x="0" y="0" width="480" height="300" className="wbd-sky" />
      <g transform="translate(185, 152)">
        {layers.map((layer) => (
          <circle
            key={layer.id}
            cx="0"
            cy="0"
            r={layer.r}
            className={`${layer.cls}${focus === layer.id ? ' is-focused' : ''}`}
          />
        ))}
        {/* P wave crosses entire Earth */}
        <path d="M0,-122 Q26,-20 0,122" className="wbd-p-wave" fill="none" />
        {/* S wave stops at liquid outer core */}
        <path d="M0,-122 Q-26,-88 -24,-59" className="wbd-s-wave" fill="none" />
        <circle cx="-24" cy="-59" r="5" className="wbd-s-stop" />
      </g>
      <g transform="translate(334, 72)">
        <text x="0" y="0" className="wbd-text-accent">地震波传播对照</text>
        <line x1="0" y1="22" x2="26" y2="22" className="wbd-p-wave" />
        <text x="34" y="26" className="wbd-text">P 波（穿核）</text>
        <line x1="0" y1="48" x2="26" y2="48" className="wbd-s-wave" />
        <text x="34" y="52" className="wbd-text">S 波（外核阻断）</text>
        <text x="0" y="92" className="wbd-text-mini">古登堡面：2,891 km</text>
        <text x="0" y="114" className="wbd-text-mini">莱曼面：5,150 km</text>
        <text x="0" y="136" className="wbd-text-mini">地心深度：6,371 km</text>
      </g>
    </svg>
  );
}

function BarCompareStage({ visual }: { visual: Extract<WorkbenchVisual, { kind: 'bars' }> }) {
  const maxVal = Math.max(1, ...visual.items.map((item) => item.value));
  return (
    <div className="wb-bars-stage" role="list" aria-label="定量数据柱状对比">
      {visual.items.map((item) => {
        const pct = Math.max(6, Math.round((item.value / maxVal) * 100));
        return (
          <div key={item.label} className="wb-bar-row" role="listitem">
            <div className="wb-bar-head">
              <strong>{item.label}</strong>
              <span className="wb-bar-val">
                {item.value} {visual.unit}
                {item.note ? <em> · {item.note}</em> : null}
              </span>
            </div>
            <div className="wb-bar-track">
              <div className={`wb-bar-fill${item.accent ? ' is-accent' : ''}`} style={{ width: `${pct}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StateVisual({ state, liveDepthKm }: { state: WorkbenchState; liveDepthKm?: number }) {
  if (state.visual.kind === 'diagram') {
    return <DiagramStage visual={state.visual} liveDepthKm={liveDepthKm} />;
  }
  if (state.visual.kind === 'bars') {
    return <BarCompareStage visual={state.visual} />;
  }
  return (
    <figure className="wb-image-stage">
      <img src={state.visual.src} alt={state.visual.alt} />
      {state.visual.caption && <figcaption>{state.visual.caption}</figcaption>}
    </figure>
  );
}

export function WorkbenchCourseRenderer({
  course,
  activeChapterIndex,
  onChapterChange,
  preview = false,
}: {
  course: WorkbenchCourse;
  activeChapterIndex?: number;
  onChapterChange?: (index: number) => void;
  preview?: boolean;
}) {
  const [deckIndex, setDeckIndex] = useState(activeChapterIndex ?? 0);
  const [selectedStates, setSelectedStates] = useState<Record<string, string>>({});
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [explored, setExplored] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});

  useEffect(() => {
    if (typeof activeChapterIndex === 'number' && activeChapterIndex !== deckIndex) {
      setDeckIndex(activeChapterIndex);
    }
  }, [activeChapterIndex]);

  const chapterIndexMap = useMemo(
    () => new Map(course.chapters.map((ch, idx) => [ch.id, idx])),
    [course.chapters],
  );

  const deckChapters: CourseChapter[] = useMemo(() => {
    const items: CourseChapter[] = course.chapters.map((chapter) => {
      const currentSliderVal = chapter.control.kind === 'slider'
        ? (sliderValues[chapter.id] ?? chapter.control.defaultValue)
        : undefined;

      const currentStateId = chapter.control.kind === 'slider'
        ? resolveSliderStateId(chapter, currentSliderVal ?? chapter.control.defaultValue)
        : (selectedStates[chapter.id] ?? chapter.control.options[0]?.id ?? chapter.states[0]?.id ?? '');

      const activeState = chapter.states.find((s) => s.id === currentStateId) ?? chapter.states[0];

      const markExplored = () => {
        if (!explored[chapter.id]) {
          setExplored((prev) => ({ ...prev, [chapter.id]: true }));
        }
      };

      const renderControl = () => {
        if (chapter.control.kind === 'buttons') {
          return (
            <div className="wb-control-block">
              <span className="wb-control-label">{chapter.control.label}</span>
              <SegmentedButtons
                value={currentStateId}
                ariaLabel={chapter.control.label}
                options={chapter.control.options.map((o) => ({ value: o.id, label: o.label }))}
                onChange={(next) => {
                  setSelectedStates((prev) => ({ ...prev, [chapter.id]: next }));
                  markExplored();
                }}
              />
            </div>
          );
        }

        if (chapter.control.kind === 'select') {
          return (
            <div className="wb-control-block">
              <span className="wb-control-label">{chapter.control.label}</span>
              <CustomSelect
                value={currentStateId}
                ariaLabel={chapter.control.label}
                options={chapter.control.options.map((o) => ({ value: o.id, label: o.label, meta: o.meta }))}
                onChange={(next) => {
                  setSelectedStates((prev) => ({ ...prev, [chapter.id]: next }));
                  markExplored();
                }}
              />
            </div>
          );
        }

        const sliderVal = currentSliderVal ?? chapter.control.defaultValue;
        const activeStop = chapter.control.stops.find((s) => sliderVal <= s.max)
          ?? chapter.control.stops[chapter.control.stops.length - 1];
        return (
          <div className="wb-control-block">
            <TactileSlider
              label={chapter.control.label}
              value={sliderVal}
              min={chapter.control.min}
              max={chapter.control.max}
              step={chapter.control.step}
              valueText={`${sliderVal} ${chapter.control.unit}${activeStop?.badge ? ` · ${activeStop.badge}` : ''}`}
              onChange={(next) => {
                setSliderValues((prev) => ({ ...prev, [chapter.id]: next }));
                markExplored();
              }}
            />
          </div>
        );
      };

      return {
        id: chapter.id,
        code: chapter.code,
        title: chapter.title,
        mission: chapter.missionPrompt
          ? {
            prompt: chapter.missionPrompt,
            done: Boolean(explored[chapter.id]),
            doneLabel: chapter.missionDoneLabel ?? '已完成本节互动探索',
          }
          : undefined,
        canvas: () => (
          <ExhibitFrame
            code={chapter.code}
            title={chapter.exhibitTitle}
            meta={chapter.exhibitMeta}
            variant="diorama"
            meter={activeState?.meter ? (
              <div className="wb-meter">
                <span>{activeState.meter.label}</span>
                <strong>{activeState.meter.value}</strong>
              </div>
            ) : undefined}
            footer={activeState?.footerNote ? <span className="wb-footer-note">{activeState.footerNote}</span> : undefined}
          >
            {activeState ? <StateVisual state={activeState} liveDepthKm={currentSliderVal} /> : null}
          </ExhibitFrame>
        ),
        readout: () => (
          <ChapterReadout
            question={chapter.question}
            title={activeState?.title ?? chapter.title}
            tag={activeState?.tag}
            conclusion={activeState?.conclusion ?? ''}
            steadyConclusion
            metrics={activeState?.metrics}
            steadyMetrics
            controls={renderControl()}
          />
        ),
      };
    });

    if (course.quiz.length > 0) {
      const quizQuestions: QuizQuestion[] = course.quiz.map((q) => {
        const linkedIdx = q.chapterId ? chapterIndexMap.get(q.chapterId) : undefined;
        const linkedChapter = linkedIdx !== undefined ? course.chapters[linkedIdx] : undefined;
        return {
          id: q.id,
          prompt: q.prompt,
          choices: q.choices,
          answer: q.answer,
          explain: q.explain,
          chapterTag: linkedChapter ? `${linkedChapter.code} · ${linkedChapter.title}` : undefined,
          onReviewChapter: linkedIdx !== undefined ? () => setDeckIndex(linkedIdx) : undefined,
        };
      });

      const code = String(course.chapters.length + 1).padStart(2, '0');
      items.push({
        id: 'wb-quiz',
        code,
        title: '随堂自测',
        render: () => (
          <ExercismQuiz
            items={quizQuestions}
            answers={quizAnswers}
            onAnswer={(qid, cid) => setQuizAnswers((prev) => ({ ...prev, [qid]: cid }))}
            onReset={() => setQuizAnswers({})}
            practiceHref="#/courses"
            practiceLabel="返回自定义课程目录 →"
          />
        ),
      });
    }

    return items;
  }, [course, selectedStates, sliderValues, explored, quizAnswers, chapterIndexMap]);

  useEffect(() => {
    if (preview) return;
    const ch = course.chapters[deckIndex];
    if (!ch) return;
    AGISTutorCourseSDK.api.reportTeachingContext({
      courseId: course.id,
      courseTitle: course.title,
      chapterTitle: `${ch.code} · ${ch.title}`,
      summary: `${ch.question} ${ch.states[0]?.conclusion ?? ''}`,
    });
  }, [preview, course, deckIndex]);

  return (
    <div className={preview ? 'wb-course-renderer is-preview' : 'wb-course-renderer'}>
      <CourseChapterDeck
        courseId={preview ? undefined : `wb:${course.id}`}
        chapters={deckChapters}
        activeIndex={deckIndex}
        onChapterChange={(idx) => {
          setDeckIndex(idx);
          onChapterChange?.(idx);
        }}
      />

      {course.glossary.length > 0 && (
        <section className="wb-glossary" aria-label="概念速查">
          <h2 className="panel-title">概念速查</h2>
          <div className="wb-glossary-list">
            {course.glossary.map((item) => (
              <UiDisclosure key={item.term} summary={item.term}>
                <p>{item.detail}</p>
              </UiDisclosure>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
