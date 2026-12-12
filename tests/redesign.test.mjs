import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../dist/rv-v2.css',import.meta.url),'utf8');
const sheets=[...html.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map(m=>m[1]);

test('every linked stylesheet exists and the v2 redesign layer loads last',()=>{
  for(const s of sheets)assert.ok(existsSync(new URL('../dist/'+s,import.meta.url)),`${s} is linked but missing`);
  assert.equal(sheets.at(-1),'rv-v2.css');
});
test('protected cards get their original tokens back inside the redesign layer',()=>{
  const scope=css.match(/\/\* card scope[^*]*\*\/\s*([^{]+)\{([^}]*)\}/);
  assert.ok(scope,'card scope block missing');
  for(const sel of ['.rv-pc','.rv-player-card','.rv-market-card'])assert.ok(scope[1].includes(sel),`${sel} not in card scope`);
  for(const v of ['--rv-bg-0:#06080d','--rv-ink-3:#4d586a','--rv-ink-0:#f3f6fb'])assert.ok(scope[2].includes(v),`${v} not restored`);
});
test('the redesign layer never restyles card internals or animates popups',()=>{
  assert.doesNotMatch(css,/\.rv-pc[-\w]*\s*\{/,'rv-pc rules belong in rv-player-card.css');
  assert.doesNotMatch(css,/dialog[^{]*\{[^}]*(animation|backdrop-filter)/,'popups open instantly, no blur backdrop');
});
test('contrast floor: tertiary ink used for text is lighter than the old #4d586a',()=>{
  assert.match(css,/--rv-ink-3:#6b7890/);
});
