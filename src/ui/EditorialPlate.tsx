import type { ReactNode } from 'react';

export type EditorialPlateProps = {
  /** 16:9 visual surface (SVG infographic or lithograph plate). */
  media: ReactNode;
  /** Optional compact control/legend/step bar directly beneath the 16:9 viewport. */
  bar?: ReactNode;
  /** Card title. */
  title: string;
  /** Concise single-sentence takeaway (<= 45 Chinese chars). */
  summary: string;
  className?: string;
};

export function EditorialPlate({
  media,
  bar,
  title,
  summary,
  className,
}: EditorialPlateProps) {
  return (
    <article className={`visual-card editorial-plate${className ? ` ${className}` : ''}`}>
      <div className="editorial-plate-media">{media}</div>
      {bar ? <div className="editorial-plate-bar">{bar}</div> : null}
      <div className="editorial-plate-body">
        <h3>{title}</h3>
        <p>{summary}</p>
      </div>
    </article>
  );
}
