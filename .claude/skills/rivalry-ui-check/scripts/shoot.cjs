#!/usr/bin/env node
// RIVALRY UI check: screenshot every page, Playoffs tab and the box-score dialog
// at desktop (1440x900) and phone (390x844), with external requests blocked and
// reduced motion on, so runs are repeatable. Optional long-name stress test.
//
//   node shoot.cjs <outdir> [--pages matchups,lab] [--stress] [--url http://127.0.0.1:4173/]
//   node shoot.cjs --compare <dirA> <dirB>      byte-compare two screenshot sets
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const args = process.argv.slice(2);
if (args[0] === '--compare') {
  const [a, b] = [args[1], args[2]];
  const hash = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const names = [...new Set([...fs.readdirSync(a), ...fs.readdirSync(b)])].filter((n) => n.endsWith('.png')).sort();
  let diff = 0;
  for (const n of names) {
    const fa = path.join(a, n), fb = path.join(b, n);
    if (!fs.existsSync(fa) || !fs.existsSync(fb)) { console.log('MISSING', n); diff++; }
    else if (hash(fa) !== hash(fb)) { console.log('DIFF   ', n); diff++; }
  }
  console.log(diff ? `${diff} of ${names.length} screenshots differ` : `all ${names.length} screenshots identical`);
  process.exit(diff ? 1 : 0);
}

const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const out = args.find((a) => !a.startsWith('--') && a !== opt('--pages') && a !== opt('--url'));
if (!out) { console.error('usage: shoot.cjs <outdir> [--pages a,b] [--stress] [--url ...]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const url = opt('--url', 'http://127.0.0.1:4173/');
const ALL = ['overview', 'matchups', 'standings', 'managers', 'roster', 'players', 'trades', 'boom', 'lab', 'market', 'history', 'rivalries'];
const pages = (opt('--pages', '') || '').split(',').filter(Boolean);
const routes = pages.length ? pages : ALL;
const LAB_TABS = ['overview', 'scenarios', 'odds', 'guide', 'clinch', 'whatif'];
const STRESS = 'Bartholomew Fitzgerald-Montgomery III';

(async () => {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const report = [];
  for (const [size, viewport] of [['desktop', { width: 1440, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const ctx = await browser.newContext({ viewport, reducedMotion: 'reduce', deviceScaleFactor: 1 });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (r) => r.abort());
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(url);
    await page.waitForSelector('[data-action=sample-league]', { timeout: 15000 });
    await page.click('[data-action=sample-league]');
    await page.waitForSelector('.rv-home', { timeout: 15000 });
    await page.waitForFunction(() => !/Syncing/.test(document.body.textContent), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(500);

    const overflow = () => page.evaluate(() => {
      const vw = document.documentElement.clientWidth, bad = [];
      document.querySelectorAll('main *').forEach((n) => {
        const r = n.getBoundingClientRect();
        if (r.width && r.right > vw + 1 && !n.closest('.table-wrap,.rv-bk,.rv-st-grid,.rv-weeks,.mb-weeks,.rv-lab-tabs,[class*=scroller]')) bad.push(String(n.className || n.tagName).slice(0, 40));
      });
      return [...new Set(bad)].slice(0, 6);
    });
    const stress = () => page.evaluate((L) => {
      document.querySelectorAll('.team-name,.mb-who b,.mb-sp-side b,.rv-bk-name,.rv-st-who strong,.toggle-row button,.scenario-game>strong,.title-card .eyebrow,.bx-n').forEach((n) => { if (!n.children.length) n.textContent = L; });
    }, STRESS);
    const shot = async (name) => {
      if (args.includes('--stress')) { await stress(); report.push(`${size} ${name} overflow: ${JSON.stringify(await overflow())}`); }
      await page.screenshot({ path: path.join(out, `${size}-${name}.png`), fullPage: true });
    };

    for (const route of routes) {
      const found = await page.evaluate((r) => !!document.querySelector(`[data-page="${r}"]`), route);
      if (!found) { report.push(`${size} ${route}: nav control missing`); continue; }
      await page.evaluate((r) => document.querySelector(`[data-page="${r}"]`).click(), route);
      await page.waitForTimeout(route === 'lab' ? 2500 : 600);
      if (route === 'lab') {
        for (const t of LAB_TABS) {
          const ok = await page.evaluate((t) => { const el = document.querySelector(`[data-lab-tab="${t}"]`) || document.querySelector(`[data-odds-view="${t}"]`); if (el) el.click(); return !!el; }, t);
          if (!ok) { report.push(`${size} lab/${t}: control missing`); continue; }
          await page.waitForTimeout(1200);
          await shot(`lab-${t}`);
        }
      } else {
        await shot(route);
        if (route === 'matchups') {
          const opened = await page.evaluate(() => { const c = document.querySelector('[data-match]'); if (c) c.click(); return !!c; });
          if (opened) { await page.waitForTimeout(400); await page.screenshot({ path: path.join(out, `${size}-box-score.png`) }); await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
        }
      }
    }
    report.push(`${size} page errors: ${JSON.stringify(errors)}`);
    await ctx.close();
  }
  await browser.close();
  console.log(report.join('\n'));
  console.log(`screenshots in ${out}`);
})().catch((e) => { console.error(e.message); process.exit(1); });
