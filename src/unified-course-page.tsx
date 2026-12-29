import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { requestAgentAssist } from './agent-context';
import { DesktopPracticeNotice, isHandheldPractice } from './desktop-practice';
import Lab, { requestLabFullscreen } from './Lab';
import { customProject, stageMapping, stageMappingKey } from './custom-course';
import { EARTH_UNIFIED_SHOWCASE_ID, findBuiltinUnifiedShowcase } from './earth-unified-showcase';
import { recordCustomCourseCompletion } from './progress-store';
import {
  cloneUnifiedCourse,
  readUnifiedCourses,
  unifiedToLabCourse,
  upsertUnifiedCourse,
  type UnifiedCourse,
} from './unified-course';
import { UnifiedCourseRenderer } from './unified-course-renderer';

function projectKey(courseId: string, stageIndex: number) {
  return `agistutor:uni:${courseId}:stage:${stageIndex}`;
}

function completedLabsKey(courseId: string) {
  return `agistutor:uni-labs:v1:${courseId}`;
}

function readCompletedLabs(courseId: string): number[] {
  try {
    const raw = localStorage.getItem(completedLabsKey(courseId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is number => Number.isInteger(n) && n >= 0);
  } catch {
    return [];
  }
}

function saveCompletedLabs(courseId: string, indices: number[]) {
  try {
    localStorage.setItem(completedLabsKey(courseId), JSON.stringify(Array.from(new Set(indices)).sort((a, b) => a - b)));
  } catch { /* ignore */ }
}

export default function UnifiedCoursePage({
  id,
  header,
}: {
  id: string;
  header: ReactNode;
}) {
  const [course, setCourse] = useState<UnifiedCourse | null>(
    () => readUnifiedCourses().find((item) => item.id === id) ?? findBuiltinUnifiedShowcase(id) ?? null,
  );
  const isShowcase = course?.id === EARTH_UNIFIED_SHOWCASE_ID;

  useEffect(() => {
    const sync = () => {
      setCourse(readUnifiedCourses().find((item) => item.id === id) ?? findBuiltinUnifiedShowcase(id) ?? null);
    };
    window.addEventListener('agistutor:custom-courses-changed', sync);
    return () => window.removeEventListener('agistutor:custom-courses-changed', sync);
  }, [id]);

  const [inLab, setInLab] = useState(false);
  const [labMounted, setLabMounted] = useState(false);
  const [labStep, setLabStep] = useState(0);
  const [run, setRun] = useState(0);
  const [completedLabs, setCompletedLabs] = useState<number[]>(() => readCompletedLabs(id));

  useEffect(() => {
    setCompletedLabs(readCompletedLabs(id));
  }, [id]);

  const completedLabSet = useMemo(() => new Set(completedLabs), [completedLabs]);

  const labCourse = useMemo(() => (course ? unifiedToLabCourse(course) : null), [course]);
  const stageCount = labCourse?.stages.length ?? 0;
  const stageIndex = Math.min(labStep, Math.max(0, stageCount - 1));

  const mapping = useMemo(() => {
    if (!labCourse || !stageCount) return null;
    try { return stageMapping(labCourse, stageIndex); } catch { return null; }
  }, [labCourse, stageCount, stageIndex]);

  const initialProject = useMemo(() => {
    if (!labCourse || !stageCount) return null;
    try { return customProject(labCourse, stageIndex, mapping ?? undefined); } catch { return null; }
  }, [labCourse, stageCount, stageIndex, mapping]);

  function openLab(targetStageIndex: number) {
    setLabStep(targetStageIndex);
    setLabMounted(true);
    setInLab(true);
    if (!isHandheldPractice()) requestLabFullscreen();
  }

  function advanceLab(next: number) {
    if (course && next > labStep) {
      const updated = Array.from(new Set([...completedLabs, stageIndex]));
      setCompletedLabs(updated);
      saveCompletedLabs(course.id, updated);
    }
    setLabStep(next);
    if (course && stageCount > 0 && next >= stageCount) {
      recordCustomCourseCompletion(course.id, course.title, course.badge);
    }
  }

  function resetAllLab() {
    if (!course || !labCourse) return;
    try {
      labCourse.stages.forEach((_, idx) => {
        const key = projectKey(course.id, idx);
        localStorage.removeItem(key);
        localStorage.removeItem(stageMappingKey(key));
      });
      localStorage.removeItem(completedLabsKey(course.id));
    } catch { /* ignore */ }
    setCompletedLabs([]);
    setRun((v) => v + 1);
    setLabStep(0);
  }

  function resetCurrentStage() {
    if (!course) return;
    try {
      const key = projectKey(course.id, stageIndex);
      localStorage.removeItem(key);
      localStorage.removeItem(stageMappingKey(key));
    } catch { /* ignore */ }
    const nextCompleted = completedLabs.filter((i) => i !== stageIndex);
    setCompletedLabs(nextCompleted);
    saveCompletedLabs(course.id, nextCompleted);
    setRun((v) => v + 1);
  }

  function handleForkShowcase() {
    if (!course) return;
    const copy = cloneUnifiedCourse(course, true);
    upsertUnifiedCourse(copy);
    window.dispatchEvent(new CustomEvent('agistutor:custom-courses-changed'));
    toast.success(`已复制样板为「${copy.title}」`);
    location.hash = `#/courses/edit/${copy.id}`;
  }

  if (!course) {
    return (
      <>
        {header}
        <main className="layout lesson course-library">
          <div className="lesson-heading">
            <h1>自定义课程</h1>
            <p>当前浏览器未找到这门课程，请返回目录重新导入或创建。</p>
          </div>
          <a className="button" href="#/courses">返回课程目录</a>
        </main>
      </>
    );
  }

  if (inLab && isHandheldPractice()) {
    return (
      <>
        {header}
        <DesktopPracticeNotice review={`#/lesson/${id}`} />
      </>
    );
  }

  const stage = labCourse?.stages[stageIndex];
  const query = stage?.attributeQuery;
  const queryLayer = query ? course.layers.find((l) => l.id === query.layerId) : undefined;

  return (
    <>
      {!inLab && (
        <>
          {header}
          <main className="layout lesson wb-course-page">
            <div className="lesson-heading">
              <div className="uni-page-top-bar">
                <a className="back" href="#/courses">← 返回自定义课程目录</a>
                <div className="uni-page-top-actions">
                  {isShowcase ? (
                    <button type="button" className="button compact" onClick={handleForkShowcase}>
                      复制并编辑
                    </button>
                  ) : (
                    <a className="button compact" href={`#/courses/edit/${course.id}`}>
                      在工作台编辑
                    </a>
                  )}
                  <button
                    type="button"
                    className="button compact"
                    onClick={() => requestAgentAssist({
                      intent: 'general',
                      prompt: isShowcase
                        ? '请参考当前《地球科学概论》样板结构，帮我创建一门新的自定义课程（先问我想讲什么主题）。'
                        : `我正在查看自定义课程「${course.title}」（ID: ${course.id}），请先调用 get_custom_course 查看当前结构，帮我优化这门课的内容或自测题。`,
                    })}
                  >
                    {isShowcase ? '让 AI 仿照样板建课' : '让 AI 修改本课'}
                  </button>
                </div>
              </div>
              {isShowcase && (
                <div className="showcase-banner" role="note">
                  <span>正在体验《地球科学概论》官方综合样板（含互动剖面、真实地图、SQL 实操与自测）。</span>
                  <a href="#/courses">返回课程目录 →</a>
                </div>
              )}
              <h1>{course.title}</h1>
              {course.subtitle && <p className="detail-plain">{course.subtitle}</p>}
            </div>

            <UnifiedCourseRenderer
              course={course}
              completedLabIndices={completedLabSet}
              onOpenLab={openLab}
              onComplete={() => recordCustomCourseCompletion(course.id, course.title, course.badge)}
            />

            {course.attribution && (
              <p className="small-note wb-attribution">数据与资料说明：{course.attribution}</p>
            )}
          </main>
        </>
      )}

      {labMounted && initialProject && stage && (
        <div hidden={!inLab}>
          <Lab
            key={`${run}:${stageIndex}`}
            step={labStep}
            active={inLab}
            onAdvance={advanceLab}
            onReview={() => setInLab(false)}
            custom={{
              projectKey: projectKey(course.id, stageIndex),
              initialProject,
              title: course.title,
              attribution: course.attribution,
              reviewLabel: ['返回课程', 'Back to course'],
              stageCount,
              task: stage,
              mapping: mapping ?? undefined,
              query: query ? { ...query, layerName: queryLayer?.name ?? query.layerId } : undefined,
              reset: resetAllLab,
              resetStage: resetCurrentStage,
            }}
          />
        </div>
      )}
    </>
  );
}
