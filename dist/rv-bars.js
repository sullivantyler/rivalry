// Weekly bars for the player profile. Reads the game log the profile already renders, so it adds no data requests.
function build(table) {
  const rows = [...table.querySelectorAll('tbody tr')].map((tr) => {
    const c = [...tr.children].map((td) => td.textContent.trim());
    const pts = parseFloat(c[2]);
    return { week: c[0], opp: c[1], pts: Number.isFinite(pts) ? pts : null, status: c[3] };
  });
  const played = rows.filter((r) => r.pts != null);
  if (played.length < 2) return null;
  const max = Math.max(...played.map((r) => r.pts), 1), avg = played.reduce((s, r) => s + r.pts, 0) / played.length;
  const bars = rows.map((r) => {
    const label = r.pts != null ? `Week ${r.week}${r.opp && r.opp !== '—' ? ' vs ' + r.opp : ''}: ${r.pts.toFixed(1)} pts · ${r.status}` : `Week ${r.week}: ${r.status || 'no game'}`;
    const cls = r.pts == null ? 'off' : r.status === 'Bench' ? 'bench' : 'on';
    return `<li class="${cls}" title="${label}" aria-label="${label}"><i style="height:${r.pts == null ? 0 : Math.max(3, (r.pts / max) * 100)}%"></i><span>${r.week}</span></li>`;
  }).join('');
  const el = document.createElement('div');
  el.className = 'rv-bars';
  el.innerHTML = `<div class="rv-bars-head"><small class="rv-k">Week by week</small><span>${avg.toFixed(1)} avg over ${played.length} games · peak ${max.toFixed(1)}</span></div><div class="rv-bars-plot" style="--avg:${((avg / max) * 100).toFixed(1)}"><ol>${bars}</ol><b class="rv-bars-avg" aria-hidden="true"></b></div>`;
  return el;
}
function sync(slot) {
  const table = slot.querySelector('table');
  if (!table || slot.querySelector('.rv-bars')) return;
  const el = build(table);
  if (el) slot.prepend(el);
}
new MutationObserver(() => {
  const slot = document.querySelector('#rv-logs-slot');
  if (slot) sync(slot);
}).observe(document.documentElement, { childList: true, subtree: true });
