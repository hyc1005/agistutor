import type { GisInlineMatch } from '../types';
import type { CitationEntry, CitationSource, GlossaryEntry, LocalKbSnapshot, RelationEntry } from '../local-kb';

export interface GlossaryRelatedTerm {
  relation: RelationEntry;
  target: GlossaryEntry;
}

export interface GlossaryMatchData {
  entry: GlossaryEntry;
  citation: CitationEntry;
  source: CitationSource;
  relations: GlossaryRelatedTerm[];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^$()|[\]{}\\]/g, '\\$&');
}

function isAsciiWordChar(char: string): boolean {
  return /[A-Za-z0-9_]/.test(char);
}

function windowHasGuard(
  plainText: string,
  start: number,
  end: number,
  guard: NonNullable<GlossaryEntry['contextGuard']>,
): boolean {
  const windowText = plainText.slice(Math.max(0, start - 80), Math.min(plainText.length, end + 80)).toLowerCase();
  return guard.requireAny.some((token) => windowText.includes(token.toLowerCase()));
}

function passesGuard(
  plainText: string,
  start: number,
  end: number,
  entry: GlossaryEntry,
  contextText?: string,
): boolean {
  const guard = entry.contextGuard;
  if (!guard) return true;
  if (contextText) {
    // The block-level prose can connect a term that markdown emphasis or a table
    // cell split away from its required context. Search all of the term's
    // occurrences in that sanitized block and accept when one has guard words.
    const token = plainText.slice(start, end).toLowerCase();
    const lowerContext = contextText.toLowerCase();
    let at = lowerContext.indexOf(token);
    while (at >= 0) {
      if (windowHasGuard(contextText, at, at + token.length, guard)) return true;
      at = lowerContext.indexOf(token, at + token.length);
    }
  }
  return windowHasGuard(plainText, start, end, guard);
}

/**
 * Find glossary terms and aliases in one plain-text segment.
 *
 * The host only passes prose outside code blocks, inline code and link URLs.
 * ASCII tokens require ASCII word boundaries so DEM does not match DEMO.
 * Requires contextGuard.requireAny within +/-80 code units of the term;
 * overlapping matches resolve by earliest start, then longest match.
 */
export function matchGlossaryInProse(
  plainText: string,
  kb: LocalKbSnapshot,
  contextText?: string,
): GisInlineMatch<GlossaryMatchData>[] {
  if (!plainText || !kb) return [];
  const found: GisInlineMatch<GlossaryMatchData>[] = [];

  for (const entry of kb.glossary.entries) {
    const tokens = [...new Set([entry.term, ...entry.aliases].filter(Boolean))];
    for (const token of tokens) {
      let pattern = escapeRegExp(token);
      if (isAsciiWordChar(token[0])) pattern = '(?<![A-Za-z0-9_])' + pattern;
      if (isAsciiWordChar(token[token.length - 1])) pattern = pattern + '(?![A-Za-z0-9_])';
      const regex = new RegExp(pattern, 'gi');
      let foundMatch: RegExpExecArray | null;
      while ((foundMatch = regex.exec(plainText)) !== null) {
        const start = foundMatch.index;
        const end = start + foundMatch[0].length;
        if (!passesGuard(plainText, start, end, entry, contextText)) continue;
        const citation = kb.citationById.get(entry.source.citationId);
        const source = citation ? kb.sourceById.get(citation.source_id) : undefined;
        if (!citation || !source) continue;
        const relations = (kb.relationsByTerm.get(entry.id) ?? [])
          .map((relation) => {
            const targetId = relation.from === entry.id ? relation.to : relation.from;
            const target = kb.glossaryById.get(targetId);
            return target ? { relation, target } : null;
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);
        found.push({
          blockId: 'glossary',
          key: entry.id,
          start,
          end,
          rawText: plainText.slice(start, end),
          data: { entry, citation, source, relations },
        });
      }
    }
  }

  found.sort((a, b) =>
    a.start - b.start
    || (b.end - b.start) - (a.end - a.start)
    || a.data.entry.id.localeCompare(b.data.entry.id));
  const resolved: GisInlineMatch<GlossaryMatchData>[] = [];
  let cursor = 0;
  for (const candidate of found) {
    if (candidate.start < cursor) continue;
    resolved.push(candidate);
    cursor = candidate.end;
  }
  return resolved;
}
