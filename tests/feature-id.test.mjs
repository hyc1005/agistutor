import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSceneLayer, displayName, findFeature, formatValue, hasDisplayableValue, labelAnchor,
  savedLayerOf, tableModel,
} from '../src/scene-data.ts';
import { checkSceneRefs } from '../src/scene-config.ts';

const point = (id, name) => ({
  type: 'Feature', ...(id === undefined ? {} : { id }),
  properties: { name }, geometry: { type: 'Point', coordinates: [116.3, 39.9] },
});
const polygon = (id, name) => ({
  type: 'Feature', ...(id === undefined ? {} : { id }),
  properties: { name },
  geometry: { type: 'Polygon', coordinates: [[[116.3, 39.9], [116.31, 39.9], [116.31, 39.91], [116.3, 39.9]]] },
});
const collection = (...features) => ({ type: 'FeatureCollection', features });

test('保留字符串与数字 ID 及其类型', () => {
  const layer = buildSceneLayer({ id: 'a', name: '设施', data: collection(point(7, '七'), point('7', '字符串七')) });
  assert.deepEqual(layer.features.map((feature) => typeof feature.id), ['number', 'string']);
  assert.equal(findFeature(layer, 7)?.properties.name, '七');
  assert.equal(findFeature(layer, '7')?.properties.name, '字符串七');
});

test('缺失 ID 生成确定性 ID 并避开已有 ID', () => {
  const data = collection(point(undefined, '无'), point('auto-1', '占位'), point(undefined, '无二'));
  const layer = buildSceneLayer({ id: 'a', name: '设施', data });
  assert.deepEqual(layer.features.map((feature) => feature.id), ['auto-2', 'auto-1', 'auto-3']);
  const again = buildSceneLayer({ id: 'a', name: '设施', data });
  assert.deepEqual(again.features.map((feature) => feature.id), layer.features.map((feature) => feature.id));
});

test('规范化幂等：保存后再次读取结果不变', () => {
  const first = buildSceneLayer({ id: 'a', name: '设施', data: collection(point(undefined, '无')) });
  const second = buildSceneLayer(savedLayerOf(first));
  assert.deepEqual(second.features, first.features);
});

test('重复 ID 作为数据错误', () => {
  assert.throws(() => buildSceneLayer({ id: 'a', name: '设施', data: collection(point(5, '甲'), point(5, '乙')) }), /重复/);
});

test('同一图层混合点线面被拒绝，且不修改原始数据', () => {
  const data = collection(point(undefined, '点'), polygon(undefined, '面'));
  assert.throws(() => buildSceneLayer({ id: 'a', name: '混合', data }), /混合/);
  const single = collection(point(undefined, '点'));
  buildSceneLayer({ id: 'a', name: '点', data: single });
  assert.equal(single.features[0].id, undefined);
});

test('展示名、空值与复杂属性值', () => {
  const layer = buildSceneLayer({
    id: 'a', name: '设施',
    data: collection({ type: 'Feature', id: 1, properties: { name: '  ', obj: { a: 1 }, empty: '' }, geometry: { type: 'Point', coordinates: [0, 0] } }),
  });
  const feature = layer.features[0];
  assert.equal(displayName(feature), '1');
  assert.equal(formatValue(feature.properties.obj), '{"a":1}');
  assert.equal(formatValue(feature.properties.empty), '—');
  assert.equal(formatValue(undefined), '—');
  assert.equal(hasDisplayableValue(feature, 'obj'), true);
  assert.equal(hasDisplayableValue(feature, 'missing'), false);
});

test('标注锚点：面取最北顶点，线取中间顶点，点取本身', () => {
  const area = buildSceneLayer({
    id: 'a', name: '面',
    data: collection({ type: 'Feature', id: 1, properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 2], [0, 1], [0, 0]]] } }),
  });
  assert.deepEqual(labelAnchor(area.features[0]), [1, 2]);
  const line = buildSceneLayer({
    id: 'b', name: '线',
    data: collection({ type: 'Feature', id: 1, properties: {}, geometry: { type: 'LineString', coordinates: [[0, 0], [1, 1], [2, 2]] } }),
  });
  assert.deepEqual(labelAnchor(line.features[0]), [1, 1]);
  const dot = buildSceneLayer({ id: 'c', name: '点', data: collection(point(1, 'x')) });
  assert.deepEqual(labelAnchor(dot.features[0]), [116.3, 39.9]);
});

test('教学表格模型包含待计算列并保持记录顺序', () => {
  const layer = buildSceneLayer({ id: 'a', name: '建筑', data: collection(polygon(1, '甲'), polygon(2, '乙')) });
  const scene = {
    id: 's', label: 's', title: 't', body: 'b',
    map: { layers: [{ id: 'a', visible: true }] },
    table: { layerId: 'a', featureIds: [2, 1], fields: ['name'], pendingFields: [{ name: 'area_km2', label: '面积（km²）' }] },
  };
  const model = tableModel(scene, [layer]);
  assert.deepEqual(model.columns.map((column) => column.label), ['记录', 'name', '面积（km²）']);
  assert.deepEqual(model.rows.map((row) => row.values.__name), ['乙', '甲']);
  assert.equal(model.rows[0].values['pending:area_km2'], '待计算');
});

test('引用不存在的要素和没有可展示值的标注字段被报告', () => {
  const layer = buildSceneLayer({ id: 'a', name: '建筑', data: collection(polygon(1, '甲')) });
  const scenes = [{
    id: 's', label: '步骤一', title: 't', body: 'b',
    map: {
      layers: [{ id: 'a', visible: true }],
      focus: [{ layerId: 'a', featureId: 9 }],
      labels: [{ feature: { layerId: 'a', featureId: 1 }, field: 'missing' }],
    },
  }];
  const errors = checkSceneRefs(scenes, [layer]);
  assert.ok(errors.some((message) => message.includes('不存在')));
  assert.ok(errors.some((message) => message.includes('没有可展示的值')));
});
