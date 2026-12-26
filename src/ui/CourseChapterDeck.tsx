import { useEffect, useRef, useState, type ReactNode } from 'react';
import { updateAgentContext } from '../agent-context';
import { recordCourseStep } from '../progress-store';
import { pickText, useLocale } from '../i18n';
export { ChapterReadout, type ChapterMetric, type ChapterReadoutProps } from './ChapterReadout';

export type CourseChapterMission = {
  /** Concise exploration goal shown at the bottom of the canvas card. */
  prompt: string;
  /** Whether the learner has satisfied the interactive condition. */
  done: boolean;
  /** Optional completion confirmation label. */
  doneLabel?: string;
};

export type CourseChapter = {
  id: string;
  code: string;
  title: string;
  /** Three-zone contract: left visual canvas / direct manipulation pane. */
  canvas?: () => ReactNode;
  /** Three-zone contract: right readout & chapter-specific controls pane. */
  readout?: () => ReactNode;
  /** Concise exploration goal shown at the bottom of the canvas card. */
  mission?: CourseChapterMission;
  /** Optional split proportion preset when using canvas + readout. */
  splitVariant?: 'default' | 'grid' | 'map';
  /** Full-viewport render fallback for single-pane chapters (e.g. ExercismQuiz). */
  render?: () => ReactNode;
  /** @deprecated Legacy footer controls slot; new/audited courses must place controls in `readout`. */
  controls?: () => ReactNode;
};

export function CourseChapterDeck({
  courseId,
  chapters,
  activeIndex,
  visitedSteps,
  onChapterChange,
  practiceHref,
  practiceLabel,
}: {
  courseId?: string;
  chapters: readonly CourseChapter[];
  activeIndex?: number;
  visitedSteps?: readonly number[];
  onChapterChange?: (index: number) => void;
  practiceHref?: string;
  practiceLabel?: string;
}) {
  const [locale] = useLocale();
  const [activeIdx, setActiveIdx] = useState(activeIndex ?? 0);
  const [slideDir, setSlideDir] = useState<1 | -1>(1);
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0, ...(visitedSteps ?? [])]));
  const deckRef = useRef<HTMLDivElement>(null);
  const railRef = useRef<HTMLElement>(null);
  const activeTabRef = useRef<HTMLButtonElement>(null);
  const [railFade, setRailFade] = useState({ left: false, right: false });
  const resolvedPracticeLabel = practiceLabel ?? pickText(locale, '进入 RustGIS 实操 →', 'Open RustGIS Lab →');

  const onChapterChangeRef = useRef(onChapterChange);
  onChapterChangeRef.current = onChapterChange;

  useEffect(() => {
    if (typeof activeIndex === 'number' && activeIndex !== activeIdx) {
      const clamped = Math.max(0, Math.min(chapters.length - 1, activeIndex));
      setSlideDir(clamped > activeIdx ? 1 : -1);
      setActiveIdx(clamped);
    }
  }, [activeIndex, chapters.length]);

  useEffect(() => {
    if (courseId) {
      recordCourseStep(courseId, activeIdx, chapters.length);
    }
  }, [courseId, activeIdx, chapters.length]);

  useEffect(() => {
    if (!visitedSteps?.length) return;
    setVisited((prev) => {
      const next = new Set(prev);
      let changed = false;
      for (const s of visitedSteps) {
        if (!next.has(s)) {
          next.add(s);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [visitedSteps]);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeIdx]);

  useEffect(() => {
    const el = railRef.current;
    if (!el) return;
    const syncFade = () => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setRailFade((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
    };
    syncFade();
    el.addEventListener('scroll', syncFade, { passive: true });
    const ro = new ResizeObserver(syncFade);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', syncFade);
      ro.disconnect();
    };
  }, [chapters.length]);

  const goTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(chapters.length - 1, nextIdx));
    if (clamped !== activeIdx) {
      setSlideDir(clamped > activeIdx ? 1 : -1);
    }
    setActiveIdx(clamped);
    onChapterChangeRef.current?.(clamped);
    setVisited((prev) => {
      if (prev.has(clamped)) return prev;
      const next = new Set(prev);
      next.add(clamped);
      return next;
    });
    const top = deckRef.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) {
      deckRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const current = chapters[activeIdx] ?? chapters[0];

  useEffect(() => {
    updateAgentContext({
      courseId,
      chapterId: current.id,
      chapterCode: current.code,
      chapterTitle: current.title,
      activeMedia: null,
    });
  }, [courseId, current.id, current.code, current.title]);
  const prevChapter = activeIdx > 0 ? chapters[activeIdx - 1] : null;
  const nextChapter = activeIdx < chapters.length - 1 ? chapters[activeIdx + 1] : null;
  const solo = !(current.canvas && current.readout);
  const variant = !solo && current.splitVariant && current.splitVariant !== 'default' ? current.splitVariant : null;

  return (
    <section
      ref={deckRef}
      className="chapter-deck studio-deck"
      data-agent-course={courseId}
      data-agent-chapter={current.id}
      aria-label={pickText(locale, '交互工作台', 'Interactive workbench')}
    >
      {/* 顶部自适应章节条（优雅承载 5~11 章，自动居中滚动） */}
      <div className="studio-nav-bar">
        <nav
          ref={railRef}
          className={`studio-rail${railFade.left ? ' is-fade-left' : ''}${railFade.right ? ' is-fade-right' : ''}`}
          aria-label={pickText(locale, '课程目录', 'Chapter navigation')}
        >
          <ol className="studio-rail-list">
            {chapters.map((chapter, idx) => {
              const isActive = idx === activeIdx;
              const isDone = chapter.mission?.done === true;
              const isVisited = visited.has(idx) && !isActive;
              return (
                <li key={chapter.id}>
                  <button
                    ref={isActive ? activeTabRef : undefined}
                    type="button"
                    className={`studio-pill${isActive ? ' is-active' : ''}${isVisited ? ' is-visited' : ''}${isDone ? ' is-mission-done' : ''}`}
                    aria-current={isActive ? 'step' : undefined}
                    onClick={() => goTo(idx)}
                  >
                    <span className="studio-pill-code" aria-hidden="true">
                      {isDone ? '✓' : chapter.code}
                    </span>
                    <span className="studio-pill-title">{chapter.title}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="studio-nav-meta">
          <span className="studio-counter" aria-live="polite">
            {String(activeIdx + 1).padStart(2, '0')} / {String(chapters.length).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* 主舞台：无外框双栏（左粘性视觉画布 + 右清爽讲解与交互） */}
      <div className={`studio-split${solo ? ' studio-split--solo' : ''}${variant ? ` studio-split--${variant}` : ''}`}>
        <div className={solo ? 'studio-solo' : 'studio-canvas'}>
          <div
            key={current.id}
            className={`studio-canvas-body studio-slide-${slideDir > 0 ? 'next' : 'prev'}`}
          >
            {solo ? current.render?.() : current.canvas?.()}
          </div>
          {current.mission && (
            <div className={`studio-mission${current.mission.done ? ' is-done' : ''}`} role="status" aria-live="polite">
              <span className="studio-mission-badge" aria-hidden="true">{current.mission.done ? '✓' : '◎'}</span>
              <span className="studio-mission-text">
                {current.mission.done ? (current.mission.doneLabel ?? current.mission.prompt) : current.mission.prompt}
              </span>
            </div>
          )}
        </div>

        <div className="studio-side">
          {!solo && (
            <div
              key={current.id}
              className={`chapter-readout studio-slide-${slideDir > 0 ? 'next' : 'prev'}`}
              aria-live="polite"
            >
              {current.readout?.()}
            </div>
          )}
          {current.controls && <div className="chapter-controls">{current.controls()}</div>}
          <div className="studio-pager">
            <button
              type="button"
              className="button compact"
              aria-disabled={!prevChapter || undefined}
              onClick={() => { if (prevChapter) goTo(activeIdx - 1); }}
            >
              {pickText(locale, '← 上一章', '← Prev')}
            </button>
            {nextChapter ? (
              <button
                type="button"
                className="button primary compact"
                onClick={() => goTo(activeIdx + 1)}
              >
                {pickText(locale, `下一章：${nextChapter.title} →`, 'Next →')}
              </button>
            ) : (
              practiceHref && (
                <a className={solo ? 'button compact' : 'button primary compact'} href={practiceHref}>
                  {resolvedPracticeLabel}
                </a>
              )
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
