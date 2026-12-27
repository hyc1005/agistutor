import type { ReactNode } from 'react';

const paths = {
  reset: 'M3 4v6h6M3.5 10a8.5 8.5 0 1 1 1 6',
  zoom: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  source: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  back: 'M10 5l-7 7 7 7M3 12h18',
};

export function CardAction({ icon, label, onClick }: {
  icon: keyof typeof paths;
  label: string;
  onClick: () => void;
}) {
  return (
    <button type="button" className="gis-card-action" aria-label={label} title={label} onClick={onClick}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={paths[icon]} />
      </svg>
    </button>
  );
}

export function CardNotes({ evidence, summary, caption, children }: {
  evidence: string;
  summary: string;
  caption?: string;
  children?: ReactNode;
}) {
  const shortSummary = caption === summary && summary.length <= 42;
  return (
    <footer className="gis-widget-foot gis-card-notes">
      {caption && (caption !== summary || shortSummary) && <p>{caption}</p>}
      <div className="gis-card-meta">
        {shortSummary ? (
          <span>{evidence}</span>
        ) : (
          <details>
            <summary>{evidence} · 详情</summary>
            <p>{summary}</p>
          </details>
        )}
        {children}
      </div>
    </footer>
  );
}
