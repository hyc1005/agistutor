import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  ARCHIVE_ATLAS_24,
  ARCHIVE_LAYOUTS,
  ARCHIVE_SKIN_TOKENS,
  archivePlateUrl,
  deriveLearnerTitle,
  selectArchiveSeals,
} from '../src/archive-atlas.ts';

test('ARCHIVE_ATLAS_24 contains 24 unique EPSG plates and all 96 WebP assets exist on disk', () => {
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
        const rel = url.replace(/^\/+/, '');
        const fullPath = path.resolve('public', rel);
        assert.ok(fs.existsSync(fullPath), `Missing plate asset: ${fullPath}`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, 96);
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

test('selectArchiveSeals returns 8 seals prioritizing unlocked achievements', () => {
  const seals = selectArchiveSeals(new Set(['spatial-querier', 'course-architect', 'survey-starter']));
  assert.equal(seals.length, 8);
  assert.deepEqual(
    seals.slice(0, 3).map((s) => s.id),
    ['survey-starter', 'spatial-querier', 'course-architect'],
  );
  assert.equal(seals[0].unlocked, true);
  assert.equal(seals[3].unlocked, false);

  assert.equal(deriveLearnerTitle(0, 11), '空间测绘见习生');
  assert.equal(deriveLearnerTitle(6, 11), '空间制图探索者');
  assert.equal(deriveLearnerTitle(11, 11), '全图鉴制图师');
});
