import { idKey } from './scene-data.ts';
import type { AttributeQuery, RustProject, StageMapping } from './custom-course.ts';

/**
 * Result of comparing the native selection with the configured expectation.
 * `unknown-mapping` means the saved project predates the shared mapping, so
 * object identity cannot be proven; callers must not treat it as success.
 */
export type QueryCheck =
  | { status: 'ok' }
  | { status: 'unknown-mapping' }
  | { status: 'missing-layer' }
  | { status: 'empty' }
  | { status: 'count-mismatch'; actual: number; expected: number }
  | { status: 'wrong-features' }
  | { status: 'invalid-snapshot'; reason: 'project' | 'layer' | 'feature' | 'selection' };

type SnapshotFeature = { id?: unknown };

function snapshotFeatures(layer: { dataset?: { features?: unknown } }) {
  const features = layer.dataset?.features;
  return Array.isArray(features) ? features as SnapshotFeature[] : null;
}

/**
 * Pure selection check. The mapping is the one recorded when the stage project
 * was created; the current course order is deliberately not consulted.
 */
export function readQuerySelection(
  layerId: string,
  snapshot: RustProject | null,
  mapping: StageMapping | null,
): { ids: (string | number)[] } | Extract<QueryCheck, { status: 'unknown-mapping' | 'missing-layer' | 'invalid-snapshot' }> {
  if (!mapping || mapping.version !== 1) return { status: 'unknown-mapping' };
  const target = mapping.layers.find((entry) => entry.courseLayerId === layerId);
  if (!target) return { status: 'missing-layer' };

  const map = snapshot?.maps?.[snapshot.active_map];
  if (!map || !Array.isArray(map.layers)) return { status: 'invalid-snapshot', reason: 'project' };
  const layer = map.layers.find((item) => item.id === target.runtimeLayerId);
  if (!layer) return { status: 'missing-layer' };

  const features = snapshotFeatures(layer);
  if (!features || features.length !== target.featureIds.length) return { status: 'invalid-snapshot', reason: 'layer' };
  const runtimeIds = new Map<number, string | number>();
  target.featureIds.forEach((original, index) => runtimeIds.set(index + 1, original));
  const featureIds = new Set<number>();
  for (const feature of features) {
    if (typeof feature?.id !== 'number' || !runtimeIds.has(feature.id) || featureIds.has(feature.id)) return { status: 'invalid-snapshot', reason: 'feature' };
    featureIds.add(feature.id);
  }

  const selection = layer.selection;
  if (selection === undefined) return { ids: [] };
  if (!Array.isArray(selection)) return { status: 'invalid-snapshot', reason: 'selection' };

  const actual: (string | number)[] = [];
  const seen = new Set<number>();
  for (const index of selection) {
    if (!Number.isInteger(index) || index < 0 || index >= features.length) return { status: 'invalid-snapshot', reason: 'selection' };
    if (seen.has(index)) return { status: 'invalid-snapshot', reason: 'selection' };
    seen.add(index);
    const runtimeId = features[index].id as number;
    const original = runtimeIds.get(runtimeId);
    if (original === undefined) return { status: 'invalid-snapshot', reason: 'feature' };
    actual.push(original);
  }

  return { ids: actual };
}

export function checkQuerySelection(query: AttributeQuery, snapshot: RustProject | null, mapping: StageMapping | null): QueryCheck {
  const selection = readQuerySelection(query.layerId, snapshot, mapping);
  if ('status' in selection) return selection;
  const actual = selection.ids;
  if (!actual.length) return { status: 'empty' };
  if (actual.length !== query.expectedFeatureIds.length) {
    return { status: 'count-mismatch', actual: actual.length, expected: query.expectedFeatureIds.length };
  }
  const actualKeys = new Set(actual.map(idKey));
  const expectedKeys = new Set(query.expectedFeatureIds.map(idKey));
  if (actualKeys.size !== expectedKeys.size) return { status: 'wrong-features' };
  for (const key of actualKeys) if (!expectedKeys.has(key)) return { status: 'wrong-features' };
  return { status: 'ok' };
}
