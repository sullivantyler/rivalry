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

import {specularPos} from '../dist/rv-glass.js';
test('specular highlight position is clamped to the element and rounded',()=>{
  const r={left:100,top:50,width:200,height:400};
  assert.deepEqual(specularPos(r,200,250),{x:50,y:50});
  assert.deepEqual(specularPos(r,-500,9999),{x:0,y:100});
  assert.deepEqual(specularPos({left:0,top:0,width:0,height:0},5,5),{x:50,y:0});
});
test('the sidebar glass has reduced-transparency and high-contrast fallbacks',()=>{
  assert.match(css,/prefers-reduced-transparency:reduce\)\{\s*\.premium-sidebar/);
  assert.match(css,/prefers-contrast:more\)\{\s*\.premium-sidebar/);
});

import {roundRectSdf,lensMapData,isChromium} from '../dist/rv-lens.js';
test('lens map is neutral in the middle and pulls inward at every edge',()=>{
  const w=120,h=200,px=(x,y)=>{const m=lensMapData(w,h,30,34);const i=(y*w+x)*4;return [m[i],m[i+1]]};
  assert.deepEqual(px(60,100),[128,128]);
  assert.ok(px(1,100)[0]>140,'left edge samples from the right');
  assert.ok(px(w-2,100)[0]<116,'right edge samples from the left');
  assert.ok(px(60,1)[1]>140,'top edge samples from below');
  assert.ok(px(60,h-2)[1]<116,'bottom edge samples from above');
});
test('rounded-rect distance is positive inside, zero at the rim, shrinks into corners',()=>{
  assert.ok(roundRectSdf(60,100,120,200,30)>50);
  assert.ok(Math.abs(roundRectSdf(0,100,120,200,30))<1e-9);
  assert.ok(roundRectSdf(3,3,120,200,30)<roundRectSdf(3,100,120,200,30)+3);
});
test('refraction is Chromium-only',()=>{
  assert.equal(isChromium({userAgent:'Mozilla/5.0 Chrome/130 Safari/537'}),true);
  assert.equal(isChromium({userAgent:'Mozilla/5.0 (iPhone) CriOS/130 Safari'}),false);
  assert.equal(isChromium({userAgent:'Mozilla/5.0 Firefox/130'}),false);
  assert.equal(isChromium({userAgentData:{brands:[{brand:'Safari'}]},userAgent:''}),false);
});
