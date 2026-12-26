import test from 'node:test';
import assert from 'node:assert/strict';
import { failureKind, describeFailure } from '../src/agent/diagnostics.ts';
import { auditPublicationState } from '../src/agent/adapters/publication.ts';
import { CARTOGRAPHIC_THEMES } from '../src/agent/adapters/cartographic-layout.ts';
import { fitTitleTypography, minimalGrid } from '../src/agent/adapters/sheet-grid.ts';
import { buildLayerMetadataCards } from '../src/agent/adapters/rustgis-studio-adapter.ts';
import { getCartographyCase, createEmptyRunRecord } from './cartography-cases.mjs';
import { verifyCartographyCase } from './cartography-checks.mjs';
import { classifyRunFailure, countRepeatedCommandQueries, redactText, sanitizeToolArgs } from './cartography-trace.mjs';
import { aggregateRuns, formatMarkdownReport } from './cartography-report.mjs';

const VALID_PNG = { validPng: true, width: 1753, height: 1240, bytes: 180000, sha256: 'abc' };

function makeLayout({ frames, texts = [] }) {
  return {
    name: 'Test A4',
    width: 297,
    height: 210,
    elements: [
      ...frames.map((f, i) => ({
        id: i + 1,
        name: f.name ?? (i === 0 ? 'Map Frame' : 'Locator'),
        x: f.x ?? (i === 0 ? 12 : 222),
        y: f.y ?? (i === 0 ? 24 : 24),
        w: f.w ?? (i === 0 ? 204 : 63),
        h: f.h ?? (i === 0 ? 174 : 45),
        kind: { MapFrame: { scale: f.scale ?? (i === 0 ? 50000000 : 180000000) } },
      })),
      ...texts.map((text, i) => ({
        id: 100 + i,
        name: `Text ${i}`,
        x: 12,
        y: 8 + i * 2,
        w: 10,
        h: 1,
        kind: { Text: { text } },
      })),
    ],
  };
}

test('diagnostics.ts classifies Batch 05 native errors and budget limits ahead of network', () => {
  assert.equal(failureKind('to is required: the position in the drawing order, 0 at the top'), 'arguments');
  assert.equal(failureKind('field requires create: true; ordinary class styling uses the renderer\'s existing field'), 'arguments');
  assert.equal(failureKind('only Unique Values and Graduated Colors have classes to style'), 'arguments');
  assert.equal(failureKind('network request aborted: session request limit reached (30)'), 'budget');
  assert.equal(failureKind('max_requests reached for turn'), 'budget');
  assert.equal(failureKind('HTTP 429 rate limit exceeded on network call'), 'rate_limit');
  assert.match(describeFailure('request limit reached', false), /上限/);
});

test('publication.ts auditPublicationState flags shared filtered locator and duplicate legend labels', () => {
  const layout = makeLayout({
    frames: [
      { name: 'Map Frame', scale: 50000000 },
      { name: 'Locator', scale: 180000000 },
    ],
  });
  const sharedFiltered = [
    { name: 'Countries', visible: true, definition_query: "continent = 'South America'", renderer: { Unique: { classes: [['Brazil', {}]] } } },
  ];
  const audit1 = auditPublicationState(layout, sharedFiltered);
  assert.equal(audit1.locatorSharesFilteredLayer, true);
  assert.ok(audit1.warnings.includes('locator_shares_filtered_layer'));

  const withWorldBase = [
    ...sharedFiltered,
    { name: 'World Locator', visible: true, renderer: { Single: {} } },
  ];
  const audit2 = auditPublicationState(layout, withWorldBase);
  assert.equal(audit2.locatorSharesFilteredLayer, false);

  const dupLayers = [
    {
      name: 'inspection-sites',
      visible: true,
      renderer: {
        Unique: {
          classes: [['a', {}], ['b', {}]],
          class_labels: { a: '无异常', b: '无异常' },
        },
      },
    },
  ];
  const audit3 = auditPublicationState(makeLayout({ frames: [{ scale: 10000 }] }), dupLayers);
  assert.deepEqual(audit3.duplicateLegendLabels, ['无异常']);
  assert.ok(audit3.warnings.includes('duplicate_legend_labels'));
});

test('Case A fails without unit/caveat and passes with quantitative renderer + unit + sample note', () => {
  const def = getCartographyCase('A');
  const snapBad = { active_map: 0, maps: [{ layers: [{ name: 'Countries', visible: true, renderer: { Single: {} } }] }] };
  const bad = verifyCartographyCase(def, snapBad, makeLayout({ frames: [{ scale: 1e8 }], texts: ['GDP'] }), { png: VALID_PNG });
  assert.equal(bad.pass, false);
  assert.ok(bad.hardFailures.some(f => f.code === 'missing_metric_renderer'));
  assert.ok(bad.hardFailures.some(f => f.code === 'missing_unit_note'));
  assert.ok(bad.hardFailures.some(f => f.code === 'missing_sample_caveat'));

  const snapOk = { active_map: 0, maps: [{ layers: [{ name: 'Countries', visible: true, renderer: { Proportional: { field: 'gdp_md' } } }] }] };
  const ok = verifyCartographyCase(def, snapOk, makeLayout({ frames: [{ scale: 1e8 }], texts: ['单位：百万美元', '样例数据，年份未注明'] }), { png: VALID_PNG });
  assert.equal(ok.pass, true);
});

test('Case B rejects duplicate MapFrame (inset)', () => {
  const def = getCartographyCase('B');
  const snap = { active_map: 0, maps: [{ layers: [{ name: 'Countries', visible: true, definition_query: "name = 'New Zealand'" }] }] };
  const bad = verifyCartographyCase(def, snap, makeLayout({ frames: [{ scale: 1e7 }, { scale: 1.2e7 }] }), { png: VALID_PNG });
  assert.equal(bad.pass, false);
  assert.ok(bad.hardFailures.some(f => f.code === 'unexpected_frame_count'));

  const ok = verifyCartographyCase(def, snap, makeLayout({ frames: [{ scale: 1e7 }] }), { png: VALID_PNG });
  assert.equal(ok.pass, true);
});

test('Case C rejects building above road and disabled road labels', () => {
  const def = getCartographyCase('C');
  const snapBad = {
    active_map: 0,
    maps: [{
      layers: [
        { name: 'buildings', visible: true },
        { name: 'roads', visible: true, labels: { enabled: false } },
      ],
    }],
  };
  const bad = verifyCartographyCase(def, snapBad, makeLayout({ frames: [{ scale: 7200 }] }), { png: VALID_PNG });
  assert.equal(bad.pass, false);
  assert.ok(bad.hardFailures.some(f => f.code === 'building_over_road'));
  assert.ok(bad.hardFailures.some(f => f.code === 'road_labels_disabled'));

  const snapOk = {
    active_map: 0,
    maps: [{
      layers: [
        { name: 'roads', visible: true, labels: { enabled: true } },
        { name: 'buildings', visible: true },
      ],
    }],
  };
  const ok = verifyCartographyCase(def, snapOk, makeLayout({ frames: [{ scale: 7200 }], texts: ['© OpenStreetMap contributors, ODbL'] }), { png: VALID_PNG });
  assert.equal(ok.pass, true);
});

test('Case D rejects duplicate 无异常 legend labels and zones above sites', () => {
  const def = getCartographyCase('D');
  const snapBad = {
    active_map: 0,
    maps: [{
      layers: [
        { name: 'management-zones', visible: true },
        { name: 'inspection-routes', visible: true },
        {
          name: 'inspection-sites',
          visible: true,
          renderer: { Unique: { classes: [['a', {}], ['b', {}]], class_labels: { a: '无异常', b: '无异常' } } },
        },
      ],
    }],
  };
  const bad = verifyCartographyCase(def, snapBad, makeLayout({ frames: [{ scale: 5000 }] }), { png: VALID_PNG });
  assert.equal(bad.pass, false);
  assert.ok(bad.hardFailures.some(f => f.code === 'duplicate_legend_labels'));
  assert.ok(bad.hardFailures.some(f => f.code === 'zones_over_sites'));
});

test('Case E catches shared South America filter and unrelated Africa legend from Batch 05', () => {
  const def = getCartographyCase('E');
  const layout = makeLayout({
    frames: [
      { name: 'Map Frame', scale: 53000000 },
      { name: 'Locator', scale: 149000000 },
    ],
  });
  const snapBad = {
    active_map: 0,
    maps: [{
      layers: [{
        name: 'Countries',
        visible: true,
        definition_query: "continent = 'South America'",
        renderer: { Unique: { classes: [['Africa', {}], ['Brazil', {}]] } },
      }],
    }],
  };
  const bad = verifyCartographyCase(def, snapBad, layout, { png: VALID_PNG });
  assert.equal(bad.pass, false);
  assert.ok(bad.hardFailures.some(f => f.code === 'locator_shares_filtered_layer'));
  assert.ok(bad.hardFailures.some(f => f.code === 'unrelated_continent_legend'));

  const snapNoLabels = {
    active_map: 0,
    maps: [{
      layers: [
        {
          name: 'South America',
          visible: true,
          definition_query: "continent = 'South America'",
          renderer: { Unique: { classes: [['Brazil', {}], ['Chile', {}], ['Argentina', {}]] } },
          labels: { enabled: false },
        },
        { name: 'World Locator', visible: true, renderer: { Single: {} }, labels: { enabled: false } },
      ],
    }],
  };
  const noLabels = verifyCartographyCase(def, snapNoLabels, layout, { png: VALID_PNG });
  assert.equal(noLabels.pass, false);
  assert.ok(noLabels.hardFailures.some(f => f.code === 'missing_country_labels'));

  const snapLocatorOnTop = {
    active_map: 0,
    maps: [{
      layers: [
        { name: 'WorldLocator', visible: true, renderer: { Single: {} }, labels: { enabled: true, field: 'name' } },
        {
          name: 'South America',
          visible: true,
          definition_query: "continent = 'South America'",
          renderer: { Unique: { classes: [['Brazil', {}], ['Chile', {}], ['Argentina', {}]] } },
          labels: { enabled: false },
        },
      ],
    }],
  };
  const locatorOnTop = verifyCartographyCase(def, snapLocatorOnTop, layout, { png: VALID_PNG });
  assert.equal(locatorOnTop.pass, false);
  assert.ok(locatorOnTop.hardFailures.some(f => f.code === 'locator_over_thematic'));
  assert.ok(locatorOnTop.hardFailures.some(f => f.code === 'missing_country_labels'));

  const snapOk = {
    active_map: 0,
    maps: [{
      layers: [
        {
          name: 'South America',
          visible: true,
          definition_query: "continent = 'South America'",
          renderer: { Unique: { classes: [['Brazil', {}], ['Chile', {}], ['Argentina', {}]] } },
          labels: { enabled: true, field: 'name' },
        },
        { name: 'World Locator', visible: true, renderer: { Single: {} } },
      ],
    }],
  };
  const ok = verifyCartographyCase(def, snapOk, layout, { png: VALID_PNG });
  assert.equal(ok.pass, true);
});

test('fitTitleTypography steps down font size to avoid CJK widow lines in narrow sidebar', () => {
  const shortFit = fitTitleTypography('南美洲分布图', 55, 19);
  assert.equal(shortFit.pt, 19);
  assert.equal(shortFit.hasWidow, false);

  const eightCharFit = fitTitleTypography('南美洲国家分布图', 55, 19);
  assert.equal(eightCharFit.hasWidow, false);
  assert.equal(eightCharFit.lines.length, 1);

  const gdpFit = fitTitleTypography('中国 / 日本 / 印度 GDP 对比（样例数据，年份未注明）', 55, 19);
  assert.ok(gdpFit.pt < 19, `expected stepped-down font size, got ${gdpFit.pt}`);
  assert.equal(gdpFit.hasWidow, false, `unexpected widow line: ${JSON.stringify(gdpFit.lines)}`);

  const saFit = fitTitleTypography('南美洲国家分布图——巴西·智利·阿根廷', 55, 19);
  assert.ok(saFit.pt < 19, `expected stepped-down font size, got ${saFit.pt}`);
  assert.equal(saFit.hasWidow, false, `unexpected widow line: ${JSON.stringify(saFit.lines)}`);
});

test('auditPublicationState detects locatorOverThematic, activeSelection, englishOtherLabel, and labelLeakRisk', () => {
  const layout = makeLayout({
    frames: [
      { name: 'Map Frame', scale: 53000000 },
      { name: 'Locator', scale: 180000000 },
    ],
  });
  const layers = [
    { name: 'WorldLocator', visible: true, renderer: { Single: {} }, selection: [1, 2] },
    {
      name: 'SouthAmerica',
      visible: true,
      definition_query: "continent = 'South America'",
      renderer: { Unique: { classes: [['Brazil', {}]], other_label: '<all other values>' } },
      labels: { enabled: true },
    },
  ];
  const audit = auditPublicationState(layout, layers, { english: false });
  assert.equal(audit.locatorOverThematic, true);
  assert.equal(audit.locatorLayerName, 'WorldLocator');
  assert.deepEqual(audit.activeSelectionLayers, ['WorldLocator']);
  assert.equal(audit.hasEnglishDefaultOtherLabel, true);
  assert.equal(audit.locatorLabelLeakRisk, true);
  assert.ok(audit.warnings.includes('locator_over_thematic'));
  assert.ok(audit.warnings.includes('active_selection_visible'));
  assert.ok(audit.warnings.includes('english_default_other_label'));
  assert.ok(audit.warnings.includes('locator_label_leak_risk'));
});

test('editorial-vivid theme and V1 editorial benchmark case satisfy contracts', () => {
  const theme = CARTOGRAPHIC_THEMES['editorial-vivid'];
  assert.ok(theme);
  assert.equal(theme.defaultFill, '#1F5C7A');
  assert.equal(theme.accentFill, '#C9362B');
  assert.equal(theme.mutedFill, '#D8DEE6');
  assert.equal(theme.graticule, false);

  const v1 = getCartographyCase('V1');
  assert.equal(v1.initialState.files[0], 'public/data/uc-davis.geojson');
  const snapOk = {
    active_map: 0,
    maps: [{
      layers: [
        { name: 'roads', visible: true, labels: { enabled: true } },
        { name: 'buildings', visible: true },
      ],
    }],
  };
  const ok = verifyCartographyCase(v1, snapOk, makeLayout({ frames: [{ scale: 7200 }], texts: ['© OpenStreetMap contributors, ODbL'] }), { png: VALID_PNG });
  assert.equal(ok.pass, true);
});

test('buildLayerMetadataCards extracts label/metric candidates and filter status', () => {
  const cards = buildLayerMetadataCards([
    {
      name: 'Countries',
      geometryType: 'MultiPolygon',
      definitionQuery: "continent = 'South America'",
      fields: ['name:Text', 'continent:Text', 'gdp_md:Float64', 'pop_est:Int64'],
    },
  ]);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].geometry, 'MultiPolygon');
  assert.equal(cards[0].hasDefinitionQuery, true);
  assert.ok(cards[0].labelFieldCandidates.includes('name'));
  assert.ok(cards[0].metricFieldCandidates.includes('gdp_md'));
});

test('cartography-trace redacts secrets and aggregates report accurately', () => {
  const fakeKey = 'oc_sk_exampleSecretValue123456';
  assert.equal(redactText(`Authorization: Bearer ${fakeKey}`), 'Authorization: [REDACTED]');
  const sanitized = sanitizeToolArgs({
    apiKey: fakeKey,
    path: 'C:\\Users\\alice\\secret.geojson',
    features: Array.from({ length: 20 }, (_, i) => ({ id: i })),
  });
  assert.equal(sanitized.apiKey, '[REDACTED]');
  assert.equal(sanitized.path, '[LOCAL_PATH]');
  assert.deepEqual(sanitized.features, { _geojsonFeatures: 20 });

  const run1 = {
    ...createEmptyRunRecord({ caseId: 'E', variant: 'baseline', model: 'deepseek-v4.1-flash', runIndex: 1, sessionId: 's1' }),
    pass: false,
    requests: 16,
    failureKind: 'content_error',
    toolCalls: [{ name: 'list_engine_commands' }, { name: 'list_engine_commands' }, { name: 'list_engine_commands' }],
  };
  assert.equal(countRepeatedCommandQueries(run1.toolCalls), 2);
  assert.equal(classifyRunFailure({ pass: false, errors: ['max requests reached'], hardFailures: [] }), 'budget_exhausted');

  const run2 = {
    ...createEmptyRunRecord({ caseId: 'E', variant: 'baseline', model: 'deepseek-v4.1-flash', runIndex: 2, sessionId: 's2' }),
    pass: true,
    requests: 12,
    toolCalls: [{ name: 'list_engine_commands' }],
  };
  const rows = aggregateRuns([run1, run2], { s1: { visualScore: 42 }, s2: { visualScore: 60 } });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].passRate, '1/2');
  assert.equal(rows[0].visualMedian, 51);
  assert.equal(rows[0].visualRange, '42–60');
  assert.equal(rows[0].repeatedCmdQueriesAvg, 1);
  const md = formatMarkdownReport(rows);
  assert.match(md, /1\/2/);
  assert.match(md, /42–60/);
});

test('minimalGrid tightens oversized native legend box and applies dual-theme contrast', () => {
  const baseElements = [
    { id: 1, name: 'Map Frame', x: 10, y: 20, w: 277, h: 170, kind: { MapFrame: {} } },
    { id: 2, name: 'Title', x: 10, y: 8, w: 277, h: 12, kind: { Text: { text: 'UC Davis 校园双轴导览图' } } },
    { id: 3, name: 'Legend Box', x: 15, y: 120, w: 64, h: 68, kind: { Rect: {} } },
    { id: 4, name: 'Legend', x: 19, y: 124, w: 56, h: 60, kind: { Legend: { title: '图例' } } },
    { id: 5, name: 'Scale Box', x: 210, y: 170, w: 65, h: 19, kind: { Rect: {} } },
    { id: 6, name: 'Scale Bar', x: 214, y: 173, w: 44, h: 8, kind: { ScaleBar: {} } },
    { id: 7, name: 'Scale', x: 214, y: 181, w: 44, h: 4.5, kind: { Text: { text: '1:8,000' } } },
    { id: 8, name: 'North Arrow', x: 262, y: 171, w: 11, h: 16, kind: { NorthArrow: {} } },
  ];
  const labels = ['Hutchison Drive', 'California Avenue', 'Other paths', 'Buildings'];

  const light = minimalGrid(baseElements, labels, false);
  const lightBox = light.get(3);
  const lightLegend = light.get(4);
  const lightArrow = light.get(8);
  assert.ok(lightBox && lightBox.h < 45, `expected tight legend box height < 45mm, got ${lightBox?.h}`);
  assert.equal(lightBox.stroke, '#CBD5E1');
  assert.equal(lightLegend.color, '#1E293B');
  assert.equal(lightArrow.color, '#1E293B');

  const dark = minimalGrid(baseElements, labels, true);
  assert.equal(dark.get(3)?.fill, '#0F172AE0');
  assert.equal(dark.get(3)?.stroke, '#334155');
  assert.equal(dark.get(4)?.color, '#F1F5F9');
  assert.equal(dark.get(8)?.color, '#F1F5F9');
});

test('auditPublicationState flags raw snake_case field names leaking into legend', () => {
  const layout = makeLayout({ frames: [{ scale: 59000000 }] });
  const leaky = auditPublicationState(layout, [
    { name: 'gdp_md', visible: true, renderer: { Single: {} } },
  ]);
  assert.deepEqual(leaky.rawFieldNamesInLegend, ['gdp_md']);
  assert.ok(leaky.warnings.includes('raw_field_name_in_legend'));

  const clean = auditPublicationState(layout, [
    { name: '亚洲各国 GDP（百万美元）', visible: true, renderer: { Single: {} } },
  ]);
  assert.deepEqual(clean.rawFieldNamesInLegend, []);
  assert.ok(!clean.warnings.includes('raw_field_name_in_legend'));
});
