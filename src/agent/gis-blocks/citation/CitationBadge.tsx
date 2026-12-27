import { useEffect, useRef } from 'react';
import type { GisBlockRenderContext, GisInlineMatch } from '../types';
import type { CitationMatchData } from './model';
import { citationHref, citationLocationLabel, citationStatusMessage } from './model';

export function CitationCard({
  cardId,
  data,
  onClose,
}: {
  cardId: string;
  data: CitationMatchData;
  onClose: () => void;
}) {
  const { citation, source } = data;
  const href = citationHref(citation);
  const status = citationStatusMessage(citation.status);
  const external = Boolean(href && href.startsWith('http'));
  const editionYear = [source.edition, source.year ?? ''].filter(Boolean).join(' · ');
  return (
    <div
      id={cardId}
      role="region"
      aria-label={'引用来源：' + source.title}
      className={'gis-block-card gis-citation-card is-' + citation.status}
      data-gis-block-ui="true"
    >
      <div className="gis-citation-card-head">
        <div className="gis-citation-card-heading">
          <span className="gis-citation-kicker">引用来源</span>
          <strong className="gis-citation-title">{source.title}</strong>
        </div>
        <button type="button" className="gis-block-close" aria-label="关闭引用卡片" onClick={onClose}>×</button>
      </div>
      <div className="gis-citation-card-body">
        <div className="gis-citation-meta">
          <span>{source.author}</span>
          {editionYear && <span>{editionYear}</span>}
          <span>{citationLocationLabel(citation)}</span>
        </div>
        <div className="gis-citation-location">{citation.chapter} / {citation.section}</div>
        {citation.excerpt && (
          <blockquote className="gis-citation-excerpt">{citation.excerpt}</blockquote>
        )}
        {status && <p className="gis-citation-notice" role="status">{status}</p>}
        <div className="gis-citation-foot">
          <span className="gis-citation-license">{source.license}</span>
          {href ? (
            <a
              className="gis-citation-link"
              href={href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noreferrer noopener' : undefined}
            >
              查看引用位置
            </a>
          ) : (
            <span className="gis-citation-nolink">暂无可用链接</span>
          )}
        </div>
      </div>
    </div>
  );
}

export function CitationBadge({
  match,
  occurrenceIndex,
  instanceId,
  context,
}: {
  match: GisInlineMatch<CitationMatchData>;
  occurrenceIndex: number;
  instanceId: string;
  context: GisBlockRenderContext;
}) {
  const expanded = context.activeInstanceId === instanceId;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { citation, source } = match.data;

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      context.setActiveInstanceId(null);
      triggerRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [expanded, context]);

  if (occurrenceIndex > 0) {
    return <span className="gis-citation-repeat" title="同一来源已在上文出现">〔同源〕</span>;
  }

  const status = citationStatusMessage(citation.status);
  const cardId = 'gis-citation-card-' + instanceId;
  return (
    <button
      ref={triggerRef}
      type="button"
      className={'gis-citation-badge is-' + citation.status + (expanded ? ' is-open' : '')}
      aria-expanded={expanded}
      aria-controls={expanded ? cardId : undefined}
      aria-label={'查看引用：' + source.title}
      data-citation-id={citation.citation_id}
      title={'引用：' + source.title + (status ? '（' + status + '）' : '')}
      onClick={() => context.setActiveInstanceId(expanded ? null : instanceId)}
    >
      来源
    </button>
  );
}
