import buffer from '@turf/buffer';
import type { FeatureCollection, LineString, Position } from 'geojson';
import { AED, BOUNDS, BUILDINGS, CENTER, LAYERS, RADIUS, type BuiltinLesson, type Campus } from './campus';
import {
  bboxOfFeatures, buildSceneLayer, scaleBounds,
} from './scene-data';
import { COLORS } from './scene-style';
import type { FeatureRef, LegendItem, LessonScene, SceneLayer } from './scene-types';

type RawCollection = { type: 'FeatureCollection'; features: unknown[] };

function collection(features: unknown[]): RawCollection {
  return { type: 'FeatureCollection', features };
}

/** Segments of every campus path that fall inside the AED radius, in WGS84. */
export function pathsInBuffer(campus: Campus): FeatureCollection<LineString, { original: Position[]; name: string }> {
  const yMetres = 111195;
  const xMetres = yMetres * Math.cos(CENTER[1] * Math.PI / 180);
  const segments: FeatureCollection<LineString, { original: Position[]; name: string }> = { type: 'FeatureCollection', features: [] };
  const pointAt = (start: Position, end: Position, t: number) => [
    start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t,
  ] as Position;
  for (const { geometry, properties } of campus.features) {
    if (geometry.type !== 'LineString') continue;
    for (let i = 1; i < geometry.coordinates.length; i++) {
      const start = geometry.coordinates[i - 1], end = geometry.coordinates[i];
      const x = (start[0] - CENTER[0]) * xMetres, y = (start[1] - CENTER[1]) * yMetres;
      const dx = (end[0] - start[0]) * xMetres, dy = (end[1] - start[1]) * yMetres;
      const lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) continue;
      const closest = -(x * dx + y * dy) / lengthSquared;
      const remaining = RADIUS ** 2 - (x + closest * dx) ** 2 - (y + closest * dy) ** 2;
      if (remaining <= 0) continue;
      const half = Math.sqrt(remaining / lengthSquared);
      const enter = Math.max(0, closest - half), leave = Math.min(1, closest + half);
      if (enter >= leave) continue;
      segments.features.push({
        type: 'Feature',
        id: `clip-${segments.features.length + 1}`,
        properties: { original: [start, end], name: properties.name },
        geometry: { type: 'LineString', coordinates: [pointAt(start, end, enter), pointAt(start, end, leave)] },
      });
    }
  }
  return segments;
}

export type BuiltinDefinition = {
  lesson: BuiltinLesson;
  number: string;
  title: string;
  description: string;
  labStages: number;
  padding: number;
  bottomInset: number;
  attribution: string;
  layers: SceneLayer[];
  scenes: LessonScene[];
  legend: (sceneIndex: number) => LegendItem[];
  toggles: (sceneIndex: number) => string[] | undefined;
  lineOpacity: (sceneIndex: number) => Record<string, number>;
};

function buildingRef(buildings: SceneLayer, name: string): FeatureRef {
  const feature = buildings.features.find((item) => item.properties.name === name);
  if (!feature) throw new Error(`校园数据中找不到建筑 ${name}。`);
  return { layerId: buildings.id, featureId: feature.id };
}

export function buildLesson(lesson: BuiltinLesson, campus: Campus): BuiltinDefinition {
  const buildingFeatures = campus.features.filter((feature) => feature.properties.kind === 'building');
  const pathFeatures = campus.features.filter((feature) => feature.properties.kind === 'path');
  const buildings = buildSceneLayer({
    id: 'buildings', name: LAYERS.buildings, data: collection(buildingFeatures),
    color: { fill: COLORS.building, stroke: COLORS.buildingOutline },
  });
  const paths = buildSceneLayer({
    id: 'paths', name: LAYERS.paths, data: collection(pathFeatures), color: { fill: COLORS.path },
  });
  const layers: SceneLayer[] = [buildings, paths];

  if (lesson === 'building-area') {
    const walker = buildingRef(buildings, BUILDINGS[0]);
    const olson = buildingRef(buildings, BUILDINGS[1]);
    const walkerFeature = buildings.features.find((item) => item.properties.name === BUILDINGS[0])!;
    const olsonFeature = buildings.features.find((item) => item.properties.name === BUILDINGS[1])!;
    const pair = bboxOfFeatures([walkerFeature, olsonFeature]) ?? BOUNDS;
    const labels = [{ feature: walker, field: 'name' }, { feature: olson, field: 'name' }];
    const visible = [{ id: buildings.id, visible: true }, { id: paths.id, visible: true }];
    const scenes: LessonScene[] = [
      {
        id: 'compare', label: '确认比较对象', title: '确认比较对象',
        body: '沿用 UC Davis 中央教学区的数据。这次只比较地图上标出的两栋建筑，先认清它们的名称和多边形轮廓。',
        question: 'Walker Hall 和 Olson Hall，哪栋建筑的地图轮廓占地更大？',
        observation: '找到 Walker Hall 和 Olson Hall 的名称标注。高亮的是各自的建筑轮廓；先观察形状，随后用属性表中的计算结果比较。',
        map: { bounds: pair, layers: visible, focus: [walker, olson], labels },
        transition: 'smooth',
      },
      {
        id: 'table', label: '读懂属性表', title: '读懂属性表',
        body: 'Campus Buildings 图层中的每栋建筑是一个多边形要素，在属性表中对应一条记录。name 列保存名称，Walker Hall 和 Olson Hall 是这列中的两个值，不是两个图层。',
        observation: "实操时用条件 name = 'Walker Hall' OR name = 'Olson Hall' 查询两条记录。OR 表示满足任意一个名称；结果应选中两栋建筑。这里的示意表只展示这两条记录，可以点选查看它们与地图的对应关系。",
        map: { bounds: pair, layers: visible, focus: [walker, olson], labels },
        table: { layerId: buildings.id, featureIds: [walker.featureId, olson.featureId], fields: ['name'] },
        transition: 'smooth',
      },
      {
        id: 'area', label: '用多边形计算面积', title: '用多边形计算面积',
        body: 'Calculate Geometry Attributes 根据建筑多边形计算测地面积，并将结果写入原建筑图层的 area_km2 字段，单位为平方千米。这是地图轮廓的占地面积，不是把各楼层面积相加得到的总建筑面积。',
        observation: '1 km² = 1,000,000 m²，所以 0.002 km² = 2,000 m²。比较时先确认两条记录都有计算结果、使用相同单位，再判断哪一栋占地更大。',
        map: { bounds: pair, layers: visible, focus: [walker, olson], labels, fillPattern: 'hatch' },
        table: {
          layerId: buildings.id, featureIds: [walker.featureId, olson.featureId], fields: ['name'],
          pendingFields: [{ name: 'area_km2', label: '面积（km²）' }],
        },
        transition: 'smooth',
      },
    ];
    return {
      lesson, number: '02', title: '校园建筑占地面积',
      description: '用建筑轮廓与属性表，比较两栋楼的占地。', labStages: 3,
      padding: 64, bottomInset: 180, attribution: '© OpenStreetMap contributors',
      layers, scenes,
      legend: (index) => [
        { tone: 'polygon', label: '建筑轮廓' },
        { tone: 'line', label: '步道' },
        ...(index === 0 ? [{ tone: 'focus' as const, label: '本课比较的两栋建筑' }] : [{ tone: 'focus' as const, label: '重点建筑' }]),
        ...(index === 2 ? [{ tone: 'hatch' as const, label: '重点面纹理：强调“面”' }] : []),
      ],
      toggles: () => undefined,
      lineOpacity: () => ({}),
    };
  }

  const aedLayer = buildSceneLayer({
    id: 'aed', name: LAYERS.aed, data: collection([AED]), color: { fill: COLORS.aed },
  });
  const bufferLayer = buildSceneLayer({
    id: 'buffer', name: LAYERS.buffer,
    data: collection([buffer(AED, RADIUS, { units: 'meters', steps: 32 })]),
    color: { fill: COLORS.buffer },
  });
  const clipLayer = buildSceneLayer({
    id: 'clip', name: LAYERS.clip, data: pathsInBuffer(campus), color: { fill: COLORS.clipped },
  });
  bufferLayer.opacity = 0.24;
  bufferLayer.outline = { width: 2, dasharray: [2, 1.5] };
  layers.unshift(bufferLayer);
  layers.push(aedLayer, clipLayer);

  const base: [[number, number], [number, number]] = [
    [CENTER[0] - 0.0035, CENTER[1] - 0.0028],
    [CENTER[0] + 0.0035, CENTER[1] + 0.0028],
  ];
  const layersFor = (visible: Record<string, boolean>) => layers.map((layer) => (
    layer.id === 'buildings' || layer.id === 'paths' || layer.id === 'aed' || layer.id === 'buffer' || layer.id === 'clip'
      ? { id: layer.id, visible: visible[layer.id] ?? false }
      : { id: layer.id, visible: false }
  ));

  const scenes: LessonScene[] = [
    {
      id: 'locate', label: '定位', title: '确认本练习位置',
      body: '地图显示美国加州戴维斯分校的中央教学区。假设这里放了一台自动体外除颤器（AED）。',
      question: '距它直线 300 米内有哪些步道？',
      observation: '缩小看数据覆盖了多大一片区域，再放大看建筑和步道。数据范围外没有绘制校园要素。',
      map: { bounds: base, layers: layersFor({ buildings: true, paths: true }) },
      transition: 'smooth',
    },
    {
      id: 'layers', label: '图层', title: '认出点、线、面',
      body: '红点是教学假设的 AED 位置，灰线是步道，灰绿色的面是建筑轮廓。它们分属三个图层，能各自显示或隐藏。',
      observation: '取消勾选「面 · 建筑」，观察步道和 AED 是否还在，再把建筑显示出来。实操时，RustGIS 左侧图层列表的方框也这样用。',
      map: { bounds: scaleBounds(base, 2 ** 0.08), layers: layersFor({ buildings: true, paths: true, aed: true }) },
      transition: 'smooth',
    },
    {
      id: 'buffer', label: '缓冲区', title: 'Buffer：把 300 米画成一个面',
      body: '输入是 AED 点，距离设为 300 米。Buffer 会生成一个面，边界上的位置离这个点约 300 米，面内的位置在这个直线距离以内。',
      observation: '看红点外侧的虚线。它围出的面就是缓冲区，下一步要用这个面裁剪步道。',
      map: { bounds: scaleBounds(base, 2 ** 0.08), layers: layersFor({ buildings: true, paths: true, aed: true, buffer: true }) },
      transition: 'smooth',
    },
    {
      id: 'clip', label: '裁剪', title: 'Clip：留下圆内的步道',
      body: '输入是步道线，裁剪边界是刚才生成的缓冲区。Clip 会生成一个新图层。一条步道如果穿过边界，只有圆内的那一段进入结果。',
      observation: '绿线是裁剪结果，淡灰线是原步道。要判断走 300 米能否到达，还需要沿相连的步道量距离。',
      map: { bounds: scaleBounds(base, 2 ** 0.08), layers: layersFor({ buildings: true, paths: true, aed: true, buffer: true, clip: true }) },
      transition: 'smooth',
    },
  ];

  const lineOpacities: Record<string, number>[] = [{ paths: 0.55 }, { paths: 0.9 }, { paths: 0.45 }, { paths: 0.28 }];

  return {
    lesson, number: '01', title: '校园 AED 覆盖分析',
    description: '距教学 AED 直线 300 米内有哪些步道？', labStages: 4,
    padding: 24, bottomInset: 0, attribution: '© OpenStreetMap contributors',
    layers, scenes,
    legend: (index) => [
      { tone: 'polygon', label: '建筑轮廓' },
      { tone: 'line', label: '步道' },
      ...(index >= 1 ? [{ tone: 'point' as const, label: '教学假设 AED' }] : []),
      ...(index >= 2 ? [{ tone: 'buffer' as const, label: '300 米缓冲区' }] : []),
      ...(index === 3 ? [{ tone: 'clip' as const, label: '裁剪后保留的步道' }] : []),
    ],
    toggles: (index) => (index === 1 ? ['buildings', 'paths', 'aed'] : undefined),
    lineOpacity: (index) => lineOpacities[index] ?? {},
  };
}
