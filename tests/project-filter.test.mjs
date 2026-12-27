import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { projectMatches } from '../project-filter.js';
test('all preserves every project; categories match whole tokens',()=>{assert.equal(projectMatches('web data','all'),true);assert.equal(projectMatches('web data','data'),true);assert.equal(projectMatches('web','we'),false);assert.equal(projectMatches('integration','web'),false)});
test('RU and EN expose the same four selected projects without JS',async()=>{for(const name of ['index.html','en.html']){const html=await readFile(new URL('../'+name,import.meta.url),'utf8');assert.equal((html.match(/data-project-group=/g)||[]).length,4);assert.equal((html.match(/data-project-filter=/g)||[]).length,4);assert.ok(html.includes('https://github.com/escapist001/shtrikhpara'));assert.doesNotMatch(html,/github\.com\/escapist001\/(RelayDesk|ai-methodist|EXPIM)/)}});
