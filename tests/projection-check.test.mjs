import test from 'node:test';
import assert from 'node:assert/strict';
import { checkProjectionStep, describeProjection } from '../src/projection-check.ts';

function mockProject(projection, activeMap = 0) {
  const maps = [
    { name: 'Map 0', projection: activeMap === 0 ? projection : 'WebMercator', layers: [] },
  ];
  if (activeMap === 1) {
    maps.push({ name: 'Map 1', projection, layers: [] });
  }
  return { format: 1, name: 'test', active_map: activeMap, gp_history: [], maps };
}

test('识别默认 WebMercator 与空投影并提示切换', () => {
  assert.equal(describeProjection('WebMercator').kind, 'mercator');
  assert.equal(describeProjection(undefined).kind, 'empty');
  assert.match(checkProjectionStep(0, mockProject('WebMercator')), /Web 墨卡托/);
  assert.match(checkProjectionStep(0, mockProject(undefined)), /Web 墨卡托/);
  assert.match(checkProjectionStep(0, null), /工程快照/);
});

test('准确识别 RustGIS 序列化的各类 Equal Earth 形态并通关', () => {
  const variants = [
    'EqualEarth',
    'Equal Earth',
    { Epsg: 8857 },
    { Epsg: '8857' },
    { Proj: '+proj=eqearth +lon_0=0 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs' },
    { Proj: '+proj=eqearth +lon_0=-90 +x_0=0 +y_0=0 +datum=WGS84 +units=m +no_defs' },
  ];
  for (const variant of variants) {
    assert.equal(describeProjection(variant).kind, 'equal-earth', `应识别 ${JSON.stringify(variant)}`);
    assert.equal(checkProjectionStep(0, mockProject(variant)), null, `应通过检查 ${JSON.stringify(variant)}`);
  }
});

test('切到其他非 Equal Earth 投影时返回可读投影名称，并尊重 active_map', () => {
  const wgsMsg = checkProjectionStep(0, mockProject({ Epsg: 4326 }));
  assert.match(wgsMsg, /WGS84/);

  const robinMsg = checkProjectionStep(0, mockProject({ Proj: '+proj=robin +lon_0=0' }));
  assert.match(robinMsg, /Robinson/);

  // active_map = 1 时检查第 2 张地图而非写死 maps[0]
  assert.equal(checkProjectionStep(0, mockProject({ Epsg: 8857 }, 1)), null);
});
