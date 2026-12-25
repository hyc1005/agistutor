import { DesktopPracticeNotice, isHandheldPractice } from './desktop-practice';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import Lab, { requestLabFullscreen } from './Lab';
import { LessonView } from './lesson-view';
import {
  courseHasTable, courseSceneLayers, customProject, readCourses, stageMapping, stageMappingKey, type CustomCourse,
} from './custom-course';
import { EARTH_SHOWCASE_ID, findBuiltinShowcaseCourse } from './earth-custom-showcase';
import type { LessonScene, SceneLayer } from './scene-types';
import { deriveLegend } from './scene-data';
import { recordCustomCourseCompletion } from './progress-store';

const CUSTOM_PADDING = 24;
const TABLE_INSET = 180;

function progressKey(course: CustomCourse) { return `agistutor:custom:${course.id}:progress`; }
function sceneKey(course: CustomCourse) { return `agistutor:custom:${course.id}:scene`; }
function projectKey(course: CustomCourse, stage: number) { return `agistutor:custom:${course.id}:stage:${stage}`; }

function readStage(course: CustomCourse) {
  try {
    const step = Number(localStorage.getItem(progressKey(course)));
    return Number.isInteger(step) && step >= 0 && step <= course.stages.length ? step : 0;
  } catch { return 0; }
}

function readSceneId(course: CustomCourse) {
  try { return localStorage.getItem(sceneKey(course)); } catch { return null; }
}

function saveSceneId(course: CustomCourse, id: string) {
  try { localStorage.setItem(sceneKey(course), id); } catch { /* Progress can still continue in this tab. */ }
}

function sceneIndexOf(scenes: readonly LessonScene[], id: string | null) {
  const index = id ? scenes.findIndex((scene) => scene.id === id) : -1;
  return index >= 0 ? index : 0;
}

function resolveView(course: CustomCourse | null, mode: 'auto' | 'learn' | 'lab'): 'learn' | 'lab' {
  if (!course) return 'learn';
  if (mode === 'lab') return 'lab';
  if (mode === 'learn') return course.scenes.length ? 'learn' : 'lab';
  return course.scenes.length ? 'learn' : 'lab';
}

type Props = { id: string; mode: 'auto' | 'learn' | 'lab'; header: ReactNode };

export default function CustomCoursePage({ id, mode, header }: Props) {
  const [course] = useState(() => readCourses().find((item) => item.id === id) ?? findBuiltinShowcaseCourse(id) ?? null);
  const isBuiltinShowcase = course?.id === EARTH_SHOWCASE_ID;
  const [view, setView] = useState<'learn' | 'lab'>(() => resolveView(course, mode));
  const scenes = course?.scenes ?? [];
  const [sceneIndex, setSceneIndex] = useState(() => sceneIndexOf(scenes, course ? readSceneId(course) : null));
  const [step, setStep] = useState(() => (course ? readStage(course) : 0));
  const [labMounted, setLabMounted] = useState(view === 'lab');
  const [run, setRun] = useState(0);

  const resolved = useMemo(() => {
    if (!course) return { layers: [] as SceneLayer[], error: '' };
    try { return { layers: courseSceneLayers(course), error: '' }; }
    catch (error) { return { layers: [] as SceneLayer[], error: error instanceof Error ? error.message : '课程数据无效。' }; }
  }, [course]);
  const layers = resolved.layers;
  const problem = resolved.error;

  const bottomInset = courseHasTable(scenes) ? TABLE_INSET : 0;
  const stageIndex = course ? Math.min(step, course.stages.length - 1) : 0;
  const mapping = useMemo(() => {
    if (!course) return null;
    try { return stageMapping(course, stageIndex); } catch { return null; }
  }, [course, stageIndex]);
  const initialProject = useMemo(() => (course ? customProject(course, stageIndex, mapping ?? undefined) : null), [course, stageIndex, mapping]);
  const dataVersion = course ? `${course.id}:${course.layers.map((layer) => `${layer.id}:${layer.data.features.length}`).join(',')}` : '';

  useEffect(() => {
    const next = resolveView(course, mode);
    setView(next);
    if (next === 'lab') setLabMounted(true);
  }, [mode, course]);

  function selectScene(index: number) {
    setSceneIndex(index);
    if (course && scenes[index]) saveSceneId(course, scenes[index].id);
  }

  function advance(next: number) {
    setStep(next);
    if (!course) return;
    try { localStorage.setItem(progressKey(course), String(next)); } catch { /* The current tab can still continue. */ }
    if (course.stages.length > 0 && next >= course.stages.length) {
      recordCustomCourseCompletion(course.id, course.title, course.badge);
    }
  }

  function resetLab() {
    if (!course) return;
    try {
      course.stages.forEach((_, index) => {
        const key = projectKey(course, index);
        localStorage.removeItem(key);
        localStorage.removeItem(stageMappingKey(key));
      });
    } catch { /* Reset still restarts this tab. */ }
    setRun((value) => value + 1);
    advance(0);
  }

  function resetStage() {
    if (!course) return;
    try {
      const key = projectKey(course, stageIndex);
      localStorage.removeItem(key);
      localStorage.removeItem(stageMappingKey(key));
    } catch { /* The remounted lab still recreates the project. */ }
    setRun((value) => value + 1);
  }

  function enterLab() {
    setLabMounted(true);
    setView('lab');
    location.hash = `#/course/${id}/lab`;
    if (!isHandheldPractice()) requestLabFullscreen();
  }

  function returnFromLab() {
    if (!course) return;
    const target = course.stages[stageIndex]?.reviewSceneId ?? readSceneId(course) ?? course.scenes[0]?.id ?? null;
    if (!target) { location.hash = '#/courses'; return; }
    saveSceneId(course, target);
    setSceneIndex(sceneIndexOf(course.scenes, target));
    setView('learn');
    location.hash = `#/course/${id}/learn`;
  }

  if (!course) return <>{header}<main className="layout lesson course-library">
    <div className="lesson-heading"><h1>自定义课程</h1><p>当前浏览器没有这门课程，请重新导入配置和数据。</p></div>
    <a className="button" href="#/courses">返回课程目录</a>
  </main></>;

  if (problem) return <>{header}<main className="layout lesson"><p className="feedback" role="alert">{problem}</p><a className="button" href="#/courses">返回课程目录</a></main></>;

  const stage = course.stages[stageIndex];
  const query = stage?.attributeQuery;
  const queryLayer = query ? course.layers.find((layer) => layer.id === query.layerId) : undefined;

  if (view === 'lab' && isHandheldPractice()) return <>{header}<DesktopPracticeNotice review={scenes.length ? `#/course/${id}/learn` : '#/courses'} /></>;
  return <>
    {view === 'learn' && scenes.length > 0 && <LessonView
      header={header}
      heading={<>
        <a className="back" href="#/courses">← 课程目录</a>
        {isBuiltinShowcase && (
          <div className="showcase-banner" role="note">
            <span>正在体验官方地概示范样板（只读，不占用本地存储）。想改成自己的课程？</span>
            <a href="#/courses">返回目录一键复制改写 →</a>
          </div>
        )}
        <h1>{course.title}</h1>
      </>}
      scenes={scenes}
      index={sceneIndex}
      onSelect={selectScene}
      layers={layers}
      legend={(index) => deriveLegend(scenes[index], layers)}
      padding={CUSTOM_PADDING}
      bottomInset={bottomInset}
      attribution={course.attribution || '教学用课程数据'}
      variant="custom"
      dataVersion={dataVersion}
      caption={course.title}
      entry={{ label: step > 0 ? '返回实验' : '进入实验', disabled: !layers.length, onClick: enterLab }}
    />}
    {labMounted && initialProject && <div hidden={view !== 'lab'}>
      <Lab
        key={`${run}:${stageIndex}`}
        step={step}
        active={view === 'lab'}
        onAdvance={advance}
        onReview={returnFromLab}
        custom={{
          projectKey: projectKey(course, stageIndex),
          initialProject,
          title: course.title,
          attribution: course.attribution,
          reviewLabel: scenes.length ? ['返回讲解', 'Back to lesson'] : undefined,
          stageCount: course.stages.length,
          task: stage,
          mapping: mapping ?? undefined,
          query: query ? { ...query, layerName: queryLayer?.name ?? query.layerId } : undefined,
          reset: resetLab,
          resetStage,
        }}
      />
    </div>}
  </>;
}
