// Matchups, rebuilt. Pure markup builders: no DOM, no globals, so node --test can reach them.
// Everything the page needs (teams, scores, helpers) is passed in through `ctx`.

export const STATE_LABEL = { final: 'Final', live: 'In progress', next: 'Upcoming' };

export function weekState(week, completedWeeks, currentWeek) {
  if (week <= completedWeeks) return 'final';
  if (week === currentWeek) return 'live';
  return 'next';
}

// Two rosters in, everything a card needs out. `score` reads a roster's points.
export function gameModel(pair, { score, final, live }) {
  const [a, b] = pair;
  const sa = score(a), sb = score(b);
  const gap = Math.abs(sa - sb);
  const played = sa + sb > 0;
  return {
    sa, sb, gap, played,
    lead: !played || gap === 0 ? -1 : sa > sb ? 0 : 1,
    share: played ? (sa / (sa + sb)) * 100 : 50,
    state: final ? 'final' : live ? 'live' : 'next',
  };
}

// The week's three talking points. Only games with points on the board count.
export function weekNotes(pairs, { score }) {
  const played = pairs.filter((p) => score(p[0]) + score(p[1]) > 0);
  if (!played.length) return null;
  const rows = played.flat();
  const high = rows.reduce((m, r) => (score(r) > score(m) ? r : m), rows[0]);
  const gap = (p) => Math.abs(score(p[0]) - score(p[1]));
  const close = played.reduce((m, p) => (gap(p) < gap(m) ? p : m), played[0]);
  const blow = played.reduce((m, p) => (gap(p) > gap(m) ? p : m), played[0]);
  const winner = (p) => (score(p[0]) >= score(p[1]) ? p[0] : p[1]);
  const loser = (p) => (score(p[0]) >= score(p[1]) ? p[1] : p[0]);
  return {
    high: { row: high, value: score(high) },
    close: { winner: winner(close), loser: loser(close), value: gap(close) },
    blow: { winner: winner(blow), loser: loser(blow), value: gap(blow) },
  };
}

// Which game leads the page: yours if you are in the week, else the tightest played game.
export function featuredGame(pairs, { score, mineId }) {
  const mine = pairs.find((p) => p.some((r) => r.roster_id === mineId));
  if (mine) return { pair: mine, mine: true };
  if (!pairs.length) return null;
  const played = pairs.filter((p) => score(p[0]) + score(p[1]) > 0);
  const pool = played.length ? played : pairs;
  const gap = (p) => Math.abs(score(p[0]) - score(p[1]));
  return { pair: pool.reduce((m, p) => (gap(p) < gap(m) ? p : m), pool[0]), mine: false };
}

export function weekRailHtml({ weeks, active, completedWeeks, currentWeek }) {
  const items = Array.from({ length: weeks }, (_, k) => {
    const w = k + 1;
    const st = weekState(w, completedWeeks, currentWeek);
    const here = w === active;
    return `<button type="button" data-week="${w}" class="mu-wk mu-wk-${st}${here ? ' is-active' : ''}"${here ? ' aria-current="true"' : ''} aria-label="Week ${w}, ${st === 'next' ? 'upcoming' : st === 'live' ? 'in progress' : 'final'}"><span>${w}</span></button>`;
  }).join('');
  return `<nav class="mu-rail" aria-label="Weeks"><div class="mu-rail-track">${items}</div></nav>`;
}

const verdictText = (m, names, esc, f) => {
  if (!m.played) return 'Kickoff is still ahead';
  if (m.lead < 0) return 'Level';
  const who = esc(names[m.lead]);
  return m.state === 'final' ? `${who} won by ${f(m.gap, 2)}` : `${who} leads by ${f(m.gap, 2)}`;
};

function sideHtml(row, i, m, ctx) {
  const { team, avatar, esc, f, record, mineId } = ctx;
  const t = team(row.roster_id);
  const lead = m.lead === i;
  const score = i ? m.sb : m.sa;
  return `<div class="mu-side${lead ? ' is-lead' : ''}${row.roster_id === mineId ? ' is-mine' : ''}">${avatar(t, true)}<button type="button" class="mu-name" data-team="${t.id}">${esc(t.name)}</button><span class="mu-rec">${record(t)}</span><strong class="mu-score">${m.played ? f(score, 2) : '—'}</strong></div>`;
}

export function featureHtml(pair, ctx, mine) {
  const { team, esc, f, week } = ctx;
  const m = gameModel(pair, ctx);
  const names = pair.map((r) => team(r.roster_id).name);
  const label = mine ? 'Your matchup' : 'Game of the week';
  return `<section class="mu-feature mu-${m.state}" aria-label="${label}">
<header class="mu-feature-top"><span class="mu-chip mu-chip-${m.state}"><i aria-hidden="true"></i>${STATE_LABEL[m.state]}</span><span class="mu-feature-label">${label}</span></header>
<div class="mu-feature-body">${sideHtml(pair[0], 0, m, ctx)}<span class="mu-vs" aria-hidden="true">vs</span>${sideHtml(pair[1], 1, m, ctx)}</div>
<div class="mu-tug" role="img" aria-label="${esc(names[0])} ${m.played ? f(m.share, 0) : '50'} percent of the points"><i style="width:${m.share.toFixed(1)}%"></i></div>
<footer class="mu-feature-foot"><p>${verdictText(m, names, esc, f)}</p><button type="button" class="mu-btn" data-match="${week}:${pair[0].matchup_id}">Open box score</button></footer></section>`;
}

export function notesHtml(notes, ctx) {
  if (!notes) return '';
  const { team, avatar, esc, f } = ctx;
  const nm = (r) => esc(team(r.roster_id).name);
  const item = (label, value, row, sub) => `<li><span class="mu-note-k">${label}</span><strong>${value}</strong><span class="mu-note-who">${avatar(team(row.roster_id))}<span>${sub}</span></span></li>`;
  return `<ul class="mu-notes" aria-label="Week highlights">${item('Top score', f(notes.high.value, 1), notes.high.row, nm(notes.high.row))}${item('Closest finish', f(notes.close.value, 1), notes.close.winner, `${nm(notes.close.winner)} over ${nm(notes.close.loser)}`)}${item('Biggest win', f(notes.blow.value, 1), notes.blow.winner, `${nm(notes.blow.winner)} over ${nm(notes.blow.loser)}`)}</ul>`;
}

export function gameCardHtml(pair, ctx) {
  const { team, avatar, esc, f, record, week, mineId } = ctx;
  const m = gameModel(pair, ctx);
  const names = pair.map((r) => team(r.roster_id).name);
  const row = (r, i) => {
    const t = team(r.roster_id);
    return `<div class="mu-row${m.lead === i ? ' is-lead' : ''}${r.roster_id === mineId ? ' is-mine' : ''}">${avatar(t)}<span class="mu-who"><b>${esc(t.name)}</b><small>${record(t)}</small></span><strong>${m.played ? f(i ? m.sb : m.sa, 2) : '—'}</strong></div>`;
  };
  const foot = !m.played ? 'Not started' : m.lead < 0 ? 'Level' : `${m.state === 'final' ? 'Won' : 'Up'} by ${f(m.gap, 2)}`;
  return `<button type="button" class="mu-card mu-${m.state}" data-match="${week}:${pair[0].matchup_id}" aria-label="${esc(names[0])} versus ${esc(names[1])}, open box score"><span class="mu-card-top"><span class="mu-chip mu-chip-${m.state}"><i aria-hidden="true"></i>${STATE_LABEL[m.state]}</span><span class="mu-card-foot">${foot}</span></span>${row(pair[0], 0)}${row(pair[1], 1)}<span class="mu-tug mu-tug-slim" aria-hidden="true"><i style="width:${m.share.toFixed(1)}%"></i></span></button>`;
}

export function matchupsPageHtml(ctx) {
  const { pairs, week, weeks, completedWeeks, currentWeek, esc, mineId } = ctx;
  const state = weekState(week, completedWeeks, currentWeek);
  const feat = featuredGame(pairs, ctx);
  const rest = feat ? pairs.filter((p) => p !== feat.pair) : pairs;
  const notes = weekNotes(pairs, ctx);
  const prev = week > 1 ? `<button type="button" class="mu-step" data-week="${week - 1}" aria-label="Previous week">‹</button>` : '<span class="mu-step is-off" aria-hidden="true">‹</span>';
  const next = week < weeks ? `<button type="button" class="mu-step" data-week="${week + 1}" aria-label="Next week">›</button>` : '<span class="mu-step is-off" aria-hidden="true">›</span>';
  const back = week !== currentWeek ? `<button type="button" class="mu-btn mu-btn-quiet" data-action="current-week">Back to this week</button>` : '';
  const foot = state === 'final'
    ? `Week ${week} is complete by the league’s last-scored-week boundary.`
    : 'Scores are live, scheduled or not yet verified. They do not enter completed-week rankings.';
  const sel = (ctx.pickId != null && pairs.find((p) => String(p[0].matchup_id) === String(ctx.pickId))) || (feat && feat.pair) || pairs[0];
  const isMine = (p) => p.some((r) => r.roster_id === mineId);
  const picks = pairs.length > 1
    ? `<nav class="mu-picks" aria-label="Matchups this week">${pairs.map((p) => `<button type="button" class="mu-pick${isMine(p) ? ' is-mine' : ''}" data-mu-pick="${p[0].matchup_id}" aria-pressed="${p === sel}">${p.map((r) => esc(ctx.team(r.roster_id).name)).join(' <i>vs</i> ')}</button>`).join('')}</nav>`
    : '';
  const body = !pairs.length
    ? `<p class="mu-empty">No matchups are posted for week ${week} yet. Check back once Sleeper publishes the schedule.</p>`
    : picks + (ctx.fieldFor ? ctx.fieldFor(sel, isMine(sel)) : '');
  void esc; void mineId;
  return `<div class="mu"><header class="mu-head"><div class="mu-title"><h1>Week ${week}</h1><span class="mu-chip mu-chip-${state}"><i aria-hidden="true"></i>${STATE_LABEL[state]}</span></div><div class="mu-nav">${prev}${next}${back}</div></header>${weekRailHtml({ weeks, active: week, completedWeeks, currentWeek })}${body}<p class="mu-foot">${foot}</p></div>`;
}

/* ───────────────────────── Box score ───────────────────────── */

export function slotRows(a, b, slots, pts) {
  const sa = a.starters || [], sb = b.starters || [];
  const n = Math.max(sa.length, sb.length);
  return Array.from({ length: n }, (_, i) => {
    const pa = pts(a, sa[i]), pb = pts(b, sb[i]);
    return { slot: slots[i] ?? 'FLEX', a: sa[i], b: sb[i], pa, pb, edge: pa === pb ? 0 : pa > pb ? 1 : -1, top: Math.max(pa, pb, 0.01) };
  });
}

export function benchPoints(m, pts) {
  const starters = new Set(m.starters || []);
  return (m.players || []).filter((id) => !starters.has(id)).reduce((s, id) => s + pts(m, id), 0);
}

export function topStarter(m, pts) {
  let best = null;
  for (const id of m.starters || []) {
    const p = pts(m, id);
    if (!best || p > best.p) best = { id, p };
  }
  return best;
}

export function outlookHtml(o, esc, pct) {
  if (!o) return '<p class="bx2-note">Not enough completed games on both sides for a baseline yet.</p>';
  const cell = (k, v, s) => `<div><span>${k}</span><strong>${v}</strong><small>${s}</small></div>`;
  return `<section class="bx2-outlook" aria-label="Matchup outlook"><header><h3>Matchup outlook</h3><span class="mu-chip mu-chip-model"><i aria-hidden="true"></i>Baseline</span></header><div class="bx2-outlook-grid">${cell(esc(o.name), pct(o.win), 'win frequency')}${cell('Tie', pct(o.tie), `${o.samples} score pairs`)}${cell('Within 5', pct(o.close), 'close finish')}${cell('30+ margin', pct(o.blowout), 'lopsided')}</div><p class="bx2-note">Every historical score from one team paired with every score from the other. It describes both teams’ past, not this week’s injuries or lineups.</p></section>`;
}

export function boxScoreHtml({ pair, week, final, slots, pts, f, esc, team, avatar, record, playerName, outlook = '', field = '' }) {
  const [a, b] = pair;
  const sa = Number(a.points ?? 0), sb = Number(b.points ?? 0);
  const m = gameModel(pair, { score: (r) => Number(r.points ?? 0), final, live: !final });
  const ta = team(a.roster_id), tb = team(b.roster_id);
  const side = (t, i, s) => `<div class="bx2-side${m.lead === i ? ' is-lead' : ''}">${avatar(t, true)}<b>${esc(t.name)}</b><small>${record(t)}</small><strong>${m.played ? f(s, 2) : '—'}</strong></div>`;
  const ba = benchPoints(a, pts), bb = benchPoints(b, pts);
  const ma = topStarter(a, pts), mb = topStarter(b, pts);
  const compare = (label, va, vb, na, nb) => {
    const total = na + nb;
    const left = total > 0 ? (na / total) * 100 : 50;
    return `<div class="bx2-cmp"><b>${va}</b><span>${label}</span><b>${vb}</b><i class="bx2-cmp-bar" aria-hidden="true"><u style="width:${left.toFixed(1)}%"></u></i></div>`;
  };
  const star = (x) => (x ? `${esc(playerName(x.id))} · ${f(x.p, 1)}` : '—');
  const rows = slotRows(a, b, slots, pts);
  const cell = (id, p, win, right) => id == null
    ? '<div class="bx2-p is-empty"></div>'
    : `<div class="bx2-p${win ? ' is-win' : ''}${right ? ' is-right' : ''}"><span class="bx2-n">${esc(playerName(id))}</span><em>${f(p, 2)}</em></div>`;
  const lineup = rows.map((r) => `<div class="bx2-row">${cell(r.a, r.pa, r.edge === 1, false)}<span class="bx2-slot">${esc(r.slot)}</span>${cell(r.b, r.pb, r.edge === -1, true)}</div>`).join('');
  const bench = (x) => (x.players || []).filter((id) => !(x.starters || []).includes(id)).sort((p, q) => pts(x, q) - pts(x, p))
    .map((id) => `<div class="bx2-bn"><span>${esc(playerName(id))}</span><em>${f(pts(x, id), 2)}</em></div>`).join('') || '<p class="bx2-note">No bench data.</p>';
  const names = [ta.name, tb.name];
  return `<div class="bx2"><header class="bx2-head"><p class="bx2-k"><span>Week ${week}</span><span class="mu-chip mu-chip-${m.state}"><i aria-hidden="true"></i>${STATE_LABEL[m.state]}</span></p><div class="bx2-top">${side(ta, 0, sa)}<span class="mu-vs" aria-hidden="true">vs</span>${side(tb, 1, sb)}</div><div class="mu-tug" aria-hidden="true"><i style="width:${m.share.toFixed(1)}%"></i></div><p class="bx2-verdict">${verdictText(m, names, esc, f)}</p></header>${field}${outlook}<section class="bx2-compare" aria-label="Head to head">${compare('Starters', f(sa, 2), f(sb, 2), sa, sb)}${compare('Bench', f(ba, 2), f(bb, 2), ba, bb)}<div class="bx2-cmp bx2-cmp-text"><b>${star(ma)}</b><span>Top starter</span><b>${star(mb)}</b></div></section><section class="bx2-lineup" aria-label="Lineup by slot"><div class="bx2-cols"><span>${esc(ta.name)}</span><span></span><span>${esc(tb.name)}</span></div>${lineup}</section><details class="bx2-bench"><summary>Bench</summary><div class="bx2-bgrid"><div>${bench(a)}</div><div>${bench(b)}</div></div></details></div>`;
}
