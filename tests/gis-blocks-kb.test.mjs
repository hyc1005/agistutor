import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLocalKb } from '../src/agent/gis-blocks/local-kb.ts';
import { matchGlossaryInProse } from '../src/agent/gis-blocks/glossary/matcher.ts';
import { citationHref, citationStatusMessage, matchCitationsInProse } from '../src/agent/gis-blocks/citation/model.ts';

function source() {
  return {
    source_id: 'src-test', title: 'Testing source', author: 'AGISTutor', edition: 'test',
    year: 2026, url: null, isbn: null, license: 'agistutor-own', license_url: null,
    visibility: 'open-public', attribution: 'AGISTutor test', source_tier: 'courseware',
  };
}

function citations(status = 'verified') {
  return {
    schema_version: '1.0', generated_at: '2026-12-23T10:00:00+08:00',
    sources: [source()],
    citations: [{
      citation_id: 'cite-test-dem', source_id: 'src-test', chapter: '测试课程', section: 'DEM',
      locator: { kind: 'course', courseId: 'test-course' }, excerpt: null,
      excerpt_mode: 'reference-only', status,
    }],
  };
}

function entries() {
  return [
    {
      id: 'term-dem', term: '数字高程模型', en: 'Digital Elevation Model', aliases: ['DEM'],
      domain: 'terrain-hydrology', shortDef: '测试定义。', pitfall: null,
      contextGuard: { requireAny: ['地形', '坡度', '坡向', '汇流'], excludeIfInCode: true },
      source: { citationId: 'cite-test-dem' }, verified: true,
    },
    {
      id: 'term-slope', term: '坡度', en: 'Slope', aliases: [], domain: 'terrain-hydrology',
      shortDef: '测试定义。', pitfall: null,
      contextGuard: { requireAny: ['DEM', '地形', '坡向', '高程'], excludeIfInCode: true },
      source: { citationId: 'cite-test-dem' }, verified: true,
    },
    {
      id: 'term-map-projection', term: '地图投影', en: 'Map Projection', aliases: ['投影变换'],
      domain: 'geodesy', shortDef: '测试定义。', pitfall: null,
      contextGuard: { requireAny: ['变形', '等角', '等面积'], excludeIfInCode: true },
      source: { citationId: 'cite-test-dem' }, verified: true,
    },
    {
      id: 'term-ndvi', term: '归一化植被指数', en: 'Normalized Difference Vegetation Index', aliases: ['NDVI'],
      domain: 'remote-sensing', shortDef: '测试定义。', pitfall: null,
      contextGuard: { requireAny: ['近红外', '红光', '植被'], excludeIfInCode: true },
      source: { citationId: 'cite-test-dem' }, verified: true,
    },
    {
      id: 'term-buffer', term: '缓冲区', en: 'Buffer', aliases: ['缓冲带'], domain: 'gis-core',
      shortDef: '测试定义。', pitfall: null,
      contextGuard: { requireAny: ['距离', '范围'], excludeIfInCode: true },
      source: { citationId: 'cite-test-dem' }, verified: true,
    },
  ];
}

function glossary() {
  return { schema_version: '1.0', generated_at: '2026-12-23T10:00:00+08:00', entries: entries() };
}

function snapshot(status = 'verified') {
  const kb = parseLocalKb(glossary(), citations(status));
  assert.ok(kb);
  return kb;
}

test('parseLocalKb indexes sources/citations and fails closed on missing references', () => {
  const kb = snapshot();
  assert.equal(kb.citationById.get('cite-test-dem').source_id, 'src-test');
  assert.equal(kb.sourceById.get('src-test').title, 'Testing source');
  const bad = glossary();
  bad.entries[0].source.citationId = 'cite-does-not-exist';
  assert.equal(parseLocalKb(bad, citations()), null);
  assert.equal(parseLocalKb({ ...glossary(), entries: [{ term: 'bad' }] }, citations()), null);
});

test('matchGlossaryInProse respects ASCII boundaries and contextGuard', () => {
  const kb = snapshot();
  const noDomain = matchGlossaryInProse('DEMO 项目与地图投影是什么？', kb);
  assert.equal(noDomain.some((m) => m.key === 'term-dem'), false);
  assert.equal(noDomain.some((m) => m.key === 'term-map-projection'), false);

  const hits = matchGlossaryInProse('数字高程模型（DEM）用规则格网记录地形高程，坡度与坡向可辅助地形分析。', kb);
  assert.ok(hits.some((m) => m.key === 'term-dem'));
  assert.ok(hits.some((m) => m.key === 'term-slope'));
  assert.equal(hits.find((m) => m.key === 'term-dem').rawText, '数字高程模型');

  assert.ok(matchGlossaryInProse('地图投影会产生等角变形。', kb).some((m) => m.key === 'term-map-projection'));
  assert.ok(matchGlossaryInProse('ndvi 用近红外与植被信息计算。', kb).some((m) => m.key === 'term-ndvi'));
});

test('matchGlossaryInProse limits contextGuard to +/-80 characters', () => {
  const kb = snapshot();
  assert.ok(matchGlossaryInProse('缓冲区' + '甲'.repeat(5) + '范围', kb).some((m) => m.key === 'term-buffer'));
  assert.equal(matchGlossaryInProse('缓冲区' + '甲'.repeat(90) + '范围', kb).some((m) => m.key === 'term-buffer'), false);
});

test('only explicit known [[cite:id]] markers match; unknown markers stay literal', () => {
  const kb = snapshot();
  const matches = matchCitationsInProse('结论见 [[cite:cite-test-dem]]，未知 [[cite:cite-nope]] 保持原文。', kb);
  assert.equal(matches.length, 1);
  assert.equal(matches[0].key, 'cite-test-dem');
  assert.equal(matches[0].rawText, '[[cite:cite-test-dem]]');
  assert.equal(matches[0].start, 4);
  assert.equal(matches[0].end, 26);
});

test('citation links and statuses fail closed', () => {
  const kb = snapshot();
  assert.equal(citationHref(kb.citationById.get('cite-test-dem')), '#/curriculum/test-course');
  assert.equal(citationStatusMessage('verified'), null);
  assert.equal(citationStatusMessage('outdated'), '章节已更新，请核对新版');
  assert.equal(citationStatusMessage('missing'), '引用暂时缺失，退回普通说明');

  const outdated = citations('outdated');
  const outKb = snapshot('outdated');
  assert.equal(citationHref(outKb.citationById.get('cite-test-dem')), null);
  assert.equal(matchCitationsInProse('见 [[cite:cite-test-dem]]', outKb).length, 1);
  assert.equal(parseLocalKb(glossary(), outdated) !== null, true);

  const web = {
    citation_id: 'cite-web', source_id: 'src-test', chapter: 'C', section: 'S',
    locator: { kind: 'web', url: 'https://example.org/doc.html#section' }, excerpt: null,
    excerpt_mode: 'reference-only', status: 'verified',
  };
  assert.equal(citationHref(web), 'https://example.org/doc.html#section');
  assert.equal(citationHref({ ...web, locator: { kind: 'web', url: 'javascript:alert(1)' } }), null);
});


test('parseLocalKb indexes optional relations on both ends and rejects dangling targets', () => {
  const rel = {
    schema_version: '1.0', generated_at: '2026-12-23T10:00:00+08:00',
    relations: [{
      id: 'rel-map-buffer', from: 'term-map-projection', to: 'term-buffer',
      type: 'prerequisite', citationId: 'cite-test-dem', note: '测试关系',
    }],
  };
  const kb = parseLocalKb(glossary(), citations(), rel);
  assert.ok(kb);
  assert.equal(kb.relationsByTerm.get('term-buffer').length, 1);
  assert.equal(kb.relationsByTerm.get('term-map-projection').length, 1);
  assert.equal(kb.relationsByTerm.get('term-dem'), undefined);

  const dangling = JSON.parse(JSON.stringify(rel));
  dangling.relations[0].to = 'term-does-not-exist';
  assert.equal(parseLocalKb(glossary(), citations(), dangling), null);
  const selfLoop = JSON.parse(JSON.stringify(rel));
  selfLoop.relations[0].to = selfLoop.relations[0].from;
  assert.equal(parseLocalKb(glossary(), citations(), selfLoop), null);
});


test('block context lets a guard see wording outside the inline fragment', () => {
  const kb = snapshot();
  assert.equal(matchGlossaryInProse('地图投影', kb).length, 0);
  assert.ok(matchGlossaryInProse('地图投影', kb, '地图投影会产生等角变形。').some((m) => m.key === 'term-map-projection'));
  assert.equal(matchGlossaryInProse('地图投影', kb, '这里只写地图投影').length, 0);
  // Context is only a guard aid: candidates still come from the passed prose segment.
  assert.equal(matchGlossaryInProse('普通文本', kb, '地图投影会产生等角变形。').length, 0);
});
