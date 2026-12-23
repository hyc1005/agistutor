import type { ReactNode } from 'react';
import type { GisBlockId, GisBlockRenderContext, GisInlineMatch, GisInlineMatchContext, GisInlinePlugin } from './types';
import { epsgInlinePlugin } from './epsg';
import { formulaInlinePlugin } from './formula';
import { coordsInlinePlugin } from './coords';
import { glossaryInlinePlugin } from './glossary';
import { citationInlinePlugin } from './citation';

const inlinePlugins: GisInlinePlugin<any>[] = [
  epsgInlinePlugin,
  formulaInlinePlugin,
  coordsInlinePlugin,
  glossaryInlinePlugin,
  citationInlinePlugin,
];

const enabledState = new Map<GisBlockId, boolean>([
  ...inlinePlugins.map((p): [GisBlockId, boolean] => [p.id, p.enabledByDefault]),
  ['table', true],
]);

export function registerInlinePlugin<TData>(plugin: GisInlinePlugin<TData>): void {
  const existingIdx = inlinePlugins.findIndex((p) => p.id === plugin.id);
  if (existingIdx >= 0) {
    inlinePlugins[existingIdx] = plugin;
  } else {
    inlinePlugins.push(plugin);
  }
  if (!enabledState.has(plugin.id)) {
    enabledState.set(plugin.id, plugin.enabledByDefault);
  }
}

export function isGisBlockEnabled(id: GisBlockId): boolean {
  return enabledState.get(id) ?? false;
}

export function setGisBlockEnabled(id: GisBlockId, enabled: boolean): void {
  enabledState.set(id, enabled);
}

export function listGisInlinePlugins(): readonly GisInlinePlugin<any>[] {
  return inlinePlugins;
}

export function createGisBlockContext(
  activeInstanceId: string | null,
  setActiveInstanceId: (id: string | null) => void,
): GisBlockRenderContext {
  return {
    seenCounts: new Map<string, number>(),
    activeInstanceId,
    setActiveInstanceId,
    blockCards: [],
  };
}

/**
 * Pure scanner for prose text (outside code blocks, inline code, and URLs).
 * Resolves overlaps deterministically: earliest start wins, then longest match.
 */
export function scanGisInlineMatches(
  plainText: string,
  enabledOverride?: Partial<Record<GisBlockId, boolean>>,
  context?: GisInlineMatchContext,
): GisInlineMatch[] {
  if (!plainText) return [];
  const allMatches: GisInlineMatch[] = [];
  for (const plugin of inlinePlugins) {
    const enabled = enabledOverride?.[plugin.id] ?? isGisBlockEnabled(plugin.id);
    if (!enabled) continue;
    const found = plugin.match(plainText, context);
    if (found.length > 0) {
      allMatches.push(...found);
    }
  }
  if (allMatches.length <= 1) return allMatches;

  allMatches.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const resolved: GisInlineMatch[] = [];
  let cursor = 0;
  for (const m of allMatches) {
    if (m.start < cursor) continue;
    resolved.push(m);
    cursor = m.end;
  }
  return resolved;
}

/**
 * Transforms a plain prose text chunk into React nodes, upgrading verified GIS tokens
 * while preserving untouched substrings verbatim.
 */
export function transformProseWithGisBlocks(
  plainText: string,
  keyPrefix: string,
  context: GisBlockRenderContext,
  enabledOverride?: Partial<Record<GisBlockId, boolean>>,
  matchContext?: GisInlineMatchContext,
): ReactNode[] {
  const matches = scanGisInlineMatches(plainText, enabledOverride, matchContext);
  if (matches.length === 0) return [plainText];

  const pluginById = new Map<GisBlockId, GisInlinePlugin<any>>(
    inlinePlugins.map((p) => [p.id, p]),
  );

  const nodes: ReactNode[] = [];
  let lastIndex = 0;

  for (let i = 0; i < matches.length; i += 1) {
    const match = matches[i];
    if (match.start > lastIndex) {
      nodes.push(plainText.slice(lastIndex, match.start));
    }

    const plugin = pluginById.get(match.blockId);
    if (!plugin) {
      nodes.push(match.rawText);
    } else {
      const seenKey = `${match.blockId}:${match.key}`;
      const occurrenceIndex = context.seenCounts.get(seenKey) ?? 0;
      context.seenCounts.set(seenKey, occurrenceIndex + 1);
      const instanceId = `${keyPrefix}_gb_${i}_${match.blockId}_${occurrenceIndex}`;
      if (
        occurrenceIndex === 0 &&
        context.activeInstanceId === instanceId &&
        plugin.renderExpandedCard
      ) {
        context.blockCards.push(
          plugin.renderExpandedCard({
            match,
            instanceId,
            context,
          }),
        );
      }
      nodes.push(
        plugin.render({
          match,
          occurrenceIndex,
          instanceId,
          context,
        }),
      );
    }
    lastIndex = match.end;
  }

  if (lastIndex < plainText.length) {
    nodes.push(plainText.slice(lastIndex));
  }

  return nodes;
}
