/**
 * Strict fail-closed development-only local KB grounding helper for GenUI visuals
 * (shared by L1.5 declarative primitives and L2 sandbox diagrams).
 *
 * Privacy & safety guarantees:
 * 1. Production builds (`!import.meta.env.DEV`) and unconfigured local environments
 *    (`getLocalKbSnapshot() === null`) always return `null` silently with zero UI error noise.
 * 2. Only verified glossary entries whose citations are `status === 'verified'` are accepted.
 *    Unverified model-supplied strings are never echoed as grounded badges.
 * 3. Raw `citation.excerpt` text is never surfaced (especially for `local-private` sources);
 *    only curated short definitions, pitfalls, relation notes, and bibliographic titles are used.
 */

import { matchGlossaryInProse } from '../gis-blocks/glossary/matcher.ts';
import {
  getLocalKbSnapshot,
  type GlossaryEntry,
  type LocalKbSnapshot,
  type RelationType,
} from '../gis-blocks/local-kb.ts';

export interface GroundedRelationHint {
  id: string;
  type: Extract<RelationType, 'confusable' | 'prerequisite'>;
  fromTerm: string;
  targetId: string;
  targetTerm: string;
  note: string | null;
  askPrompt: string;
}

export interface GroundedTermRecord {
  id: string;
  term: string;
  en: string;
  domain: string;
  shortDef: string;
  pitfall: string | null;
  citationId: string;
  sourceTitle: string;
  chapter: string;
  section: string;
  visibility: string;
}

export interface KbGroundingResult {
  terms: GroundedTermRecord[];
  pitfalls: Array<{ term: string; pitfall: string; sourceTitle: string }>;
  relations: GroundedRelationHint[];
}

export interface GroundVisualTermsInput {
  title: string;
  summary: string;
  explicitTerms?: readonly string[];
  extraText?: string;
  maxTerms?: number;
}

function isDevRuntime(): boolean {
  try {
    return Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  } catch {
    return false;
  }
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveExplicitEntry(rawToken: string, kb: LocalKbSnapshot): GlossaryEntry | null {
  const needle = normalizeToken(rawToken);
  if (!needle) return null;
  for (const entry of kb.glossary.entries) {
    if (!entry.verified) continue;
    if (normalizeToken(entry.term) === needle) return entry;
    if (normalizeToken(entry.en) === needle) return entry;
    if (entry.aliases.some((alias) => normalizeToken(alias) === needle)) return entry;
  }
  return null;
}

function buildVerifiedRecord(entry: GlossaryEntry, kb: LocalKbSnapshot): GroundedTermRecord | null {
  if (!entry.verified) return null;
  const citation = kb.citationById.get(entry.source.citationId);
  if (!citation || citation.status !== 'verified') return null;
  const source = kb.sourceById.get(citation.source_id);
  if (!source) return null;

  return {
    id: entry.id,
    term: entry.term,
    en: entry.en,
    domain: entry.domain,
    shortDef: entry.shortDef,
    pitfall: entry.pitfall,
    citationId: citation.citation_id,
    sourceTitle: source.title,
    chapter: citation.chapter,
    section: citation.section,
    visibility: source.visibility,
  };
}

/**
 * Ground visual terms against the verified local KB snapshot.
 * Pass `kbOverride` only in unit tests; runtime callers omit it so production builds fail closed.
 */
export function groundVisualTerms(
  input: GroundVisualTermsInput,
  kbOverride?: LocalKbSnapshot | null,
): KbGroundingResult | null {
  const kb = kbOverride !== undefined ? kbOverride : isDevRuntime() ? getLocalKbSnapshot() : null;
  if (!kb) return null;

  const maxTerms = Math.max(1, Math.min(6, input.maxTerms ?? 4));
  const picked = new Map<string, GroundedTermRecord>();

  // 1. Verify explicit terms first (strictly require verified entry + verified citation).
  if (Array.isArray(input.explicitTerms)) {
    for (const raw of input.explicitTerms) {
      if (picked.size >= maxTerms) break;
      if (typeof raw !== 'string') continue;
      const entry = resolveExplicitEntry(raw, kb);
      if (!entry || picked.has(entry.id)) continue;
      const rec = buildVerifiedRecord(entry, kb);
      if (rec) picked.set(entry.id, rec);
    }
  }

  // 2. Scan combined visual text with full ASCII-boundary + contextGuard protection.
  const combined = [input.title, input.summary, input.extraText ?? '']
    .map((s) => s.trim())
    .filter(Boolean)
    .join('。');
  if (combined && picked.size < maxTerms) {
    const proseMatches = matchGlossaryInProse(combined, kb, combined);
    for (const m of proseMatches) {
      if (picked.size >= maxTerms) break;
      if (picked.has(m.data.entry.id)) continue;
      const rec = buildVerifiedRecord(m.data.entry, kb);
      if (rec) picked.set(rec.id, rec);
    }
  }

  if (picked.size === 0) return null;

  const terms = [...picked.values()];
  const pitfalls = terms
    .filter((t): t is GroundedTermRecord & { pitfall: string } => Boolean(t.pitfall && t.pitfall.trim()))
    .slice(0, 2)
    .map((t) => ({
      term: t.term,
      pitfall: t.pitfall.trim(),
      sourceTitle: t.sourceTitle,
    }));

  // 3. Collect verified confusable & prerequisite relations for interactive drill-down.
  const relSeen = new Set<string>();
  const relations: GroundedRelationHint[] = [];
  for (const t of terms) {
    const rels = kb.relationsByTerm.get(t.id) ?? [];
    for (const rel of rels) {
      if (rel.type !== 'confusable' && rel.type !== 'prerequisite') continue;
      if (relSeen.has(rel.id)) continue;
      const citation = kb.citationById.get(rel.citationId);
      if (!citation || citation.status !== 'verified') continue;
      const targetId = rel.from === t.id ? rel.to : rel.from;
      const target = kb.glossaryById.get(targetId);
      if (!target || !target.verified) continue;
      relSeen.add(rel.id);
      const askPrompt =
        rel.type === 'confusable'
          ? `请对比「${t.term}」与易混概念「${target.term}」的核心区别与适用场景。`
          : `请结合先修概念「${target.term}」，解释它与「${t.term}」的逻辑联系。`;
      relations.push({
        id: rel.id,
        type: rel.type,
        fromTerm: t.term,
        targetId: target.id,
        targetTerm: target.term,
        note: rel.note,
        askPrompt,
      });
    }
  }

  relations.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'confusable' ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  return {
    terms,
    pitfalls,
    relations: relations.slice(0, 3),
  };
}

const MAX_TOOL_HINT_CHARS = 240;

function truncateChars(text: string, maxChars: number): string {
  const chars = Array.from(text);
  if (chars.length <= maxChars) return text;
  return `${chars.slice(0, maxChars - 1).join('')}…`;
}

/**
 * Format compact curated glossary/pitfall guardrails for tool-return text in dev mode.
 * Returns empty string when grounding is unavailable (fail-closed).
 */
export function formatKbToolHints(grounding: KbGroundingResult | null): string {
  if (!grounding || grounding.terms.length === 0) return '';
  const parts: string[] = [];
  for (const t of grounding.terms.slice(0, 2)) {
    const item = t.pitfall
      ? `${t.term}：${t.shortDef}（易错：${t.pitfall}）`
      : `${t.term}：${t.shortDef}`;
    parts.push(item);
  }
  const body = truncateChars(parts.join('；'), MAX_TOOL_HINT_CHARS);
  return `\n[本地KB核验要点] ${body}`;
}
