import {createServer} from 'vite';
import {mkdir,readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {launch} from './helpers.mjs';

await mkdir('.verification', { recursive: true });

// Real-WASM contract matrix: verifies getContext()/summarizeProject()/inspect_layer_data/publish_map
// never throw across built-in RustGIS samples and every renderer type, and checks CustomSelect UI.
const server = await createServer({ server: { host: '127.0.0.1', port: 5352, hmr: false, watch: null } });
await server.listen();
const { browser, page, errors } = await launch({ width: 1440, height: 960 });

try {
  await page.route('**/*', route => route.request().url().startsWith(server.resolvedUrls.local[0]) ? route.continue() : route.abort());
  await page.goto(server.resolvedUrls.local[0] + '#/studio', { waitUntil: 'domcontentloaded', timeout: 60000 });

  // 1. Verify CustomSelect replaces native <select> in Agent work-mode & visual-review controls inside Settings modal
  await page.getByRole('button', { name: '设置', exact: true }).click();
  assert.equal(await page.locator('.studio-modal-review-section select').count(), 0, 'no native <select> in review section');
  const modeBtn = page.getByRole('button', { name: '工作模式', exact: true });
  await modeBtn.click();
  await page.getByRole('option', { name: /精修/ }).click();
  assert.equal((await modeBtn.textContent())?.trim(), '精修');
  await modeBtn.click();
  await page.getByRole('option', { name: /标准/ }).click();

  const visionBtn = page.getByRole('button', { name: '视觉模型', exact: true });
  assert.ok(await visionBtn.isVisible(), 'CustomSelect visual model trigger should be visible');
  await page.getByRole('button', { name: '关闭', exact: true }).click();

  // 2. Open real RustGIS WASM engine and exercise countries sample across all renderer types
  await page.getByRole('button', { name: '打开 RustGIS 画布', exact: true }).click();
  await page.locator('.studio-canvas-float-bar button:not([disabled])', { hasText: '导出工程' }).waitFor({ timeout: 60000 });

  const downloads = [];
  page.on('download', dl => downloads.push(dl));

  const report = await page.evaluate(async () => {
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

    await tool('load_sample_or_geojson', { kind: 'sample', name: 'countries' });
    const ctxSingle = await adapter.getContext();
    const layer = ctxSingle.state.layers[0];
    const fields = layer.fields.map(f => {
      const [name, ty] = f.split(':');
      return { name, ty };
    });
    const textField = fields.find(f => /text|str/i.test(f.ty))?.name;
    const numField = fields.find(f => /int|float|double|num/i.test(f.ty))?.name;

    // Unfamiliar non-sensitive fields must return bounded samples / stats without allowlist maintenance
    const textInspect = textField ? await tool('inspect_layer_data', { layer: layer.name, field: textField }) : null;
    const numInspect = numField ? await tool('inspect_layer_data', { layer: layer.name, field: numField }) : null;

    // Exercise Unique renderer -> getContext()
    if (textField) {
      await tool('run_rustgis_command', { command: 'layer.symbology', params: { layer: layer.name, type: 'unique', field: textField } });
    }
    const ctxUnique = await adapter.getContext();

    // Exercise Graduated renderer -> getContext() (must not crash when classes is numeric!)
    if (numField) {
      await tool('apply_thematic_map', { layer: layer.name, field: numField, classes: 5, method: 'naturalBreaks', ramp: 'YlGnBu' });
    }
    const ctxGraduated = await adapter.getContext();

    // Exercise Proportional renderer -> getContext()
    let proportionalSummary = null;
    if (numField) {
      const propRes = await adapter.callTool('run_rustgis_command', { command: 'layer.symbology', params: { layer: layer.name, type: 'proportional', field: numField } });
      const ctxProp = await adapter.getContext();
      proportionalSummary = { ok: propRes.ok, renderer: ctxProp.state.layers[0]?.renderer };
    }

    // Back to Graduated + Equal Earth + publish_map + inspect_layout
    if (numField) {
      await tool('apply_thematic_map', { layer: layer.name, field: numField, classes: 4, method: 'quantile', ramp: 'OrRd' });
    }
    await tool('run_rustgis_command', { command: 'map.projection', params: { type: 'equalEarth' } });
    const pub = await tool('publish_map', {
      name: 'Countries_Matrix',
      title: 'World Countries Thematic Test',
      locator: 'none',
      language: 'en',
      sources: 'RustGIS Built-in Countries Sample',
    });
    const layoutCheck = await tool('inspect_layout', { layout: 'Countries_Matrix' });

    // 3. Exercise native layer.diagram (bar chart) for Asian countries GDP comparison + export PNG
    await tool('run_rustgis_command', { command: 'map.projection', params: { type: 'mercator' } });
    await tool('run_rustgis_command', { command: 'map.basemap', params: { name: 'blank', color: '#eef2f6' } });
    await tool('run_rustgis_command', { command: 'layer.symbology', params: { layer: layer.name, type: 'single' } });
    await tool('edit_layer_style', { layer: layer.name, outline: '#F8FAFC', width: 0.55 });
    await tool('run_rustgis_command', { command: 'layer.definitionQuery', params: { layer: layer.name, where: "continent = 'Asia'" } });
    await tool('apply_thematic_map', {layer:layer.name, field:'gdp_md', classes:5, method:'quantile', ramp:'YlGnBu'});
    await tool('publish_map', {name:'Asia_Graduated', title:'亚洲 GDP 分级设色', style:'minimal',
      extent:[26,-11,150,56], legendTitle:'GDP（百万美元）', showLayerNames:false});
    const graduated = await tool('inspect_layout',{layout:'Asia_Graduated'});
    await tool('run_rustgis_command',{command:'layout.export',params:{layout:'Asia_Graduated',path:'asia-graduated.png',dpi:150}});
    await tool('run_rustgis_command', { command:'layer.symbology', params:{layer:layer.name,type:'single'} });
    await tool('edit_layer_style', { layer:layer.name, color:'#DCE8EE', outline:'#74899A', width:0.35 });
    const diagramRes = await adapter.callTool('run_rustgis_command', {
      command: 'layer.diagram',
      params: {
        layer: layer.name,
        kind: 'bar',
        fields: ['gdp_md'],
        labels: 'none',
      },
    });
    await tool('publish_map', {name:'Asia_Inside',title:'亚洲 GDP',surrounds:'inside',extent:[26,-11,150,56]});
    const insideCheck = await tool('inspect_layout',{layout:'Asia_Inside'});
    const pubBar = await tool('publish_map', {
      name: 'Asia_GDP_Bar',
      title: '亚洲主要国家 GDP 柱状图对比',
      extent: [26, -11, 150, 56],
      surrounds: 'outside',
      legendTitle: 'GDP（百万美元）',
      showLayerNames: false,
    });
    const { focusExtent } = await import('/src/agent/adapters/rustgis-layer-data.ts');
    const filteredCountries = bridge.getProjectSnapshot().project?.maps?.[0]?.layers?.[0];
    const japanExtent = filteredCountries ? focusExtent(filteredCountries, { field: 'name', value: 'Japan' }) : null;
    let filteredOutRejected = false;
    try {
      if (filteredCountries) focusExtent(filteredCountries, { field: 'name', value: 'Brazil' });
    } catch {
      filteredOutRejected = true;
    }
    const barCheck = await tool('inspect_layout', { layout: 'Asia_GDP_Bar' });
    await tool('run_rustgis_command', { command: 'layout.export', params: { layout: 'Asia_GDP_Bar', path: 'asia-gdp-bar.png', dpi: 150 } });

    // 4. Exercise new `minimal` (no-sidebar / floating legend) style & verify `editorial` clears scale bar overMap
    const pubMinimal = await tool('publish_map', {
      name: 'Asia_GDP_Minimal',
      title: '亚洲主要国家 GDP 分布（极简大图）',
      style: 'minimal',
      extent: [26, -11, 150, 56],
      legendTitle: 'GDP（百万美元）',
      showLayerNames: false,
    });
    const minimalCheck = await tool('inspect_layout', { layout: 'Asia_GDP_Minimal' });
    await tool('run_rustgis_command', { command: 'layout.export', params: { layout: 'Asia_GDP_Minimal', path: 'asia-gdp-minimal.png', dpi: 150 } });

    await tool('publish_map', {
      name: 'Asia_GDP_Editorial',
      title: '亚洲主要国家 GDP（Editorial）',
      style: 'editorial',
      extent: [26, -11, 150, 56],
      legendTitle: 'GDP（百万美元）',
      showLayerNames: false,
    });
    const editorialCheck = await tool('inspect_layout', { layout: 'Asia_GDP_Editorial' });

    return {
      layerName: layer.name,
      textField,
      numField,
      textSamples: textInspect?.samples?.length ?? 0,
      numStats: numInspect?.stats ?? null,
      singleRenderer: ctxSingle.state.layers[0]?.renderer,
      uniqueRenderer: ctxUnique.state.layers[0]?.renderer,
      graduatedRenderer: ctxGraduated.state.layers[0]?.renderer,
      proportionalSummary,
      graduatedLayout:{outside:graduated.outside,review:graduated.review},
      diagramOk: diagramRes.ok,
      diagramContent: diagramRes.content.slice(0, 180),
      barRanking: pubBar.ranking ?? null,
      filteredFocusOk: Array.isArray(japanExtent) && japanExtent.length === 4,
      filteredOutRejected,
      insideLayout:{outside:insideCheck.outside,review:insideCheck.review},
      barLayout: { outside: barCheck.outside, review: barCheck.review, overMap: barCheck.overMap, elements: pubBar.elements?.length },
      minimalLayout: {
        outside: minimalCheck.outside,
        review: minimalCheck.review,
        mainFrame: minimalCheck.boxes.find(b => b.kind === 'MapFrame'),
        elements: pubMinimal.elements?.length,
      },
      editorialLayout: { outside: editorialCheck.outside, review: editorialCheck.review, overMap: editorialCheck.overMap },
      layout: { outside: layoutCheck.outside, review: layoutCheck.review, overMap: layoutCheck.overMap, elements: pub.elements?.length },
    };
  });

  for (let i = 0; downloads.length < 3 && i < 150; i++) await page.waitForTimeout(100);
  assert.deepEqual(report.graduatedLayout,{outside:[],review:[]});
  for (const name of ['asia-graduated.png','asia-gdp-bar.png','asia-gdp-minimal.png']) {
    const download = downloads.find(d=>d.suggestedFilename()===name);
    assert.ok(download, 'missing '+name);
    const path = '.verification/'+name;
    await download.saveAs(path);
    assert.equal((await readFile(path)).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
  }

  console.log('WASM Contract Matrix:', JSON.stringify(report, null, 2));
  assert.deepEqual(errors, [], 'zero console/page errors');
  assert.ok(report.textSamples > 0, 'unfamiliar text field returns bounded samples');
  assert.ok(report.numStats && report.numStats.distinctCount > 1, 'numeric field returns aggregate stats');
  assert.equal(report.singleRenderer?.type, 'Single');
  assert.equal(report.uniqueRenderer?.type, 'Unique');
  assert.equal(report.graduatedRenderer?.type, 'Graduated');
  assert.equal(report.diagramOk, true, 'layer.diagram bar chart must succeed');
  assert.deepEqual(report.barRanking, { metricField: 'gdp_md', labelField: 'name', topCount: 5, bottomCount: 5 });
  assert.equal(report.filteredFocusOk, true, 'focusExtent must work on definition_query filtered layer');
  assert.equal(report.filteredOutRejected, true, 'focusExtent must reject features excluded by definition_query');
  assert.deepEqual(report.insideLayout,{outside:[],review:[]});
  assert.deepEqual(report.barLayout.overMap, []);
  assert.deepEqual(report.barLayout.outside, []);
  assert.deepEqual(report.barLayout.review, []);
  assert.deepEqual(report.minimalLayout.outside, []);
  assert.deepEqual(report.minimalLayout.review, []);
  assert.ok(report.minimalLayout.mainFrame && report.minimalLayout.mainFrame.w >= 275 && report.minimalLayout.mainFrame.h >= 170, 'minimal style expands main map frame');
  assert.deepEqual(report.editorialLayout.outside, []);
  assert.deepEqual(report.editorialLayout.review, []);
  assert.deepEqual(report.editorialLayout.overMap, [], 'editorial style must clear scale bar overMap');
  assert.deepEqual(report.layout.outside, []);
  assert.deepEqual(report.layout.review, []);
  assert.deepEqual(report.layout.overMap, []);
  console.log('Real-WASM Contract Matrix PASSED');
} finally {
  await browser.close();
  await server.close();
}
