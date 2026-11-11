import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { RIVERSIDE_EXERCISE, RIVERSIDE_GUIDE } from '../src/author-exercise.ts';
import { buildSceneLayer, savedLayerOf } from '../src/scene-data.ts';
import { customProject } from '../src/custom-course.ts';

const ROOT = new URL('../public/data/author-exercises/riverside-inspection/', import.meta.url);
const read = (name) => {
  const file = new URL(name, ROOT);
  return { path: fileURLToPath(file), text: readFileSync(file, 'utf8'), bytes: statSync(file).size };
};

const zonesRaw = read('management-zones.geojson');
const routesRaw = read('inspection-routes.geojson');
const sitesRaw = read('inspection-sites.geojson');
const zones = JSON.parse(zonesRaw.text);
const routes = JSON.parse(routesRaw.text);
const sites = JSON.parse(sitesRaw.text);

const zonesLayer = buildSceneLayer({ id: 'layer-1', name: '管理片区', data: zones });
const routesLayer = buildSceneLayer({ id: 'layer-2', name: '巡检路线', data: routes });
const sitesLayer = buildSceneLayer({ id: 'layer-3', name: '巡检点', data: sites });

test('三个文件都是非空 FeatureCollection，且每个要素都有字符串 id', () => {
  for (const data of [zones, routes, sites]) {
    assert.equal(data.type, 'FeatureCollection');
    assert.ok(Array.isArray(data.features) && data.features.length > 0);
    for (const feature of data.features) {
      assert.equal(feature.type, 'Feature');
      assert.equal(typeof feature.id, 'string');
      assert.ok(feature.id.length > 0);
    }
  }
  assert.equal(zones.features.length, 2);
  assert.equal(routes.features.length, 2);
  assert.equal(sites.features.length, 3);
});

test('点图层的 ID、名称、问题、优先级与坐标固定', () => {
  const byId = new Map(sites.features.map((feature) => [feature.id, feature]));
  assert.deepEqual([...byId.keys()], ['site-1', 'site-2', 'site-3']);
  assert.deepEqual(byId.get('site-1').properties, { name: '西入口', issue: '积水', priority: 2 });
  assert.deepEqual(byId.get('site-2').properties, { name: '观景平台', issue: '护栏松动', priority: 3 });
  assert.deepEqual(byId.get('site-3').properties, { name: '东侧休息区', issue: '无异常', priority: 1 });
  assert.deepEqual(byId.get('site-1').geometry.coordinates, [120.0004, 30.0005]);
  assert.deepEqual(byId.get('site-2').geometry.coordinates, [120.0017, 30.0012]);
  assert.deepEqual(byId.get('site-3').geometry.coordinates, [120.0030, 30.0008]);
  for (const feature of sites.features) {
    assert.equal(feature.geometry.type, 'Point');
    for (const value of Object.values(feature.properties)) assert.ok(typeof value === 'string' || typeof value === 'number');
  }
});

test('线图层的 ID、路线类型与顶点数与方案一致', () => {
  const byId = new Map(routes.features.map((feature) => [feature.id, feature]));
  assert.deepEqual([...byId.keys()], ['route-1', 'route-2']);
  assert.equal(byId.get('route-1').properties.name, '主巡检路线');
  assert.equal(byId.get('route-2').properties.name, '南侧支线');
  assert.equal(byId.get('route-1').properties.route_type, '步行');
  assert.equal(byId.get('route-2').properties.route_type, '步行');
  assert.equal(byId.get('route-1').geometry.type, 'LineString');
  assert.equal(byId.get('route-1').geometry.coordinates.length, 7);
  assert.equal(byId.get('route-2').geometry.coordinates.length, 4);
});

test('面图层为单外环闭合多边形，两个片区相邻不重叠', () => {
  const byId = new Map(zones.features.map((feature) => [feature.id, feature]));
  assert.deepEqual([...byId.keys()], ['zone-west', 'zone-east']);
  for (const feature of zones.features) {
    assert.equal(feature.geometry.type, 'Polygon');
    assert.equal(feature.geometry.coordinates.length, 1);
    const ring = feature.geometry.coordinates[0];
    assert.ok(ring.length >= 4);
    assert.deepEqual(ring[0], ring.at(-1));
  }
  const west = byId.get('zone-west').geometry.coordinates[0];
  const east = byId.get('zone-east').geometry.coordinates[0];
  assert.equal(byId.get('zone-west').properties.team, '甲组');
  assert.equal(byId.get('zone-east').properties.team, '乙组');
  assert.deepEqual(west[0], [120.0, 30.0]);
  assert.deepEqual(west[2], [120.0018, 30.0015]);
  assert.deepEqual(east[0], [120.0018, 30.0]);
  assert.deepEqual(east[2], [120.0036, 30.0015]);
  assert.equal(west[1][0], east[0][0]);
});

test('三份文件可被现有导入器读取，类型、字段与 ID 保持不变', () => {
  assert.equal(zonesLayer.geometry, 'Polygon');
  assert.equal(routesLayer.geometry, 'Polyline');
  assert.equal(sitesLayer.geometry, 'Point');
  assert.equal(zonesLayer.features.length, 2);
  assert.equal(routesLayer.features.length, 2);
  assert.equal(sitesLayer.features.length, 3);
  assert.deepEqual(sitesLayer.fields.map((field) => field.name).sort(), ['issue', 'name', 'priority']);
  assert.deepEqual(sitesLayer.fields.map((field) => `${field.name}:${field.type}`).sort(), ['issue:Text', 'name:Text', 'priority:Double']);
  assert.deepEqual(zonesLayer.fields.map((field) => field.name).sort(), ['name', 'team']);
  assert.deepEqual(routesLayer.fields.map((field) => field.name).sort(), ['name', 'route_type']);
  for (const layer of [zonesLayer, routesLayer, sitesLayer]) {
    const again = buildSceneLayer(savedLayerOf(layer));
    assert.deepEqual(again.features.map((feature) => feature.id), layer.features.map((feature) => feature.id));
  }
});

test('三份文件合计小于 15 KiB', () => {
  const total = zonesRaw.bytes + routesRaw.bytes + sitesRaw.bytes;
  assert.ok(total < 15 * 1024, `总大小 ${total} 字节`);
});

test('指南元数据与真实文件、上传顺序一致', () => {
  assert.deepEqual(RIVERSIDE_EXERCISE.files.map((file) => file.order), [1, 2, 3]);
  assert.deepEqual(RIVERSIDE_EXERCISE.files.map((file) => file.geometry), ['Polygon', 'Polyline', 'Point']);
  const byFilename = new Map([
    ['management-zones.geojson', zones],
    ['inspection-routes.geojson', routes],
    ['inspection-sites.geojson', sites],
  ]);
  for (const file of RIVERSIDE_EXERCISE.files) {
    const data = byFilename.get(file.filename);
    assert.ok(data, `${file.filename} 不在下载列表中`);
    assert.equal(data.features.length, file.count);
    assert.ok(file.href.endsWith(`/${file.filename}`));
    assert.equal(buildSceneLayer({ id: `meta-${file.key}`, name: file.layerName, data }).geometry, file.geometry);
  }
  assert.equal(RIVERSIDE_EXERCISE.attribution, '教学用合成公园巡检数据，非真实公园、设施或巡检记录。');
  assert.equal(RIVERSIDE_EXERCISE.goal, '完成后，你将得到 3 个讲解步骤和 2 个实操关卡。');
});

test('指南四步内容包含本练习的关键固定文案', () => {
  assert.equal(RIVERSIDE_GUIDE.length, 4);
  const text = JSON.stringify(RIVERSIDE_GUIDE);
  for (const key of ['滨河公园巡检入门', '观景平台', '护栏松动', 'priority', '西侧管理片区', '甲组', '斜线纹理', '看整体', '查记录', '看片区', '检查属性查询结果', '从头预览讲解']) {
    assert.ok(text.includes(key), `指南缺少「${key}」`);
  }
  assert.deepEqual(RIVERSIDE_GUIDE.map((step) => step.label), ['数据', '概念讲解', '实操关卡', '检查与保存']);
  for (const step of RIVERSIDE_GUIDE) {
    assert.ok(step.sections.length > 0);
    assert.ok(step.sections.every((section) => section.blocks.length > 0));
  }
});

test('两个实操关卡的工程快照：第一关只显示片区，第二关全部显示', () => {
  const course = {
    id: 'exercise-course',
    title: '滨河公园巡检入门',
    attribution: RIVERSIDE_EXERCISE.attribution,
    scenes: [],
    layers: [zonesLayer, routesLayer, sitesLayer].map(savedLayerOf),
    stages: [
      {
        title: '把巡检点和路线显示出来',
        body: '',
        steps: [],
        layers: [
          { id: zonesLayer.id, visible: true },
          { id: routesLayer.id, visible: false },
          { id: sitesLayer.id, visible: false },
        ],
        reviewSceneId: 'scene-1',
      },
      {
        title: '找到需要优先检查的位置',
        body: '',
        steps: [],
        layers: [
          { id: zonesLayer.id, visible: true },
          { id: routesLayer.id, visible: true },
          { id: sitesLayer.id, visible: true },
        ],
        reviewSceneId: 'scene-2',
      },
    ],
  };
  const first = customProject(course, 0);
  const firstLayers = first.maps[0].layers;
  // RustGIS 第一项绘制在最上层；配置里最后上传的点应位于最上层。
  assert.deepEqual(firstLayers.map((layer) => layer.name), ['巡检点', '巡检路线', '管理片区']);
  assert.deepEqual(firstLayers.map((layer) => layer.visible), [false, false, true]);
  const areaRenderer = firstLayers.find((layer) => layer.name === '管理片区').renderer.Single;
  assert.notDeepEqual(areaRenderer.stroke, areaRenderer.fill);
  const second = customProject(course, 1);
  assert.deepEqual(second.maps[0].layers.map((layer) => layer.visible), [true, true, true]);
  const pointRenderer = second.maps[0].layers.find((layer) => layer.name === '巡检点').renderer.Single;
  assert.deepEqual(pointRenderer.stroke, pointRenderer.fill);
});
