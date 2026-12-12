// Playoffs, rebuilt. Pure markup and models: no DOM, no globals, so node --test can reach them.
// app.js owns state and events; it hands each builder the data and helpers it needs.
import { remainingGames, qualification, bracketOdds } from './playoff-live.js';

export const hue = (id) => (Number(id) * 47) % 360;
export const TABS = [['overview', 'Overview'], ['scenarios', 'Scenarios'], ['odds', 'Title odds'], ['clinch', 'Clinching'], ['whatif', 'What-ifs']];

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const share = (row, key) => (row.n ? row[key] / row.n : 0);

export function ordinal(n) {
  const words = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  return words[n] || `${n}th`;
}

export function titleRank(rows, id) {
  const order = [...rows].sort((a, b) => share(b, 'champion') - share(a, 'champion'));
  const i = order.findIndex((r) => r.id === id);
  return i < 0 ? null : i + 1;
}

// The four nested chances for one team, outermost first.
export function stageChances(row) {
  return [
    { key: 'playoffs', label: 'Make the playoffs', short: 'Playoffs', v: clamp01(row.odds) },
    { key: 'semi', label: 'Reach the semifinal', short: 'Semifinal', v: clamp01(share(row, 'semifinals')) },
    { key: 'final', label: 'Reach the final', short: 'Final', v: clamp01(share(row, 'finals')) },
    { key: 'title', label: 'Win the title', short: 'Title', v: clamp01(share(row, 'champion')) },
  ];
}

// Concentric progress rings, outermost ring is the widest net. Starts at 12 o'clock.
export function ringsSvg(stages, uid = 'po') {
  const cx = 130, stroke = 17, gap = 7;
  const radii = stages.map((_, i) => 118 - i * (stroke + gap));
  const parts = stages.map((s, i) => {
    const r = radii[i], c = 2 * Math.PI * r;
    const v = s.v > 0 ? Math.max(s.v, 0.012) : 0;
    const dash = (c * v).toFixed(2);
    return `<circle class="po-ring-track" cx="${cx}" cy="${cx}" r="${r}" stroke-width="${stroke}"/><circle class="po-ring po-ring-${s.key}" cx="${cx}" cy="${cx}" r="${r}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>`;
  }).join('');
  return `<svg viewBox="0 0 260 260" role="img" aria-label="${stages.map((s) => `${s.label} ${Math.round(s.v * 1000) / 10} percent`).join(', ')}" data-uid="${uid}">${parts}</svg>`;
}

export function heroHtml({ rows, selected, teamName, teamOptions, pct, esc, slots, busy, emptyNote }) {
  const row = rows?.find((r) => r.id === selected);
  const picker = `<label class="po-who"><span>Viewing</span><select id="lab-team" aria-label="Team to view">${teamOptions}</select></label>`;
  if (!row) {
    const stages = ['playoffs', 'semi', 'final', 'title'].map((key) => ({ key, v: 0, label: key }));
    return `<header class="po-hero po-hero-empty"><div class="po-hero-copy">${picker}<h1>${busy ? 'Simulating the season…' : 'Odds aren’t available yet'}</h1><p>${esc(emptyNote || (busy ? 'Running 3,000 sampled seasons. This takes a few seconds.' : 'Odds need a completed week and a standard head-to-head schedule.'))}</p></div><figure class="po-rings" aria-hidden="true">${ringsSvg(stages)}</figure></header>`;
  }
  const stages = stageChances(row);
  const rank = titleRank(rows, selected);
  const lead = rank === 1 ? 'The title favorite.' : `Title odds rank ${ordinal(rank)} of ${rows.length}.`;
  const bye = slots === 6 && row.bye ? ` ${pct(share(row, 'bye'))} to earn a first-round bye.` : '';
  const legend = stages.map((s) => `<li class="po-leg-${s.key}"><i aria-hidden="true"></i><span>${s.short}</span><b>${pct(s.v)}</b></li>`).join('');
  return `<header class="po-hero" style="--h:${hue(selected)}"><div class="po-hero-copy">${picker}<h1><span class="po-hero-num">${pct(stages[3].v)}</span> to win the title</h1><p>${esc(teamName)}. ${lead} ${pct(stages[0].v)} to make the playoffs.${bye}</p><div class="po-actions"><button type="button" class="po-btn is-primary" data-lab-tab="scenarios">Try a scenario</button><button type="button" class="po-btn" data-lab-tab="odds">Every team’s odds</button></div></div><figure class="po-rings"><div class="po-ring-wrap">${ringsSvg(stages)}</div><figcaption><ul>${legend}</ul></figcaption></figure></header>`;
}

export function tabsHtml(active) {
  return `<nav class="po-tabs" aria-label="Playoff sections">${TABS.map(([id, label]) => `<button type="button" data-lab-tab="${id}" aria-pressed="${active === id}" class="${active === id ? 'is-active' : ''}">${label}</button>`).join('')}</nav>`;
}

const section = (title, sub, body, cls = '') => `<section class="po-sec ${cls}"><header class="po-sec-h"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</header>${body}</section>`;

/* ───────────────────────── Overview ───────────────────────── */

export function bracketModel(n) {
  const S = (seed) => ({ seed });
  const W = (r, g) => ({ from: [r, g] });
  if (n === 4) return [[[S(1), S(4)], [S(2), S(3)]], [[W(0, 0), W(0, 1)]]];
  if (n === 6) return [[[S(3), S(6)], [S(4), S(5)]], [[S(1), W(0, 1)], [S(2), W(0, 0)]], [[W(1, 0), W(1, 1)]]];
  if (n === 8) return [[[S(1), S(8)], [S(4), S(5)], [S(2), S(7)], [S(3), S(6)]], [[W(0, 0), W(0, 1)], [W(0, 2), W(0, 3)]], [[W(1, 0), W(1, 1)]]];
  return [];
}

export function roundNames(n, count) {
  const names = n === 6 ? ['Wild card', 'Semifinals', 'Final'] : n === 8 ? ['Quarterfinals', 'Semifinals', 'Final'] : ['Semifinals', 'Final'];
  return names.slice(-count);
}

export function seedOrder(rows, slots) {
  return [...rows].sort((a, b) => (a.expectedSeed ?? 99) - (b.expectedSeed ?? 99)).slice(0, slots);
}

export function bracketHtml({ rows, selected, slots, team, esc, pct, avatar }) {
  const model = bracketModel(slots);
  if (!model.length) return '';
  const seeded = seedOrder(rows, slots);
  const names = roundNames(slots, model.length);
  const slot = (sl) => {
    if (sl.seed) {
      const r = seeded[sl.seed - 1], t = r && team(r.id);
      if (!t) return `<div class="po-bk-slot"><b>${sl.seed}</b><span>Open</span></div>`;
      return `<button type="button" class="po-bk-slot${r.id === selected ? ' is-mine' : ''}" data-title-team="${r.id}"><b>${sl.seed}</b>${avatar(t)}<span>${esc(t.name)}</span><em>${pct(share(r, 'champion'))}</em></button>`;
    }
    return `<div class="po-bk-slot is-ghost"><b></b><span>Winner of ${esc(names[sl.from[0]].toLowerCase())} ${sl.from[1] + 1}</span></div>`;
  };
  const cols = model.map((games, ri) => `<div class="po-bk-col"><h3>${esc(names[ri])}</h3><div class="po-bk-games">${games.map((g) => `<div class="po-bk-game">${g.map(slot).join('')}</div>`).join('')}</div></div>`).join('');
  const bye = slots === 6 ? ' Seeds 1 and 2 skip the wild-card round.' : '';
  return `<div class="po-bk" style="--cols:${model.length}">${cols}</div><p class="po-note">Teams sit where they finish most often across the sampled seasons. The percentage is each team’s title chance. Real brackets are decided by results.${bye}</p>`;
}

export function favoritesHtml({ rows, selected, team, esc, pct, avatar }) {
  const order = [...rows].sort((a, b) => share(b, 'champion') - share(a, 'champion'));
  const top = Math.max(0.0001, share(order[0] || { n: 1, champion: 0 }, 'champion'));
  return `<ol class="po-board">${order.map((r, i) => {
    const t = team(r.id), v = share(r, 'champion');
    return `<li><button type="button" style="--h:${hue(r.id)}" class="po-board-row${r.id === selected ? ' is-mine' : ''}" data-title-team="${r.id}"><span class="po-rank">${i + 1}</span>${avatar(t)}<span class="po-board-name"><b>${esc(t.name)}</b><i class="po-meter" aria-hidden="true"><u style="width:${((v / top) * 100).toFixed(1)}%"></u></i></span><strong>${pct(v)}</strong></button></li>`;
  }).join('')}</ol>`;
}

export function seedCells(row, slots) {
  const n = row.n || 1;
  const cells = Array.from({ length: slots }, (_, i) => (row.seeds?.[i] ?? 0) / n);
  return { cells, miss: Math.max(0, 1 - cells.reduce((a, b) => a + b, 0)) };
}

export function seedMapHtml({ rows, selected, slots, team, esc, avatar }) {
  const order = [...rows].sort((a, b) => (a.expectedSeed ?? 99) - (b.expectedSeed ?? 99));
  const cell = (p, out) => `<span class="po-cell${out ? ' is-out' : ''}${p >= 0.3 ? ' is-hot' : ''}" style="--a:${Math.min(1, p * 1.6).toFixed(3)}">${p >= 0.04 ? Math.round(p * 100) : ''}</span>`;
  const head = Array.from({ length: slots }, (_, i) => `<span>${i + 1}</span>`).join('') + '<span>Out</span>';
  const body = order.map((r) => {
    const t = team(r.id), { cells, miss } = seedCells(r, slots);
    return `<button type="button" class="po-seed-row${r.id === selected ? ' is-mine' : ''}" data-title-team="${r.id}"><span class="po-seed-who">${avatar(t)}<b>${esc(t.name)}</b></span>${cells.map((p) => cell(p, false)).join('')}${cell(miss, true)}</button>`;
  }).join('');
  return `<div class="po-seed" style="--slots:${slots}"><div class="po-seed-row is-head"><span></span>${head}</div>${body}</div><p class="po-note">Share of sampled seasons ending in each seed. Seeds 1 to ${slots} make the playoffs.</p>`;
}

export function overviewHtml(c) {
  if (!c.rows) return `<p class="po-empty">${c.esc(c.emptyNote || 'Run the simulation to see the picture.')}</p>`;
  return section('If the seeds hold', 'The bracket as the odds see it today.', bracketHtml(c)) +
    section('Title favorites', 'Tap a team to see its road.', favoritesHtml(c)) +
    section('Where everyone lands', '', seedMapHtml(c));
}

/* ───────────────────────── Scenarios ───────────────────────── */

export function resultsModel({ sim, baseline, selected, lockCount, places, slots }) {
  if (!sim || !baseline) return null;
  const base = new Map(baseline.map((b) => [b.id, b]));
  const pairs = sim.map((r) => [r, base.get(r.id) ?? r]).sort((a, b) => b[0].odds - a[0].odds);
  const movers = [...pairs].sort((a, b) => (b[0].odds - b[1].odds) - (a[0].odds - a[1].odds));
  const rows = pairs.map(([r, b]) => ({
    id: r.id,
    odds: r.odds, oddsBase: b.odds,
    bye: share(r, 'bye'), byeBase: share(b, 'bye'),
    title: share(r, 'champion'), titleBase: share(b, 'champion'),
    seed: r.expectedSeed, seedBase: b.expectedSeed,
    wins: r.expectedWins, losses: Math.max(0, places - r.expectedWins),
  }));
  const mine = sim.find((r) => r.id === selected), mineBase = base.get(selected) ?? mine;
  const cutoff = (row) => Object.entries(row.cutoff || {}).reduce((s, [w, n]) => s + (Number(w) * n) / row.n, 0);
  return {
    rows, slots, lockCount,
    biggest: lockCount && movers.length ? { up: movers[0], down: movers[movers.length - 1] } : null,
    cutoff: sim[0] ? cutoff(sim[0]) : null, cutoffBase: baseline[0] ? cutoff(baseline[0]) : null,
    seeds: mine ? mine.seeds.map((n, i) => ({ seed: i + 1, v: n / mine.n, base: (mineBase.seeds?.[i] ?? 0) / (mineBase.n || 1) })) : [],
  };
}

const deltaChip = (now, base, pp = 100) => {
  const d = (now - base) * pp;
  if (Math.abs(d) < 0.05) return '';
  return `<small class="po-delta ${d > 0 ? 'is-up' : 'is-down'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)}</small>`;
};

export function resultsHtml(m, { team, esc, pct, avatar, f, selected, name }) {
  if (!m) return '';
  const showBye = m.slots === 6;
  const impact = m.biggest
    ? `<p class="po-impact"><b>Biggest swing</b><span>${esc(name(m.biggest.up[0].id))} ${deltaText(m.biggest.up)} for the playoffs${m.biggest.down[0].id !== m.biggest.up[0].id ? `, ${esc(name(m.biggest.down[0].id))} ${deltaText(m.biggest.down)}` : ''}.</span></p>`
    : '';
  const head = `<div class="po-res-row is-head${showBye ? '' : ' no-bye'}"><span></span><span>Playoffs</span>${showBye ? '<span class="po-c-bye">Bye</span>' : ''}<span>Title</span><span class="po-res-seed">Seed</span></div>`;
  const body = m.rows.map((r, i) => {
    const t = team(r.id);
    const cell = (v, b) => `<span class="po-res-cell"><b>${pct(v)}</b>${deltaChip(v, b)}<i class="po-meter" aria-hidden="true"><u style="width:${(v * 100).toFixed(1)}%"></u></i></span>`;
    return `<button type="button" class="po-res-row${showBye ? '' : ' no-bye'}${r.id === selected ? ' is-mine' : ''}" data-title-team="${r.id}"><span class="po-res-who"><em>${i + 1}</em>${avatar(t)}<span><b>${esc(t.name)}</b><small>${f(r.wins)}–${f(r.losses)} projected</small></span></span>${cell(r.odds, r.oddsBase)}${showBye ? cell(r.bye, r.byeBase).replace('po-res-cell','po-res-cell po-c-bye') : ''}${cell(r.title, r.titleBase)}<span class="po-res-seed">${f(r.seed)}</span></button>`;
  }).join('');
  const seedTop = Math.max(0.0001, ...m.seeds.map((x) => x.v));
  const seeds = m.seeds.length
    ? `<div class="po-seedbars"><h3>${esc(name(selected))}’s seed odds</h3><div>${m.seeds.map((s) => `<div class="po-sb"><i style="height:${Math.max(2, (s.v / seedTop) * 100).toFixed(1)}%"></i><b>${Math.round(s.v * 100)}%</b><span>${s.seed}</span></div>`).join('')}</div></div>`
    : '';
  const cut = m.cutoff != null ? `<p class="po-note">Expected cutoff for a playoff spot: ${f(m.cutoff)} win equivalents${m.cutoffBase != null && Math.abs(m.cutoff - m.cutoffBase) > 0.04 ? ` (was ${f(m.cutoffBase)})` : ''}. 0% and 100% describe sampled paths, not certainty.</p>` : '';
  return `${impact}<div class="po-res">${head}${body}</div>${seeds}${cut}`;
}
const deltaText = ([r, b]) => { const d = (r.odds - b.odds) * 100; return `${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} pts`; };

export function scenarioHtml(c) {
  const { esc, avatar, team, record, supported, games, lockChips, weekOptions, reseed, finalWeeks, busy, locks, message } = c;
  if (message) return section('Scenarios', '', `<p class="po-empty">${esc(message)}</p>`);
  if (!supported) return section('Scenarios', '', '<p class="po-empty">Scenarios need a complete head-to-head schedule, 4, 6 or 8 playoff teams and three completed games per team.</p>');
  const sel = (id, label, options) => `<label class="po-field"><span>${label}</span><select id="${id}">${options}</select></label>`;
  const controls = `<div class="po-fields">${sel('scenario-week', 'Week', weekOptions)}${sel('reseed', 'Bracket', `<option value="false"${reseed ? '' : ' selected'}>Fixed bracket</option><option value="true"${reseed ? ' selected' : ''}>Reseed each round</option>`)}${sel('final-weeks', 'Final', `<option value="1"${finalWeeks === 1 ? ' selected' : ''}>One week</option><option value="2"${finalWeeks === 2 ? ' selected' : ''}>Two weeks</option>`)}</div>`;
  const cards = games.map((g) => {
    const pick = (side, other) => {
      const t = team(side), on = g.winner === side;
      return `<button type="button" class="po-pick${on ? ' is-picked' : ''}" data-lock="${g.key}:${side}" aria-pressed="${on}">${avatar(t)}<span><b>${esc(t.name)}</b><small>${record(t)}</small></span><i aria-hidden="true">${on ? '✓' : ''}</i></button>`;
    };
    return `<article class="po-game">${pick(g.a, g.b)}<span class="po-or" aria-hidden="true">or</span>${pick(g.b, g.a)}<details class="po-exact"><summary>Set exact scores</summary><form class="scenario-score" data-key="${g.key}" data-ids="${g.a}:${g.b}"><label>${esc(team(g.a).name)}<input name="left" type="number" step=".01" required value="${g.scores?.[0] ?? ''}" inputmode="decimal"></label><label>${esc(team(g.b).name)}<input name="right" type="number" step=".01" required value="${g.scores?.[1] ?? ''}" inputmode="decimal"></label><button type="submit" class="po-btn is-primary">Lock scores</button></form></details></article>`;
  }).join('');
  const chips = lockChips.map((l) => `<button type="button" class="po-chip" data-lock="${l.key}:0">${esc(l.label)}<span aria-hidden="true">×</span></button>`).join('');
  const actions = `<div class="po-run"><div class="po-chips">${chips}</div><div class="po-actions"><button type="button" class="po-btn is-primary" data-action="simulate"${busy ? ' disabled' : ''}>${busy ? 'Recalculating…' : 'Run simulation'}</button><button type="button" class="po-btn" data-action="reset-sim"${Object.keys(locks).length ? '' : ' disabled'}>Reset outcomes</button></div></div>`;
  return section('Pick the winners', 'Lock a result and the odds update for every team in the league.', controls + `<div class="po-games">${cards}</div>` + actions) +
    `<section class="po-sec" id="sim-results" aria-live="polite"><header class="po-sec-h"><h2>The odds, after your picks</h2><p>3,000 sampled seasons. Unlocked games use historical scoring.</p></header>${c.results || '<p class="po-empty">Run the simulation to see how your picks move the league.</p>'}</section>`;
}

/* ───────────────────────── Title odds & rooting ───────────────────────── */

export function oddsSwitchHtml(view) {
  return `<div class="po-switch" role="group" aria-label="Title odds sections">${[['odds', 'Odds'], ['guide', 'Rooting guide']].map(([id, l]) => `<button type="button" data-odds-view="${id}" aria-pressed="${view === id}" class="${view === id ? 'is-active' : ''}">${l}</button>`).join('')}</div>`;
}

export function oddsHtml({ rows, selected, team, esc, pct, avatar, f, pathHtml }) {
  if (!rows) return '<p class="po-empty">Run a simulation to see title odds.</p>';
  const order = [...rows].sort((a, b) => share(b, 'champion') - share(a, 'champion'));
  const medal = ['gold', 'silver', 'bronze'];
  const podium = order.slice(0, 3).map((r, i) => {
    const t = team(r.id);
    return `<button type="button" class="po-pod is-${medal[i]}${r.id === selected ? ' is-mine' : ''}" style="--h:${hue(r.id)}" data-title-team="${r.id}"><span class="po-pod-rank">${i + 1}</span>${avatar(t, true)}<b>${esc(t.name)}</b><strong>${pct(share(r, 'champion'))}</strong><small>${pct(share(r, 'finals'))} reach the final</small></button>`;
  }).join('');
  const rest = order.slice(3).map((r, i) => {
    const t = team(r.id);
    return `<li><button type="button" class="po-line${r.id === selected ? ' is-mine' : ''}" data-title-team="${r.id}"><em>${i + 4}</em>${avatar(t)}<b>${esc(t.name)}</b><span class="po-line-s">${pct(share(r, 'finals'))} final</span><strong>${pct(share(r, 'champion'))}</strong></button></li>`;
  }).join('');
  const mine = rows.find((r) => r.id === selected);
  let mineHtml = '';
  if (mine) {
    const st = stageChances(mine);
    const funnel = st.map((s, i) => {
      const conv = i && st[i - 1].v > 0 ? `<small>${pct(s.v / st[i - 1].v)} of the step before</small>` : '<small>Where it starts</small>';
      return `<li class="po-step po-step-${s.key}"><span>${s.label}</span><b>${pct(s.v)}</b><i class="po-meter" aria-hidden="true"><u style="width:${(s.v * 100).toFixed(1)}%"></u></i>${conv}</li>`;
    }).join('');
    const opp = Object.entries(mine.finalOpponents || {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([id, n]) => {
      const v = n / Math.max(mine.finals, 1);
      return `<li><span class="po-opp">${avatar(team(Number(id)))}<b>${esc(team(Number(id)).name)}</b></span><i class="po-meter" aria-hidden="true"><u style="width:${(v * 100).toFixed(1)}%"></u></i><strong>${pct(v)}</strong></li>`;
    }).join('');
    mineHtml = `<div class="po-two"><div><h3>${esc(team(selected).name)}’s road</h3><ol class="po-funnel">${funnel}</ol></div><div><h3>Likely final opponents</h3><ul class="po-opps">${opp || '<li class="po-empty">No sampled finals yet.</li>'}</ul><p class="po-note">Share of this team’s sampled final appearances. It is not the chance the matchup happens.</p></div></div>`;
  }
  return section('Who wins it all', '3,000 sampled seasons.', `<div class="po-podium">${podium}</div>${rest ? `<ul class="po-lines">${rest}</ul>` : ''}`) + mineHtml + (pathHtml || '');
}

export function frontierHtml(mine, { esc, pct, f }) {
  const rows = Object.entries(mine?.records || {}).sort((a, b) => Number(a[0]) - Number(b[0]));
  if (!rows.length) return '';
  return section('Your qualification line', 'How often this team makes it at each final win total. It is a sampled rate, not an exact clinching threshold.', `<ul class="po-frontier">${rows.map(([w, v]) => {
    const total = v.total ?? v.count ?? 0, made = v.qualified ?? v.made ?? 0;
    const q = total ? made / total : 0;
    return `<li><span>${esc(w)} wins</span><i class="po-meter" aria-hidden="true"><u style="width:${(q * 100).toFixed(1)}%"></u></i><strong>${pct(q)}</strong><small>${f(total, 0)} paths</small></li>`;
  }).join('')}</ul>`);
}

const GOALS = [['auto', 'What matters most right now'], ['playoffs', 'Make the playoffs'], ['seed', 'Improve final standing'], ['bye', 'Earn a bye'], ['title', 'Win the championship']];
const GOAL_NAME = { seed: 'final standing', title: 'the championship', bye: 'a first-round bye', playoffs: 'a playoff spot' };

export function rootingModel({ rooting, selected, goal, name }) {
  if (!rooting?.length) return null;
  const g = goal === 'auto' ? rooting[0].rows.find((r) => r.id === selected)?.goal || 'playoffs' : goal;
  const key = g === 'title' ? 'Title' : g === 'bye' ? 'Bye' : 'Odds';
  const items = rooting.map((r) => {
    const focus = r.rows.find((row) => row.id === selected);
    const a = g === 'seed' ? -(focus?.a.seed ?? 0) : r['a' + key] || 0;
    const b = g === 'seed' ? -(focus?.b.seed ?? 0) : r['b' + key] || 0;
    const delta = Math.abs(a - b);
    const strong = delta >= (g === 'seed' ? 0.1 : 0.03);
    return {
      delta, strong, pick: a >= b ? r.a : r.b, a: r.a, b: r.b, av: a, bv: b,
      mixed: r.aOdds > r.bOdds !== r.aTitle > r.bTitle,
      swing: g === 'seed' ? `${delta.toFixed(1)} places` : `${(delta * 100).toFixed(1)} pts`,
    };
  });
  const lead = items.filter((x) => x.strong).sort((x, y) => y.delta - x.delta);
  const low = items.filter((x) => !x.strong).sort((x, y) => y.delta - x.delta);
  return { goal: g, goalName: GOAL_NAME[g], lead, low };
}

export function rootingHtml(model, { rootingGoal, esc, pct, f, name, team, avatar, teamName }) {
  if (!model) return '<p class="po-empty">Run a simulation to see who to root for.</p>';
  const card = (x) => {
    const fmt = (v) => (model.goal === 'seed' ? `seed ${f(-v)}` : pct(v));
    const t = team(x.pick);
    return `<article class="po-root${x.strong ? '' : ' is-weak'}"><header>${x.strong ? `${avatar(t)}<h3>Root for ${esc(name(x.pick))}</h3>` : `<h3>${esc(name(x.a))} vs ${esc(name(x.b))}</h3>`}<span class="po-root-swing">${x.swing}</span></header><p>${esc(name(x.a))} wins: <b>${fmt(x.av)}</b>. ${esc(name(x.b))} wins: <b>${fmt(x.bv)}</b>.</p>${x.mixed ? '<p class="po-root-mixed">The playoff and title goals favor different outcomes in this sample.</p>' : ''}</article>`;
  };
  const picker = `<label class="po-field"><span>Goal</span><select id="rooting-goal">${GOALS.map(([v, l]) => `<option value="${v}"${rootingGoal === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const body = (model.lead.length ? `<div class="po-roots">${model.lead.map(card).join('')}</div>` : `<p class="po-empty">No game moves ${esc(model.goalName)} by a meaningful amount for ${esc(teamName)} this week.</p>`) +
    (model.low.length ? `<details class="po-fold"><summary>${model.low.length} ${model.low.length === 1 ? 'game barely moves' : 'games barely move'} the needle</summary><div class="po-roots">${model.low.map(card).join('')}</div></details>` : '');
  return section('Who to root for', `Aimed at ${esc(model.goalName)} for ${esc(teamName)}. Gaps under 3 points are weak evidence.`, `<div class="po-fields">${picker}<button type="button" class="po-btn" data-action="share-weekly">Copy for group chat</button></div>${body}`);
}

/* ───────────────────────── Clinching ───────────────────────── */

export function statusKind(text) {
  const t = String(text ?? '').toLowerCase();
  if (t.startsWith('eliminated')) return 'out';
  if (t.startsWith('clinched')) return 'in';
  if (t.startsWith('tied')) return 'tied';
  if (t.startsWith('open')) return 'open';
  return 'other';
}

const MEANING = {
  in: 'A playoff spot is guaranteed.',
  out: 'Out of reach on record. Points can’t save it.',
  open: 'Still depends on other games or tiebreaks.',
  tied: 'Tied at the cutoff. Points for and against decide it.',
  other: '',
};

export function clinchModel({ D, teams, selected, asOf, locks, completed, name }) {
  const s = D.league.settings, end = (s.playoff_week_start || 19) - 1;
  if (asOf !== completed) return { kind: 'message', title: 'Pick the latest completed week', text: 'Clinching math runs on the most recent completed week. Earlier weeks are history.' };
  if (asOf >= end) {
    if (!D.bracket?.length) return { kind: 'message', title: 'Waiting for the bracket', text: 'Sleeper has not posted the winners bracket yet.' };
    const final = D.bracket.find((g) => g.p === 1);
    if (!final?.w && (Number(s.playoff_round_type || 0) !== 0 || ![4, 6, 8].includes(s.playoff_teams))) return { kind: 'message', title: 'Bracket not supported', text: 'Live title odds support one-week rounds in a four, six or eight team bracket.' };
    const odds = bracketOdds(D.bracket, teams, 2000, { reseed: Number(s.playoff_seed_type) === 1, locks });
    if (!odds) return { kind: 'message', title: 'Waiting on pairings', text: 'Live odds need confirmed bracket pairings and completed scoring history.' };
    const entrants = [...new Set(D.bracket.filter((g) => !g.p || g.p === 1).flatMap((g) => [g.t1, g.t2]).filter(Boolean))];
    const round = Math.min(...D.bracket.filter((g) => (!g.p || g.p === 1) && !g.w).map((g) => g.r));
    const games = D.bracket.filter((g) => (!g.p || g.p === 1) && !g.w && g.r === round && g.t1 && g.t2)
      .map((g) => ({ m: Number(g.m), t1: g.t1, t2: g.t2, locked: locks['bracket:' + g.m] ?? 0 }));
    return {
      kind: 'bracket', done: !!final?.w, round, games,
      rows: (final?.w ? [final.w] : entrants).map((id) => ({ id, v: odds.get(id) || 0 })).sort((a, b) => b.v - a.v),
    };
  }
  if (s.divisions || s.league_average_match || teams.length > 16 || !s.playoff_teams) return { kind: 'message', title: 'Not supported for this league', text: 'Record proofs cover standard head-to-head leagues with up to 16 teams.' };
  const weeks = D.weeks.slice(asOf, end);
  const games = weeks.length === end - asOf && remainingGames(weeks, teams, locks);
  if (!games) return { kind: 'message', title: 'Schedule incomplete', text: 'Clinching math needs the full remaining head-to-head schedule.' };
  const next = games.find((g) => g.winner == null && (g.a === selected || g.b === selected));
  const status = qualification(teams, games, selected, s.playoff_teams);
  const out = { kind: 'record', status, sk: statusKind(status), name: name(selected), branches: [], opp: null };
  if (next) {
    const opp = next.a === selected ? next.b : next.a;
    out.opp = name(opp);
    out.branches = [['Win', selected], ['Tie', 0], ['Loss', opp]].map(([label, winner]) => {
      const text = qualification(teams, games.map((g) => (g === next ? { ...g, winner } : g)), selected, s.playoff_teams);
      return { label, text, sk: statusKind(text) };
    });
  }
  return out;
}

export function clinchHtml(m, { esc, pct, team, avatar }) {
  if (m.kind === 'message') return section(m.title, '', `<p class="po-empty">${esc(m.text)}</p>`);
  if (m.kind === 'bracket') {
    const controls = m.games.map((g) => `<label class="po-field"><span>${esc(team(g.t1).name)} vs ${esc(team(g.t2).name)}</span><select data-playoff-match="${g.m}"><option value="0">Simulate</option>${[g.t1, g.t2].map((id) => `<option value="${id}"${g.locked === id ? ' selected' : ''}>${esc(team(id).name)} wins</option>`).join('')}</select></label>`).join('');
    const top = Math.max(0.0001, ...m.rows.map((r) => r.v));
    const list = `<ol class="po-board">${m.rows.map((r, i) => `<li><div class="po-board-row"><span class="po-rank">${i + 1}</span>${avatar(team(r.id))}<span class="po-board-name"><b>${esc(team(r.id).name)}</b><i class="po-meter" aria-hidden="true"><u style="width:${((r.v / top) * 100).toFixed(1)}%"></u></i></span><strong>${pct(r.v)}</strong></div></li>`).join('')}</ol>`;
    return section(m.done ? 'Champion' : 'Title odds from the live bracket', m.done ? 'The bracket is complete.' : `2,000 paths from the posted bracket. Posted winners advance on their own. Round ${m.round} games below can be pinned.`, (controls && !m.done ? `<div class="po-fields">${controls}</div>` : '') + list);
  }
  const branches = m.branches.map((b) => `<article class="po-branch is-${b.sk}"><span class="po-branch-k">${b.label}</span><strong>${esc(b.text)}</strong><p>${MEANING[b.sk]}</p></article>`).join('');
  return `<section class="po-sec"><div class="po-status is-${m.sk}"><span class="po-status-dot" aria-hidden="true"></span><div><h2>${esc(m.name)}: ${esc(m.status)}</h2><p>Every remaining win, loss and tie counts, with your locked results. Clinched and eliminated hold under every points tiebreak.</p></div></div>${m.opp ? `<header class="po-sec-h"><h2>If it goes…</h2><p>Next game against ${esc(m.opp)}.</p></header><div class="po-branches">${branches}</div>` : ''}</section>`;
}

/* ───────────────────────── What-ifs ───────────────────────── */

export function whatifHtml(c) {
  const { esc, f, avatar, team, donorOptions, myName, donorName, realWins, donorWins, ranking, games, swing } = c;
  const max = Math.max(1, ...ranking.map((r) => r.w));
  const bars = ranking.map((r) => `<li class="${r.isDonor ? 'is-donor' : ''}${r.isMine ? ' is-mine' : ''}"><span>${avatar(team(r.id))}<b>${esc(r.manager)}</b></span><i class="po-meter" aria-hidden="true"><u style="width:${((r.w / max) * 100).toFixed(1)}%"></u></i><strong>${f(r.w)}</strong></li>`).join('');
  const chips = games.map((g) => `<li class="is-${g.result === 1 ? 'w' : g.result === 0 ? 'l' : 't'}"><span class="po-wk">W${g.week}</span><b>${esc(g.oppName)}</b><span class="po-sc">${f(g.points)}–${f(g.against)}</span><em>${g.result === 1 ? 'W' : g.result === 0 ? 'L' : 'T'}</em></li>`).join('');
  const diff = donorWins - realWins;
  const verdict = Math.abs(diff) < 0.05 ? 'Same as the real season.' : `${f(Math.abs(diff))} ${diff > 0 ? 'more' : 'fewer'} than the real ${f(realWins)}.`;
  return section('Borrow a schedule', 'Same scores, a different set of opponents.',
    `<div class="po-fields"><label class="po-field"><span>Opponents from</span><select id="donor">${donorOptions}</select></label><button type="button" class="po-btn is-quiet" data-action="method">How this works</button></div>
<div class="po-bigstat"><strong>${f(donorWins)}</strong><span>win equivalents for ${esc(myName)} against ${esc(donorName)}’s schedule. ${verdict}</span></div>
<div class="po-two"><div><h3>Everyone against ${esc(donorName)}’s schedule</h3><ul class="po-bars">${bars}</ul></div><div><h3>Week by week</h3><ul class="po-weeks">${chips}</ul></div></div>
<p class="po-note">Scores stay in their original weeks. A tie counts as half a win. This is a single-team what-if, not a league reschedule.</p>`) +
  section('The butterfly effect', 'Add points to every completed week and see which results flip.', `<div class="po-slide"><label for="swing"><span>Extra points per week</span><strong id="swing-value">+${f(swing)} points</strong></label><input type="range" class="range" id="swing" min="0" max="30" step="0.5" value="${swing}"></div><div id="butterfly">${c.butterfly}</div><p class="po-note">A sensitivity test, not a claim these points were available. Other teams’ scores stay fixed.</p>`);
}

export function butterflyHtml({ changed, swing, f, esc, name, outcome }) {
  const rows = changed.map((g) => `<li><button type="button" class="po-flip" data-match="${g.week}:${g.matchup}"><span>Week ${g.week} against ${esc(name(g.opponent))}</span><b>${g.result === 0 ? 'Loss' : 'Tie'} → ${outcome(g.points + swing, g.against) === 1 ? 'Win' : 'Tie'}</b></button></li>`).join('');
  return `<h3>${changed.length === 0 ? 'No results change' : `${changed.length} result${changed.length === 1 ? '' : 's'} change`} with +${f(swing)} points</h3>${rows ? `<ul class="po-flips">${rows}</ul>` : '<p class="po-note">None of the completed results cross the win-tie boundary at this change.</p>'}`;
}

export function pageHtml({ hero, tabs, body }) {
  return `<div class="po">${hero}${tabs}<div class="po-view">${body}</div></div>`;
}

export function pathHtml(mine, { team, esc, f, teamName }) {
  if (!mine) return '';
  if (!mine.titlePath) return section('A sampled title run', '', `<p class="po-empty">No winning path for ${esc(teamName)} appeared in this sample. That does not prove elimination.</p>`);
  const n = mine.titlePath.length;
  const label = (i) => (i === n - 1 ? 'Final' : i === n - 2 ? 'Semifinal' : 'Opening round');
  const side = (id, seed, score, win) => `<div class="po-pg-side${win ? ' is-win' : ''}"><b>${seed}</b><span>${esc(team(id).name)}</span><em>${f(score)}</em></div>`;
  const rounds = mine.titlePath.map((round, i) => `<div class="po-pg-col"><h3>${label(i)}</h3>${round.map((g) => `<div class="po-pg">${side(g.a, g.seedA, g.scoreA, g.winner === g.a)}${side(g.b, g.seedB, g.scoreB, g.winner === g.b)}</div>`).join('')}</div>`).join('');
  return `<details class="po-fold po-path"><summary>See one sampled title run for ${esc(teamName)}</summary><p class="po-note">One illustrative winning path from the simulation. Scores and results are hypothetical, not a prediction.</p><div class="po-path-cols" style="--cols:${n}">${rounds}</div></details>`;
}
