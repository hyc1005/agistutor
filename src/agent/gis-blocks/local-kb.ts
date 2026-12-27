/**
 * Development-only loader for the private AGISTutor local knowledge base.
 *
 * The JSON files never live in this repository. A Vite dev middleware exposes
 * them under /api/local-kb/* from AGIS_LOCAL_KB_DIR. Production builds do not
 * fetch or bundle this data, so all consumers must fail closed when the
 * snapshot is null.
 */

export type KbContextGuard = {
  requireAny: string[];
  excludeIfInCode: boolean;
};

export interface GlossaryEntry {
  id: string;
  term: string;
  en: string;
  aliases: string[];
  domain: string;
  shortDef: string;
  pitfall: string | null;
  contextGuard: KbContextGuard | null;
  source: { citationId: string };
  verified: boolean;
}

export interface GlossaryDocument {
  schema_version: '1.0';
  generated_at: string;
  entries: GlossaryEntry[];
}

export type CitationLocator =
  | { kind: 'course'; courseId: string }
  | { kind: 'chunk'; docId: string; chunkId: string }
  | { kind: 'web'; url: string };

export interface CitationSource {
  source_id: string;
  title: string;
  author: string;
  edition: string;
  year: number | null;
  url: string | null;
  isbn: string | null;
  license: string;
  license_url: string | null;
  visibility: 'open-public' | 'non-commercial' | 'local-private';
  attribution: string | null;
  source_tier: string;
}

export interface CitationEntry {
  citation_id: string;
  source_id: string;
  chapter: string;
  section: string;
  locator: CitationLocator;
  excerpt: string | null;
  excerpt_mode: 'public-excerpt' | 'reference-only';
  status: 'verified' | 'outdated' | 'missing';
}

export interface CitationsDocument {
  schema_version: '1.0';
  generated_at: string;
  sources: CitationSource[];
  citations: CitationEntry[];
}

export type RelationType = 'prerequisite' | 'confusable' | 'related';

export interface RelationEntry {
  id: string;
  from: string;
  to: string;
  type: RelationType;
  citationId: string;
  note: string | null;
}

export interface RelationsDocument {
  schema_version: '1.0';
  generated_at: string;
  relations: RelationEntry[];
}

export interface LocalKbSnapshot {
  glossary: GlossaryDocument;
  citations: CitationsDocument;
  relations: RelationsDocument;
  glossaryById: ReadonlyMap<string, GlossaryEntry>;
  citationById: ReadonlyMap<string, CitationEntry>;
  sourceById: ReadonlyMap<string, CitationSource>;
  relationsByTerm: ReadonlyMap<string, readonly RelationEntry[]>;
}

let snapshot: LocalKbSnapshot | null = null;
let loading: Promise<boolean> | null = null;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isGuard(value: unknown): value is KbContextGuard {
  if (!isRecord(value)) return false;
  return (
    isStringArray(value.requireAny)
    && value.requireAny.length > 0
    && value.excludeIfInCode === true
  );
}

function isLocator(value: unknown): value is CitationLocator {
  if (!isRecord(value)) return false;
  if (value.kind === 'course') return typeof value.courseId === 'string' && value.courseId.length > 0;
  if (value.kind === 'chunk') return typeof value.docId === 'string' && typeof value.chunkId === 'string';
  if (value.kind === 'web') return typeof value.url === 'string' && /^https?:\/\//.test(value.url);
  return false;
}

function looksLikeGlossaryEntry(value: unknown): value is GlossaryEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' && typeof value.term === 'string' && typeof value.en === 'string'
    && isStringArray(value.aliases) && typeof value.domain === 'string'
    && typeof value.shortDef === 'string'
    && (value.pitfall === null || typeof value.pitfall === 'string')
    && (value.contextGuard === null || isGuard(value.contextGuard))
    && isRecord(value.source) && typeof value.source.citationId === 'string'
    && value.verified === true
  );
}

function looksLikeSource(value: unknown): value is CitationSource {
  if (!isRecord(value)) return false;
  return (
    typeof value.source_id === 'string' && typeof value.title === 'string'
    && typeof value.author === 'string' && typeof value.edition === 'string'
    && (value.year === null || typeof value.year === 'number')
    && (value.url === null || typeof value.url === 'string')
    && (value.isbn === null || typeof value.isbn === 'string')
    && typeof value.license === 'string' && (value.license_url === null || typeof value.license_url === 'string')
    && typeof value.visibility === 'string' && (value.attribution === null || typeof value.attribution === 'string')
    && typeof value.source_tier === 'string'
  );
}

function looksLikeCitation(value: unknown): value is CitationEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.citation_id === 'string' && typeof value.source_id === 'string'
    && typeof value.chapter === 'string' && typeof value.section === 'string'
    && isLocator(value.locator)
    && (value.excerpt === null || typeof value.excerpt === 'string')
    && (value.excerpt_mode === 'public-excerpt' || value.excerpt_mode === 'reference-only')
    && (value.status === 'verified' || value.status === 'outdated' || value.status === 'missing')
  );
}

function looksLikeRelation(value: unknown): value is RelationEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' && typeof value.from === 'string' && typeof value.to === 'string'
    && (value.type === 'prerequisite' || value.type === 'confusable' || value.type === 'related')
    && typeof value.citationId === 'string'
    && (value.note === null || typeof value.note === 'string')
  );
}

/** Validate the minimal shape used by the UI and build the lookup indexes. */
export function parseLocalKb(
  glossaryRaw: unknown,
  citationsRaw: unknown,
  relationsRaw: unknown = null,
): LocalKbSnapshot | null {
  if (!isRecord(glossaryRaw) || glossaryRaw.schema_version !== '1.0' || !Array.isArray(glossaryRaw.entries)) return null;
  if (!isRecord(citationsRaw) || citationsRaw.schema_version !== '1.0'
      || !Array.isArray(citationsRaw.sources) || !Array.isArray(citationsRaw.citations)) return null;
  if (!glossaryRaw.entries.every(looksLikeGlossaryEntry)) return null;
  if (!citationsRaw.sources.every(looksLikeSource)) return null;
  if (!citationsRaw.citations.every(looksLikeCitation)) return null;

  let relationsDoc: RelationsDocument;
  if (relationsRaw === null || relationsRaw === undefined) {
    relationsDoc = { schema_version: '1.0', generated_at: citationsRaw.generated_at as string, relations: [] };
  } else {
    if (!isRecord(relationsRaw) || relationsRaw.schema_version !== '1.0'
        || typeof relationsRaw.generated_at !== 'string' || !Array.isArray(relationsRaw.relations)) return null;
    if (!relationsRaw.relations.every(looksLikeRelation)) return null;
    relationsDoc = relationsRaw as unknown as RelationsDocument;
  }

  const sourceById = new Map<string, CitationSource>();
  for (const source of citationsRaw.sources as CitationSource[]) {
    if (sourceById.has(source.source_id)) return null;
    sourceById.set(source.source_id, source);
  }
  const citationById = new Map<string, CitationEntry>();
  for (const citation of citationsRaw.citations as CitationEntry[]) {
    if (citationById.has(citation.citation_id) || !sourceById.has(citation.source_id)) return null;
    citationById.set(citation.citation_id, citation);
  }
  const glossaryById = new Map<string, GlossaryEntry>();
  for (const entry of glossaryRaw.entries as GlossaryEntry[]) {
    if (glossaryById.has(entry.id)) return null;
    glossaryById.set(entry.id, entry);
    const citation = citationById.get(entry.source.citationId);
    if (!citation || !sourceById.has(citation.source_id)) return null;
  }
  const relationsByTerm = new Map<string, RelationEntry[]>();
  const relationIds = new Set<string>();
  for (const relation of relationsDoc.relations) {
    if (relationIds.has(relation.id) || relation.from === relation.to) return null;
    if (!glossaryById.has(relation.from) || !glossaryById.has(relation.to)) return null;
    const citation = citationById.get(relation.citationId);
    if (!citation || citation.status !== 'verified') return null;
    relationIds.add(relation.id);
    for (const termId of new Set([relation.from, relation.to])) {
      const list = relationsByTerm.get(termId);
      if (list) list.push(relation);
      else relationsByTerm.set(termId, [relation]);
    }
  }
  return {
    glossary: glossaryRaw as unknown as GlossaryDocument,
    citations: citationsRaw as unknown as CitationsDocument,
    relations: relationsDoc,
    glossaryById,
    citationById,
    sourceById,
    relationsByTerm,
  };
}

export function getLocalKbSnapshot(): LocalKbSnapshot | null {
  return snapshot;
}

/** Test hook: the browser tests also use the real loader; this is for pure tests. */
export function setLocalKbSnapshotForTests(value: LocalKbSnapshot | null): void {
  snapshot = value;
  loading = null;
}

export async function initLocalKb(): Promise<boolean> {
  if (!import.meta.env.DEV) return false;
  if (snapshot) return true;
  if (loading) return loading;
  loading = (async () => {
    try {
      const signal = AbortSignal.timeout(2500);
      const [glossaryResponse, citationsResponse, relationsResponse] = await Promise.all([
        fetch('/api/local-kb/glossary.v1.json', { cache: 'no-store', signal }),
        fetch('/api/local-kb/citations.v1.json', { cache: 'no-store', signal }),
        fetch('/api/local-kb/relations.v1.json', { cache: 'no-store', signal }),
      ]);
      if (!glossaryResponse.ok || !citationsResponse.ok || !relationsResponse.ok) {
        throw new Error('local KB endpoint is not available (set AGIS_LOCAL_KB_DIR for vite dev)');
      }
      const [glossaryRaw, citationsRaw, relationsRaw] = await Promise.all([
        glossaryResponse.json(), citationsResponse.json(), relationsResponse.json(),
      ]);
      const parsed = parseLocalKb(glossaryRaw, citationsRaw, relationsRaw);
      if (!parsed) throw new Error('local KB files failed the client-side shape check');
      snapshot = parsed;
      return true;
    } catch (error) {
      snapshot = null;
      console.warn('[local-kb] glossary/citation plugins disabled:', error instanceof Error ? error.message : error);
      return false;
    } finally {
      loading = null;
    }
  })();
  return loading;
}
