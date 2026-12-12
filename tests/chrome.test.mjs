import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeTheme,cleanTitle,THEMES} from '../dist/rv-chrome.js';
test('themes normalise to a known name, defaulting to azure',()=>{
  assert.deepEqual(THEMES,['azure','mint','gold']);
  assert.equal(normalizeTheme('GOLD'),'gold');assert.equal(normalizeTheme('purple'),'azure');
  assert.equal(normalizeTheme(null),'azure');assert.equal(normalizeTheme(undefined),'azure');
});
test('page titles are trimmed for the top bar',()=>{
  assert.equal(cleanTitle('League standings.'),'League standings');
  assert.equal(cleanTitle('  Every   roster,\n side by side. '),'Every roster, side by side');
  assert.ok(cleanTitle('x'.repeat(80)).length<=28);assert.equal(cleanTitle(null),'');
});
