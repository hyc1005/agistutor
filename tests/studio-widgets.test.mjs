import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFeatureCompare,
  buildStudioRanking,
  computeUnionExtent,
  extractLayerFeatureProfiles,
  friendlyFieldLabel,
  sqlWhereEquals,
  sqlWhereIn,
} from '../src/agent/adapters/rustgis-layer-data.ts';
import {
  buildSpatialSteps,
  summarizeSpatialChain,
} from '../src/agent/studio-progress.ts';

function makeSampleLayer(overrides = {}) {
  return {
    id: 1,
    name: 'Countries',
    visible: true,
    transparency: 0,
    renderer: {
      Graduated: {
        field: 'gdp_md',
        classes: 5,
        ramp: 'YlGnBu',
      },
    },
    dataset: {
      geometry_type: 'Polygon',
      fields: [
        { name: 'name', ty: 'Text' },
        { name: 'continent', ty: 'Text' },
        { name: 'gdp_md', ty: 'Float' },
        { name: 'pop_est', ty: 'Int' },
        { name: 'email', ty: 'Text' },
      ],
      features: [
        {
          attrs: [{ Text: 'China' }, { Text: 'Asia' }, { Float: 14342903 }, { Int: 1397715000 }, { Text: 'x@test.com' }],
          geometry: { Polygon: [[[{ x: 73, y: 18 }, { x: 135, y: 18 }, { x: 135, y: 53 }, { x: 73, y: 53 }]]] },
        },
        {
          attrs: [{ Text: 'United States' }, { Text: 'North America' }, { Float: 21433226 }, { Int: 328239523 }, { Text: 'y@test.com' }],
          geometry: { Polygon: [[[{ x: -125, y: 24 }, { x: -66, y: 24 }, { x: -66, y: 49 }, { x: -125, y: 49 }]]] },
        },
        {
          attrs: [{ Text: 'Japan' }, { Text: 'Asia' }, { Float: 5081770 }, { Int: 126264931 }, { Text: 'z@test.com' }],
          geometry: { Polygon: [[[{ x: 129, y: 31 }, { x: 146, y: 31 }, { x: 146, y: 46 }, { x: 129, y: 46 }]]] },
        },
        {
          attrs: [{ Text: 'Germany' }, { Text: 'Europe' }, { Float: 3861123 }, { Int: 83132799 }, { Text: 'w@test.com' }],
          geometry: { Polygon: [[[{ x: 6, y: 47 }, { x: 15, y: 47 }, { x: 15, y: 55 }, { x: 6, y: 55 }]]] },
        },
      ],
    },
    ...overrides,
  };
}

test('buildStudioRanking computes full sorted entries, ratios, and friendly labels', () => {
  const layer = makeSampleLayer();
  const ranking = buildStudioRanking([layer], { language: 'zh' });
  assert.ok(ranking);
  assert.equal(ranking.layer, 'Countries');
  assert.equal(ranking.metricField, 'gdp_md');
  assert.equal(ranking.metricLabel, 'GDP（百万美元）');
  assert.equal(ranking.entries.length, 4);
  assert.equal(ranking.entries[0].label, 'United States');
  assert.equal(ranking.entries[0].rank, 1);
  assert.equal(ranking.entries[0].ratio, 1);
  assert.equal(ranking.entries[1].label, 'China');
  assert.ok(ranking.entries[1].ratio > 0.6 && ranking.entries[1].ratio < 0.7);
  assert.equal(friendlyFieldLabel('pop_est'), '估算人口');
});

test('extractLayerFeatureProfiles sanitizes sensitive fields and builds compare model', () => {
  const layer = makeSampleLayer();
  const profiles = extractLayerFeatureProfiles(layer, { language: 'zh' });
  assert.equal(profiles.length, 4);
  // Sorted by primaryMetric descending -> United States first, China second
  assert.equal(profiles[0].keyValue, 'United States');
  assert.equal(profiles[1].keyValue, 'China');
  assert.equal(profiles[1].subtitle, 'Asia');
  assert.equal(profiles[1].primaryMetric?.field, 'gdp_md');
  assert.equal(profiles[1].primaryMetric?.rank, 2);
  // Sensitive email field must never leak into attributes
  assert.equal(profiles[0].attributes.some((a) => a.field === 'email'), false);
  assert.ok(profiles[1].extent && profiles[1].extent.length === 4);

  const cmp = buildFeatureCompare(profiles, 'China', 'United States');
  assert.ok(cmp);
  assert.equal(cmp.rows.length, 2);
  assert.equal(cmp.rows[0].field, 'gdp_md');
  assert.ok(cmp.rows[0].diff > 0);
  assert.ok(cmp.rows[0].diffPct !== null && cmp.rows[0].diffPct > 40);

  const union = computeUnionExtent([profiles[1].extent, profiles[2].extent]);
  assert.ok(union);
  assert.ok(union[0] < 73 && union[2] > 146);
});

test('SQL where helpers safely escape quotes and identifiers', () => {
  assert.equal(sqlWhereEquals('name', "Cote d'Ivoire"), "name = 'Cote d''Ivoire'");
  assert.equal(sqlWhereIn('name', ['China', 'Japan']), "name IN ('China', 'Japan')");
  assert.equal(sqlWhereEquals('admin name', 'Beijing'), '"admin name" = \'Beijing\'');
});

test('buildSpatialSteps produces Felt-style human-readable steps with SQL and teaching notes', () => {
  const now = Date.now();
  const items = [
    {
      id: 't1',
      toolTrace: {
        callId: 'c1',
        name: 'load_sample_or_geojson',
        args: { kind: 'sample', name: 'countries' },
        status: 'ok',
        commands: ['layer.addSample'],
        startedAt: now,
        finishedAt: now + 120,
      },
    },
    {
      id: 't2',
      toolTrace: {
        callId: 'c2',
        name: 'apply_thematic_map',
        args: { layer: 'Countries', field: 'gdp_md', classes: 5, method: 'naturalBreaks', ramp: 'YlGnBu' },
        status: 'ok',
        commands: ['layer.symbology'],
        startedAt: now + 120,
        finishedAt: now + 350,
      },
    },
    {
      id: 't3',
      toolTrace: {
        callId: 'c3',
        name: 'run_rustgis_command',
        args: { command: 'layer.definitionQuery', params: { layer: 'Countries', where: "continent = 'Asia'" } },
        status: 'ok',
        commands: ['layer.definitionQuery'],
        startedAt: now + 350,
        finishedAt: now + 420,
      },
    },
  ];
  const steps = buildSpatialSteps(items);
  assert.equal(steps.length, 3);
  assert.equal(steps[0].kind, 'data');
  assert.match(steps[0].title, /countries/);
  assert.equal(steps[1].kind, 'symbology');
  assert.match(steps[1].title, /gdp_md/);
  assert.ok(steps[1].teachingNote && steps[1].teachingNote.includes('自然断点法'));
  assert.equal(steps[2].kind, 'filter');
  assert.equal(steps[2].sqlWhere, "continent = 'Asia'");

  const chain = summarizeSpatialChain(steps);
  assert.match(chain, /→/);
  assert.match(chain, /gdp_md/);

  // Special characters in highlight_features SQL must be safely escaped
  const escapedSteps = buildSpatialSteps([
    {
      id: 't4',
      toolTrace: {
        callId: 'c4',
        name: 'highlight_features',
        args: { layer: 'Countries', field: 'admin name', value: "Cote d'Ivoire" },
        status: 'ok',
        commands: ['layer.classStyle'],
        startedAt: now,
        finishedAt: now + 50,
      },
    },
  ]);
  assert.equal(escapedSteps[0].sqlWhere, '"admin name" = \'Cote d\'\'Ivoire\'');
});
