// Pure helpers for the Trades page hero (no DOM).
export function tradeSummary(ledger, nameOf) {
  const counts = new Map();
  let moved = 0;
  for (const t of ledger) {
    for (const id of t.roster_ids || []) counts.set(id, (counts.get(id) || 0) + 1);
    moved += Object.keys(t.adds || {}).length;
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  const latest = ledger.length ? Math.max(...ledger.map((t) => Number(t.leg) || 0)) : 0;
  return {
    count: ledger.length,
    moved,
    latest,
    topName: top ? nameOf(top[0]) : "",
    topCount: top ? top[1] : 0,
  };
}
export function tradeHeroHtml(s, covered, esc) {
  const tile = (k, v, sub) => `<div><small>${k}</small><strong>${v}</strong><span>${sub}</span></div>`;
  return (
    `<header class="rv-lh rv-mh"><div class="rv-lh-top"><div><p class="rv-lh-k">TRADES</p><h1>Every deal, replayed.</h1>` +
    `<p class="rv-lh-sub">Follow the players, the lineup changes, and what each team gained.</p></div></div><div class="rv-lh-tiles">` +
    tile("Completed trades", s.count, "this season") +
    tile("Most active", s.topCount ? esc(s.topName) : "—", s.topCount ? `${s.topCount} trade${s.topCount === 1 ? "" : "s"}` : "no trades yet") +
    tile("Players moved", s.moved, "across all deals") +
    tile("With outcome evidence", covered, "both sides measurable") +
    `</div></header>`
  );
}
