import test from 'node:test';
import assert from 'node:assert/strict';
import { computeD8, D8_PRESETS, RIVER_THRESHOLD } from '../src/d8-math.ts';

test('D8 7×7 valley preset conserves all 49 rainfall units at the bottom outlet', () => {
  const res = computeD8(D8_PRESETS[0].grid);
  assert.equal(res.rows, 7);
  assert.equal(res.cols, 7);
  assert.equal(res.sinks.length, 0);
  // Outlet at (6, 3) = 98 m receives all 49 cells
  assert.equal(res.cells[6][3].acc, 49);
  assert.equal(res.cells[6][3].code, 0);
  assert.equal(res.cells[6][3].isEdgeOutlet, true);
  // Center valley flows straight south (code 4)
  assert.equal(res.cells[0][3].code, 4);
  assert.deepEqual(res.cells[0][3].target, [1, 3]);
});

test('D8 7×7 confluence preset forms two distinct river branches separated by a central ridge', () => {
  const res = computeD8(D8_PRESETS[1].grid);
  assert.equal(res.sinks.length, 0);
  assert.equal(res.cells[6][3].acc, 49);
  // Central watershed ridge at (0, 3) & (1, 3) has unit accumulation (divides water left/right)
  assert.equal(res.cells[0][3].acc, 1);
  assert.equal(res.cells[1][3].acc, 1);
  // Both left (c=1) and right (c=5) branches reach river threshold before joining at (4, 3)
  assert.ok(res.cells[3][1].acc >= RIVER_THRESHOLD);
  assert.ok(res.cells[3][5].acc >= RIVER_THRESHOLD);
  assert.ok(res.cells[4][3].acc >= 30);
});

test('D8 flat preset produces zero flow directions and unit accumulation everywhere', () => {
  const res = computeD8(D8_PRESETS[2].grid);
  assert.equal(res.maxAcc, 1);
  for (const row of res.cells) {
    for (const cell of row) {
      assert.equal(cell.code, 0);
      assert.equal(cell.acc, 1);
    }
  }
});

test('Digging a closed pit in the valley creates an interior sink and captures upstream flow', () => {
  const dammed = D8_PRESETS[0].grid.map(row => [...row]);
  dammed[3][3] = 88;
  const res = computeD8(dammed);
  assert.equal(res.cells[3][3].isSink, true);
  assert.ok(res.cells[3][3].acc >= 15);
});
