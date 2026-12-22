import { useEffect, useState } from 'react';
import type { FeatureCollection, Geometry } from 'geojson';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { assetUrl } from './base-url';

type World = FeatureCollection<Geometry>;
let pending: Promise<World> | undefined;

function loadWorld() {
  return pending ??= fetch(assetUrl('/data/world-110m.topo.json')).then(response => {
    if (!response.ok) throw new Error('data unavailable');
    return response.json();
  }).then((data: Topology<{ countries: GeometryCollection }>) =>
    feature(data, data.objects.countries) as World
  ).catch(error => {
    pending = undefined;
    throw error;
  });
}

export function useWorldMap() {
  const [world, setWorld] = useState<FeatureCollection<Geometry> | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    loadWorld().then(data => { if (active) setWorld(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  return { world, error };
}
