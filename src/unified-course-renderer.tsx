import { useEffect, useMemo, useState } from 'react';
import { AGISTutorCourseSDK } from './course-sdk';
import type { CourseChapter } from './ui/CourseChapterDeck';
import type { QuizQuestion } from './ui/ExercismQuiz';
import { resolveSliderStateId, StateVisual } from './workbench-course-renderer';
import SceneMap from './scene-map';
import { buildSceneLayer, deriveLegend, sceneCameraOf, tableModel as buildTableModel } from './scene-data';
import type { SceneLayer } from './scene-types';
import type { CourseModule, UnifiedCourse } from './unified-course';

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

export function UnifiedCourseRenderer({
  course,
  activeModuleIndex,
  onModuleChange,
  onOpenLab,
  onComplete,
  preview = false,
}: {
  course: UnifiedCourse;
  activeModuleIndex?: number;
  onModuleChange?: (index: number) => void;
  onOpenLab?: (labIndex: number) => void;
  onComplete?: () => void;
  preview?: boolean;
}) {
  const [deckIndex, setDeckIndex] = useState(activeModuleIndex ?? 0);
  const [selectedStates, setSelectedStates] = useState<Record<string, string>>({});
  const [sliderValues, setSliderValues] = useState<Record<string, number>>({});
  const [explored, setExplored] = useState<Record<string, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [visitedModules, setVisitedModules] = useState<Set<number>>(() => new Set([0]));
  const [completedFired, setCompletedFired] = useState(false);

  useEffect(() => {
    if (typeof activeModuleIndex === 'number' && activeModuleIndex !== deckIndex) {
      setDeckIndex(activeModuleIndex);
    }
  }, [activeModuleIndex]);

  const sceneLayers: SceneLayer[] = useMemo(() => {
    return course.layers.flatMap((layer) => {
      try {
        return [buildSceneLayer(layer)];
      } catch {
        return [];
      }
    });
  }, [course.layers]);

  const layerNameMap = useMemo(
    () => new Map(course.layers.map((l) => [l.id, l.name])),
    [course.layers],
  );

  const dataVersion = useMemo(
    () => `${course.id}:${course.layers.map((l) => `${l.id}:${l.data.features.length}`).join(',')}`,
    [course.id, course.layers],
  );

  const moduleIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    course.modules.forEach((mod, idx) => {
      map.set(mod.id, idx);
      if (mod.kind === 'interactive') map.set(mod.chapter.id, idx);
      if (mod.kind === 'map-scene') map.set(mod.scene.id, idx);
    });
    return map;
  }, [course.modules]);

  // Track lab ordinal index for each gis-lab module
  const labOrdinalMap = useMemo(() => {
    const map = new Map<string, number>();
    let ordinal = 0;
    for (const mod of course.modules) {
      if (mod.kind === 'gis-lab') {
        map.set(mod.id, ordinal);
        ordinal += 1;
      }
    }
    return map;
  }, [course.modules]);

  const deckChapters: CourseChapter[] = useMemo(() => {
    const items: CourseChapter[] = course.modules.map((mod: CourseModule) => {
      const markExplored = () => {
        if (!explored[mod.id]) {
          setExplored((prev) => ({ ...prev, [mod.id]: true }));
        }
      };

      if (mod.kind === 'interactive') {
        const chapter = mod.chapter;
        const ctrl = chapter.control;
        const currentSliderVal = ctrl?.kind === 'slider'
          ? (sliderValues[chapter.id] ?? ctrl.defaultValue)
          : undefined;

        const currentStateId = !ctrl
          ? (chapter.states[0]?.id ?? '')
          : ctrl.kind === 'slider'
            ? resolveSliderStateId(chapter, currentSliderVal ?? ctrl.defaultValue)
            : (selectedStates[chapter.id] ?? ctrl.options[0]?.id ?? chapter.states[0]?.id ?? '');

        const activeState = chapter.states.find((s) => s.id === currentStateId) ?? chapter.states[0];

        const renderControl = () => {
          if (!ctrl) return null;
          if (ctrl.kind === 'buttons') {
            return (
              <div className="wb-control-block">
                <span className="wb-control-label">{ctrl.label}</span>
                <SegmentedButtons
                  value={currentStateId}
                  ariaLabel={ctrl.label}
                  options={ctrl.options.map((o) => ({ value: o.id, label: o.label }))}
                  onChange={(next) => {
                    setSelectedStates((prev) => ({ ...prev, [chapter.id]: next }));
                    markExplored();
                  }}
                />
              </div>
            );
          }
          if (ctrl.kind === 'select') {
            return (
              <div className="wb-control-block">
                <span className="wb-control-label">{ctrl.label}</span>
                <CustomSelect
                  value={currentStateId}
                  ariaLabel={ctrl.label}
                  options={ctrl.options.map((o) => ({ value: o.id, label: o.label, meta: o.meta }))}
                  onChange={(next) => {
                    setSelectedStates((prev) => ({ ...prev, [chapter.id]: next }));
                    markExplored();
                  }}
                />
              </div>
            );
          }
          const sliderVal = currentSliderVal ?? ctrl.defaultValue;
          const activeStop = ctrl.stops.find((s) => sliderVal <= s.max)
            ?? ctrl.stops[ctrl.stops.length - 1];
          return (
            <div className="wb-control-block">
              <TactileSlider
                label={ctrl.label}
                value={sliderVal}
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                valueText={`${sliderVal} ${ctrl.unit}${activeStop?.badge ? ` · ${activeStop.badge}` : ''}`}
                onChange={(next) => {
                  setSliderValues((prev) => ({ ...prev, [chapter.id]: next }));
                  markExplored();
                }}
              />
            </div>
          );
        };

        return {
          id: mod.id,
          code: mod.code,
          title: chapter.title,
          mission: chapter.missionPrompt
            ? {
              prompt: chapter.missionPrompt,
              done: Boolean(explored[mod.id]),
              doneLabel: chapter.missionDoneLabel ?? '已完成本节互动探索',
            }
            : undefined,
          canvas: () => (
            <ExhibitFrame
              code={mod.code}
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
              {activeState ? (
                <StateVisual
                  key={`${chapter.id}:${activeState.id}`}
                  state={activeState}
                  liveDepthKm={currentSliderVal}
                  onInteract={markExplored}
                />
              ) : null}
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
      }

      if (mod.kind === 'map-scene') {
        const scene = mod.scene;
        const camera = sceneCameraOf(scene, sceneLayers);
        const legend = deriveLegend(scene, sceneLayers);
        const tableModel = scene.table ? buildTableModel(scene, sceneLayers) : null;

        return {
          id: mod.id,
          code: mod.code,
          title: scene.label || scene.title || '地图讲解',
          splitVariant: 'map',
          canvas: () => (
            <ExhibitFrame
              code={mod.code}
              title={scene.title || scene.label}
              meta={`GeoJSON 实景地图 · ${scene.map.layers.filter((l) => l.visible).length} 个可见图层`}
              variant="diorama"
            >
              {sceneLayers.length > 0 ? (
                <div className="uni-map-stage">
                  <SceneMap
                    layers={sceneLayers}
                    scene={scene}
                    camera={camera}
                    legend={legend}
                    variant="custom"
                    padding={24}
                    attribution={course.attribution || '教学用课程数据'}
                    dataVersion={`${dataVersion}:${scene.id}`}
                  />
                </div>
              ) : (
                <div className="uni-empty-stage">
                  <p>该地图讲解节尚未上传 GeoJSON 图层。</p>
                </div>
              )}
            </ExhibitFrame>
          ),
          readout: () => (
            <ChapterReadout
              question={scene.question || '观察左侧真实空间数据分布，能发现哪些地理规律？'}
              title={scene.title}
              tag="GeoJSON 地图"
              conclusion={scene.body}
              controls={
                <div className="uni-map-readout-extra">
                  {scene.observation && (
                    <p className="uni-observation-box">
                      <strong>观察提示：</strong>{scene.observation}
                    </p>
                  )}
                  {tableModel && tableModel.rows.length > 0 && (
                    <div className="uni-mini-table-wrap">
                      <table className="uni-mini-table">
                        <thead>
                          <tr>
                            {tableModel.columns.map((col) => (
                              <th key={col.key}>{col.label}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {tableModel.rows.slice(0, 8).map((row) => (
                            <tr key={`${row.ref.layerId}:${row.ref.featureId}`}>
                              {tableModel.columns.map((col) => (
                                <td key={col.key}>{row.values[col.key] ?? '—'}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              }
            />
          ),
        };
      }

      // mod.kind === 'gis-lab'
      const stage = mod.stage;
      const labIdx = labOrdinalMap.get(mod.id) ?? 0;
      const stageScene = {
        id: `lab-preview-${mod.id}`,
        label: stage.title,
        title: stage.title,
        body: stage.body,
        map: { layers: stage.layers },
      };
      const stageCamera = stage.view
        ? { kind: 'view' as const, center: stage.view.center, zoom: Math.max(1, Math.min(18, Math.log2(156543.03392 / stage.view.metersPerPixel))) }
        : sceneCameraOf(stageScene, sceneLayers);

      return {
        id: mod.id,
        code: mod.code,
        title: stage.title || 'GIS 实操',
        splitVariant: 'map',
        canvas: () => (
          <ExhibitFrame
            code={mod.code}
            title={stage.title}
            meta={stage.attributeQuery ? 'RustGIS 实操 · SQL 自动判题' : 'RustGIS 实操关卡'}
            variant="diorama"
          >
            {sceneLayers.length > 0 ? (
              <div className="uni-map-stage">
                <SceneMap
                  layers={sceneLayers}
                  scene={stageScene}
                  camera={stageCamera}
                  variant="custom"
                  padding={24}
                  attribution={course.attribution || '教学用课程数据'}
                  dataVersion={`${dataVersion}:lab:${mod.id}`}
                />
              </div>
            ) : (
              <div className="uni-empty-stage">
                <p>请先为课程添加 GeoJSON 图层以启用 RustGIS 实操。</p>
              </div>
            )}
          </ExhibitFrame>
        ),
        readout: () => (
          <ChapterReadout
            question="准备好动手操作了吗？进入本地 RustGIS 工作台完成本关空间任务。"
            title={stage.title}
            tag={stage.attributeQuery ? 'SQL 自动判题' : 'RustGIS 实操'}
            conclusion={stage.body}
            metrics={[
              { label: '包含图层', value: `${stage.layers.length} 个` },
              ...(stage.attributeQuery
                ? [{ label: '预期命中', value: `${stage.attributeQuery.expectedFeatureIds.length} 个要素` }]
                : []),
            ]}
            controls={
              <div className="uni-lab-controls">
                {stage.steps.length > 0 && (
                  <ol className="uni-lab-steps">
                    {stage.steps.map((s, si) => <li key={si}>{s}</li>)}
                  </ol>
                )}
                {stage.attributeQuery && (
                  <div className="uni-lab-sql-preview">
                    <span>参考查询图层：{layerNameMap.get(stage.attributeQuery.layerId) ?? stage.attributeQuery.layerId}</span>
                  </div>
                )}
                {!preview && onOpenLab && (
                  <button
                    type="button"
                    className="button primary"
                    disabled={!sceneLayers.length}
                    onClick={() => onOpenLab(labIdx)}
                  >
                    进入 RustGIS 实操工作台 →
                  </button>
                )}
                {preview && (
                  <p className="small-note">预览模式不启动全屏 RustGIS；保存课程后在学生视角可完整体验。</p>
                )}
              </div>
            }
          />
        ),
      };
    });

    if (course.sections?.showQuiz !== false && course.quiz.length > 0) {
      const quizQuestions: QuizQuestion[] = course.quiz.map((q) => {
        const linkedIdx = q.chapterId ? moduleIndexMap.get(q.chapterId) : undefined;
        const linkedMod = linkedIdx !== undefined ? course.modules[linkedIdx] : undefined;
        const linkedTitle = linkedMod
          ? (linkedMod.kind === 'interactive'
            ? linkedMod.chapter.title
            : linkedMod.kind === 'map-scene'
              ? linkedMod.scene.label
              : linkedMod.stage.title)
          : undefined;
        return {
          id: q.id,
          prompt: q.prompt,
          choices: q.choices,
          answer: q.answer,
          explain: q.explain,
          chapterTag: linkedMod && linkedTitle ? `${linkedMod.code} · ${linkedTitle}` : undefined,
          onReviewChapter: linkedIdx !== undefined ? () => setDeckIndex(linkedIdx) : undefined,
        };
      });

      const code = String(course.modules.length + 1).padStart(2, '0');
      items.push({
        id: 'uni-quiz',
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
  }, [course, sceneLayers, dataVersion, selectedStates, sliderValues, explored, quizAnswers, moduleIndexMap, labOrdinalMap, layerNameMap, preview, onOpenLab]);

  useEffect(() => {
    setDeckIndex((prev) => Math.max(0, Math.min(deckChapters.length - 1, prev)));
  }, [deckChapters.length]);

  // Trigger course completion once when learner finishes quiz or visits all chapters
  useEffect(() => {
    if (preview || completedFired || !onComplete) return;
    const hasQuiz = course.sections?.showQuiz !== false && course.quiz.length > 0;
    if (hasQuiz) {
      const allAnswered = course.quiz.every((q) => Boolean(quizAnswers[q.id]));
      if (allAnswered) {
        setCompletedFired(true);
        onComplete();
      }
    } else if (course.modules.length > 0 && visitedModules.size >= course.modules.length) {
      setCompletedFired(true);
      onComplete();
    }
  }, [preview, completedFired, onComplete, course, quizAnswers, visitedModules]);

  // Report teaching context to global agent
  useEffect(() => {
    if (preview) return;
    const mod = course.modules[deckIndex];
    if (!mod) return;
    const chTitle = mod.kind === 'interactive'
      ? `${mod.code} · ${mod.chapter.title}`
      : mod.kind === 'map-scene'
        ? `${mod.code} · ${mod.scene.label || mod.scene.title}`
        : `${mod.code} · ${mod.stage.title}`;
    const summary = mod.kind === 'interactive'
      ? `${mod.chapter.question} ${mod.chapter.states[0]?.conclusion ?? ''}`
      : mod.kind === 'map-scene'
        ? `${mod.scene.question ?? ''} ${mod.scene.body}`
        : mod.stage.body;
    AGISTutorCourseSDK.api.reportTeachingContext({
      courseId: course.id,
      courseTitle: course.title,
      chapterTitle: chTitle,
      summary,
    });
  }, [preview, course, deckIndex]);

  return (
    <div className={preview ? 'wb-course-renderer is-preview' : 'wb-course-renderer'}>
      <CourseChapterDeck
        courseId={preview ? undefined : `uni:${course.id}`}
        chapters={deckChapters}
        activeIndex={deckIndex}
        onChapterChange={(idx) => {
          setDeckIndex(idx);
          setVisitedModules((prev) => {
            if (prev.has(idx)) return prev;
            const next = new Set(prev);
            next.add(idx);
            return next;
          });
          onModuleChange?.(idx);
        }}
      />

      {course.sections?.showGlossary !== false && course.glossary.length > 0 && (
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
