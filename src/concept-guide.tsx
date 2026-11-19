import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export type Observation = [title: string, explanation: string];

export function ConceptGuide({ steps, practice, children }: {
  steps: Observation[];
  practice?: string;
  children: (step: number) => ReactNode;
}) {
  const [step, setStep] = useState(0);
  const heading = useId();
  const last = step === steps.length - 1;
  const headingElement = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  useLayoutEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const title = headingElement.current;
    if (title && window.matchMedia('(max-width: 760px)').matches && title.getBoundingClientRect().top < 0) {
      title.scrollIntoView({ block: 'start' });
    }
  }, [step]);

  return <section className="concept-guide" aria-labelledby={heading}>
    <h3 id={heading} ref={headingElement} className="concept-step-title" aria-live="polite">
      <span>{step + 1} / {steps.length}</span> {steps[step][0]}
    </h3>
    <div className="concept-visual">{children(step)}</div>
    <div className="concept-instructions">
      <p aria-live="polite">{steps[step][1]}</p>
      <div className="study-controls">
        <button className="button compact" type="button" disabled={step === 0} onClick={() => setStep(step - 1)}>上一步</button>
        {last && practice
          ? <a className="button compact primary" href={practice}>进入 RustGIS 实操（电脑）</a>
          : <button className="button compact primary" type="button" aria-disabled={last}
              onClick={() => { if (!last) setStep(step + 1); }}>下一步</button>}
      </div>
      <nav aria-label="观察步骤"><ol>{steps.map(([title], index) => <li key={title}>
        <button type="button" aria-current={step === index ? 'step' : undefined} onClick={() => setStep(index)}>
          <span>{index + 1}</span> {title}
        </button>
      </li>)}</ol></nav>
    </div>
  </section>;
}

export function useObservationChoice<T>(step: number, defaultValue: T): [T, (value: T) => void] {
  const [choice, setChoice] = useState({ step, value: defaultValue });
  if (choice.step !== step) {
    setChoice({ step, value: defaultValue });
  }
  return [choice.step === step ? choice.value : defaultValue, value => setChoice({ step, value })];
}
