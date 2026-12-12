// Playoffs presentation helpers. Pure functions first, then a small DOM pass
// that tags rows with their percentage so CSS can draw the bars.
export function pctValue(text) {
  const m = /(-?\d+(?:\.\d+)?)\s*%/.exec(String(text ?? ''));
  return m ? Math.max(0, Math.min(100, Number(m[1]))) : null;
}
export function outcomeStatus(text) {
  const t = String(text ?? '').toLowerCase();
  if (/clinch|secured|lock|in\b/.test(t) && !/not/.test(t)) return /elimin/.test(t) ? 'out' : 'in';
  if (/elimin|out\b/.test(t)) return 'out';
  if (/open/.test(t)) return 'open';
  return 'other';
}
export function ownerName(sub) {
  const m = /^(.*?)['’]s odds/.exec(String(sub ?? '').trim());
  return m ? m[1].trim() : '';
}
// Column index -> percent value for every numeric row of the simulation table.
export function tableShares(rows) {
  return rows.map((cells) => cells.map(pctValue));
}

function decorate(root) {
  const view = root.querySelector('.rv-lab-view');
  if (!view) return;
  const mine = ownerName(document.querySelector('.rv-ph2 .rv-lh-sub')?.textContent);
  const rows = [...view.querySelectorAll('.title-outlook-row')];
  const top = Math.max(0, ...rows.map((r) => pctValue(r.querySelector('b')?.textContent) ?? 0));
  for (const r of rows) {
    const v = pctValue(r.querySelector('b')?.textContent) ?? 0;
    r.style.setProperty('--p', top ? (v / top).toFixed(4) : 0);
    r.classList.toggle('is-mine', !!mine && r.querySelector('strong')?.textContent.trim() === mine);
  }
  for (const c of view.querySelectorAll('.title-card')) {
    const n = c.querySelector('.eyebrow')?.textContent.trim().toLowerCase();
    c.classList.toggle('is-mine', !!mine && n === mine.toLowerCase());
  }
  for (const ml of view.querySelectorAll('.panel-body>.match-line')) {
    ml.dataset.status = outcomeStatus(ml.querySelector(':scope>span')?.textContent);
  }
  for (const table of view.querySelectorAll('#sim-results table')) {
    for (const tr of table.tBodies[0]?.rows ?? []) {
      for (const td of tr.cells) {
        const v = pctValue(td.textContent);
        if (v != null && /%$/.test(td.textContent.trim())) { td.style.setProperty('--p', (v / 100).toFixed(4)); td.classList.add('rv-pct'); }
      }
      const name = tr.querySelector('.team-name')?.textContent.trim();
      tr.classList.toggle('is-mine', !!mine && name === mine);
    }
  }
}

if (typeof document !== 'undefined') {
  let queued = false;
  const run = () => { queued = false; decorate(document); };
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(run); } })
    .observe(document.body, { childList: true, subtree: true });
  document.addEventListener('DOMContentLoaded', run);
}
