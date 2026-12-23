import test from 'node:test';
import assert from 'node:assert/strict';
import { lookupEpsg } from '../src/agent/gis-blocks/epsg/dictionary.ts';
import { matchEpsgInProse } from '../src/agent/gis-blocks/epsg/matcher.ts';
import { markdownToPlainText } from '../src/agent/ui/reply-actions.ts';

test('lookupEpsg returns authoritative entries for core geographic, Web Mercator, Gauss-Kruger, UTM, and equal-area CRS', () => {
  const wgs84 = lookupEpsg(4326);
  assert.ok(wgs84);
  assert.equal(wgs84.canonical, 'EPSG:4326');
  assert.equal(wgs84.kind, 'geographic');
  assert.equal(wgs84.areaCalculation, 'no');
  assert.match(wgs84.unit, /度/);
  assert.equal(wgs84.evidenceTier, 'local-authoritative');

  const cgcs = lookupEpsg(4490);
  assert.ok(cgcs);
  assert.equal(cgcs.kind, 'geographic');
  assert.equal(cgcs.areaCalculation, 'no');

  const webMerc = lookupEpsg(3857);
  assert.ok(webMerc);
  assert.equal(webMerc.kind, 'projected');
  assert.equal(webMerc.areaCalculation, 'no');
  assert.match(webMerc.unit, /米/);

  const equalArea = lookupEpsg(6933);
  assert.ok(equalArea);
  assert.equal(equalArea.areaCalculation, 'direct');

  const equalEarth = lookupEpsg(8857);
  assert.ok(equalEarth);
  assert.equal(equalEarth.areaCalculation, 'direct');

  const gk39 = lookupEpsg(4527);
  assert.ok(gk39);
  assert.equal(gk39.kind, 'projected');
  assert.equal(gk39.areaCalculation, 'caution');
  assert.match(gk39.scope, /117°E/);

  const utm50n = lookupEpsg(32650);
  assert.ok(utm50n);
  assert.equal(utm50n.canonical, 'EPSG:32650');
  assert.equal(utm50n.name, 'WGS 84 / UTM zone 50N');
  assert.equal(utm50n.areaCalculation, 'caution');
  assert.match(utm50n.scope, /117°E/);

  const utm56s = lookupEpsg(32756);
  assert.ok(utm56s);
  assert.equal(utm56s.name, 'WGS 84 / UTM zone 56S');
  assert.match(utm56s.scope, /南半球/);
});

test('lookupEpsg strictly returns null for unknown, out-of-range, or non-EPSG codes without fabricating data', () => {
  assert.equal(lookupEpsg(99999), null);
  assert.equal(lookupEpsg(1234), null);
  assert.equal(lookupEpsg(32600), null);
  assert.equal(lookupEpsg(32661), null);
  assert.equal(lookupEpsg(32761), null);
  assert.equal(lookupEpsg(102025), null); // ESRI code, not EPSG
  assert.equal(lookupEpsg(0), null);
  assert.equal(lookupEpsg(-4326), null);
  assert.equal(lookupEpsg(Number.NaN), null);
});

test('matchEpsgInProse detects verified EPSG tokens and falls back for unknown or malformed tokens', () => {
  const prose =
    '可将 EPSG:4326 与 epsg：4490 重投影到 EPSG: 32650，但忽略 MY_EPSG:4326、EPSG:432600 和未收录的 EPSG:99999。';
  const matches = matchEpsgInProse(prose);
  assert.equal(matches.length, 3);
  assert.deepEqual(
    matches.map((m) => ({ key: m.key, rawText: m.rawText, slice: prose.slice(m.start, m.end) })),
    [
      { key: 'EPSG:4326', rawText: 'EPSG:4326', slice: 'EPSG:4326' },
      { key: 'EPSG:4490', rawText: 'epsg：4490', slice: 'epsg：4490' },
      { key: 'EPSG:32650', rawText: 'EPSG: 32650', slice: 'EPSG: 32650' },
    ],
  );
});

test('markdownToPlainText preserves EPSG codes verbatim across prose, inline code, and fenced code blocks', () => {
  const md = [
    '## 坐标系核对',
    '',
    '原始图层为 EPSG:4326，底图为 EPSG:3857，未知编号 EPSG:99999 保持原样。',
    '',
    '行内代码 `EPSG:4527`：',
    '',
    '```sql',
    'SELECT ST_Transform(geom, 4527); -- EPSG:3857',
    '```',
  ].join('\n');

  const plain = markdownToPlainText(md);
  assert.ok(plain.includes('EPSG:4326'));
  assert.ok(plain.includes('EPSG:3857'));
  assert.ok(plain.includes('EPSG:99999'));
  assert.ok(plain.includes('EPSG:4527'));
  assert.ok(!plain.includes('本地权威字典'));
  assert.ok(!plain.includes('不可直接计算'));
});

import { matchFormulaInProse, parseMathAst } from '../src/agent/gis-blocks/formula/parser.ts';
import {
  analyzeTableColumns,
  isMissingCell,
  parseNumericCell,
  sortTableRows,
  tableToTsv,
} from '../src/agent/gis-blocks/table/model.ts';

test('parseMathAst and matchFormulaInProse handle GIS formulas and strictly fall back on currency or invalid LaTeX', () => {
  const idw = parseMathAst('\\hat{z}(x_0) = \\frac{\\sum_{i=1}^{n} w_i z_i}{\\sum_{i=1}^{n} w_i}');
  assert.ok(idw && idw.length > 0);

  // Strict fallback on malformed or unsupported LaTeX
  assert.equal(parseMathAst('\\frac{a}{b'), null);
  assert.equal(parseMathAst('\\unknownmacro{x}'), null);
  assert.equal(parseMathAst(''), null);

  const prose = '在纬度 $\\phi$ 处畸变为 $k_A = \\sec^2\\phi$，但价格 $128 或 $12.50 与非法 $\\foo{x}$ 必须退回原文。';
  const matches = matchFormulaInProse(prose);
  assert.equal(matches.length, 2);
  assert.deepEqual(
    matches.map((m) => m.data.latex),
    ['\\phi', 'k_A = \\sec^2\\phi'],
  );
});

test('data table analyzer detects numeric columns, keeps missing cells at bottom when sorting, and exports clean TSV', () => {
  const headers = ['样区', '坐标系', '面积（公顷）', '缺失记录'];
  const rows = [
    ['样区 A', 'EPSG:4527', '1,248.60', '0'],
    ['样区 B', 'EPSG:32651', '864.25', '2'],
    ['样区 C', 'EPSG:6933', '3,420.00', '—'],
    ['样区 D', 'EPSG:3857', '4,994.40', 'N/A'],
  ];

  const cols = analyzeTableColumns(headers, rows);
  assert.equal(cols[0].isNumeric, false);
  assert.equal(cols[1].isNumeric, false);
  assert.equal(cols[2].isNumeric, true);
  assert.equal(cols[3].isNumeric, true);
  assert.equal(isMissingCell('—'), true);
  assert.equal(isMissingCell('N/A'), true);
  assert.equal(parseNumericCell('1,248.60'), 1248.6);
  assert.equal(parseNumericCell('EPSG:4527'), null);

  const asc = sortTableRows(rows, 3, 'asc', true);
  assert.deepEqual(
    asc.map((r) => r[3]),
    ['0', '2', '—', 'N/A'],
  );
  const desc = sortTableRows(rows, 3, 'desc', true);
  assert.deepEqual(
    desc.map((r) => r[3]),
    ['2', '0', '—', 'N/A'],
  );

  const tsv = tableToTsv(headers, rows);
  assert.ok(tsv.startsWith('样区\t坐标系\t面积（公顷）\t缺失记录\n'));
  assert.ok(tsv.includes('样区 C\tEPSG:6933\t3,420.00\t—'));
});

import { resolveFormulaVariables } from '../src/agent/gis-blocks/formula/variables.ts';

test('resolveFormulaVariables grounds standard GIS formula symbols and returns empty for arbitrary algebra', () => {
  const idwLatex = 'A_{\\text{proj}} = A_{\\text{true}} \\cdot \\sec^2\\phi, \\qquad \\hat{z}(x_0) = \\frac{\\sum_{i=1}^{n} w_i z_i}{\\sum_{i=1}^{n} w_i}, \\quad w_i = \\frac{1}{d_i^p}';
  const idwAst = parseMathAst(idwLatex);
  assert.ok(idwAst);
  const vars = resolveFormulaVariables(idwLatex, idwAst);
  const keys = vars.map((v) => v.key);
  assert.ok(keys.includes('phi'));
  assert.ok(keys.includes('w_i'));
  assert.ok(keys.includes('d_i'));
  assert.ok(keys.includes('p'));

  // Arbitrary unknown formula -> must NOT fabricate variable explanations
  const unknownAst = parseMathAst('a + b = c');
  assert.ok(unknownAst);
  assert.deepEqual(resolveFormulaVariables('a + b = c', unknownAst), []);
});

import { matchCoordsInProse } from '../src/agent/gis-blocks/coords/parser.ts';

test('matchCoordsInProse parses hemisphere DD, Chinese, and DMS coordinates and rejects bare numbers or out-of-range values', () => {
  const prose =
    '北京 39.9042°N, 116.4074°E；悉尼 南纬 33.8688°，东经 151.2093°；经度在前 116.4074°E, 39.9042°N；度分秒 39°54\'15"N, 116°24\'27"E。';
  const matches = matchCoordsInProse(prose);
  assert.equal(matches.length, 4);

  const beijing = matches.find((m) => m.rawText === '39.9042°N, 116.4074°E');
  assert.ok(beijing);
  assert.equal(beijing.data.lat, 39.9042);
  assert.equal(beijing.data.lon, 116.4074);
  assert.equal(beijing.data.inputOrder, 'lat-lon');
  assert.equal(beijing.data.geojsonText, '[116.4074, 39.9042]');
  assert.equal(beijing.data.wktText, 'POINT(116.4074 39.9042)');
  assert.match(beijing.data.dmsLabel, /39°54′15\.1″N/);
  assert.match(beijing.data.precisionNote, /11 m/);

  const sydney = matches.find((m) => m.rawText.includes('南纬'));
  assert.ok(sydney);
  assert.equal(sydney.data.lat, -33.8688);
  assert.equal(sydney.data.lon, 151.2093);

  const lonFirst = matches.find((m) => m.rawText === '116.4074°E, 39.9042°N');
  assert.ok(lonFirst);
  assert.equal(lonFirst.data.inputOrder, 'lon-lat');

  // Strict fallback: bare unlabeled numbers, out-of-range coordinates, and duplicate axes must NOT match
  assert.equal(matchCoordsInProse('普通坐标对 (39.9042, 116.4074) 或数值 30, 40').length, 0);
  assert.equal(matchCoordsInProse('越界 95.0°N, 116.0°E 或 39.0°N, 185.0°E').length, 0);
  assert.equal(matchCoordsInProse('同轴 39.0°N, 40.0°N').length, 0);
});
