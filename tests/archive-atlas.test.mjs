import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ARCHIVE_ATLAS_24,
  ARCHIVE_LAYOUTS,
  ARCHIVE_SKIN_TOKENS,
  archiveCaption,
  archivePlateUrl,
  canonicalPlateId,
  deriveLearnerTitle,
  findArchiveScene,
  selectArchiveSeals,
} from '../src/archive-atlas.ts';
import { normalizeProgress } from '../src/progress-store.ts';

test('ARCHIVE_ATLAS_24 contains 24 unique EPSG plates and all 96 bilingual WebP assets exist on disk', () => {
  assert.equal(ARCHIVE_ATLAS_24.length, 24);
  const ids = new Set(ARCHIVE_ATLAS_24.map((s) => s.id));
  assert.equal(ids.size, 24);

  const skins = ['archival', 'obsidian'];
  const formats = ['desktop', 'mobile'];
  let checked = 0;

  for (const scene of ARCHIVE_ATLAS_24) {
    for (const skin of skins) {
      for (const format of formats) {
        const url = archivePlateUrl(scene, skin, format);
        assert.ok(url.includes('/data/archive-plates/bilingual/'), `Expected bilingual asset path: ${url}`);
        const rel = url.replace(/^\/+/, '');
        const fullPath = path.resolve('public', rel);
        assert.ok(fs.existsSync(fullPath), `Missing plate asset: ${fullPath}`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 96);
});

test('Bilingual captions cover all 24 plates with no Chinese leakage in English', () => {
  for (const scene of ARCHIVE_ATLAS_24) {
    const [zhRegion, zhLandmark] = archiveCaption(scene, 'zh');
    const [enRegion, enLandmark] = archiveCaption(scene, 'en');
    assert.ok(zhRegion.length > 0 && zhLandmark.length > 0, `Empty zh caption for ${scene.id}`);
    assert.ok(enRegion.length > 0 && enLandmark.length > 0, `Empty en caption for ${scene.id}`);
    assert.ok(!/[\u3400-\u9fff]/.test(`${enRegion} ${enLandmark}`), `Chinese char in en caption for ${scene.id}`);
  }
});

test('Legacy 07-epsg-25833-fjord ID migrates cleanly to 07-epsg-25832-fjord', () => {
  assert.equal(canonicalPlateId('07-epsg-25833-fjord'), '07-epsg-25832-fjord');
  assert.equal(findArchiveScene('07-epsg-25833-fjord').id, '07-epsg-25832-fjord');
  assert.equal(findArchiveScene('25832').epsg, 'EPSG:25832');

  const normalized = normalizeProgress({
    version: 1,
    courses: {},
    notifiedAchievements: [],
    updatedAt: 1,
    exportedPlates: ['07-epsg-25833-fjord', '07-epsg-25832-fjord', '01-epsg-6676-fuji'],
  });
  assert.deepEqual(normalized.exportedPlates, ['07-epsg-25832-fjord', '01-epsg-6676-fuji']);
});

test('Design tokens and safe zones match v4 specification', () => {
  assert.equal(ARCHIVE_SKIN_TOKENS.archival.ink, '#1A1C1B');
  assert.equal(ARCHIVE_SKIN_TOKENS.archival.accent, '#1E3A5F');
  assert.equal(ARCHIVE_SKIN_TOKENS.archival.accentAlt, '#2E527D');
  assert.equal(ARCHIVE_SKIN_TOKENS.obsidian.ink, '#EFECE4');
  assert.equal(ARCHIVE_SKIN_TOKENS.obsidian.accent, '#C9A96E');
  assert.equal(ARCHIVE_SKIN_TOKENS.obsidian.accentAlt, '#A68852');

  assert.deepEqual(ARCHIVE_LAYOUTS.desktop.safeZone, { left: 52, top: 96, width: 636, height: 720 });
  assert.equal(ARCHIVE_LAYOUTS.desktop.exportWidth, 2400);
  assert.equal(ARCHIVE_LAYOUTS.desktop.exportHeight, 1350);

  assert.deepEqual(ARCHIVE_LAYOUTS.mobile.safeZone, { left: 48, top: 86, width: 804, height: 654 });
  assert.equal(ARCHIVE_LAYOUTS.mobile.exportWidth, 1350);
  assert.equal(ARCHIVE_LAYOUTS.mobile.exportHeight, 2400);
});

test('selectArchiveSeals and deriveLearnerTitle support both zh and en locales', () => {
  const sealsZh = selectArchiveSeals(new Set(['spatial-querier', 'course-architect', 'survey-starter']), [], undefined, 'zh');
  assert.equal(sealsZh.length, 8);
  assert.deepEqual(
    sealsZh.slice(0, 3).map((s) => s.id),
    ['survey-starter', 'spatial-querier', 'course-architect'],
  );
  assert.equal(sealsZh[0].unlocked, true);
  assert.equal(sealsZh[3].unlocked, false);

  const sealsEn = selectArchiveSeals(new Set(['spatial-querier', 'course-architect', 'survey-starter']), [], undefined, 'en');
  assert.equal(sealsEn.length, 8);
  for (const s of sealsEn) {
    assert.ok(!/[\u3400-\u9fff]/.test(s.name), `Chinese char in en seal: ${s.name}`);
  }

  assert.equal(deriveLearnerTitle(0, 11, 'zh'), '空间测绘见习生');
  assert.equal(deriveLearnerTitle(6, 11, 'zh'), '空间制图探索者');
  assert.equal(deriveLearnerTitle(11, 11, 'zh'), '全图鉴制图师');
  assert.equal(deriveLearnerTitle(0, 11, 'en'), 'Survey Apprentice');
  assert.equal(deriveLearnerTitle(6, 11, 'en'), 'Cartographic Explorer');
  assert.equal(deriveLearnerTitle(11, 11, 'en'), 'Master Cartographer');
});
