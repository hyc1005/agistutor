import { useEffect, useRef, useState, type ReactNode } from 'react';
import { recordCourseStep } from '../progress-store';
import { pickText, useLocale } from '../i18n';

export type CourseChapter = {
  id: string;
  code: string;
  title: string;
  /** Three-zone contract: left visual canvas / direct manipulation pane. */
  canvas?: () => ReactNode;
  /** Three-zone contract: right readout & chapter-specific controls pane. */
  readout?: () => ReactNode;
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
  practiceHref,
  practiceLabel,
  visitedSteps,
  onChapterChange,
}: {
  courseId?: string;
  chapters: readonly CourseChapter[];
  practiceHref?: string;
  practiceLabel?: string;
  visitedSteps?: readonly number[];
  onChapterChange?: (index: number) => void;
}) {
  const [locale] = useLocale();
  const [activeIdx, setActiveIdx] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0]));
  const deckRef = useRef<HTMLDivElement>(null);
  const resolvedPracticeLabel = practiceLabel ?? pickText(locale, '进入 RustGIS 实操 →', 'Open RustGIS Lab →');

  useEffect(() => {
    if (courseId) {
      recordCourseStep(courseId, activeIdx, chapters.length);
    }
  }, [courseId, activeIdx, chapters.length]);

  const goTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(chapters.length - 1, nextIdx));
    if (clamped === activeIdx && courseId) recordCourseStep(courseId, clamped, chapters.length);
    setActiveIdx(clamped);
    onChapterChange?.(clamped);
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

  const firstUnread = visitedSteps ? chapters.findIndex((_, i) => !visitedSteps.includes(i)) : -1;
  const current = chapters[activeIdx];
  const prevChapter = activeIdx > 0 ? chapters[activeIdx - 1] : null;
  const nextChapter = activeIdx < chapters.length - 1 ? chapters[activeIdx + 1] : null;

  return (
    <section ref={deckRef} className="chapter-deck" aria-label={pickText(locale, '交互工作台', 'Interactive workbench')}>
      <nav className="chapter-toc" aria-label={pickText(locale, '课程目录', 'Chapter navigation')}>
        <ol className="chapter-toc-list">
          {chapters.map((chapter, idx) => {
            const isActive = idx === activeIdx;
            const isDone = (visitedSteps?.includes(idx) ?? visited.has(idx)) && !isActive;
            return (
              <li key={chapter.id}>
                <button
                  type="button"
                  className={`chapter-toc-btn${isActive ? ' is-active' : ''}${isDone ? ' is-visited' : ''}`}
                  aria-current={isActive ? 'step' : undefined}
                  onClick={() => goTo(idx)}
                >
                  <span className="chapter-toc-code" aria-hidden="true">
                    {isDone ? '✓' : chapter.code}
                  </span>
                  <span className="chapter-toc-title">{chapter.title}</span>
                </button>
              </li>
            );
          })}
        </ol>
        {visitedSteps && <span className="chapter-toc-progress">{visitedSteps.length} / {chapters.length}</span>}
      </nav>

      <div key={current.id} className="chapter-stage-viewport">
        {current.canvas && current.readout ? (
          <div
            className={`chapter-split${current.splitVariant && current.splitVariant !== 'default' ? ` chapter-split--${current.splitVariant}` : ''}`}
          >
            <div className="chapter-canvas">{current.canvas()}</div>
            <div className="chapter-readout" aria-live="polite">
              {current.readout()}
            </div>
          </div>
        ) : (
          current.render?.()
        )}
      </div>

      <footer className={`chapter-footer${current.controls ? '' : ' chapter-footer--pager-only'}`}>
        {current.controls && (
          <div className="chapter-controls">
            {current.controls()}
          </div>
        )}
        <div className="chapter-pager">
          <button
            type="button"
            className="button compact"
            disabled={!prevChapter}
            onClick={() => goTo(activeIdx - 1)}
          >
            {pickText(locale, '← 上一节', '← Prev')}
          </button>
          {nextChapter ? (
            <button
              type="button"
              className="button primary compact"
              onClick={() => goTo(activeIdx + 1)}
            >
              {pickText(locale, '下一节 →', 'Next →')}
            </button>
          ) : firstUnread >= 0 ? (
            <button className="button primary compact" onClick={() => goTo(firstUnread)}>
              {pickText(locale, '继续未读章节', 'Continue reading')}
            </button>
          ) : (
            practiceHref && (
              <a className="button primary compact" href={practiceHref}>
                {resolvedPracticeLabel}
              </a>
            )
          )}
        </div>
      </footer>
    </section>
  );
}
