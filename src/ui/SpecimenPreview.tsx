import { useEffect, useState, type MouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { requestAgentAssist, setAgentActiveMedia } from '../agent-context';
import { pickText, useLocale } from '../i18n';

export type SpecimenFact = {
  label: string;
  value: string;
};

export type SpecimenPreviewProps = {
  /** Stable semantic identifier exposed to Agent context (e.g. 'rock-limestone'). */
  id?: string;
  src: string;
  thumbnail?: string;
  title: string;
  subtitle?: string;
  tag?: string;
  caption: string;
  visualCues?: string;
  facts?: readonly SpecimenFact[];
};

/**
 * Standardized site-wide specimen & reference image preview card with
 * full-resolution lightbox, 2x interactive texture loupe, and Stage 2
 * Agent context reporting + Split-Pane safe layout.
 */
export function SpecimenPreview({
  id,
  src,
  thumbnail,
  title,
  subtitle,
  tag,
  caption,
  visualCues,
  facts,
}: SpecimenPreviewProps) {
  const [locale] = useLocale();
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState('50% 50%');
  const mediaId = id ?? title;

  useEffect(() => {
    if (!open) return;
    setAgentActiveMedia({
      id: mediaId,
      kind: 'specimen',
      title,
      subtitle,
      tag,
      src,
      caption,
      visualCues,
      facts,
      zoomed,
    });
  }, [open, zoomed, mediaId, title, subtitle, tag, src, caption, visualCues, facts]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('.compact-agent-drawer')) return;
      if (e.key === 'Escape') {
        setOpen(false);
        setZoomed(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      setAgentActiveMedia(null);
    };
  }, [open]);

  const handleClose = () => {
    setOpen(false);
    setZoomed(false);
  };

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
  };

  return (
    <>
      <button
        type="button"
        className="specimen-preview-card"
        data-agent-media-id={mediaId}
        onClick={() => setOpen(true)}
        aria-label={pickText(locale, `放大查看标本：${title}`, `Inspect specimen: ${title}`)}
      >
        <span className="specimen-preview-thumb">
          <img
            src={thumbnail ?? src}
            alt={title}
            loading="lazy"
            decoding={thumbnail ? 'async' : undefined}
            onError={thumbnail ? event => {
              const image = event.currentTarget;
              if (image.getAttribute('src') !== src) image.src = src;
            } : undefined}
          />
          <span className="specimen-preview-loupe" aria-hidden="true">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
              <line x1="11" y1="8" x2="11" y2="14" />
              <line x1="8" y1="11" x2="14" y2="11" />
            </svg>
          </span>
        </span>
        <span className="specimen-preview-meta">
          <span className="specimen-preview-head">
            <strong>{title}</strong>
            {tag ? <em className="specimen-preview-tag">{tag}</em> : null}
          </span>
          <span className="specimen-preview-caption">{caption}</span>
        </span>
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="specimen-lightbox-backdrop"
            role="dialog"
            aria-modal="true"
            data-agent-media-id={mediaId}
            data-agent-zoomed={zoomed ? 'true' : 'false'}
            aria-label={pickText(locale, `${title} 高清标本预览`, `${title} specimen viewer`)}
            onClick={handleClose}
          >
            <div className="specimen-lightbox-panel" onClick={(e) => e.stopPropagation()}>
              <div className="specimen-lightbox-head">
                <div className="specimen-lightbox-title">
                  <h3>{title}</h3>
                  {subtitle ? <span>{subtitle}</span> : null}
                  {tag ? <em className="specimen-preview-tag">{tag}</em> : null}
                </div>
                <div className="specimen-lightbox-actions">
                  <button
                    type="button"
                    className="button compact"
                    aria-pressed={zoomed}
                    onClick={() => {
                      setZoomed((z) => !z);
                      setOrigin('50% 50%');
                    }}
                  >
                    {zoomed ? pickText(locale, '还原 1×', 'Reset 1×') : pickText(locale, '放大纹理 2×', 'Zoom 2×')}
                  </button>
                  <button
                    type="button"
                    className="button compact"
                    onClick={() =>
                      requestAgentAssist({
                        intent: 'inspect-media',
                        prompt: `请结合当前正在观察的「${title}」标本与本节知识进行讲解`,
                      })
                    }
                  >
                    {pickText(locale, '问助教', 'Ask AI')}
                  </button>
                  <button type="button" className="button compact" onClick={handleClose}>
                    {pickText(locale, '关闭', 'Close')}
                  </button>
                </div>
              </div>

              <div
                className={`specimen-lightbox-stage${zoomed ? ' is-zoomed' : ''}`}
                onClick={() => {
                  setZoomed((z) => !z);
                  setOrigin('50% 50%');
                }}
                onMouseMove={handleMove}
              >
                <img
                  src={src}
                  alt={title}
                  style={zoomed ? { transformOrigin: origin } : undefined}
                />
              </div>

              <div className="specimen-lightbox-footer">
                <p>{caption}</p>
                {facts && facts.length > 0 ? (
                  <dl className="specimen-lightbox-facts">
                    {facts.map((f) => (
                      <div key={f.label}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
