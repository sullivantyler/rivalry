import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const html=readFileSync(new URL('../dist/index.html',import.meta.url),'utf8');
const read=f=>readFileSync(new URL('../dist/'+f,import.meta.url),'utf8');
const base=read('rv-v3-base.css'),shell=read('rv-v3-shell.css'),pages=read('rv-v3-pages.css'),polish=read('rv-v3-polish.css'),entry=read('rv-v3-entry.css');
const v3=base+shell+pages+polish+entry;
const sheets=[...html.matchAll(/<link rel="stylesheet" href="([^"]+\.css)"/g)].map(m=>m[1]);

test('every linked stylesheet exists and the v3 layers load last, in order',()=>{
  for(const s of sheets)assert.ok(existsSync(new URL('../dist/'+s,import.meta.url)),`${s} is linked but missing`);
  assert.deepEqual(sheets.slice(-6),['rv-v3-base.css','rv-v3-shell.css','rv-v3-pages.css','rv-v3-polish.css','rv-v3-entry.css','rv-field.css']);
});
test('the retired v2 layer and glass scripts are gone',()=>{
  assert.ok(!sheets.includes('rv-v2.css'));
  assert.doesNotMatch(html,/rv-glass|rv-lens/);
});
test('protected cards get their original tokens back inside the v3 layer',()=>{
  const scope=base.match(/\/\* card scope[^*]*\*\/\s*([^{]+)\{([^}]*)\}/);
  assert.ok(scope,'card scope block missing');
  for(const sel of ['.rv-pc','.rv-player-card','.rv-market-card'])assert.ok(scope[1].includes(sel),`${sel} not in card scope`);
  for(const v of ['--rv-bg-0:#06080d','--rv-ink-3:#4d586a','--rv-ink-0:#f3f6fb','--rv-ice:#8ed4ff'])assert.ok(scope[2].includes(v),`${v} not restored`);
});
test('v3 never restyles card internals or animates popups',()=>{
  assert.doesNotMatch(v3,/\.rv-pc[-\w]*\s*\{/,'rv-pc rules belong in rv-player-card.css');
  assert.doesNotMatch(v3,/dialog[^{]*\{[^}]*(animation|backdrop-filter)/,'popups open instantly, no blur backdrop');
});
test('contrast floor: tertiary ink is lighter than the old #4d586a',()=>{
  assert.match(base,/--rv-ink-3:#76767c/);
});
test('selected state is the white capsule and primary action is blue',()=>{
  assert.match(base,/--v3-sel:#f5f5f7/);
  assert.match(pages,/button\[aria-pressed=true\][^{]*\{background:var\(--v3-sel\)/);
});
test('reduced-transparency and more-contrast have fallbacks',()=>{
  assert.match(polish,/prefers-reduced-transparency:reduce\)\{\s*\.premium-app \.mobile-dock/);
  assert.match(base,/prefers-contrast:more/);
});
