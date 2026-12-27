import type { GisInlineMatch } from '../types';
import type { CitationEntry, CitationSource, LocalKbSnapshot } from '../local-kb';

export interface CitationMatchData {
  citation: CitationEntry;
  source: CitationSource;
}

const MARKER_RE = /\[\[cite:(cite-[a-z0-9]+(?:-[a-z0-9]+)*)\]\]/g;

/** Only explicit [[cite:<id>]] markers are eligible; unknown IDs stay literal text. */
export function matchCitationsInProse(
  plainText: string,
  kb: LocalKbSnapshot,
): GisInlineMatch<CitationMatchData>[] {
  if (!plainText || !kb) return [];
  const matches: GisInlineMatch<CitationMatchData>[] = [];
  const regex = new RegExp(MARKER_RE.source, 'g');
  let found: RegExpExecArray | null;
  while ((found = regex.exec(plainText)) !== null) {
    const citation = kb.citationById.get(found[1]);
    const source = citation ? kb.sourceById.get(citation.source_id) : undefined;
    if (!citation || !source) continue;
    matches.push({
      blockId: 'citation',
      key: citation.citation_id,
      start: found.index,
      end: found.index + found[0].length,
      rawText: found[0],
      data: { citation, source },
    });
  }
  return matches;
}

/** A clickable target only exists for a verified citation with a safe locator. */
export function citationHref(citation: CitationEntry): string | null {
  if (citation.status !== 'verified') return null;
  if (citation.locator.kind === 'course') {
    return '#/curriculum/' + encodeURIComponent(citation.locator.courseId);
  }
  if (citation.locator.kind === 'web') {
    try {
      const parsed = new URL(citation.locator.url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') return citation.locator.url;
    } catch {
      return null;
    }
  }
  return null;
}

export function citationStatusMessage(status: CitationEntry['status']): string | null {
  if (status === 'outdated') return '章节已更新，请核对新版';
  if (status === 'missing') return '引用暂时缺失，退回普通说明';
  return null;
}

export function citationLocationLabel(citation: CitationEntry): string {
  if (citation.locator.kind === 'course') return '站内课程';
  if (citation.locator.kind === 'chunk') return citation.locator.docId + '#' + citation.locator.chunkId;
  return '外部来源';
}
