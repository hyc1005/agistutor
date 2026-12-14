import { useEffect, useState } from 'react';
import { feature } from 'topojson-client';
import type { FeatureCollection, Geometry } from 'geojson';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { assetUrl } from './base-url';

export function useWorldMap() {
  const [world, setWorld] = useState<FeatureCollection<Geometry> | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(assetUrl('/data/world-110m.topo.json')).then((response) => {
      if (!response.ok) throw new Error('data unavailable');
      return response.json();
    }).then((data: Topology<{ countries: GeometryCollection }>) => {
      if (active) setWorld(feature(data, data.objects.countries) as FeatureCollection<Geometry>);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  return { world, error };
}
