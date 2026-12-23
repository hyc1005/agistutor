import type { GisInlineMatch } from '../types.ts';
import { lookupEpsg, type EpsgEntry } from './dictionary.ts';

/**
 * Matches standalone EPSG references such as `EPSG:4326`, `epsg:3857`, `EPSG：4490`, `EPSG: 32650`.
 * Excludes identifier prefixes (e.g. `MY_EPSG:4326`) and over-long numbers (e.g. `EPSG:432600`).
 */
const EPSG_PATTERN = /(?<![A-Za-z0-9_])EPSG\s*[:：]\s*(\d{4,5})(?!\d)/gi;

export function matchEpsgInProse(plainText: string): GisInlineMatch<EpsgEntry>[] {
  if (!plainText || !/epsg/i.test(plainText)) return [];
  const matches: GisInlineMatch<EpsgEntry>[] = [];
  EPSG_PATTERN.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = EPSG_PATTERN.exec(plainText)) !== null) {
    const code = Number.parseInt(m[1], 10);
    const entry = lookupEpsg(code);
    if (!entry) {
      // Strictly fall back to raw text when not verified in the local authoritative dictionary.
      continue;
    }
    matches.push({
      blockId: 'epsg',
      key: entry.canonical,
      start: m.index,
      end: m.index + m[0].length,
      rawText: m[0],
      data: entry,
    });
  }
  return matches;
}
