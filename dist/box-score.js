// Box score for one matchup. Pure markup; all data and helpers are passed in.

export function slotRows(a, b, slots, pts) {
  const sa = a.starters || [], sb = b.starters || [];
  const n = Math.max(sa.length, sb.length);
  return Array.from({ length: n }, (_, i) => {
    const pa = pts(a, sa[i]), pb = pts(b, sb[i]);
    return { slot: slots[i] ?? 'FLEX', a: sa[i], b: sb[i], pa, pb, edge: pa === pb ? 0 : pa > pb ? 1 : -1, diff: Math.abs(pa - pb) };
  });
}

export function benchPoints(m, pts) {
  const starters = new Set(m.starters || []);
  return (m.players || []).filter((id) => !starters.has(id)).reduce((s, id) => s + pts(m, id), 0);
}

export function topPerformer(m, pts) {
  let best = null;
  for (const id of m.starters || []) {
    const p = pts(m, id);
    if (!best || p > best.p) best = { id, p };
  }
  return best;
}

export function boxScoreHtml({ pair, week, final, slots, pts, f, esc, team, avatar, record, playerName, photo = () => '', extra = '' }) {
  const [a, b] = pair;
  const sa = Number(a.points ?? 0), sb = Number(b.points ?? 0);
  const total = sa + sb;
  const share = total > 0 ? (sa / total) * 100 : 50;
  const lead = sa === sb ? -1 : sa > sb ? 0 : 1;
  const ta = team(a.roster_id), tb = team(b.roster_id);
  const side = (m, t, i, s) =>
    `<div class="bx-side${lead === i ? ' lead' : ''}">${avatar(t, true)}<b>${esc(t.name)}</b><small>${record(t)}</small><strong>${f(s, 2)}</strong></div>`;
  const rows = slotRows(a, b, slots, pts);
  const cell = (m, id, p, win, right) =>
    id == null
      ? `<div class="bx-p empty"></div>`
      : `<div class="bx-p${win ? ' win' : ''}${right ? ' right' : ''}">${photo(id)}<span class="bx-n">${esc(playerName(id))}</span><em>${f(p, 2)}</em></div>`;
  const list = rows
    .map((r) => `<div class="bx-row"><div class="bx-cell l">${cell(a, r.a, r.pa, r.edge === 1, false)}</div><span class="bx-slot">${esc(r.slot)}</span><div class="bx-cell r">${cell(b, r.b, r.pb, r.edge === -1, true)}</div></div>`)
    .join('');
  const ba = benchPoints(a, pts), bb = benchPoints(b, pts);
  const ma = topPerformer(a, pts), mb = topPerformer(b, pts);
  const stat = (label, va, vb) => `<div class="bx-stat"><b>${va}</b><span>${label}</span><b>${vb}</b></div>`;
  const star = (m) => (m ? `${esc(playerName(m.id))} · ${f(m.p, 1)}` : '—');
  const bench = (m) =>
    (m.players || []).filter((id) => !(m.starters || []).includes(id))
      .sort((x, y) => pts(m, y) - pts(m, x))
      .map((id) => `<div class="bx-bn"><span>${esc(playerName(id))}</span><em>${f(pts(m, id), 2)}</em></div>`).join('') || '<p>No bench data.</p>';
  const verdict = total <= 0 ? 'Scores not in yet' : lead < 0 ? 'Level' : `${esc(team((lead ? b : a).roster_id).name)} ${final ? 'won' : 'leads'} by ${f(Math.abs(sa - sb), 2)}`;
  return (
    `<div class="bx"><header class="bx-head"><p class="bx-k">WEEK ${week} · ${final ? 'FINAL' : 'LIVE OR SCHEDULED'}</p>` +
    `<div class="bx-top">${side(a, ta, 0, sa)}<span class="bx-vs">VS</span>${side(b, tb, 1, sb)}</div>` +
    `<div class="bx-split" aria-hidden="true"><i style="width:${share.toFixed(1)}%"></i></div><p class="bx-verdict">${verdict}</p></header>` +
    extra +
    `<section class="bx-stats">${stat('Starters', f(sa - 0, 2), f(sb, 2))}${stat('Bench points', f(ba, 2), f(bb, 2))}${stat('Top starter', star(ma), star(mb))}</section>` +
    `<section class="bx-lineup" aria-label="Lineup by slot"><div class="bx-cols"><span>${esc(ta.name)}</span><span></span><span>${esc(tb.name)}</span></div>${list}</section>` +
    `<details class="bx-bench"><summary>Bench contributions</summary><div class="bx-bgrid"><div>${bench(a)}</div><div>${bench(b)}</div></div></details></div>`
  );
}
