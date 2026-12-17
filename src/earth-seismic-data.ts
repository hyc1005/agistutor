import { assetUrl } from './base-url';

export type PlateBoundaryKind = 'subduction' | 'ridge' | 'transform';
export type PlateBoundaryFilter = 'all' | PlateBoundaryKind;
export type SeismicDepthBand = 'shallow' | 'intermediate' | 'deep';
export type SeismicDepthFilter = 'all' | SeismicDepthBand;

export type QuakeTuple = readonly [
  lon: number,
  lat: number,
  depthKm: number,
  mag: number,
  regimeCode: 0 | 1 | 2,
];

export type FeaturedQuake = {
  id: string;
  lon: number;
  lat: number;
  depth: number;
  mag: number;
  regime: 0 | 1 | 2;
  date: string;
  place: string;
  placeZh: string;
};

export type UsgsSeismicDataset = {
  source: string;
  total: number;
  maxMag: number;
  maxDepthKm: number;
  depthCounts: {
    shallow: number;
    intermediate: number;
    deep: number;
  };
  quakes: readonly QuakeTuple[];
  featured: readonly FeaturedQuake[];
};

export type Pb2002BoundariesDataset = {
  source: string;
  regimes: readonly PlateBoundaryKind[];
  segments: readonly (readonly [0 | 1 | 2, readonly (readonly [number, number])[]])[];
};

export type EarthSeismicBundle = {
  usgs: UsgsSeismicDataset;
  boundaries: Pb2002BoundariesDataset;
};

export const REGIME_BY_CODE: readonly PlateBoundaryKind[] = ['subduction', 'ridge', 'transform'];

export function depthBandOf(depthKm: number): SeismicDepthBand {
  if (depthKm < 70) return 'shallow';
  if (depthKm < 300) return 'intermediate';
  return 'deep';
}

export function matchesSeismicFilter(
  quake: QuakeTuple,
  boundaryFilter: PlateBoundaryFilter,
  depthFilter: SeismicDepthFilter,
): boolean {
  if (boundaryFilter !== 'all' && REGIME_BY_CODE[quake[4]] !== boundaryFilter) return false;
  if (depthFilter !== 'all' && depthBandOf(quake[2]) !== depthFilter) return false;
  return true;
}

export type QuakeSummary = {
  count: number;
  total: number;
  sharePct: number;
  shallowSharePct: number;
  maxMag: number;
  maxDepthKm: number;
};

export function summarizeQuakes(
  quakes: readonly QuakeTuple[],
  boundaryFilter: PlateBoundaryFilter,
  depthFilter: SeismicDepthFilter,
): QuakeSummary {
  const total = quakes.length;
  let count = 0;
  let shallowCount = 0;
  let maxMag = 0;
  let maxDepthKm = 0;

  for (const q of quakes) {
    if (!matchesSeismicFilter(q, boundaryFilter, depthFilter)) continue;
    count++;
    if (q[2] < 70) shallowCount++;
    if (q[3] > maxMag) maxMag = q[3];
    if (q[2] > maxDepthKm) maxDepthKm = q[2];
  }

  return {
    count,
    total,
    sharePct: total > 0 ? (count / total) * 100 : 0,
    shallowSharePct: count > 0 ? (shallowCount / count) * 100 : 0,
    maxMag,
    maxDepthKm,
  };
}

let cachedPromise: Promise<EarthSeismicBundle> | null = null;
let cachedBundle: EarthSeismicBundle | null = null;

export function getCachedEarthSeismicData(): EarthSeismicBundle | null {
  return cachedBundle;
}

export function loadEarthSeismicData(): Promise<EarthSeismicBundle> {
  if (cachedBundle) return Promise.resolve(cachedBundle);
  if (!cachedPromise) {
    cachedPromise = Promise.all([
      fetch(assetUrl('data/earth/usgs-2025-m5.json')).then((r) => {
        if (!r.ok) throw new Error(`Failed to load USGS dataset: ${r.status}`);
        return r.json() as Promise<UsgsSeismicDataset>;
      }),
      fetch(assetUrl('data/earth/pb2002-boundaries.json')).then((r) => {
        if (!r.ok) throw new Error(`Failed to load PB2002 dataset: ${r.status}`);
        return r.json() as Promise<Pb2002BoundariesDataset>;
      }),
    ])
      .then(([usgs, boundaries]) => {
        cachedBundle = { usgs, boundaries };
        return cachedBundle;
      })
      .catch((err) => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
}
