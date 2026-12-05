import { useEffect, useState } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import Lab from './Lab';
import type { RustProject } from './custom-course';
import { assetUrl } from './base-url';

const KEY = 'agistutor:projection-practice-v2:project';
const PROGRESS = 'agistutor:projection-practice-v2:step';
const africa = new Set('12 24 72 108 120 132 140 148 174 178 180 204 226 231 232 262 266 270 288 324 384 404 426 430 434 450 454 466 478 480 504 508 516 562 566 624 638 646 654 678 686 690 694 706 710 716 728 729 732 748 768 788 800 818 834 854 894'.split(' ').map(Number));

function createProject(world: FeatureCollection<Geometry>): RustProject {
  const groups = [
    { name: '非洲', color: [217, 152, 69, 255], select: (id: number) => africa.has(id) },
    { name: '格陵兰', color: [156, 138, 187, 255], select: (id: number) => id === 304 },
  ];
  const layers = groups.map((group, index) => {
    const features = world.features.filter((item) => group.select(Number(item.id))).map((item, i) => {
      if (item.geometry.type !== 'Polygon' && item.geometry.type !== 'MultiPolygon') throw new Error('世界边界包含不支持的几何类型。');
      const polygons = item.geometry.type === 'Polygon' ? [item.geometry.coordinates] : item.geometry.coordinates;
      return { id: i + 1, geometry: { Polygon: polygons.map((polygon) => polygon.map((ring) => ring.map(([x, y]) => ({ x, y })))) }, attrs: [{ Text: String(item.properties?.name ?? '') }] };
    });
    return {
      id: index + 1, name: group.name, visible: true, transparency: 0, selection: [], dataset: { name: group.name, geometry_type: 'Polygon', fields: [{ name: 'name', ty: 'Text' }], features },
      renderer: { Single: { fill: group.color, stroke: [100, 120, 105, 255], stroke_width: 1, size: 8, marker: 'Circle' } },
      labels: { enabled: false, field: '', size: 12, color: [48, 44, 80, 255], halo: true, bold: false },
    };
  }).reverse();
  const map = {
    name: '非洲与格陵兰', basemap: 'Paper', camera: { center: { x: 0, y: 3000000 }, res: 65000, bearing: 0, pitch: 0 },
    graticule: false, next_layer_id: 3, layers,
  };
  return { format: 1, name: '地图投影练习', active_map: 0, gp_history: [], maps: [map] };
}

function checkProjectionStep(_step: number, project: RustProject | null): string | null {
  const map = project?.maps?.[0] as { projection?: unknown } | undefined;
  const proj = typeof map?.projection === 'string' ? map.projection : '';
  if (!proj || /mercator/i.test(proj)) {
    return '当前地图仍为 Web 墨卡托投影。请点击底部坐标系名称，选择“Equal Earth 等积投影”并点击“应用”，再点击检查。';
  }
  if (/equal/i.test(proj)) return null;
  return `当前投影为 ${proj}，请切换为“Equal Earth 等积投影”并点击“应用”后再检查。`;
}

export default function ProjectionLab() {
  const [project, setProject] = useState<RustProject | null>(null);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [step, setStep] = useState(() => { try { return localStorage.getItem(PROGRESS) === '1' ? 1 : 0; } catch { return 0; } });
  useEffect(() => {
    let active = true;
    fetch(assetUrl('/data/world-110m.topo.json')).then((response) => {
      if (!response.ok) throw new Error();
      return response.json();
    }).then((data: Topology<{ countries: GeometryCollection }>) => {
      const world = feature(data, data.objects.countries) as FeatureCollection<Geometry>;
      if (active) setProject(createProject(world));
    }).catch((problem: unknown) => { if (active) setError(`世界地图加载失败：${problem instanceof Error ? problem.message : '请刷新页面重试。'}`); });
    return () => { active = false; };
  }, []);
  const reset = () => { try { localStorage.removeItem(KEY); localStorage.removeItem(PROGRESS); } catch { /* The current tab still resets. */ } setStep(0); setRun((value) => value + 1); };
  if (!project) return <main className="scene-placeholder"><p>{error || '正在准备世界地图练习…'}</p><a href="#/curriculum/earth">返回地球科学概论</a></main>;
  return <Lab key={run} step={step} onAdvance={(next) => { setStep(next); try { localStorage.setItem(PROGRESS, String(next)); } catch { /* Continue in this tab. */ } }}
    onReview={() => { location.hash = '#/curriculum/earth'; }} custom={{
      projectKey: KEY, initialProject: project, title: '地图投影练习', attribution: 'Natural Earth', startCollapsed: true, reviewLabel: ['返回地球科学概论', 'Back to Earth Science'], stageCount: 1, checkStep: checkProjectionStep, reset,
      task: { title: '找到坐标系并更换投影', body: '从 Web 墨卡托切换到 Equal Earth 等积投影，观察非洲和格陵兰的相对大小，然后点击“检查这一步”自动验证。', steps: [
        '在工作台底部找到当前坐标系，点击名称打开坐标系列表。',
        '选择“Equal Earth 等积投影”，点击“应用”。',
        '观察非洲与格陵兰比例恢复真实后，点击“检查这一步”完成验收。',
      ] },
    }} />;
}
