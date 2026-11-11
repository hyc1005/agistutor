import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bboxOfLayers, boundsKey, cameraKey, deriveLegend, layerColor, scaleBounds, sceneCameraOf, svgProject,
  resToZoom, zoomToRes,
} from '../src/scene-data.ts';
import { buildSceneLayer } from '../src/scene-data.ts';

const layer = (id, coordinates = [116.3, 39.9]) => buildSceneLayer({
  id, name: id,
  data: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 1, properties: { name: id }, geometry: { type: 'Point', coordinates } }] },
});

test('zoom 与 RustGIS res 使用 Web Mercator 分辨率互转', () => {
  assert.ok(Math.abs(zoomToRes(0) - 40075016.68557849 / 512) < 1e-6);
  for (const zoom of [2, 8.5, 14, 18.5, 20]) {
    assert.ok(Math.abs(resToZoom(zoomToRes(zoom)) - zoom) < 1e-12);
  }
  assert.ok(zoomToRes(15) < zoomToRes(14));
});

test('范围按场景引用的全部图层计算，包含初始隐藏的图层', () => {
  const visible = layer('a', [116.3, 39.9]);
  const hidden = layer('b', [116.4, 40.0]);
  const scene = {
    id: 's', label: 's', title: 't', body: 'b',
    map: { layers: [{ id: 'a', visible: true }, { id: 'b', visible: false }] },
  };
  const camera = sceneCameraOf(scene, [visible, hidden]);
  assert.deepEqual(camera.bounds, [[116.3, 39.9], [116.4, 40.0]]);
});

test('显式 bounds 优先于图层范围', () => {
  const scene = {
    id: 's', label: 's', title: 't', body: 'b',
    map: { bounds: [[1, 2], [3, 4]], layers: [{ id: 'a', visible: true }] },
  };
  assert.deepEqual(sceneCameraOf(scene, [layer('a')]).bounds, [[1, 2], [3, 4]]);
});

test('相同范围生成相同相机键，便于跳过无位移动画', () => {
  const one = { kind: 'bounds', bounds: [[1, 2], [3, 4]] };
  const two = { kind: 'bounds', bounds: [[1, 2], [3, 4]] };
  assert.equal(cameraKey(one), cameraKey(two));
  assert.notEqual(cameraKey(one), cameraKey({ kind: 'bounds', bounds: [[1, 2], [3, 4.1]] }));
  assert.equal(boundsKey([[1, 2], [3, 4]]), boundsKey([[1, 2], [3, 4]]));
});

test('scaleBounds 围绕中心缩放', () => {
  const scaled = scaleBounds([[0, 0], [2, 2]], 0.5);
  assert.deepEqual(scaled, [[0.5, 0.5], [1.5, 1.5]]);
});

test('bboxOfLayers 覆盖所有要素', () => {
  assert.deepEqual(bboxOfLayers([layer('a', [116.3, 39.9]), layer('b', [116.35, 39.95])]), [[116.3, 39.9], [116.35, 39.95]]);
});

test('图例按当前场景可见图层、重点、纹理与表格生成', () => {
  const layers = [layer('a'), layer('b')];
  const scene = {
    id: 's', label: 's', title: 't', body: 'b',
    map: {
      layers: [{ id: 'a', visible: true }, { id: 'b', visible: false }],
      focus: [{ layerId: 'a', featureId: 1 }], fillPattern: 'hatch',
    },
    table: { layerId: 'a', featureIds: [1], fields: ['name'] },
  };
  const legend = deriveLegend(scene, layers);
  assert.deepEqual(legend.map((item) => item.tone), ['point', 'focus', 'hatch', 'selection']);
});

test('SVG 投影把范围的左上角映射到原点', () => {
  const bounds = [[0, 0], [10, 10]];
  const [x, y] = svgProject(bounds, [0, 10], 100, 100);
  assert.ok(Math.abs(x) < 1e-6 && Math.abs(y) < 1e-6);
  const [x2, y2] = svgProject(bounds, [10, 0], 100, 100);
  assert.ok(Math.abs(x2 - 100) < 1e-6 && Math.abs(y2 - 100) < 1e-6);
});


test('相邻面使用更深一档的默认轮廓，点线保持同色', () => {
  const polygon = buildSceneLayer({
    id: 'area', name: '面',
    data: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 1, properties: {}, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] } }] },
  });
  const point = buildSceneLayer({ id: 'dot', name: '点', data: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 1, properties: {}, geometry: { type: 'Point', coordinates: [0, 0] } }] } });
  const area = layerColor(polygon, 0);
  assert.notEqual(area.stroke, area.fill);
  assert.match(area.stroke, /^#[0-9a-f]{6}$/);
  const dot = layerColor(point, 1);
  assert.equal(dot.stroke, dot.fill);
  const explicit = layerColor({ ...polygon, color: { fill: '#112233', stroke: '#445566' } }, 0);
  assert.deepEqual(explicit, { fill: '#112233', stroke: '#445566' });
});
