import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  EASE_OUT_CSS,
  MotionClockProvider,
  createMotionClock,
  prefersReducedMotion,
} from './motion';
import { pickText, useLocale } from './i18n';
import { recordCourseStep } from './progress-store';

export type Fact = [label: string, value: string];
export type Observation = [title: string, explanation: string, facts?: Fact[]];

export function ConceptGuide({ courseId, question, steps, practice, goals, children }: {
  courseId?: string;
  question?: string;
  steps: Observation[];
  practice?: string;
  goals?: string[];
  children: (step: number, setStep: (next: number) => void) => ReactNode;
}) {
  const [step, setStep] = useState(0);
  const [locale] = useLocale();
  const clock = useMemo(() => createMotionClock(), []);
  const heading = useId();
  const last = step === steps.length - 1;
  const headingElement = useRef<HTMLHeadingElement>(null);
  const instructions = useRef<HTMLDivElement>(null);
  const slideAnimation = useRef<Animation | null>(null);
  const previousStep = useRef(step);

  useEffect(() => {
    if (courseId) {
      recordCourseStep(courseId, step, steps.length);
    }
  }, [courseId, step, steps.length]);

  useLayoutEffect(() => {
    if (previousStep.current === step) return;
    const direction = step > previousStep.current ? 1 : -1;
    previousStep.current = step;
    if (clock.paused) clock.resume();
    slideAnimation.current?.cancel();
    if (!prefersReducedMotion()) {
      slideAnimation.current = instructions.current?.animate?.(
        [{ opacity: 0.35, transform: `translateX(${direction * 10}px)` }, { opacity: 1, transform: 'none' }],
        { duration: 240, easing: EASE_OUT_CSS },
      ) ?? null;
    }
    const title = headingElement.current;
    if (title && window.matchMedia('(max-width: 760px)').matches && title.getBoundingClientRect().top < 0) {
      title.scrollIntoView({ block: 'start' });
    }
  }, [step, clock]);

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const tag = (event.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (event.key === 'ArrowLeft' && step > 0) {
      event.preventDefault();
      setStep(step - 1);
    } else if (event.key === 'ArrowRight' && !last) {
      event.preventDefault();
      setStep(step + 1);
    }
  };

  const [stepTitle, stepBody, facts] = steps[step];
  const unlockedGoals = goals && goals.length > 0
    ? (last ? goals.length : Math.min(goals.length, Math.floor(((step + 1) / steps.length) * goals.length)))
    : 0;

  return <MotionClockProvider clock={clock}>
    <section className="concept-guide" aria-labelledby={heading} onKeyDown={handleKeyDown}>
      {question && <h2 className="concept-question">{question}</h2>}
      <div className="concept-stage-column">
        <div className="concept-visual">{children(step, setStep)}</div>
        <nav className="concept-stepper" aria-label={pickText(locale, '观察步骤', 'Lesson steps')}>
          <div className="concept-stepper-head">
            <span className="concept-stepper-label">{pickText(locale, '本课步骤', 'Lesson Steps')}</span>
            <span className="concept-stepper-count" aria-live="polite">
              {locale === 'en' ? `Step ${step + 1} of ${steps.length}` : `第 ${step + 1} 步，共 ${steps.length} 步`}
            </span>
          </div>
          <ol className="concept-timeline">
            {steps.map(([title], index) => {
              const isCurrent = step === index;
              const isVisited = index < step;
              return <li key={title} className={isCurrent ? 'is-current' : isVisited ? 'is-visited' : undefined}>
                <button
                  type="button"
                  aria-label={`${index + 1}. ${title}`}
                  title={`${index + 1}. ${title}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => setStep(index)}
                >
                  <span className="concept-step-num" aria-hidden="true">{isVisited ? '✓' : index + 1}</span>
                  <span className="concept-step-name">{title}</span>
                </button>
              </li>;
            })}
          </ol>
        </nav>
      </div>
      <aside className="concept-rail">
        <div className="concept-rail-card">
          <div className="concept-step-meta">
            <span className="concept-step-count" aria-live="polite">
              {locale === 'en' ? `Step ${step + 1} / ${steps.length}` : `第 ${step + 1} / ${steps.length} 步`}
            </span>
            <i className="concept-progress" aria-hidden="true"><b style={{ transform: `scaleX(${(step + 1) / steps.length})` }} /></i>
          </div>
          <h3 id={heading} ref={headingElement} className="concept-step-title" aria-live="polite">{stepTitle}</h3>
          <div className="concept-instructions" ref={instructions}>
            <p className="concept-body" aria-live="polite">{stepBody}</p>
            {facts && facts.length > 0 && <dl className="concept-facts">
              {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>}
          </div>
          <div className="concept-footer">
            <div className="study-controls concept-nav-buttons">
              <button className="button compact" type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>
                {pickText(locale, '← 上一步', '← Previous')}
              </button>
              {last && practice
                ? <a className="button compact primary" href={practice}>{pickText(locale, '进入 RustGIS 实操（电脑）', 'Open RustGIS Lab (Desktop)')}</a>
                : <button className="button compact primary" type="button" aria-disabled={last}
                    onClick={() => { if (!last) setStep(step + 1); }}>{pickText(locale, '下一步 →', 'Next →')}</button>}
            </div>
          </div>
        </div>
        {goals && goals.length > 0 && <div className="concept-goals-card">
          <div className="concept-goals-head">
            <h4>{pickText(locale, '你将学到', 'Key Takeaways')}</h4>
            <span>{unlockedGoals} / {goals.length}</span>
          </div>
          <ul className="goal-list">
            {goals.map((goal, idx) => <li key={goal} className={idx < unlockedGoals ? 'is-checked' : undefined}>
              <span className="goal-check" aria-hidden="true">{idx < unlockedGoals ? '✓' : ''}</span>
              <span>{goal}</span>
            </li>)}
          </ul>
        </div>}
      </aside>
    </section>
  </MotionClockProvider>;
}

export function useObservationChoice<T>(step: number, defaultValue: T): [T, (value: T) => void] {
  const [choice, setChoice] = useState({ step, value: defaultValue });
  if (choice.step !== step) {
    setChoice({ step, value: defaultValue });
  }
  return [choice.step === step ? choice.value : defaultValue, value => setChoice({ step, value })];
}
