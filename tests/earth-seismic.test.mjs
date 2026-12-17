import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const usgs = JSON.parse(readFileSync(resolve('public/data/earth/usgs-2025-m5.json'), 'utf8'));
const pb = JSON.parse(readFileSync(resolve('public/data/earth/pb2002-boundaries.json'), 'utf8'));

test('USGS 2025 M>=5.0 dataset matches report counts and depth distribution', () => {
  assert.equal(usgs.total, 2129);
  assert.equal(usgs.quakes.length, 2129);
  assert.equal(usgs.maxMag, 8.8);
  assert.ok(usgs.maxDepthKm >= 648);
  assert.deepEqual(usgs.depthCounts, { shallow: 1822, intermediate: 252, deep: 55 });

  const shallowPct = (usgs.depthCounts.shallow / usgs.total) * 100;
  assert.equal(Number(shallowPct.toFixed(1)), 85.6);

  // Every intermediate/deep event (>= 70 km) is classified as subduction/convergent (0)
  for (const [, , depth, , regime] of usgs.quakes) {
    if (depth >= 70) {
      assert.equal(regime, 0);
    }
  }

  // Featured M>=7.0 events include 2025 Kamchatka M8.8
  assert.equal(usgs.featured.length, 16);
  assert.equal(usgs.featured[0].mag, 8.8);
  assert.match(usgs.featured[0].placeZh, /堪察加/);
});

test('PB2002 global plate boundaries cover all 3 regimes cleanly', () => {
  assert.equal(pb.segments.length, 241);
  const regimes = new Set(pb.segments.map((s) => s[0]));
  assert.deepEqual([...regimes].sort(), [0, 1, 2]);
  for (const [regime, pts] of pb.segments) {
    assert.ok(regime === 0 || regime === 1 || regime === 2);
    assert.ok(pts.length >= 2);
  }
});
