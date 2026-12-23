import { useEffect, useRef } from 'react';
import type { GisBlockRenderContext, GisInlineMatch } from '../types';
import type { GlossaryMatchData, GlossaryRelatedTerm } from './matcher';
import { citationHref, citationLocationLabel, citationStatusMessage } from '../citation/model';

type RelationItem = { id: string; term: string; note: string | null };
type RelationBucket = { key: string; label: string; items: RelationItem[] };

function relationBuckets(entryId: string, relations: GlossaryRelatedTerm[]): RelationBucket[] {
  const prerequisite: RelationItem[] = [];
  const followUp: RelationItem[] = [];
  const confusable: RelationItem[] = [];
  const related: RelationItem[] = [];
  const add = (items: RelationItem[], target: GlossaryRelatedTerm['target'], note: string | null) => {
    if (!items.some((item) => item.id === target.id)) items.push({ id: target.id, term: target.term, note });
  };
  for (const { relation, target } of relations) {
    if (relation.type === 'prerequisite') {
      if (relation.to === entryId) add(prerequisite, target, relation.note);
      else add(followUp, target, relation.note);
    } else if (relation.type === 'confusable') add(confusable, target, relation.note);
    else add(related, target, relation.note);
  }
  return [
    { key: 'prerequisite', label: '前置知识', items: prerequisite },
    { key: 'follow-up', label: '后续术语', items: followUp },
    { key: 'confusable', label: '易混概念', items: confusable },
    { key: 'related', label: '相关术语', items: related },
  ].filter((bucket) => bucket.items.length > 0);
}

export function GlossaryCard({
  cardId,
  data,
  onClose,
}: {
  cardId: string;
  data: GlossaryMatchData;
  onClose: () => void;
}) {
  const { entry, citation, source } = data;
  const href = citationHref(citation);
  const external = Boolean(href && href.startsWith('http'));
  const status = citationStatusMessage(citation.status);
  const editionYear = [source.edition, source.year ?? ''].filter(Boolean).join(' · ');
  const buckets = relationBuckets(entry.id, data.relations ?? []);
  return (
    <div
      id={cardId}
      role="region"
      aria-label={'术语说明：' + entry.term}
      className="gis-block-card gis-glossary-card"
      data-gis-block-ui="true"
    >
      <div className="gis-glossary-card-head">
        <div className="gis-glossary-title-row">
          <strong className="gis-glossary-term">{entry.term}</strong>
          <span className="gis-glossary-en" lang="en">{entry.en}</span>
        </div>
        <button
          type="button"
          className="gis-block-close"
          aria-label={'收起 ' + entry.term + ' 说明'}
          onClick={onClose}
        >×</button>
      </div>
      <div className="gis-glossary-card-body">
        <p className="gis-glossary-def">{entry.shortDef}</p>
        {entry.pitfall && (
          <p className="gis-glossary-pitfall">
            <span className="gis-glossary-pitfall-label">易混提示</span>
            {entry.pitfall}
          </p>
        )}
        {entry.aliases.length > 0 && (
          <p className="gis-glossary-aliases">又称：{entry.aliases.join('、')}</p>
        )}
        {buckets.length > 0 && (
          <div className="gis-glossary-relations" aria-label="知识点关系">
            {buckets.map((bucket) => (
              <div className="gis-glossary-rel-row" key={bucket.key}>
                <span className={'gis-glossary-rel-label is-' + bucket.key}>{bucket.label}</span>
                <span className="gis-glossary-rel-items">
                  {bucket.items.map((item) => (
                    <span className="gis-glossary-rel-chip" key={item.id} title={item.note ?? undefined}>{item.term}</span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}
        <div className="gis-glossary-source">
          <div className="gis-glossary-source-main">
            <span className="gis-glossary-source-label">来源</span>
            <span className="gis-glossary-source-title">{source.title}</span>
            <span className="gis-glossary-source-place">
              {citation.chapter} / {citation.section}
            </span>
          </div>
          {status && <p className="gis-citation-notice" role="status">{status}</p>}
          <div className="gis-glossary-source-foot">
            <span>{source.author}{editionYear ? ' · ' + editionYear : ''} · {citationLocationLabel(citation)}</span>
            {href ? (
              <a
                className="gis-citation-link"
                href={href}
                target={external ? '_blank' : undefined}
                rel={external ? 'noreferrer noopener' : undefined}
              >
                查看来源
              </a>
            ) : (
              <span className="gis-citation-nolink">暂无可用链接</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function GlossaryBadge({
  match,
  occurrenceIndex,
  instanceId,
  context,
}: {
  match: GisInlineMatch<GlossaryMatchData>;
  occurrenceIndex: number;
  instanceId: string;
  context: GisBlockRenderContext;
}) {
  const expanded = context.activeInstanceId === instanceId;
  const triggerRef = useRef<HTMLButtonElement>(null);
  const entry = match.data.entry;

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

  // Repeated mentions in the same reply stay plain text to avoid visual clutter.
  if (occurrenceIndex > 0) return <>{match.rawText}</>;

  const cardId = 'gis-glossary-card-' + instanceId;
  return (
    <button
      ref={triggerRef}
      type="button"
      className={'gis-glossary-badge' + (expanded ? ' is-open' : '')}
      aria-expanded={expanded}
      aria-controls={expanded ? cardId : undefined}
      aria-label={'查看术语：' + entry.term}
      data-glossary-id={entry.id}
      title={entry.term + ' · 查看术语说明'}
      onClick={() => context.setActiveInstanceId(expanded ? null : instanceId)}
    >
      {match.rawText}
    </button>
  );
}
