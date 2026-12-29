import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('у каждой работы есть обложка, анимация и два размера экрана', async () => {
  const base = new URL('../lab/', import.meta.url);
  const data = await readFile(new URL('lab.js', base), 'utf8');
  for (const slug of [
    'cartonist',
    'pulsefold',
    'ridgecut',
    'shtrikhpara',
    'ocpp-monitor',
    'edu-procurement',
    'tg-planner',
    'chinese',
    'cv',
  ]) {
    assert.ok(data.includes("'" + slug + "'") || data.includes('"' + slug + '"'));
    const photo = await readFile(new URL(slug + '.jpg', base));
    assert.equal(photo.readUInt16BE(), 0xffd8);
    const cover = await readFile(new URL(slug + '.webp', base));
    assert.ok(cover.subarray(0, 128).includes('ANIM'));
    for (const width of [390, 1400]) {
      const screenshot = await readFile(new URL(slug + '-' + width + '.png', base));
      assert.equal(screenshot.readUInt32BE(16), width, slug);
    }
  }
});
test('из резюме можно перейти в галерею на том же языке', async () => {
  for (const [file, suffix] of [
    ['index.html', ''],
    ['en.html', '?lang=en'],
  ]) {
    const page = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    assert.ok(page.includes('href="lab/' + suffix + '"'));
  }
});
