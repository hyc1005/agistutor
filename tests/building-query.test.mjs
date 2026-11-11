import test from 'node:test';
import assert from 'node:assert/strict';
import { buildingAreaEvidence } from '../src/campus.ts';
import { RIVERSIDE_GUIDE } from '../src/author-exercise.ts';

function project(selection) {
  return {
    active_map: 0,
    maps: [{ layers: [{
      name: 'Campus Buildings', selection,
      dataset: {
        geometry_type: 'Polygon', fields: [{ name: 'name' }],
        features: [
          { id: 501, attrs: [{ Text: 'Walker Hall' }] },
          { id: 800, attrs: [{ Text: 'Other building' }] },
          { id: 123, attrs: [{ Text: 'Olson Hall' }] },
        ],
      },
    }] }],
  };
}

test('建筑查询按原生零基行索引读取选择，不能当作要素 ID', () => {
  assert.equal(buildingAreaEvidence(project([0, 2])).selectionComplete, true);
  assert.equal(buildingAreaEvidence(project([501, 123])).selectionComplete, false);
});

test('未选、少选、错选、多选、无效选择与空工程不能通过', () => {
  for (const selection of [undefined, [], [0], [0, 1], [0, 1, 2], [0, 0], [-1, 2], [0.5, 2]]) {
    assert.equal(buildingAreaEvidence(project(selection)).selectionComplete, false);
  }
  assert.equal(buildingAreaEvidence(null).selectionComplete, false);
});

test('调整记录与字段顺序后仍按当前选中行和 name 字段校验', () => {
  const snapshot = project([0, 2]);
  const layer = snapshot.maps[0].layers[0];
  layer.dataset.features.reverse();
  layer.dataset.fields.unshift({ name: 'height' });
  layer.dataset.features.forEach((feature) => feature.attrs.unshift({ Float: 10 }));
  assert.equal(buildingAreaEvidence(snapshot).selectionComplete, true);
});

test('巡检第二关提供数值 SQL 条件及运行和结果说明', () => {
  const section = RIVERSIDE_GUIDE[2].sections[1];
  assert.equal(section.blocks.find((block) => block.kind === 'sql').text, 'priority = 3');
  const fields = Object.fromEntries(section.blocks.find((block) => block.kind === 'fields').rows);
  assert.match(fields['任务正文'], /priority = 3/);
  assert.match(fields['任务正文'], /1 个点/);
  assert.match(fields['提示 1'], /按属性选择/);
  assert.match(fields['提示 2'], /应用/);
});
