import type { ReactNode } from 'react';

export type ChapterMetric = {
  label: string;
  value: ReactNode;
};

export type ChapterReadoutProps = {
  /** Single heuristic question in accent color. */
  question: string;
  /** Concise conclusion heading. */
  title: string;
  /** Optional compact mono tag next to the heading. */
  tag?: string;
  /** 1–2 sentences of calm, precise scientific conclusion. */
  conclusion: string;
  /** Reserve steady min-height on conclusion block to prevent vertical jitter when switching states. */
  steadyConclusion?: boolean;
  /** Up to 3 inline tabular-nums live metrics. */
  metrics?: readonly ChapterMetric[];
  /** Reserve steady min-height on metrics row. */
  steadyMetrics?: boolean;
  /** Chapter-specific interactive controls (buttons, TactileSlider, inline strips). */
  controls?: ReactNode;
  /** Optional compact supplementary element (e.g., specimen card or micro-scale bar). */
  extra?: ReactNode;
  /** Keep the question, title and conclusion together in a split layout. */
  groupExplanation?: boolean;
  className?: string;
};

export function ChapterReadout({
  question,
  title,
  tag,
  conclusion,
  steadyConclusion,
  metrics,
  steadyMetrics,
  controls,
  extra,
  groupExplanation,
  className,
}: ChapterReadoutProps) {
  const explanation = (
    <>
      <p className="chapter-readout-question">{question}</p>
      <div className="chapter-readout-head">
        <h3>{title}</h3>
        {tag ? <span className="chapter-readout-tag">{tag}</span> : null}
      </div>
      <p className={`chapter-readout-conclusion${steadyConclusion ? ' is-steady' : ''}`}>
        {conclusion}
      </p>
    </>
  );
  return (
    <div className={`chapter-readout-stack${className ? ` ${className}` : ''}`}>
      {groupExplanation ? <div className="chapter-explanation">{explanation}</div> : explanation}
      {metrics && metrics.length > 0 ? (
        <div className={`chapter-readout-metrics${steadyMetrics ? ' is-steady' : ''}`}>
          {metrics.slice(0, 3).map((item) => (
            <div key={item.label}>
              <span>{item.label}</span>
              <strong>{item.value}</strong>
            </div>
          ))}
        </div>
      ) : null}
      {controls ? <div className="chapter-readout-controls">{controls}</div> : null}
      {extra}
    </div>
  );
}
