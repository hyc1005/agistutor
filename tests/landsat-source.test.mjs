import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = join(root, 'public', 'data', 'landsat');

const source = JSON.parse(readFileSync(join(dataDir, 'source.json'), 'utf8'));

test('Landsat 来源记录标明公开桶、许可与场景身份', () => {
  assert.equal(source.platform, 'Landsat 7');
  assert.equal(source.sensor, 'ETM+');
  assert.equal(source.wrsPath, 44);
  assert.equal(source.wrsRow, 33);
  assert.equal(source.collection.includes('Collection 1'), true);
  assert.match(source.source, /^https:\/\/storage\.googleapis\.com\/gcp-public-data-landsat\//);
  assert.match(source.license, /no restrictions/i);
  assert.match(source.licenseUrl, /usgs\.gov/);
});

test('两幅预览图存在，且与来源记录声明的波段对应关系一致', () => {
  const images = {
    trueColour: join(dataDir, 'landsat7-davis-true-colour-2004.png'),
    falseColour: join(dataDir, 'landsat7-davis-false-colour-2004.png'),
  };
  for (const path of Object.values(images)) {
    const size = statSync(path).size;
    assert.ok(size > 50_000, `${path} 过小，可能不是真实影像`);
    assert.ok(size < 1_000_000, `${path} 过大，会影响课程页加载`);
  }
  assert.equal(source.bandsUsed.trueColour, 'R=B3, G=B2, B=B1');
  assert.equal(source.bandsUsed.falseColour, 'R=B4, G=B3, B=B2');
});

test('已知限制记录了 SLC 条带、饱和与 Tier 2，避免被当作精密数据', () => {
  const notes = source.knownLimitations.join(' ');
  assert.match(notes, /scan line corrector/i);
  assert.match(notes, /SATURATION_BAND/);
  assert.match(notes, /Tier 2/);
  assert.match(source.processing, /percentile/i);
});

test('四波段文件存在，供学习者在 RustGIS 中自行切换波段组合', () => {
  const path = join(dataDir, source.multibandFile);
  const size = statSync(path).size;
  assert.ok(size > 100_000, '多波段文件过小，可能没有写入全部波段');
  assert.ok(size < 3_000_000, '多波段文件过大，不适合课程下载');
  assert.deepEqual(source.multibandBandOrder, ['1=blue', '2=green', '3=red', '4=near infrared']);
  assert.match(source.multibandNote, /GeoTIFF|TIFF/);
  for (const band of ['3', '2', '1']) assert.ok(source.bandsUsed.trueColour.includes(`B${band}`));
  for (const band of ['4', '3', '2']) assert.ok(source.bandsUsed.falseColour.includes(`B${band}`));
});

test('教学 GeoTIFF 的第一幅影像含四个波段，可由工作台逐通道选择', () => {
  const data = readFileSync(join(dataDir, source.multibandFile));
  const little = data.toString('ascii', 0, 2) === 'II';
  const short = offset => little ? data.readUInt16LE(offset) : data.readUInt16BE(offset);
  const long = offset => little ? data.readUInt32LE(offset) : data.readUInt32BE(offset);
  assert.equal(short(2), 42);
  const directory = long(4);
  const count = short(directory);
  const tags = new Map();
  for (let i = 0; i < count; i++) {
    const offset = directory + 2 + i * 12;
    tags.set(short(offset), offset + 8);
  }
  assert.ok(tags.has(277), '缺少 SamplesPerPixel');
  assert.equal(short(tags.get(277)), 4);
  assert.ok(tags.has(34735), '缺少坐标参考系统');
  assert.equal(long(directory + 2 + count * 12), 0, '四个波段应共享一个影像目录');
});
