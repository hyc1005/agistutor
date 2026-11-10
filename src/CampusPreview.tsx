import { useId } from 'react';
import { BOUNDS, CENTER, type Campus } from './campus';

const color = { building: '#b4bcb1', path: '#65726b', aed: '#a9352d', buffer: '#ae7128', clipped: '#17634e' };

export const defaultLayers = { aed: true, paths: true, buildings: true };

export function CampusPreview({ campus, scene = 0, layers = defaultLayers }: { campus: Campus; scene?: number; layers?: typeof defaultLayers }) {
  const clip = useId();
  const xy = ([x, y]: number[]) => [(x - BOUNDS[0][0]) * 68000 + 16, (BOUNDS[1][1] - y) * 86000 + 5];
  const path = (points: number[][]) => points.map((point, index) => `${index ? 'L' : 'M'}${xy(point).map(value => value.toFixed(1)).join(',')}`).join(' ');
  const [x, y] = xy(CENTER);
  const paths = campus.features.flatMap(({ geometry }) => geometry.type === 'LineString' ? [path(geometry.coordinates)] : []).join(' ');
  return <svg viewBox="0 0 510 490" preserveAspectRatio="xMidYMid meet" role="img" aria-label="UC Davis 校园建筑和步道示意">
    {layers.buildings && campus.features.map(({ geometry, id }) => geometry.type === 'Polygon'
      ? <path key={id} d={geometry.coordinates.map(ring => path(ring) + 'Z').join(' ')} fill={color.building} stroke="#879487" strokeWidth=".8" /> : null)}
    {scene >= 2 && <ellipse cx={x} cy={y} rx="235" ry="232" fill={color.buffer} fillOpacity=".18" stroke={color.buffer} strokeDasharray="6 5" />}
    {layers.paths && <path d={paths} fill="none" stroke={color.path} strokeOpacity={scene === 3 ? '.3' : '.55'} strokeWidth="1.35" />}
    {scene === 3 && <>
      <defs><clipPath id={clip}><ellipse cx={x} cy={y} rx="235" ry="232" /></clipPath></defs>
      <path d={paths} clipPath={`url(#${clip})`} fill="none" stroke={color.clipped} strokeWidth="2" />
    </>}
    {scene > 0 && layers.aed && <circle cx={x} cy={y} r="6" fill={color.aed} stroke="white" strokeWidth="2" />}
  </svg>;
}
