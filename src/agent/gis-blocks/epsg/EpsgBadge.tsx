import { useEffect, useRef, useState } from 'react';
import type { GisBlockRenderContext, GisInlineMatch } from '../types';
import type { EpsgEntry } from './dictionary';
import { EpsgMiniVisual } from './EpsgMiniVisual';

function areaStatusClass(suitability: EpsgEntry['areaCalculation']): string {
  if (suitability === 'direct') return 'is-ok';
  if (suitability === 'caution') return 'is-caution';
  return 'is-no';
}

export function EpsgDetailCard({
  cardId,
  entry,
  onClose,
}: {
  cardId: string;
  entry: EpsgEntry;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(entry.canonical);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  return (
    <div
      id={cardId}
      role="region"
      aria-label={`${entry.canonical} 坐标参考系说明`}
      className="gis-block-card gis-epsg-card"
      data-gis-block-ui="true"
    >
      <div className="gis-epsg-card-head">
        <div className="gis-epsg-card-title-row">
          <span className="gis-epsg-card-code">{entry.canonical}</span>
          <span className="gis-epsg-card-name">{entry.nameZh}</span>
        </div>
        <button
          type="button"
          className="gis-block-close"
          aria-label={`收起 ${entry.canonical} 说明`}
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <div className="gis-epsg-card-body">
        <EpsgMiniVisual entry={entry} />

        <div className="gis-epsg-grid">
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">坐标系类型</span>
            <span className="gis-epsg-val">{entry.kindLabel}</span>
          </div>
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">坐标单位</span>
            <span className="gis-epsg-val">{entry.unit}</span>
          </div>
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">直接算面积</span>
            <span className={`gis-epsg-pill ${areaStatusClass(entry.areaCalculation)}`}>
              {entry.areaLabel}
            </span>
          </div>
          <div className="gis-epsg-field">
            <span className="gis-epsg-label">大地基准</span>
            <span className="gis-epsg-val">{entry.datum}</span>
          </div>
          <div className="gis-epsg-field is-wide">
            <span className="gis-epsg-label">适用范围</span>
            <span className="gis-epsg-val">{entry.scope}</span>
          </div>
        </div>

        <p className="gis-epsg-note">{entry.areaNote}</p>

        <div className="gis-epsg-card-foot">
          <span className="gis-epsg-source">
            <span lang="en">{entry.name}</span> · {entry.source}
          </span>
          <button
            type="button"
            className="gis-epsg-copy-btn"
            onClick={() => void handleCopyCode()}
          >
            {copied ? '已复制编号' : `复制 ${entry.canonical}`}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EpsgBadge({
  match,
  occurrenceIndex,
  instanceId,
  context,
}: {
  match: GisInlineMatch<EpsgEntry>;
  occurrenceIndex: number;
  instanceId: string;
  context: GisBlockRenderContext;
}) {
  const entry = match.data;
  const expanded = context.activeInstanceId === instanceId;
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        context.setActiveInstanceId(null);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [expanded, context]);

  // Repeated mentions in the same reply stay plain text to avoid visual clutter.
  if (occurrenceIndex > 0) {
    return <>{match.rawText}</>;
  }

  const cardId = `gis-epsg-card-${instanceId}`;

  return (
    <button
      ref={triggerRef}
      type="button"
      className={`gis-epsg-badge${expanded ? ' is-open' : ''}`}
      aria-expanded={expanded}
      aria-controls={expanded ? cardId : undefined}
      title={`${entry.canonical} · ${entry.nameZh}（点击查看坐标系说明）`}
      onClick={() => context.setActiveInstanceId(expanded ? null : instanceId)}
    >
      {match.rawText}
      <svg
        className="gis-epsg-chevron"
        width="9"
        height="9"
        viewBox="0 0 10 10"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M2.25 3.75L5 6.5L7.75 3.75"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
