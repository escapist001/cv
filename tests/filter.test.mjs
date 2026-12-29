import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { indexProjects } = createRequire(import.meta.url)('../project-filter.js');

async function load(file) {
  const page = await readFile(new URL('../' + file, import.meta.url), 'utf8');
  return indexProjects([...page.matchAll(/class="project-stack">([^<]+)</g)].map(match => match[1]));
}

test('обе версии резюме фильтруют одни и те же шесть карточек', async () => {
  const ru = await load('index.html');
  assert.deepEqual(ru, await load('en.html'));
  for (const [key, ids] of Object.entries({
    'three.js': [0, 1, 4], python: [3, 5], go: [4], javascript: [2],
    typescript: [0, 1, 5], react: [0, 5], 'web-audio-api': [1], 'ocpp-1.6': [3],
  })) assert.deepEqual([...ru.get(key).items], ids, key);
});
test('новая технология учитывается по полному имени и один раз на проект', () => {
  const groups = indexProjects([' Go · Go · Go Tools ', 'Go Tools']);
  assert.deepEqual([...groups.get('go').items], [0]);
  assert.deepEqual([...groups.get('go-tools').items], [0, 1]);
});
