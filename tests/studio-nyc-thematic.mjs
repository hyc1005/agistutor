import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createServer} from 'vite';
import {launch} from './helpers.mjs';
import {verifyProject} from './studio-evidence.mjs';
import assert from 'node:assert/strict';

// Pure local Shapefile (.shp + .dbf, Point=1 / Polygon=5) to GeoJSON reader (data never leaves local machine).
async function readShapefileGeoJson(basePath) {
  const [shp, dbf] = await Promise.all([readFile(basePath + '.shp'), readFile(basePath + '.dbf')]);
  const numRecs = dbf.readUInt32LE(4);
  const headerLen = dbf.readUInt16LE(8);
  const recLen = dbf.readUInt16LE(10);
  const fields = [];
  for (let off = 32; off < headerLen - 1 && dbf[off] !== 0x0d; off += 32) {
    fields.push({
      name: dbf.subarray(off, off + 11).toString('ascii').replace(/\0.*$/, ''),
      type: String.fromCharCode(dbf[off + 11]),
      len: dbf[off + 16],
    });
  }
  const attrs = [];
  for (let i = 0; i < numRecs; i++) {
    let off = headerLen + i * recLen + 1;
    const props = {};
    for (const f of fields) {
      const raw = dbf.subarray(off, off + f.len).toString('utf8').trim();
      off += f.len;
      if (f.type === 'N' || f.type === 'F') props[f.name] = raw === '' ? null : Number(raw);
      else if (f.type === 'L') props[f.name] = /^[YyTt]$/.test(raw);
      else props[f.name] = raw || null;
    }
    attrs.push(props);
  }
  const features = [];
  let off = 100, idx = 0;
  while (off + 8 <= shp.length) {
    const contentLen = shp.readInt32BE(off + 4) * 2;
    const recStart = off + 8;
    const type = shp.readInt32LE(recStart);
    let geometry = null;
    if (type === 1) {
      geometry = { type: 'Point', coordinates: [shp.readDoubleLE(recStart + 4), shp.readDoubleLE(recStart + 12)] };
    } else if (type === 5) {
      const numParts = shp.readInt32LE(recStart + 36);
      const numPoints = shp.readInt32LE(recStart + 40);
      const parts = [];
      for (let p = 0; p < numParts; p++) parts.push(shp.readInt32LE(recStart + 44 + p * 4));
      const ptsStart = recStart + 44 + numParts * 4;
      const rings = [];
      for (let p = 0; p < numParts; p++) {
        const from = parts[p], to = p + 1 < numParts ? parts[p + 1] : numPoints;
        const ring = [];
        for (let k = from; k < to; k++) {
          ring.push([shp.readDoubleLE(ptsStart + k * 16), shp.readDoubleLE(ptsStart + k * 16 + 8)]);
        }
        rings.push(ring);
      }
      geometry = { type: 'Polygon', coordinates: rings };
    }
    if (geometry) features.push({ type: 'Feature', properties: attrs[idx] ?? {}, geometry });
    off = recStart + contentLen;
    idx++;
  }
  return { type: 'FeatureCollection', features };
}

const dataDir = process.argv[2];
const parksGeo = dataDir ? await readShapefileGeoJson(join(dataDir, 'nyc_parks')) : {
  type: 'FeatureCollection',
  features: [
    ['Bryant Park', 9.6, 'Flagship Park', -73.984, 40.753],
    ['Madison Square Park', 6.2, 'Neighborhood Park', -73.988, 40.742],
    ['St. Vartan Park', 2.8, 'Playground', -73.978, 40.745],
    ['Herald Square', 0.4, 'Triangle/Plaza', -73.987, 40.749],
  ].map(([signname, acres, typecatego, x, y]) => ({
    type: 'Feature',
    properties: { signname, acres, typecatego, borough: 'M', address: 'private' },
    geometry: { type: 'Polygon', coordinates: [[[x, y], [x + 0.002, y], [x + 0.002, y + 0.002], [x, y + 0.002], [x, y]]] },
  })),
};
const subwayGeo = dataDir ? await readShapefileGeoJson(join(dataDir, 'nyc_subway')) : {
  type: 'FeatureCollection',
  features: [
    ['42 St-Bryant Pk', '6th Ave', 'Stair', -73.9845, 40.7542],
    ['34 St-Herald Sq', 'Broadway', 'Elevator', -73.9878, 40.7496],
    ['34 St-Herald Sq', 'Broadway', 'Escalator', -73.9871, 40.7491],
  ].map(([stop_name, line, entrance_t, x, y]) => ({
    type: 'Feature',
    properties: { stop_name, line, entrance_t, borough: 'M' },
    geometry: { type: 'Point', coordinates: [x, y] },
  })),
};

await mkdir('.verification', { recursive: true });
const server = await createServer({ server: { host: '127.0.0.1', port: 5351, hmr: false, watch: null } });
await server.listen();
const { browser, page } = await launch({ width: 1600, height: 1080 });

try {
  await page.route('**/*', route => route.request().url().startsWith(server.resolvedUrls.local[0]) ? route.continue() : route.abort());
  await page.goto(server.resolvedUrls.local[0] + '#/studio', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.getByRole('button', { name: '打开 RustGIS 画布', exact: true }).click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });

  const downloads = [];
  page.on('download', dl => downloads.push(dl));

  const summary = await page.evaluate(async ({ parksGeo, subwayGeo }) => {
    const { RustGisBridge } = await import('/src/agent/adapters/rustgis-bridge.ts');
    const { RustGisStudioAdapter } = await import('/src/agent/adapters/rustgis-studio-adapter.ts');
    const bridge = new RustGisBridge();
    bridge.attach(document.querySelector('iframe.studio-iframe'));
    await bridge.probeCapability();
    const adapter = new RustGisStudioAdapter(bridge);
    const tool = async (name, args) => {
      const r = await adapter.callTool(name, args);
      if (!r.ok) throw Error(`${name}: ${r.content}`);
      return JSON.parse(r.content);
    };
    const cmd = (command, params) => tool('run_rustgis_command', { command, params });

    // Load both polygon + point layers
    await tool('load_sample_or_geojson', { kind: 'geojson', fileName: 'nyc_parks.geojson', data: JSON.stringify(parksGeo) });
    await tool('load_sample_or_geojson', { kind: 'geojson', fileName: 'nyc_subway.geojson', data: JSON.stringify(subwayGeo) });

    // 1. Verify non-China inspect_layer_data: signname samples, acres numeric stats, address protected
    const nameProbe = await tool('inspect_layer_data', { layer: 'nyc_parks', field: 'signname' });
    const acresProbe = await tool('inspect_layer_data', { layer: 'nyc_parks', field: 'acres' });
    const addrProbe = await tool('inspect_layer_data', { layer: 'nyc_parks', field: 'address' });
    const stopProbe = await tool('inspect_layer_data', { layer: 'nyc_subway', field: 'stop_name' });

    // 2. Thematic Map A: Graduated choropleth (nyc_parks.acres) + point overlay (nyc_subway)
    await cmd('map.basemap', { name: 'blank', color: '#f4f6f8' });
    await tool('apply_thematic_map', { layer: 'nyc_parks', field: 'acres', classes: 4, method: 'naturalBreaks', ramp: 'YlGnBu' });
    await tool('edit_layer_style', { layer: 'nyc_subway', color: '#d9480f', outline: '#ffffff', width: 1.2 });
    await cmd('labels.field', { layer: 'nyc_subway', field: 'stop_name' });
    await cmd('labels.enable', { layer: 'nyc_subway', on: true });
    await cmd('map.zoomFull', {});
    const pubA = await tool('publish_map', {
      name: 'NYC_Parks_Graduated',
      title: 'Midtown Manhattan Parks (Acres) & Subway Access',
      locator: 'none',
      language: 'en',
      sources: 'NYC Open Data (Parks & Subway Entrances)',
      reference: 'Web Mercator (EPSG:3857)',
    });
    const inspectA = await tool('inspect_layout', { layout: 'NYC_Parks_Graduated' });
    await cmd('layout.export', { layout: 'NYC_Parks_Graduated', path: 'nyc-graduated.png', dpi: 150 });
    await cmd('layout.export', { layout: 'NYC_Parks_Graduated', path: 'nyc-graduated.svg', dpi: 96 });

    // 3. Thematic Map B: Dark paper + single English park highlight (testing dark credit color & non-China highlight)
    const targetPark = nameProbe.samples[0].value;
    await cmd('layer.visibility', { layer: 'nyc_subway', visible: false });
    await cmd('layer.symbology', { layer: 'nyc_parks', type: 'single' });
    await cmd('map.basemap', { name: 'midnight' });
    await tool('highlight_features', {
      layer: 'nyc_parks', field: 'signname', value: targetPark,
      color: '#2dd4bf', otherColor: '#334155', label: targetPark, otherLabel: 'Other Parks', labelField: 'signname',
    });
    const pubB = await tool('publish_map', {
      name: 'NYC_Park_Dark',
      title: `${targetPark} — Midtown Context`,
      focus: { layer: 'nyc_parks', field: 'signname', value: targetPark },
      locator: 'inset',
      language: 'en',
      sources: 'NYC Open Data',
      reference: 'Web Mercator',
    });
    const inspectB = await tool('inspect_layout', { layout: 'NYC_Park_Dark' });
    await cmd('layout.export', { layout: 'NYC_Park_Dark', path: 'nyc-dark-highlight.png', dpi: 150 });
    const snapB = structuredClone(bridge.getProjectSnapshot().project);

    // 4. Thematic Map C: Multi-class Unique park categories (nyc_parks.typecatego)
    await cmd('map.basemap', { name: 'paper' });
    await cmd('labels.enable', { layer: 'nyc_parks', on: false });
    await cmd('layer.symbology', { layer: 'nyc_parks', type: 'single' });
    await cmd('layer.symbology', { layer: 'nyc_parks', type: 'unique', field: 'typecatego' });
    await cmd('map.zoomFull', {});
    await tool('publish_map', {
      name: 'NYC_Parks_Categories',
      title: 'Midtown Parks by Category',
      locator: 'inset',
      language: 'en',
      sources: 'NYC Open Data (Parks)',
      reference: 'Web Mercator',
    });
    const inspectC = await tool('inspect_layout', { layout: 'NYC_Parks_Categories' });
    await cmd('layout.export', { layout: 'NYC_Parks_Categories', path: 'nyc-parks-categories.png', dpi: 150 });
    const snapC = structuredClone(bridge.getProjectSnapshot().project);

    // 5. Thematic Map D: Point multi-class Unique subway entrance types (nyc_subway.entrance_t) + stop labels
    await cmd('layer.visibility', { layer: 'nyc_subway', visible: true });
    await cmd('layer.symbology', { layer: 'nyc_parks', type: 'single' });
    await tool('edit_layer_style', { layer: 'nyc_parks', color: '#e2e8f0', outline: '#94a3b8', width: 0.5 });
    await cmd('layer.symbology', { layer: 'nyc_subway', type: 'unique', field: 'entrance_t' });
    await cmd('labels.field', { layer: 'nyc_subway', field: 'stop_name' });
    await cmd('labels.enable', { layer: 'nyc_subway', on: true });
    await cmd('map.zoomFull', {});
    await tool('publish_map', {
      name: 'NYC_Subway_Entrances',
      title: 'Midtown Manhattan Subway Entrances by Type',
      locator: 'none',
      language: 'en',
      sources: 'NYC Open Data (Subway Entrances)',
      reference: 'Web Mercator',
    });
    const inspectD = await tool('inspect_layout', { layout: 'NYC_Subway_Entrances' });
    await cmd('layout.export', { layout: 'NYC_Subway_Entrances', path: 'nyc-subway-entrances.png', dpi: 150 });
    const snapD = structuredClone(bridge.getProjectSnapshot().project);

    // 6. Thematic Map E: North America Albers projection switch on NYC bbox + Graduated parks
    await cmd('map.projection', { type: 'albers' });
    await tool('apply_thematic_map', { layer: 'nyc_parks', field: 'acres', classes: 4, method: 'naturalBreaks', ramp: 'YlGnBu' });
    await cmd('labels.enable', { layer: 'nyc_subway', on: false });
    await cmd('map.zoomFull', {});
    await tool('publish_map', {
      name: 'NYC_Albers_EqualArea',
      title: 'Midtown Parks — Albers Equal-Area Projection',
      locator: 'none',
      language: 'en',
      sources: 'NYC Open Data',
      reference: 'Albers Equal Area',
    });
    const inspectE = await tool('inspect_layout', { layout: 'NYC_Albers_EqualArea' });
    await cmd('layout.export', { layout: 'NYC_Albers_EqualArea', path: 'nyc-albers-projection.png', dpi: 150 });
    const snapE = structuredClone(bridge.getProjectSnapshot().project);

    const darkLayout = snapB.layouts.find(l => l.name === 'NYC_Park_Dark');
    const darkSourceEl = darkLayout?.elements?.find(e => e.name === 'Sources');
    return {
      nameCount: nameProbe.samples.length,
      targetPark,
      acresStats: acresProbe.stats,
      addrSamples: addrProbe.samples.length,
      stopCount: stopProbe.samples.length,
      inspectA: { outside: inspectA.outside, review: inspectA.review, overMap: inspectA.overMap, legend: inspectA.boxes.find(b => b.kind === 'Legend') },
      inspectB: { outside: inspectB.outside, review: inspectB.review, overMap: inspectB.overMap, frames: inspectB.boxes.filter(b => b.kind === 'MapFrame').length },
      inspectC: { outside: inspectC.outside, review: inspectC.review, overMap: inspectC.overMap, frames: inspectC.boxes.filter(b => b.kind === 'MapFrame').length },
      inspectD: { outside: inspectD.outside, review: inspectD.review, overMap: inspectD.overMap },
      inspectE: { outside: inspectE.outside, review: inspectE.review, overMap: inspectE.overMap, projection: snapE.maps[0].projection },
      darkSourceColor: darkSourceEl?.kind?.Text?.color,
      pubALegendH: pubA.report?.boxes?.find(b => b.kind === 'Legend')?.h,
      snaps: { before: snapB, C: snapC, D: snapD, E: snapE },
    };
  }, { parksGeo, subwayGeo });

  for (let i = 0; downloads.length < 6 && i < 300; i++) await page.waitForTimeout(100);
  assert.equal(downloads.length, 6, 'expected 5 PNGs + 1 SVG');
  for (const dl of downloads) {
    const fn = dl.suggestedFilename();
    await dl.saveAs('.verification/' + fn);
    const buf = await readFile('.verification/' + fn);
    if (fn.endsWith('.png')) assert.ok(buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', `${fn} invalid PNG`);
    if (fn.endsWith('.svg')) assert.match(buf.toString('utf8'), /<svg/i);
  }

  // Cross-check generalized verifyProject() across multi-class Unique, point Unique + labels, and Albers Graduated
  verifyProject(summary.snaps.C, [summary.snaps.C], {
    layerName: 'nyc_parks', rendererType: 'Unique', field: 'typecatego', minClasses: 2, minFrames: 2, layoutName: 'NYC_Parks_Categories',
  });
  verifyProject(summary.snaps.D, [summary.snaps.D], {
    layerName: 'nyc_subway', rendererType: 'Unique', field: 'entrance_t', minClasses: 2, minFrames: 1, expectLabels: 'stop_name', layoutName: 'NYC_Subway_Entrances',
  });
  verifyProject(summary.snaps.E, [summary.snaps.E], {
    layerName: 'nyc_parks', rendererType: 'Graduated', field: 'acres', minClasses: 3, minFrames: 1, expectedProjection: 'albers', layoutName: 'NYC_Albers_EqualArea',
  });

  const { snaps: _snaps, ...printable } = summary;
  console.log('NYC Thematic Summary:', JSON.stringify(printable, null, 2));
  assert.ok(summary.nameCount >= 2, 'NYC park names discovered');
  assert.ok(summary.acresStats && summary.acresStats.max > summary.acresStats.min, 'acres numeric stats');
  assert.equal(summary.addrSamples, 0, 'address must stay protected');
  assert.ok(summary.stopCount >= 2, 'NYC subway stops discovered');
  for (const [label, rep] of [['A', summary.inspectA], ['B', summary.inspectB], ['C', summary.inspectC], ['D', summary.inspectD], ['E', summary.inspectE]]) {
    assert.deepEqual(rep.outside, [], `${label} outside`);
    assert.deepEqual(rep.review, [], `${label} review`);
    assert.deepEqual(rep.overMap, [], `${label} overMap`);
  }
  assert.ok(summary.inspectA.legend.h > 22, 'Graduated 4-class legend must reserve >22mm height');
  assert.equal(summary.inspectB.frames, 2);
  assert.equal(summary.inspectC.frames, 2);
  console.log('NYC 5-Direction Thematic Map tests PASSED');
} finally {
  await browser.close();
  await server.close();
}
