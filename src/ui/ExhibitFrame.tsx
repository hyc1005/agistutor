import type { ReactNode } from 'react';

export type ExhibitVariant = 'diorama' | 'globe' | 'split' | 'gallery';

export function ExhibitFrame({
  code,
  title,
  meta,
  meter,
  footer,
  variant = 'diorama',
  className,
  children,
}: {
  code: string;
  title: string;
  meta: string;
  meter?: ReactNode;
  footer?: ReactNode;
  variant?: ExhibitVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <figure className={`exhibit-frame exhibit-frame--${variant}${className ? ` ${className}` : ''}`}>
      <figcaption className="exhibit-frame-head">
        <span className="exhibit-frame-title">
          <em>{code}</em>
          <strong title={title}>{title}</strong>
        </span>
        <span className="exhibit-frame-meta">{meta}</span>
      </figcaption>
      <div className="exhibit-frame-viewport">
        {children}
        {meter}
      </div>
      {footer ? <div className="exhibit-frame-footer">{footer}</div> : null}
    </figure>
  );
}
