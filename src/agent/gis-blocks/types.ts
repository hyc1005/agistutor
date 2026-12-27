import type { ReactNode } from 'react';

export type GisBlockId = 'epsg' | 'formula' | 'coords' | 'glossary' | 'table' | 'citation';

export type EvidenceTier =
  | 'user-provided'
  | 'extracted-from-text'
  | 'local-authoritative'
  | 'tool-verified'
  | 'unverified';

export interface GisInlineMatch<TData = unknown> {
  blockId: GisBlockId;
  /** Canonical deduplication key, e.g. "EPSG:4326". */
  key: string;
  start: number;
  end: number;
  /** Exact substring from the original prose; preserved for copy and fallback. */
  rawText: string;
  data: TData;
}

export interface GisBlockRenderContext {
  /** Tracks per-reply occurrence counts keyed by `${blockId}:${key}` for visual restraint. */
  seenCounts: Map<string, number>;
  activeInstanceId: string | null;
  setActiveInstanceId: (id: string | null) => void;
  /** Expanded cards collected during the current block render so they mount cleanly below the block instead of breaking sentences. */
  blockCards: ReactNode[];
}

export interface GisInlineMatchContext {
  /** Enclosing markdown block's prose only (no code spans, code blocks or link URLs). */
  contextText?: string;
}

export interface GisInlinePlugin<TData = unknown> {
  id: GisBlockId;
  label: string;
  enabledByDefault: boolean;
  /**
   * Detect and ground matches in a plain prose segment (guaranteed outside code blocks,
   * inline code, and link URLs). Any candidate that cannot be verified locally MUST be
   * omitted so the host renderer falls back to the original text verbatim.
   * `context` carries the same block's plain prose so a guard can still see wording
   * that inline markdown (bold/italic) or table cells split out of this segment.
   */
  match(plainText: string, context?: GisInlineMatchContext): GisInlineMatch<TData>[];
  /** Render the grounded match into an inline React node. */
  render(params: {
    match: GisInlineMatch<TData>;
    occurrenceIndex: number;
    instanceId: string;
    context: GisBlockRenderContext;
  }): ReactNode;
  /** Optional expanded card mounted cleanly below the enclosing block when `context.activeInstanceId === instanceId`. */
  renderExpandedCard?(params: {
    match: GisInlineMatch<TData>;
    instanceId: string;
    context: GisBlockRenderContext;
  }): ReactNode;
}
