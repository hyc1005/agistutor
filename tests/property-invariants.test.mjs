import { outerSphereEmphasis, seismicRay, tectonics, waterCycle, watershedParticleFade, ridge } from '../src/earth-model.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeD8 } from '../src/d8-math.ts';
import { clipPolylineToCircle, raceProgress, samplePolylineAtMetres } from '../src/stage-math.ts';
import { COURSES, STAGES, prerequisiteProblems } from '../src/curriculum.ts';
import { buildSceneLayer, boundsCenter, idKey, resToZoom, savedLayerOf, scaleBounds, zoomToRes } from '../src/scene-data.ts';
import { checkQuerySelection } from '../src/query-check.ts';
import { stabilizeColorSlots } from '../src/custom-course.ts';
import {
  normalizeProgress,
  parseProgressBackup,
  recordCourseStep,
  serializeProgressBackup,
} from '../src/progress-store.ts';
import { filterFeaturesByBbox as filterCampusByBbox } from '../src/webgis-bbox.ts';
import {
  createOrdinaryKriging,
  estimateIDW,
  sphericalSemivariogram,
} from '../src/geostat-math.ts';

/** Deterministic Mulberry32 PRNG for reproducible property-based tests. */
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function shuffle(rng, arr) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. D8 Hydrological Engine Invariants
// ---------------------------------------------------------------------------
test('Property [D8]: strict downhill DAG, full Kahn visit, exact mass conservation across 150 random DEMs', () => {
  const rng = makeRng(0xd80001);
  for (let trial = 0; trial < 150; trial++) {
    const rows = randInt(rng, 1, 9);
    const cols = randInt(rng, 1, 9);
    const grid = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => Math.round((rng() * 40 - 10) * 10) / 10),
    );
    const res = computeD8(grid);

    // Every cell visited in topological order (proves acyclicity)
    assert.equal(res.order.length, rows * cols, `trial ${trial}: order must visit all cells`);

    // Strict downhill & local flow balance
    const upstreamSum = Array.from({ length: rows }, () => Array(cols).fill(0));
    let terminalAccSum = 0;
    let maxSeen = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = res.cells[r][c];
        assert.ok(cell.acc >= 1 && cell.acc <= rows * cols);
        if (cell.acc > maxSeen) maxSeen = cell.acc;
        if (cell.target) {
          const [tr, tc] = cell.target;
          assert.ok(grid[tr][tc] < grid[r][c], `trial ${trial}: flow target must be strictly lower`);
          upstreamSum[tr][tc] += cell.acc;
        } else {
          terminalAccSum += cell.acc;
        }
      }
    }
    assert.equal(res.maxAcc, maxSeen, `trial ${trial}: maxAcc matches maximum cell accumulation`);
    assert.equal(terminalAccSum, rows * cols, `trial ${trial}: total rainfall must be conserved at terminal cells`);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        assert.equal(res.cells[r][c].acc, 1 + upstreamSum[r][c], `trial ${trial}: local flow balance at (${r},${c})`);
      }
    }
  }

  // Empty grid boundary counterexample guard
  const empty = computeD8([]);
  assert.equal(empty.maxAcc, 0);
  assert.equal(empty.order.length, 0);
});

// ---------------------------------------------------------------------------
// 2. Circle Clipping & Shortest-Path Race Invariants
// ---------------------------------------------------------------------------
test('Property [Clip]: length bounds, circle containment, radius monotonicity, and non-positive radius guard', () => {
  const rng = makeRng(0xc11902);
  for (let trial = 0; trial < 120; trial++) {
    const n = randInt(rng, 2, 12);
    const pts = Array.from({ length: n }, () => [(rng() - 0.5) * 400, (rng() - 0.5) * 400]);

    // Negative / zero / NaN radii must never produce clipped geometry
    for (const badR of [-50, -0.001, 0, Number.NaN]) {
      const bad = clipPolylineToCircle(pts, badR);
      assert.equal(bad.clippedLength, 0, `trial ${trial}: radius=${badR} must clip 0 length`);
      assert.equal(bad.segments.length, 0, `trial ${trial}: radius=${badR} must emit 0 segments`);
    }

    const r1 = 5 + rng() * 150;
    const r2 = r1 + rng() * 150;
    const c1 = clipPolylineToCircle(pts, r1);
    const c2 = clipPolylineToCircle(pts, r2);

    assert.ok(c1.clippedLength >= 0 && c1.clippedLength <= c1.totalLength + 1e-6);
    assert.ok(c2.clippedLength >= c1.clippedLength - 1e-5, `trial ${trial}: clippedLength must be monotonic in radius`);

    for (const seg of c1.segments) {
      assert.ok(seg.length >= 2);
      for (const [x, y] of seg) {
        assert.ok(Math.hypot(x, y) <= r1 + 1e-4, `trial ${trial}: clipped vertex outside circle`);
      }
    }
  }
});

test('Property [Race]: metres + remaining === total, bounded progress, and empty polyline guard', () => {
  const rng = makeRng(0x7ace03);
  for (let trial = 0; trial < 100; trial++) {
    const elapsed = (rng() - 0.1) * 500;
    for (const closed of [false, true]) {
      const { fast, detour } = raceProgress(elapsed, closed);
      assert.equal(fast.metres + fast.remaining, fast.total);
      assert.equal(detour.metres + detour.remaining, detour.total);
      assert.ok(fast.metres >= 0 && fast.metres <= fast.total);
      assert.ok(detour.metres >= 0 && detour.metres <= detour.total);
      if (!closed && elapsed >= fast.total) {
        assert.equal(fast.status, 'winner');
        assert.equal(detour.status, 'eliminated-slow');
      }
      if (closed && elapsed >= detour.total) {
        assert.equal(fast.status, 'eliminated-blocked');
        assert.equal(detour.status, 'winner');
      }
    }
  }
  assert.deepEqual(samplePolylineAtMetres([], 100, 50), { x: 0, y: 0, trail: [] });
});

// ---------------------------------------------------------------------------
// 3. Curriculum Prerequisite DAG & Edge Layering (Regression 19a944b / aeceb2b)
// ---------------------------------------------------------------------------
test('Property [Curriculum DAG]: strict left-to-right stage monotonicity and cycle detection completeness', () => {
  assert.deepEqual(prerequisiteProblems(COURSES), []);
  const stageIdx = new Map(STAGES.map((s, i) => [s, i]));
  const byId = new Map(COURSES.map((c) => [c.id, c]));

  for (const course of COURSES) {
    for (const preId of course.prerequisites) {
      const pre = byId.get(preId);
      assert.ok(pre, `prerequisite ${preId} must exist`);
      assert.ok(
        stageIdx.get(pre.stage) < stageIdx.get(course.stage),
        `${pre.id} (${pre.stage}) -> ${course.id} (${course.stage}) must flow strictly left-to-right`,
      );
    }
  }

  // Fuzz random DAGs vs cyclic graphs
  const rng = makeRng(0xda9004);
  for (let trial = 0; trial < 80; trial++) {
    const n = randInt(rng, 3, 10);
    const ids = Array.from({ length: n }, (_, i) => `c${i}`);
    const dag = ids.map((id, idx) => ({
      id,
      name: id,
      en: id,
      stage: STAGES[Math.min(3, Math.floor((idx / n) * 4))],
      summary: '',
      goals: [],
      prerequisites: ids.slice(0, idx).filter(() => rng() < 0.35),
      status: 'planned',
      caseIds: [],
    }));
    assert.equal(prerequisiteProblems(dag).length, 0, `trial ${trial}: valid DAG must have 0 problems`);

    // Inject a guaranteed back-edge cycle: c0 -> c(k) -> ... -> c0
    const k = randInt(rng, 1, n - 1);
    const cyclic = dag.map((c, idx) =>
      idx === 0
        ? { ...c, prerequisites: [...c.prerequisites, ids[k]] }
        : idx === k
          ? { ...c, prerequisites: Array.from(new Set([...c.prerequisites, ids[0]])) }
          : c,
    );
    assert.ok(prerequisiteProblems(cyclic).length > 0, `trial ${trial}: injected cycle must be detected`);
  }
});

// ---------------------------------------------------------------------------
// 4. Feature ID Normalization & Zero-Based Query Check (Regressions 3f0f814 / 4638ad4)
// ---------------------------------------------------------------------------
test('Property [Feature IDs]: normalization idempotence, collision-free generation, and number/string distinction', () => {
  const rng = makeRng(0xf1d005);
  for (let trial = 0; trial < 80; trial++) {
    const count = randInt(rng, 1, 15);
    const used = new Set();
    const features = [];
    for (let i = 0; i < count; i++) {
      const mode = randInt(rng, 0, 2);
      let id;
      if (mode === 0) {
        // missing ID
        id = undefined;
      } else if (mode === 1) {
        let candidate = randInt(rng, 1, 50);
        while (used.has(`n:${candidate}`)) candidate++;
        used.add(`n:${candidate}`);
        id = candidate;
      } else {
        let candidate = `f-${randInt(rng, 1, 50)}`;
        while (used.has(`s:${candidate}`)) candidate += 'x';
        used.add(`s:${candidate}`);
        id = candidate;
      }
      features.push({
        type: 'Feature',
        ...(id !== undefined ? { id } : {}),
        geometry: { type: 'Point', coordinates: [-121.75 + rng() * 0.01, 38.54 + rng() * 0.01] },
        properties: { name: `P${i}` },
      });
    }

    const layer1 = buildSceneLayer({
      id: 'pts',
      name: 'Points',
      colorSlot: 0,
      data: { type: 'FeatureCollection', features },
    });
    const saved = savedLayerOf(layer1);
    const layer2 = buildSceneLayer({
      id: 'pts',
      name: 'Points',
      colorSlot: 0,
      data: saved.data,
    });

    // Strict idempotence
    assert.deepEqual(
      layer1.features.map((f) => f.id),
      layer2.features.map((f) => f.id),
    );
    // All IDs unique by typed key
    const keys = new Set(layer1.features.map((f) => idKey(f.id)));
    assert.equal(keys.size, count);
    // Numeric 1 and string '1' are strictly distinct
    assert.notEqual(idKey(1), idKey('1'));
  }
});

test('Property [Query Check]: zero-based row indices remain sound under arbitrary snapshot row permutations', () => {
  const rng = makeRng(0x90e006);
  for (let trial = 0; trial < 80; trial++) {
    const n = randInt(rng, 2, 12);
    const originalIds = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? i + 1 : String(i + 1)));
    const mapping = {
      version: 1,
      layers: [{ courseLayerId: 'bld', runtimeLayerId: 7, featureIds: originalIds }],
    };

    // Permute feature rows in the runtime snapshot
    const runtimeFeatures = shuffle(
      rng,
      originalIds.map((_, idx) => ({ id: idx + 1 })),
    );
    const expectedCount = randInt(rng, 1, n);
    const chosenRows = shuffle(rng, Array.from({ length: n }, (_, i) => i)).slice(0, expectedCount);
    const expectedFeatureIds = chosenRows.map((rowIdx) => originalIds[runtimeFeatures[rowIdx].id - 1]);

    const snapshot = {
      active_map: 0,
      maps: [{ layers: [{ id: 7, dataset: { features: runtimeFeatures }, selection: chosenRows }] }],
    };
    const query = { layerId: 'bld', expression: 'x > 0', expectedFeatureIds };

    assert.deepEqual(checkQuerySelection(query, snapshot, mapping), { status: 'ok' });

    // Duplicate row index must always be rejected
    const dupSnapshot = {
      active_map: 0,
      maps: [{ layers: [{ id: 7, dataset: { features: runtimeFeatures }, selection: [chosenRows[0], chosenRows[0]] }] }],
    };
    assert.equal(checkQuerySelection(query, dupSnapshot, mapping).status, 'invalid-snapshot');

    // Out-of-range row index must always be rejected
    const oobSnapshot = {
      active_map: 0,
      maps: [{ layers: [{ id: 7, dataset: { features: runtimeFeatures }, selection: [n] }] }],
    };
    assert.equal(checkQuerySelection(query, oobSnapshot, mapping).status, 'invalid-snapshot');
  }
});

// ---------------------------------------------------------------------------
// 5. Web Mercator Zoom/Res & Bounds View Math
// ---------------------------------------------------------------------------
test('Property [View Math]: zoom <-> res bijection and scaleBounds center invariance', () => {
  const rng = makeRng(0x3e4c07);
  for (let trial = 0; trial < 100; trial++) {
    const z = rng() * 22;
    assert.ok(Math.abs(resToZoom(zoomToRes(z)) - z) < 1e-9);

    const x0 = (rng() - 0.5) * 300;
    const y0 = (rng() - 0.5) * 140;
    const w = 0.01 + rng() * 10;
    const h = 0.01 + rng() * 10;
    const bounds = [[x0, y0], [x0 + w, y0 + h]];
    const factor = 0.2 + rng() * 5;
    const scaled = scaleBounds(bounds, factor);
    const c1 = boundsCenter(bounds);
    const c2 = boundsCenter(scaled);
    assert.ok(Math.abs(c1[0] - c2[0]) < 1e-9);
    assert.ok(Math.abs(c1[1] - c2[1]) < 1e-9);
    assert.ok(Math.abs((scaled[1][0] - scaled[0][0]) - w * factor) < 1e-9);
    assert.ok(Math.abs((scaled[1][1] - scaled[0][1]) - h * factor) < 1e-9);
  }
});

// ---------------------------------------------------------------------------
// 6. WebGIS BBOX Filtering Soundness (Crossing Edges & Enclosing Polygons)
// ---------------------------------------------------------------------------
test('Property [WebGIS BBOX]: never drops crossing LineStrings or enclosing Polygons', () => {
  const rng = makeRng(0xbb0408);
  for (let trial = 0; trial < 80; trial++) {
    const cx = -121.75 + (rng() - 0.5) * 0.02;
    const cy = 38.54 + (rng() - 0.5) * 0.02;
    const hw = 0.0005 + rng() * 0.002;
    const hh = 0.0005 + rng() * 0.002;
    const bbox = [cx - hw, cy - hh, cx + hw, cy + hh];

    const campus = {
      type: 'FeatureCollection',
      features: [
        // Crossing LineString with BOTH endpoints strictly outside BBOX
        {
          type: 'Feature',
          id: 'cross-line',
          properties: { kind: 'path', name: 'Crossing Path' },
          geometry: {
            type: 'LineString',
            coordinates: [[cx - hw * 3, cy], [cx + hw * 3, cy]],
          },
        },
        // Enclosing Polygon with ALL vertices strictly outside BBOX
        {
          type: 'Feature',
          id: 'enclose-poly',
          properties: { kind: 'building', name: 'Huge Building' },
          geometry: {
            type: 'Polygon',
            coordinates: [[
              [cx - hw * 4, cy - hh * 4],
              [cx + hw * 4, cy - hh * 4],
              [cx + hw * 4, cy + hh * 4],
              [cx - hw * 4, cy + hh * 4],
              [cx - hw * 4, cy - hh * 4],
            ]],
          },
        },
        // Strictly disjoint LineString
        {
          type: 'Feature',
          id: 'disjoint-line',
          properties: { kind: 'path', name: 'Far Path' },
          geometry: {
            type: 'LineString',
            coordinates: [[cx + hw * 5, cy + hh * 5], [cx + hw * 6, cy + hh * 6]],
          },
        },
      ],
    };

    const out = filterCampusByBbox(campus, bbox);
    const ids = new Set(out.features.map((f) => f.id));
    assert.ok(ids.has('cross-line'), `trial ${trial}: crossing line must be included`);
    assert.ok(ids.has('enclose-poly'), `trial ${trial}: enclosing polygon must be included`);
    assert.ok(!ids.has('disjoint-line'), `trial ${trial}: disjoint line must be excluded`);
  }
});

// ---------------------------------------------------------------------------
// 7. Progress Store Round-Trip & Strict Validation
// ---------------------------------------------------------------------------
test('Property [Progress Store]: backup round-trip, integer step guard, and array rejection', () => {
  const rng = makeRng(0x970909);
  const courseIds = COURSES.map((c) => c.id);

  // Reject array-masquerading backup
  assert.equal(parseProgressBackup(JSON.stringify({ version: 1, courses: [] })).ok, false);

  // Reject non-integer step indices
  const mem = new Map();
  const storage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
    removeItem: (k) => mem.delete(k),
  };
  const nonInt = recordCourseStep('earth', 1.5, 4, storage, {});
  assert.equal(nonInt.snapshot.courses.earth, undefined);

  for (let trial = 0; trial < 80; trial++) {
    const rawCourses = {};
    for (const id of courseIds) {
      if (rng() < 0.4) {
        const totalSteps = randInt(rng, 1, 6);
        const visitedSteps = Array.from({ length: randInt(rng, 0, totalSteps + 2) }, () => randInt(rng, -1, totalSteps + 1));
        rawCourses[id] = { visitedSteps, totalSteps, completedAt: rng() < 0.5 ? Date.now() : undefined };
      }
    }
    const normalized = normalizeProgress({ version: 1, courses: rawCourses, notifiedAchievements: [], updatedAt: trial });
    const roundTrip = parseProgressBackup(serializeProgressBackup(normalized));
    assert.equal(roundTrip.ok, true);
    assert.deepEqual(roundTrip.data, normalized);

    for (const mastery of Object.values(normalized.courses)) {
      for (let i = 0; i < mastery.visitedSteps.length; i++) {
        const step = mastery.visitedSteps[i];
        assert.ok(Number.isInteger(step) && step >= 0 && step < mastery.totalSteps);
        if (i > 0) assert.ok(mastery.visitedSteps[i - 1] < step, 'visitedSteps must be strictly ascending');
      }
    }
  }
});

// ---------------------------------------------------------------------------
// 8. Color Slot Stability Under Layer Reorder (Regression 4638ad4)
// ---------------------------------------------------------------------------
test('Property [Color Slots]: stabilizing and permuting layers preserves every layer color slot', () => {
  const rng = makeRng(0xc0100a);
  for (let trial = 0; trial < 50; trial++) {
    const n = randInt(rng, 1, 8);
    const layers = Array.from({ length: n }, (_, i) => ({
      id: `layer-${i}`,
      name: `Layer ${i}`,
      file: `l${i}.geojson`,
    }));
    const stabilized = stabilizeColorSlots(layers);
    const expectedSlot = new Map(stabilized.map((l) => [l.id, l.colorSlot]));
    const permuted = stabilizeColorSlots(shuffle(rng, stabilized));
    for (const layer of permuted) {
      assert.equal(layer.colorSlot, expectedSlot.get(layer.id));
    }
  }
});

// ---------------------------------------------------------------------------
// 9. Geostatistics Engine Invariants (IDW & Ordinary Kriging)
// ---------------------------------------------------------------------------
test('Property [Geostatistics]: IDW exactness & convex bounds, Kriging unbiasedness (Σw=1) & non-negative variance', () => {
  const rng = makeRng(0x6e057a);
  for (let trial = 0; trial < 60; trial++) {
    const n = randInt(rng, 3, 10);
    const samples = Array.from({ length: n }, (_, i) => ({
      id: `S${i}`,
      label: `S${i}`,
      x: 5 + rng() * 90,
      y: 5 + rng() * 90,
      z: 10 + rng() * 40,
    }));
    const zMin = Math.min(...samples.map((s) => s.z));
    const zMax = Math.max(...samples.map((s) => s.z));
    const power = 0.5 + rng() * 3.5;

    const params = {
      nugget: rng() * 20,
      partialSill: 20 + rng() * 100,
      range: 15 + rng() * 80,
    };

    // Semivariogram monotonicity & sill clamping
    const g0 = sphericalSemivariogram(0, params);
    const gMid = sphericalSemivariogram(params.range * 0.5, params);
    const gSill = sphericalSemivariogram(params.range, params);
    const gFar = sphericalSemivariogram(params.range * 2, params);
    assert.equal(g0, 0);
    assert.ok(gMid >= params.nugget && gMid <= gSill + 1e-9);
    assert.ok(Math.abs(gSill - (params.nugget + params.partialSill)) < 1e-9);
    assert.ok(Math.abs(gFar - gSill) < 1e-9);

    const ok = createOrdinaryKriging(samples, params);

    // Exact interpolation at sample locations
    for (const s of samples) {
      assert.equal(estimateIDW(s.x, s.y, samples, power).value, s.z);
      const okExact = ok.predict(s.x, s.y);
      assert.equal(okExact.value, s.z);
      assert.equal(okExact.variance, 0);
    }

    // Random query points: IDW convex-hull boundedness & Kriging Σw_i = 1, σ² >= 0
    for (let q = 0; q < 5; q++) {
      const qx = rng() * 100;
      const qy = rng() * 100;
      const idw = estimateIDW(qx, qy, samples, power);
      assert.ok(idw.value >= zMin - 1e-9 && idw.value <= zMax + 1e-9, `trial ${trial}: IDW out of sample range`);
      const idwW = idw.weights.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(idwW - 1) < 1e-9);

      const pred = ok.predict(qx, qy);
      const okW = pred.weights.reduce((a, b) => a + b, 0);
      assert.ok(Math.abs(okW - 1) < 1e-6, `trial ${trial}: Kriging weights must sum to 1 (got ${okW})`);
      assert.ok(pred.variance >= 0, `trial ${trial}: Kriging variance must be non-negative`);
    }
  }
});


test('Earth exhibits share reversible climate and collision endpoints', () => {
  assert.equal(waterCycle(20).snowlineM, 3100);
  assert.equal(waterCycle(100).snowlineM, 5100);
  assert.equal(tectonics(10).himalayaMa, 70);
  assert.equal(tectonics(100).himalayaMa, 0);
  assert.equal(tectonics(10).fossilElevM, -2400);
  assert.equal(tectonics(100).fossilElevM, 5400);
  for (let i = 11; i <= 100; i++) {
    const before = tectonics(i - 1), now = tectonics(i);
    assert.ok(now.fossilElevM >= before.fossilElevM);
    assert.ok(now.crustRootKm >= before.crustRootKm);
    assert.ok(now.himalayaMa <= before.himalayaMa);
    assert.ok(now.slabDepthKm > before.slabDepthKm);
    assert.ok(ridge(i / 7, -1) >= 0 && ridge(i / 7, -1) < 1.12);
  }
});

test('Liquid outer core stops S at the boundary while P and hypothetical S emerge', () => {
  const radius = point => Math.hypot(...point);
  const stopped = seismicRay(.078, true, true);
  const solid = seismicRay(.078, true, false);
  assert.deepEqual(stopped, solid.slice(0, stopped.length));
  assert.ok(Math.abs(radius(stopped.at(-1)) - .545) < 1e-6);
  for (const ray of [solid, seismicRay(.009, false, true), seismicRay(.028, false, true)]) {
    assert.ok(ray.some(point => radius(point) < .545));
    assert.ok(Math.abs(radius(ray.at(-1)) - 1) < 1e-6);
    assert.ok(ray.every(point => radius(point) <= 1.000001));
  }
});

test('Issue #8: selecting biosphere also highlights hydrosphere without negative particle fade', () => {
  assert.deepEqual(outerSphereEmphasis('cycle'), [0, 0, 0, 0]);
  assert.deepEqual(outerSphereEmphasis('hydrosphere'), [1, 0, 0, 0]);
  assert.deepEqual(outerSphereEmphasis('atmosphere'), [0, 1, 0, 0]);
  assert.deepEqual(outerSphereEmphasis('lithosphere'), [0, 0, 0, 1]);

  const bio = outerSphereEmphasis('biosphere');
  assert.deepEqual(bio, [1, 0, 1, 0]);
  const [water, , life, rock] = bio;
  const fade = watershedParticleFade(water, life, rock);
  assert.ok(fade >= 0.149 && fade <= 1, `expected clamped fade in [0.15, 1], got ${fade}`);
});
