import test from 'node:test';
import assert from 'node:assert/strict';
import { RustGisStudioAdapter } from '../src/agent/adapters/rustgis-studio-adapter.ts';
import { viewportHealth } from '../src/agent/adapters/rustgis-viewport.ts';
import { extractLegendLabels } from '../src/agent/adapters/publication.ts';
import { StudioProgress } from '../src/agent/studio-progress.ts';
import {
  isBinaryRasterFile,
  isRasterFile,
  isSpatialFile,
  isTextRasterFile,
  normalizeLayerKey,
} from '../src/agent/attachments.ts';
import {
  checkGpOutput,
  checkGpPreconditions,
  checkThematicSilentMistakes,
  searchGpTools,
  validateGpRun,
} from '../src/agent/adapters/rustgis-gp-registry.ts';
import { compactLineOfSight, compactRasterInfo, rasterStyleSummary } from '../src/agent/adapters/rustgis-raster-gp.ts';
import {
  preflightNativeCommand,
  renderCompactCommandCatalog,
  searchCommandCatalog,
} from '../src/agent/adapters/rustgis-command-registry.ts';
import { RustGisBridge } from '../src/agent/adapters/rustgis-bridge.ts';

const SAMPLE_GP_TOOLS = [
  {
    id: 'contour',
    name: 'Contour',
    toolbox: 'Analysis › Terrain',
    summary: 'Extracts contour lines or polygons from a raster band.',
    params: [
      { name: 'input', label: 'Input Raster', kind: 'RasterLayer', required: true },
      { name: 'interval', label: 'Interval', kind: 'Number', required: false },
      { name: 'outputType', label: 'Output Type', kind: 'Choice(["Lines", "Polygons"])', required: false },
      { name: 'output', label: 'Output Name', kind: 'Text', required: false },
    ],
  },
  {
    id: 'textureShading',
    name: 'Texture Shading',
    toolbox: 'Analysis › Terrain',
    summary: 'Leland Brown texture shading.',
    params: [
      { name: 'input', label: 'Elevation Raster', kind: 'RasterLayer', required: true },
      { name: 'alpha', label: 'Detail', kind: 'Number', required: false },
      { name: 'output', label: 'Output Name', kind: 'Text', required: false },
    ],
  },
  {
    id: 'zonalStats',
    name: 'Zonal Statistics',
    toolbox: 'Analysis › Raster',
    summary: 'Calculates raster summary statistics for each polygon.',
    params: [
      { name: 'raster', label: 'Input Raster', kind: 'RasterLayer', required: true },
      { name: 'polygons', label: 'Zone Polygons', kind: 'PolygonLayer', required: true },
      { name: 'output', label: 'Output Name', kind: 'Text', required: false },
    ],
  },
  {
    id: 'buffer',
    name: 'Buffer',
    toolbox: 'Analysis › Proximity',
    summary: 'Creates polygons around input features.',
    params: [
      { name: 'input', label: 'Input Features', kind: 'Layer', required: true },
      { name: 'distance', label: 'Distance', kind: 'Number', required: true },
      { name: 'units', label: 'Units', kind: 'Choice(["Kilometers", "Meters"])', required: false },
      { name: 'output', label: 'Output Name', kind: 'Text', required: false },
    ],
  },
  {
    id: 'clip',
    name: 'Clip',
    toolbox: 'Analysis › Extract',
    summary: 'Clips input features by clip polygons.',
    params: [
      { name: 'input', label: 'Input Features', kind: 'Layer', required: true },
      { name: 'clip', label: 'Clip Features', kind: 'PolygonLayer', required: true },
      { name: 'output', label: 'Output Name', kind: 'Text', required: false },
    ],
  },
  {
    id: 'idwInterpolation',
    name: 'IDW Interpolation',
    toolbox: 'Analysis › Interpolation',
    summary: 'Interpolates a raster from vector attribute.',
    params: [
      { name: 'input', label: 'Vector Layer', kind: 'VectorLayer', required: true },
      { name: 'field', label: 'Field', kind: 'NumericField', required: true },
    ],
  },
];

function makeHybridProject() {
  return {
    active_map: 0,
    maps: [
      {
        name: 'Map 1',
        projection: 'WebMercator',
        layers: [
          {
            id: 1,
            name: 'dem_wuyi',
            visible: true,
            transparency: 0,
            blend: 'Normal',
            dataset: { geometry_type: 'None', fields: [], features: [] },
            renderer: { Single: { fill: [224, 123, 57, 170] } },
            raster: {
              file_name: 'dem_wuyi.tif',
              scaled: true,
              embedded: 'SECRET_BASE64_RASTER_PAYLOAD_NEVER_LEAK',
              style: {
                renderer: { Stretch: { band: 0, ramp: { Matplotlib: 'gray' }, invert: false } },
                stretch: { PercentClip: { low: 0.5, high: 0.5 } },
                dra: false,
                resampling: 'Nearest',
                brightness: 0,
                contrast: 0,
                gamma: 1,
              },
            },
          },
          {
            id: 2,
            name: 'zones',
            visible: true,
            transparency: 0,
            dataset: {
              geometry_type: 'Polygon',
              fields: [
                { name: 'name', ty: 'Text' },
                { name: 'pop_est', ty: 'Integer' },
              ],
              features: [
                { attrs: [{ Text: 'A' }, { Int: 100 }], geometry: { Polygon: [[{ x: 116, y: 39 }, { x: 117, y: 40 }]] } },
                { attrs: [{ Text: 'B' }, { Int: 500 }], geometry: { Polygon: [[{ x: 117, y: 39 }, { x: 120, y: 42 }]] } },
                { attrs: [{ Text: 'C' }, { Int: 900 }], geometry: { Polygon: [[{ x: 120, y: 39 }, { x: 121, y: 40 }]] } },
                { attrs: [{ Text: 'D' }, { Int: 1200 }], geometry: { Polygon: [[{ x: 121, y: 39 }, { x: 124, y: 42 }]] } },
              ],
            },
            renderer: { Single: { fill: [100, 120, 140, 255] } },
          },
          {
            id: 3,
            name: 'far_clip',
            visible: true,
            transparency: 0,
            dataset: {
              geometry_type: 'Polygon',
              fields: [{ name: 'name', ty: 'Text' }],
              features: [
                { attrs: [{ Text: 'Far' }], geometry: { Polygon: [[{ x: -10, y: 10 }, { x: -5, y: 15 }]] } },
              ],
            },
            renderer: { Single: { fill: [200, 200, 200, 255] } },
          },
        ],
      },
    ],
    layouts: [],
  };
}

test('attachments classify GeoTIFF and ASCII Grid rasters cleanly', () => {
  assert.equal(isBinaryRasterFile('dem.tif'), true);
  assert.equal(isBinaryRasterFile('DEM.TIFF'), true);
  assert.equal(isBinaryRasterFile('photo.png'), false);
  assert.equal(isTextRasterFile('terrain.asc'), true);
  assert.equal(isTextRasterFile('srtm.dem'), true);
  assert.equal(isRasterFile('dem.tif'), true);
  assert.equal(isSpatialFile('dem.tif'), true);
  assert.equal(isSpatialFile('terrain.asc'), true);
  assert.equal(normalizeLayerKey('Mount_Wuyi.TIFF'), 'mount_wuyi');
  assert.equal(normalizeLayerKey('terrain.asc'), 'terrain');
});

test('hybrid summarizeProject strips embedded raster bytes and viewportHealth avoids false empty error', async () => {
  const project = makeHybridProject();
  const rasterMeta = new Map([[1, { width: 32, height: 32, bands: 1 }]]);
  const adapter = new RustGisStudioAdapter({
    getProjectSnapshot: () => ({ project, revision: 1, epoch: 1, confirmed: true }),
    capabilities: { gp: true, raster: false, analysis: false, geolibre: false },
    gpTools: SAMPLE_GP_TOOLS,
    rasterMeta,
    runCommand: async () => ({}),
  });

  const ctx = await adapter.getContext();
  assert.doesNotMatch(ctx.summary, /SECRET_BASE64_RASTER_PAYLOAD_NEVER_LEAK/);
  const dem = ctx.state.layers[0];
  assert.equal(dem.kind, 'raster');
  assert.equal(dem.raster.width, 32);
  assert.equal(dem.raster.bands, 1);
  assert.equal(dem.raster.renderer, 'Stretch');
  assert.equal(ctx.state.layers[1].kind, 'vector');
  assert.equal(ctx.state.layers[1].featureCount, 4);

  // Raster-only map must never report no_visible_features
  const rasterOnlyMap = { projection: 'WebMercator', layers: [project.maps[0].layers[0]] };
  assert.equal(viewportHealth(rasterOnlyMap, { width: 800, height: 600 }), 'unknown');

  // Legend label extraction handles raster layer cleanly
  assert.deepEqual(extractLegendLabels([project.maps[0].layers[0]]), ['dem_wuyi']);
  assert.equal(rasterStyleSummary(project.maps[0].layers[0])?.fileName, 'dem_wuyi.tif');
});

test('dynamic gp.tools discovery, schema validation, and TellGIS silent mistake guards', () => {
  const project = makeHybridProject();

  // Two-stage discovery
  const list = searchGpTools(SAMPLE_GP_TOOLS, { query: 'terrain' }, project);
  assert.equal(list.found, true);
  assert.ok(list.tools.some((t) => t.id === 'contour'));

  const detail = searchGpTools(SAMPLE_GP_TOOLS, { toolId: 'contour' }, project);
  assert.equal(detail.found, true);
  assert.deepEqual(detail.tool.params[0].candidateLayers, ['dem_wuyi']);
  assert.deepEqual(detail.tool.params[2].choices, ['Lines', 'Polygons']);

  // Unknown GeoLibre tool gives clear boundary message
  assert.throws(
    () => validateGpRun('hillshade', { input: 'dem_wuyi' }, SAMPLE_GP_TOOLS, project, { geolibreAvailable: false }),
    /GeoLibre/,
  );

  // Wrong layer type (vector passed to RasterLayer) caught locally before WASM
  assert.throws(
    () => validateGpRun('contour', { input: 'zones', interval: 100 }, SAMPLE_GP_TOOLS, project),
    /RasterLayer/,
  );

  // Non-numeric field rejected for NumericField
  assert.throws(
    () => validateGpRun('idwInterpolation', { input: 'zones', field: 'name' }, SAMPLE_GP_TOOLS, project),
    /数值字段/,
  );

  // Case-insensitive Choice normalization
  const norm = validateGpRun('contour', { input: 'dem_wuyi', interval: 200, outputType: 'lines' }, SAMPLE_GP_TOOLS, project);
  assert.equal(norm.params.outputType, 'Lines');

  // TellGIS GIS102 warning on WebMercator buffer
  const preBuf = checkGpPreconditions('buffer', { input: 'zones', distance: 5 }, project);
  assert.ok(preBuf.some((f) => f.code === 'GIS102' && f.level === 'warning'));

  // TellGIS GIS104 blocking error on disjoint clip layers
  const preDisjoint = checkGpPreconditions('clip', { input: 'zones', clip: 'far_clip' }, project);
  assert.ok(preDisjoint.some((f) => f.code === 'GIS104' && f.level === 'error'));

  // TellGIS GIS404 warning on zonalStats with < 10 pixels
  const zonalLayer = {
    name: 'zones_elev',
    dataset: {
      fields: [{ name: 'name', ty: 'Text' }, { name: 'dem_count', ty: 'Integer' }],
      features: [{ attrs: [{ Text: 'A' }, { Int: 3 }] }],
    },
  };
  const postZonal = checkGpOutput('zonalStats', [zonalLayer]);
  assert.ok(postZonal.some((f) => f.code === 'GIS404' && f.level === 'warning'));

  // TellGIS GIS501 warning on raw count choropleth over unequal polygons
  const thematicFindings = checkThematicSilentMistakes(project.maps[0].layers[1], 'pop_est');
  assert.ok(thematicFindings.some((f) => f.code === 'GIS501' && f.level === 'warning'));
});

test('adapter guards vector tools on rasters, gates raster.* by capability, and runs style_dem_relief + StudioProgress', async () => {
  const project = makeHybridProject();
  const calls = [];
  let nextId = 10;
  const bridge = {
    capabilities: { gp: true, raster: false, analysis: false, geolibre: false },
    gpTools: SAMPLE_GP_TOOLS,
    rasterMeta: new Map([[1, { width: 32, height: 32, bands: 1 }]]),
    getProjectSnapshot: () => ({ project, revision: 1, epoch: 1, confirmed: true }),
    runCommand: async (command, params) => {
      calls.push([command, params]);
      if (command === 'layer.ramp') {
        const l = project.maps[0].layers.find((x) => x.name === params.layer);
        if (l?.raster?.style?.renderer?.Stretch) l.raster.style.renderer.Stretch.ramp = params.ramp;
        return null;
      }
      if (command === 'layer.blend') {
        const l = project.maps[0].layers.find((x) => x.name === params.layer);
        if (l) l.blend = params.mode;
        return null;
      }
      if (command === 'gp.run' && params.tool === 'textureShading') {
        const id = nextId++;
        project.maps[0].layers.unshift({
          id,
          name: params.params.output,
          visible: true,
          blend: 'Normal',
          dataset: { geometry_type: 'None', fields: [], features: [] },
          raster: { file_name: 'relief', style: { renderer: { Stretch: { band: 0, ramp: 'gray' } } } },
        });
        return { layers: [id], tables: [] };
      }
      if (command === 'gp.run' && params.tool === 'contour') {
        const id = nextId++;
        project.maps[0].layers.unshift({
          id,
          name: params.params.output,
          visible: true,
          dataset: { geometry_type: 'Polyline', fields: [{ name: 'ELEV', ty: 'Double' }], features: [{ attrs: [{ Float: 200 }] }] },
        });
        return { layer: id };
      }
      return {};
    },
    waitForProject: async (check) => {
      assert.ok(check(project));
    },
  };
  const adapter = new RustGisStudioAdapter(bridge);

  // 1. Vector-only tools rejected on raster layer (0 WASM calls)
  const badColor = await adapter.callTool('run_rustgis_command', { command: 'layer.color', params: { layer: 'dem_wuyi', color: '#ff0000' } });
  assert.equal(badColor.ok, false);
  assert.match(badColor.content, /栅格图层/);
  const badEdit = await adapter.callTool('edit_layer_style', { layer: 'dem_wuyi', color: '#ff0000' });
  assert.equal(badEdit.ok, false);
  assert.equal(calls.length, 0);

  // 2. raster.* blocked gracefully when bridge.capabilities.raster === false
  const blockedRaster = await adapter.callTool('run_rustgis_command', { command: 'raster.reliefPreset', params: { layer: 'dem_wuyi', preset: 'alpine' } });
  assert.equal(blockedRaster.ok, false);
  assert.match(blockedRaster.content, /style_dem_relief/);
  assert.equal(calls.length, 0);

  // 3. GIS104 blocks disjoint clip in run_geoprocessing before WASM
  const disjointClip = await adapter.callTool('run_geoprocessing', { tool: 'clip', params: { input: 'zones', clip: 'far_clip' } });
  assert.equal(disjointClip.ok, false);
  assert.match(disjointClip.content, /GIS104/);
  assert.equal(calls.length, 0);

  // 4. style_dem_relief runs full textureShading + Multiply + contour pipeline and satisfies StudioProgress color goal
  const ctxBefore = await adapter.getContext();
  const progress = new StudioProgress('给 dem_wuyi 换地形配色并叠加晕渲和等高线', ctxBefore);
  const res = await adapter.callTool('style_dem_relief', {
    layer: 'dem_wuyi',
    ramp: 'Terrain',
    shading: 'texture',
    contours: { interval: 250, outputType: 'Lines' },
  });
  assert.equal(res.ok, true);
  const parsed = JSON.parse(res.content);
  assert.equal(parsed.shadingMode, 'texture');
  assert.deepEqual(parsed.createdLayers, ['dem_wuyi_relief', 'dem_wuyi_contours']);
  assert.deepEqual(
    calls.map((c) => c[0]),
    ['layer.ramp', 'gp.run', 'layer.blend', 'layer.transparency', 'gp.run'],
  );

  const ctxAfter = await adapter.getContext();
  progress.observe(
    { id: 's1', name: 'style_dem_relief', args: { layer: 'dem_wuyi', ramp: 'Terrain' } },
    { callId: 's1', name: 'style_dem_relief', ok: true, content: res.content, commands: res.commands },
    ctxBefore.fingerprint,
  );
  assert.deepEqual(progress.missing(ctxAfter), []);

  // 5. Once bridge.capabilities.raster === true (Phase 2 WASM), raster.* unlocks natively
  bridge.capabilities.raster = true;
  const nativeRes = await adapter.callTool('run_rustgis_command', { command: 'raster.info', params: { layer: 'dem_wuyi' } });
  assert.equal(nativeRes.ok, true);

  // 6. Unified inspect_layer_data handles rasters via native raster.info + fallback snapshot, and requires field for vectors
  const inspectNative = await adapter.callTool('inspect_layer_data', { layer: 'dem_wuyi' });
  assert.equal(inspectNative.ok, true);
  assert.equal(JSON.parse(inspectNative.content).source, 'native');
  const inspectVecMissingField = await adapter.callTool('inspect_layer_data', { layer: 'zones' });
  assert.equal(inspectVecMissingField.ok, false);
  assert.match(inspectVecMissingField.content, /field/);

  bridge.capabilities.raster = false;
  const inspectFallback = await adapter.callTool('inspect_layer_data', { layer: 'dem_wuyi' });
  assert.equal(inspectFallback.ok, true);
  assert.equal(JSON.parse(inspectFallback.content).source, 'snapshot');

  // 7. style_dem_relief native raster.reliefPreset + stretch (rejects invalid preset name like 'terrain')
  bridge.capabilities.raster = true;
  const badPreset = await adapter.callTool('style_dem_relief', {
    layer: 'dem_wuyi',
    shading: 'native',
    reliefPreset: 'terrain',
  });
  assert.equal(badPreset.ok, false);
  assert.match(badPreset.content, /alpine/);

  calls.length = 0;
  const nativeRelief = await adapter.callTool('style_dem_relief', {
    layer: 'dem_wuyi',
    ramp: 'Terrain',
    shading: 'native',
    reliefPreset: 'alpine',
    stretch: { type: 'percentClip', low: 2, high: 2 },
  });
  assert.equal(nativeRelief.ok, true, nativeRelief.content);
  const parsedNative = JSON.parse(nativeRelief.content);
  assert.equal(parsedNative.shadingMode, 'native');
  assert.equal(parsedNative.reliefPreset, 'alpine');
  assert.deepEqual(calls.map((c) => c[0]), ['layer.ramp', 'raster.stretch', 'raster.reliefPreset']);
  assert.deepEqual(calls[1][1], { layer: 'dem_wuyi', type: 'percentClip', low: 2, high: 2 });
  assert.deepEqual(calls[2][1], { layer: 'dem_wuyi', preset: 'alpine' });
});

test('Phase 2 preflight specs match live-probed raster.* and analysis.* contracts', () => {
  // Alias normalization: method -> type on raster.stretch / raster.resampling, name -> preset on raster.reliefPreset
  assert.deepEqual(
    preflightNativeCommand('raster.stretch', { layer: 'dem', method: 'percentClip', low: 2, high: 2 }),
    { command: 'raster.stretch', params: { layer: 'dem', type: 'percentClip', low: 2, high: 2 } },
  );
  assert.deepEqual(
    preflightNativeCommand('raster.resampling', { layer: 'dem', method: 'bilinear' }),
    { command: 'raster.resampling', params: { layer: 'dem', type: 'bilinear' } },
  );
  assert.deepEqual(
    preflightNativeCommand('raster.reliefPreset', { layer: 'dem', name: 'alpine' }),
    { command: 'raster.reliefPreset', params: { layer: 'dem', preset: 'alpine' } },
  );
  assert.throws(() => preflightNativeCommand('raster.reliefPreset', { layer: 'dem', preset: 'terrain' }), /alpine/);
  assert.throws(() => preflightNativeCommand('raster.resampling', { layer: 'dem', type: 'cubic' }), /bilinear/);
  assert.throws(() => preflightNativeCommand('raster.symbology', { layer: 'dem', type: 'classified' }), /shadedRelief/);

  // analysis.* contracts
  assert.throws(() => preflightNativeCommand('analysis.interpolateLine', { layer: 'dem' }), /analysis\.\*/);
  assert.throws(() => preflightNativeCommand('analysis.viewshed', { layer: 'dem' }), /lon/);
  assert.deepEqual(
    preflightNativeCommand('analysis.viewshed', { layer: 'dem', lon: 116.16, lat: 39.84, height: 10 }),
    { command: 'analysis.viewshed', params: { layer: 'dem', lon: 116.16, lat: 39.84, height: 10 } },
  );
  assert.deepEqual(
    preflightNativeCommand('analysis.lineOfSight', { layer: 'dem', from: [116.05, 39.75], to: [116.25, 39.95] }),
    { command: 'analysis.lineOfSight', params: { layer: 'dem', from: [116.05, 39.75], to: [116.25, 39.95] } },
  );
  assert.deepEqual(
    preflightNativeCommand('raster.index', { layer: 'ms', index: 'ndvi', red: 1, nir: 4 }),
    { command: 'raster.index', params: { layer: 'ms', index: 'ndvi', red: 1, nir: 4 } },
  );
  assert.throws(() => preflightNativeCommand('raster.index', { layer: 'ms', index: 'bogus' }), /ndvi/);

  // Chinese synonym search (0 static prefix cost)
  assert.ok(searchCommandCatalog({ search: '视域' }).analysis?.some((l) => l.includes('analysis.viewshed')));
  assert.ok(searchCommandCatalog({ search: '通视' }).analysis?.some((l) => l.includes('analysis.lineOfSight')));
  assert.ok(searchCommandCatalog({ search: 'NDVI' }).raster?.some((l) => l.includes('raster.index')));
  assert.ok(searchCommandCatalog({ search: '晕渲' }).raster?.some((l) => l.includes('raster.reliefPreset')));
  assert.ok(searchGpTools(SAMPLE_GP_TOOLS, { query: '等高线' }).tools.some((t) => t.id === 'contour'));
  assert.ok(searchGpTools(SAMPLE_GP_TOOLS, { query: '分区统计' }).tools.some((t) => t.id === 'zonalStats'));
  assert.ok(searchGpTools(SAMPLE_GP_TOOLS, { query: '缓冲区' }).tools.some((t) => t.id === 'buffer'));

  // Compact catalog must not collapse raster or analysis namespaces
  const compact = renderCompactCommandCatalog();
  assert.match(compact, /- raster\.\*: .*index.*process/);
  assert.match(compact, /- analysis\.\*: .*viewshed.*lineOfSight.*suitability/);
});

test('runtime payload compressors shrink lineOfSight & raster.info and RustGisBridge isolates instance IDs', () => {
  // 100-point lineOfSight compressed to summary + <=8 sampled points
  const rawLos = {
    layer: 4,
    visible: false,
    profile: Array.from({ length: 100 }, (_, i) => ({
      distance: i * 280.5,
      elevation: 300 + Math.sin(i / 10) * 500,
      visible: i < 25,
    })),
  };
  const compactLos = compactLineOfSight(rawLos);
  assert.equal(compactLos.pointCount, 100);
  assert.equal(compactLos.visiblePoints, 25);
  assert.equal(compactLos.sampledProfile.length, 8);
  assert.equal(compactLos.firstBlockedDistance, Math.round(25 * 280.5));
  assert.ok(JSON.stringify(compactLos).length < JSON.stringify(rawLos).length * 0.3);

  // raster.info strips noisy drawnBounds/file/extentInCrs while keeping key metadata & band stats
  const compactInfo = compactRasterInfo({
    name: 'dem',
    crs: 'EPSG:4326',
    dataType: 'Float32',
    width: 32,
    height: 32,
    cellSizeText: '0.01 × 0.01°',
    extent: { west: 116, south: 39.68, east: 116.32, north: 40 },
    drawnBounds: { huge: 'omitted' },
    file: { format: 'GeoTIFF' },
    bands: [{ name: 'Band 1', min: 106.21609497, max: 2006.38818359, mean: 550.2161, stdDev: 444.8456, validPixels: 1024 }],
  });
  assert.equal(compactInfo.crs, 'EPSG:4326');
  assert.equal(compactInfo.bands[0].validPixels, 1024);
  assert.equal('drawnBounds' in compactInfo, false);

  // Two RustGisBridge instances generate distinct request ID prefixes
  const b1 = new RustGisBridge();
  const b2 = new RustGisBridge();
  assert.notEqual(b1.instanceId, b2.instanceId);
});
