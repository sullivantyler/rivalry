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
  assert.match(base,/--rv-ink-3:#8e8e93/);
});
test('selected state is the white capsule and primary action is blue',()=>{
  assert.match(base,/--v3-sel:#f5f5f7/);
  assert.match(pages,/button\[aria-pressed=true\][^{]*\{background:var\(--v3-sel\)/);
});
test('reduced-transparency and more-contrast have fallbacks',()=>{
  assert.match(polish,/prefers-reduced-transparency:reduce\)\{\s*\.premium-app \.mobile-dock/);
  assert.match(base,/prefers-contrast:more/);
});

/* WCAG contrast: every text token pair used by v3 clears AA */
const lum=hex=>{const n=parseInt(hex.slice(1),16),c=[n>>16&255,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
const tok=name=>{const m=base.match(new RegExp(`--${name}:(#[0-9a-f]{6})`,'i'));assert.ok(m,`${name} missing`);return m[1]};
test('contrast: body, secondary and tertiary ink pass AA on every surface',()=>{
  const surfaces=['#000000',tok('v3-plane'),tok('v3-raise'),tok('rv-bg-3')];
  for(const bg of surfaces){
    for(const ink of ['rv-ink-0','rv-ink-1','rv-ink-2','rv-ink-3'])assert.ok(ratio(tok(ink),bg)>=4.5,`${ink} on ${bg} is ${ratio(tok(ink),bg).toFixed(2)}`);
  }
});
test('contrast: white on the blue fill and ink on the white capsule pass AA',()=>{
  assert.ok(ratio('#ffffff',tok('v3-fill'))>=4.5,'white on blue fill');
  assert.ok(ratio('#000000',tok('v3-sel'))>=12,'selected capsule');
  assert.ok(ratio(tok('rv-ice'),'#000000')>=4.5,'accent text on black');
  assert.ok(ratio(tok('v3-lead'),'#000000')>=7,'lead figure on black');
});
