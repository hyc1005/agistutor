import { createServer } from 'vite';
import assert from 'node:assert/strict';
import { launch } from './helpers.mjs';

// Offline Real-WASM Raster/DEM & Geoprocessing Contract Matrix:
// Verifies capability probing, GeoTIFF/ASC loading, hybrid summarizeProject (no embedded leak),
// discover_gp_tools, style_dem_relief (ramp + textureShading + multiply + contour),
// run_geoprocessing (zonalStats + GIS102/GIS104 silent guards), and publish_map with raster layers.
const server = await createServer({ server: { host: '127.0.0.1', port: 5359, hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1440, height: 960 });

try {
  const baseUrl = server.resolvedUrls.local[0];
  await page.route('**/*', (route) =>
    route.request().url().startsWith(baseUrl) ? route.continue() : route.abort(),
  );

  await page.goto(baseUrl + '#/studio', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.evaluate(() => {
    window.__rustgisReady = false;
    window.addEventListener('message', (ev) => {
      if (ev.data?.rustgis === 'ready') window.__rustgisReady = true;
    });
  });
  await page.getByRole('button', { name: '打开 RustGIS 画布', exact: true }).click();
  await page.locator('iframe.studio-iframe').waitFor({ state: 'attached', timeout: 30000 });
  await page.waitForFunction(() => window.__rustgisReady === true, { timeout: 60000 });

  const report = await page.evaluate(async () => {
    const { RustGisBridge } = await import('/src/agent/adapters/rustgis-bridge.ts');
    const { RustGisStudioAdapter } = await import('/src/agent/adapters/rustgis-studio-adapter.ts');
    const bridge = new RustGisBridge();
    bridge.attach(document.querySelector('iframe.studio-iframe'));
    const cap = await bridge.probeCapability();
    const adapter = new RustGisStudioAdapter(bridge);

    const callOk = async (name, args) => {
      const r = await adapter.callTool(name, args);
      if (!r.ok) throw new Error(`${name} failed: ${r.content}`);
      return JSON.parse(r.content);
    };

    // Build minimal valid 32x32 GeoTIFF (1-band Float32 DEM or 4-band UInt8 R/G/B/NIR multispectral)
    function buildGeoTiffBase64(w = 32, h = 32, bands = 1) {
      const sampleType = bands === 1 ? 3 : 1;
      const bitsPerSample = bands === 1 ? 32 : 8;
      const bytesPerSample = bitsPerSample / 8;
      const pixelBytes = w * h * bands * bytesPerSample;
      const raw = new Uint8Array(pixelBytes);
      if (bands === 1) {
        const dvp = new DataView(raw.buffer);
        for (let r = 0; r < h; r++) {
          for (let c = 0; c < w; c++) {
            const dx = (c - w / 2) / (w / 4);
            const dy = (r - h / 2) / (h / 4);
            const z = 200 + 1800 * Math.exp(-(dx * dx + dy * dy)) + 100 * Math.sin(c * 0.5) * Math.cos(r * 0.5);
            dvp.setFloat32((r * w + c) * 4, z, true);
          }
        }
      } else {
        for (let r = 0; r < h; r++) {
          for (let c = 0; c < w; c++) {
            const idx = (r * w + c) * bands;
            const veg = (r + c) > w;
            raw[idx] = veg ? 40 : 180;
            raw[idx + 1] = veg ? 120 : 160;
            raw[idx + 2] = veg ? 50 : 140;
            if (bands >= 4) raw[idx + 3] = veg ? 220 : 90;
          }
        }
      }
      const numEntries = 13;
      const ifdOffset = 8;
      const bpsOffset = 176;
      const scaleOffset = 200;
      const tieOffset = 224;
      const geoKeyOffset = 272;
      const sampleFmtOffset = 312;
      const pixelOffset = 336;
      const buf = new ArrayBuffer(pixelOffset + pixelBytes);
      const dv = new DataView(buf);
      dv.setUint8(0, 0x49); dv.setUint8(1, 0x49);
      dv.setUint16(2, 42, true);
      dv.setUint32(4, ifdOffset, true);
      dv.setUint16(ifdOffset, numEntries, true);
      let pos = ifdOffset + 2;
      const writeTag = (tag, type, count, valOrOffset) => {
        dv.setUint16(pos, tag, true);
        dv.setUint16(pos + 2, type, true);
        dv.setUint32(pos + 4, count, true);
        if (type === 3 && count === 1) {
          dv.setUint16(pos + 8, valOrOffset, true);
          dv.setUint16(pos + 10, 0, true);
        } else {
          dv.setUint32(pos + 8, valOrOffset, true);
        }
        pos += 12;
      };
      for (let b = 0; b < bands; b++) {
        dv.setUint16(bpsOffset + b * 2, bitsPerSample, true);
        dv.setUint16(sampleFmtOffset + b * 2, sampleType, true);
      }
      writeTag(256, 4, 1, w);
      writeTag(257, 4, 1, h);
      writeTag(258, 3, bands, bands === 1 ? bitsPerSample : bpsOffset);
      writeTag(259, 3, 1, 1);
      writeTag(262, 3, 1, bands >= 3 ? 2 : 1);
      writeTag(273, 4, 1, pixelOffset);
      writeTag(277, 3, 1, bands);
      writeTag(278, 4, 1, h);
      writeTag(279, 4, 1, pixelBytes);
      writeTag(339, 3, bands, bands === 1 ? sampleType : sampleFmtOffset);
      writeTag(33550, 12, 3, scaleOffset);
      writeTag(33922, 12, 6, tieOffset);
      writeTag(34735, 3, 16, geoKeyOffset);
      dv.setUint32(pos, 0, true);
      dv.setFloat64(scaleOffset, 0.01, true);
      dv.setFloat64(scaleOffset + 8, 0.01, true);
      dv.setFloat64(scaleOffset + 16, 0, true);
      dv.setFloat64(tieOffset, 0, true);
      dv.setFloat64(tieOffset + 8, 0, true);
      dv.setFloat64(tieOffset + 16, 0, true);
      dv.setFloat64(tieOffset + 24, 116.0, true);
      dv.setFloat64(tieOffset + 32, 40.0, true);
      dv.setFloat64(tieOffset + 40, 0, true);
      [1, 1, 0, 3, 1024, 0, 1, 2, 1025, 0, 1, 1, 2048, 0, 1, 4326].forEach((k, i) =>
        dv.setUint16(geoKeyOffset + i * 2, k, true),
      );
      new Uint8Array(buf, pixelOffset).set(raw);
      const u8 = new Uint8Array(buf);
      let s = '';
      for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
      return btoa(s);
    }

    // 1. Load synthetic DEM GeoTIFF + 4-band multispectral GeoTIFF + zones GeoJSON
    await callOk('run_rustgis_command', {
      command: 'layer.addDataBytes',
      params: { fileName: 'matrix_dem.tif', data: buildGeoTiffBase64(32, 32, 1) },
    });
    await callOk('run_rustgis_command', {
      command: 'layer.addDataBytes',
      params: { fileName: 'matrix_ms.tif', data: buildGeoTiffBase64(32, 32, 4) },
    });
    const zonesGeoJson = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { zone_id: 'North', name: '北坡' }, geometry: { type: 'Polygon', coordinates: [[[116.02, 39.84], [116.30, 39.84], [116.30, 39.98], [116.02, 39.98], [116.02, 39.84]]] } },
        { type: 'Feature', properties: { zone_id: 'South', name: '南坡' }, geometry: { type: 'Polygon', coordinates: [[[116.02, 39.70], [116.30, 39.70], [116.30, 39.84], [116.02, 39.84], [116.02, 39.70]]] } },
      ],
    });
    await callOk('load_sample_or_geojson', { kind: 'geojson', fileName: 'zones.geojson', data: zonesGeoJson });

    // 2. Verify hybrid summarizeProject & zero embedded base64 leak
    const ctx = await adapter.getContext();
    const demSummary = ctx.state.layers.find((l) => l.name === 'matrix_dem');
    const summaryHasEmbedded = ctx.summary.includes('SUkqAAg');

    // 3. Phase 2 LTS native raster.* inspection (via unified inspect_layer_data), stretch, dra, resampling, reliefPreset, NDVI & analysis.*
    const rasterInspect = await callOk('inspect_layer_data', { layer: 'matrix_dem' });
    await callOk('run_rustgis_command', {
      command: 'raster.stretch',
      params: { layer: 'matrix_dem', type: 'percentClip', low: 2, high: 2 },
    });
    const rasterInspectAfterStretch = await callOk('inspect_layer_data', { layer: 'matrix_dem' });
    await callOk('run_rustgis_command', { command: 'raster.resampling', params: { layer: 'matrix_dem', type: 'bilinear' } });
    await callOk('run_rustgis_command', { command: 'raster.dra', params: { layer: 'matrix_dem', on: true } });

    const ndvi = await callOk('run_rustgis_command', {
      command: 'raster.index',
      params: { layer: 'matrix_ms', index: 'ndvi', red: 1, nir: 4, name: 'matrix_ndvi' },
    });

    const nativeRelief = await callOk('style_dem_relief', {
      layer: 'matrix_dem',
      ramp: 'Terrain',
      shading: 'native',
      reliefPreset: 'alpine',
    });

    const viewshed = await callOk('run_rustgis_command', {
      command: 'analysis.viewshed',
      params: { layer: 'matrix_dem', lon: 116.16, lat: 39.84, height: 10, radius: 5000 },
    });
    const lineOfSight = await callOk('run_rustgis_command', {
      command: 'analysis.lineOfSight',
      params: { layer: 'matrix_dem', from: [116.05, 39.75], to: [116.25, 39.95] },
    });
    const suitability = await callOk('run_rustgis_command', {
      command: 'analysis.suitability',
      params: {
        criteria: [{ layer: 'matrix_dem', weight: 1, ranges: [[0, 1000, 1], [1000, 2500, 5]] }],
      },
    });

    // Verify unlisted/disk-writing/extension commands remain strictly denied by explicit allowlist
    const deniedResults = {};
    for (const cmd of ['extension.enable', 'raster.saveReliefPreset', 'project.open']) {
      try {
        await bridge.runCommand(cmd, {}, 4000);
        deniedResults[cmd] = { ok: true, err: '' };
      } catch (err) {
        deniedResults[cmd] = { ok: false, err: err instanceof Error ? err.message : String(err) };
      }
    }

    // 4. Two-stage GP discovery
    const terrainSearch = await callOk('discover_gp_tools', { query: 'terrain' });
    const contourDetail = await callOk('discover_gp_tools', { toolId: 'contour' });

    // 5. High-level DEM relief cartography (ramp + textureShading + Multiply + contour)
    const relief = await callOk('style_dem_relief', {
      layer: 'matrix_dem',
      ramp: 'Terrain',
      shading: 'texture',
      contours: { interval: 300, outputType: 'Lines' },
    });

    // 6. Geoprocessing zonalStats & buffer (with GIS102 WebMercator notice)
    const zonal = await callOk('run_geoprocessing', {
      tool: 'zonalStats',
      params: { raster: 'matrix_dem', polygons: 'zones', stats: 'min,max,mean,count', prefix: 'elev', output: 'zones_elev' },
    });
    const buf = await callOk('run_geoprocessing', {
      tool: 'buffer',
      params: { input: 'zones', distance: 1, units: 'kilometers', output: 'zones_buf' },
    });

    // 7. Verify vector-only command rejected on raster layer before WASM
    const badVecOnRaster = await adapter.callTool('edit_layer_style', { layer: 'matrix_dem', color: '#ff0000' });

    // 8. Verify publication layout works with raster + relief + contours
    const pub = await callOk('publish_map', {
      name: 'DEM_Matrix_Layout',
      title: '模拟山区 DEM 地形晕渲图',
      style: 'minimal',
      locator: 'none',
    });
    const layoutCheck = await callOk('inspect_layout', { layout: 'DEM_Matrix_Layout' });

    return {
      cap,
      capabilities: bridge.capabilities,
      gpToolsCount: bridge.gpTools.length,
      demSummary,
      summaryHasEmbedded,
      viewport: ctx.state.viewport,
      rasterInspect: {
        kind: rasterInspect.kind,
        source: rasterInspect.source,
        crs: rasterInspect.info?.crs,
        dataType: rasterInspect.info?.dataType,
        validPixels: rasterInspect.info?.bands?.[0]?.validPixels,
        hasDrawnBounds: 'drawnBounds' in (rasterInspect.info ?? {}),
        stretched: rasterInspectAfterStretch.info?.stretchSettings,
      },
      ndvi: ndvi.data ?? ndvi.value,
      nativeRelief,
      viewshed: viewshed.data ?? viewshed.value,
      lineOfSight: lineOfSight.data ?? lineOfSight.value,
      suitability: suitability.data ?? suitability.value,
      deniedResults,
      terrainMatchedCount: terrainSearch.matchedCount,
      contourCandidates: contourDetail.tool.params[0].candidateLayers,
      relief,
      zonalCreated: zonal.createdLayers,
      bufFindings: buf.findings ?? [],
      badVecOnRasterOk: badVecOnRaster.ok,
      layout: { outside: layoutCheck.outside, review: layoutCheck.review, elements: pub.elements?.length },
    };
  });

  console.log('Real-WASM Raster/GP Matrix:', JSON.stringify(report, null, 2));
  assert.deepEqual(errors, [], 'zero console/page errors');
  assert.equal(report.cap, 'route-b-full');
  assert.equal(report.capabilities.gp, true);
  assert.equal(report.capabilities.raster, true, 'Phase 2 WASM should expose raster.*');
  assert.equal(report.capabilities.analysis, true, 'Phase 2 WASM should expose analysis.*');
  assert.ok(report.gpToolsCount >= 50, 'should discover >=50 native GP tools');
  assert.equal(report.demSummary?.kind, 'raster');
  assert.equal(report.demSummary?.raster?.width, 32);
  assert.equal(report.demSummary?.raster?.bands, 1);
  assert.equal(report.summaryHasEmbedded, false, 'must never leak base64 embedded raster into LLM context');
  assert.notEqual(report.viewport, 'no_visible_features');
  assert.equal(report.rasterInspect.kind, 'raster');
  assert.equal(report.rasterInspect.source, 'native');
  assert.equal(report.rasterInspect.crs, 'EPSG:4326');
  assert.equal(report.rasterInspect.dataType, 'Float32');
  assert.equal(report.rasterInspect.validPixels, 1024);
  assert.equal(report.rasterInspect.hasDrawnBounds, false, 'raster.info should be compacted');
  assert.equal(report.rasterInspect.stretched?.type, 'percentClip');
  assert.equal(report.rasterInspect.stretched?.low, 2);
  assert.equal(report.rasterInspect.stretched?.high, 2);
  assert.ok(report.ndvi && typeof report.ndvi.layer === 'number', 'embedded Imagery should unlock raster.index NDVI');
  assert.equal(report.nativeRelief.shadingMode, 'native');
  assert.equal(report.nativeRelief.reliefPreset, 'alpine');
  assert.equal(report.viewshed?.width, 32);
  assert.equal(report.viewshed?.height, 32);
  assert.ok(report.viewshed?.visibleCells > 0);
  assert.equal(report.lineOfSight?.pointCount, 100);
  assert.equal(report.lineOfSight?.sampledProfile?.length, 8, 'lineOfSight profile must be compressed to <=8 samples');
  assert.ok(report.suitability && typeof report.suitability.layer === 'number', 'analysis.suitability should succeed');
  for (const cmd of ['extension.enable', 'raster.saveReliefPreset', 'project.open']) {
    assert.equal(report.deniedResults[cmd]?.ok, false, `${cmd} must stay blocked`);
    assert.match(report.deniedResults[cmd]?.err, /only the app's own commands/);
  }
  assert.ok(report.terrainMatchedCount >= 3);
  assert.ok(report.contourCandidates.includes('matrix_dem'));
  assert.equal(report.relief.ok, true);
  assert.equal(report.relief.createdLayers.length, 2);
  assert.equal(report.zonalCreated.length, 1);
  assert.equal(report.zonalCreated[0].featureCount, 2);
  assert.ok(report.bufFindings.some((f) => f.code === 'GIS102'), 'buffer on WebMercator should emit GIS102 warning');
  assert.equal(report.badVecOnRasterOk, false, 'vector style tool must reject raster layer');
  assert.deepEqual(report.layout.outside, []);
  assert.deepEqual(report.layout.review, []);
  console.log('Real-WASM Raster/GP Matrix PASSED');
} finally {
  await browser.close();
  await server.close();
}
