import { useEffect, useRef, useState, type ReactNode } from 'react';
import { recordCourseStep } from '../progress-store';

export type CourseChapter = {
  id: string;
  code: string;
  title: string;
  render: () => ReactNode;
  controls?: () => ReactNode;
};

export function CourseChapterDeck({
  courseId,
  chapters,
  practiceHref,
  practiceLabel = '进入 RustGIS 实操 →',
}: {
  courseId?: string;
  chapters: readonly CourseChapter[];
  practiceHref?: string;
  practiceLabel?: string;
}) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0]));
  const deckRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (courseId) {
      recordCourseStep(courseId, activeIdx, chapters.length);
    }
  }, [courseId, activeIdx, chapters.length]);

  const goTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(chapters.length - 1, nextIdx));
    setActiveIdx(clamped);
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

  const current = chapters[activeIdx];
  const prevChapter = activeIdx > 0 ? chapters[activeIdx - 1] : null;
  const nextChapter = activeIdx < chapters.length - 1 ? chapters[activeIdx + 1] : null;

  return (
    <section ref={deckRef} className="chapter-deck" aria-label="交互工作台">
      <nav className="chapter-toc" aria-label="课程目录">
        <ol className="chapter-toc-list">
          {chapters.map((chapter, idx) => {
            const isActive = idx === activeIdx;
            const isDone = visited.has(idx) && !isActive;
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
        <span className="chapter-toc-progress" aria-live="polite">
          {activeIdx + 1} / {chapters.length}
        </span>
      </nav>

      <div key={current.id} className="chapter-stage-viewport">
        {current.render()}
      </div>

      <footer className="chapter-footer">
        <div className="chapter-controls">
          {current.controls?.()}
        </div>
        <div className="chapter-pager">
          <button
            type="button"
            className="button compact"
            disabled={!prevChapter}
            onClick={() => goTo(activeIdx - 1)}
          >
            ← 上一节
          </button>
          {nextChapter ? (
            <button
              type="button"
              className="button primary compact"
              onClick={() => goTo(activeIdx + 1)}
            >
              下一节 →
            </button>
          ) : (
            practiceHref && (
              <a className="button primary compact" href={practiceHref}>
                {practiceLabel}
              </a>
            )
          )}
        </div>
      </footer>
    </section>
  );
}
