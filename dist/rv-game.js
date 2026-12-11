import { roofLabel } from "./venue.js";
/* NFL game popout: lines, implied scores and every relevant player's projection for both teams. Pure HTML builders. */
const POS = ["QB", "RB", "WR", "TE", "K", "DEF"];

export function gameKickoff(g) {
  if (!g?.date) return "Kickoff time unavailable";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(g.date) ? new Date(g.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : g.date;
  let t = "";
  if (/^\d{1,2}:\d{2}$/.test(g.time || "")) { const [h, m] = g.time.split(":").map(Number); t = ` · ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"} ET`; }
  return day + t;
}

/* Players for one NFL team, ranked by projection (or recorded average when no projection exists). */
export function teamPlayers(abbr, { D, T, projections, identity, averages }) {
  const out = [];
  for (const [id, p] of Object.entries(D.players || {})) {
    if (!p || !POS.includes(p.position)) continue;
    if (identity(p.team).abbr !== abbr) continue;
    const proj = projections?.[id];
    const hasProj = proj != null && Number.isFinite(Number(proj));
    const avg = averages.get(id);
    if (!hasProj && avg == null) continue;
    if (hasProj && Number(proj) < 0.5 && !(T.some((t) => t.players?.includes(id)))) continue;
    out.push({ id, p, value: hasProj ? Number(proj) : null, avg: avg ?? null, owner: T.find((t) => t.players?.includes(id)) || null });
  }
  out.sort((a, b) => (b.value ?? -1) - (a.value ?? -1) || (b.avg ?? -1) - (a.avg ?? -1));
  return out.slice(0, 18);
}

/* A team's results from the season's market/score rows: record, scoring, against the spread and totals. */
export function teamSeason(abbr, games, beforeWeek) {
  const rows = [];
  for (const g of games || []) {
    if (!(g.week < beforeWeek) || g.homeScore == null || g.awayScore == null) continue;
    if (g.home !== abbr && g.away !== abbr) continue;
    const home = g.home === abbr, pf = home ? g.homeScore : g.awayScore, pa = home ? g.awayScore : g.homeScore;
    const hasLine = Number.isFinite(g.spread), diff = g.homeScore - g.awayScore - (hasLine ? g.spread : 0);
    rows.push({ week: g.week, opp: home ? g.away : g.home, home, pf, pa, win: pf > pa ? 1 : pf < pa ? 0 : 0.5,
      cover: hasLine && diff !== 0 ? ((home ? diff : -diff) > 0 ? 1 : 0) : null,
      over: Number.isFinite(g.total) && g.homeScore + g.awayScore !== g.total ? (g.homeScore + g.awayScore > g.total ? 1 : 0) : null });
  }
  rows.sort((a, b) => a.week - b.week);
  const n = rows.length, sum = (k) => rows.reduce((t, r) => t + r[k], 0), count = (k, v) => rows.filter((r) => r[k] === v).length;
  const wins = rows.filter((r) => r.win === 1).length, ties = rows.filter((r) => r.win === 0.5).length;
  return { rows, n, wins, losses: n - wins - ties, ties, pf: n ? sum("pf") / n : null, pa: n ? sum("pa") / n : null,
    ats: [count("cover", 1), count("cover", 0)], ou: [count("over", 1), count("over", 0)] };
}

export function gameDialogHtml(c) {
  const { game: g, week, esc, f, pct, identity, color, selected, projections, hasProjections, averages, D, T, player, extra, seasonGames = [], myStarters = new Set() } = c;
  const away = identity(g.away), home = identity(g.home);
  const final = g.homeScore != null && g.awayScore != null;
  const favorite = Number.isFinite(g.spread) && g.spread !== 0 ? (g.spread > 0 ? home.abbr : away.abbr) + " −" + f(Math.abs(g.spread)) : null;
  const total = Number.isFinite(g.total) ? f(g.total) : "—";
  const side = (t, cls, score) => `<span class="rv-gd-team ${cls}">${t.logo ? `<img class="rv-gd-logo" src="${esc(t.logo)}" alt="" onerror="this.remove()">` : ""}<span class="rv-gd-name"><small>${esc(t.abbr)}</small><strong>${esc((t.name || t.abbr).split(" ").slice(-1)[0])}</strong><i>${esc((t.name || "").split(" ").slice(0, -1).join(" "))}</i></span></span>`;
  const implied = (v) => (Number.isFinite(v) ? f(v) : "—");
  const maxImp = Math.max(g.awayTotal || 0, g.homeTotal || 0, 1);
  const bar = (t, v, col) => `<div class="rv-gd-imp"><span>${esc(t.abbr)}</span><i style="--w:${Number.isFinite(v) ? ((v / maxImp) * 100).toFixed(1) : 0}%;--c:${col}"></i><b>${implied(v)}</b></div>`;
  const venue = [g.stadium, roofLabel(g.roof)].filter(Boolean).map(esc).join(" · ");
  const ou = final && Number.isFinite(g.total) ? (g.homeScore + g.awayScore > g.total ? "Over" : g.homeScore + g.awayScore < g.total ? "Under" : "Push") : null;

  const sA = teamSeason(away.abbr, seasonGames, week), sH = teamSeason(home.abbr, seasonGames, week);
  const rec = (x) => (x.n ? `${x.wins}–${x.losses}${x.ties ? "–" + x.ties : ""}` : "—");
  const pair = (x) => (x[0] + x[1] ? `${x[0]}–${x[1]}` : "—");
  const dec = (v) => (v == null ? "—" : f(v));
  const strip = (x) => `<span class="rv-gd-strip5">${x.rows.slice(-5).map((r) => `<i class="${r.win === 1 ? "w" : r.win === 0 ? "l" : "t"}" title="W${r.week} ${r.home ? "vs" : "@"} ${esc(r.opp)} ${r.pf}–${r.pa}">${r.win === 1 ? "W" : r.win === 0 ? "L" : "T"}</i>`).join("") || "—"}</span>`;
  const crow = (label, a, h) => `<div class="rv-gd-cmp"><b>${a}</b><small>${label}</small><b>${h}</b></div>`;
  const compare = sA.n || sH.n ? `<div class="rv-gd-card"><small class="rv-k">Season so far <span class="rv-src archive">NFL archive</span></small><div class="rv-gd-cmphead"><span style="--c:${color(away.abbr)}">${esc(away.abbr)}</span><span style="--c:${color(home.abbr)}">${esc(home.abbr)}</span></div>${crow("Record", rec(sA), rec(sH))}${crow("Points for / game", dec(sA.pf), dec(sH.pf))}${crow("Points against / game", dec(sA.pa), dec(sH.pa))}${crow("Against the spread", pair(sA.ats), pair(sH.ats))}${crow("Over / under", pair(sA.ou), pair(sH.ou))}${crow("Last 5", strip(sA), strip(sH))}<p>Results, spreads and totals come from the games already played this season. Spread and total record covers: ${esc(away.abbr)} ${pair(sA.ats)}, ${esc(home.abbr)} ${pair(sH.ats)}.</p></div>` : "";
  const top = (t) => teamPlayers(t.abbr, { D, T, projections, identity, averages }).slice(0, 3);
  const card = (r) => `<button class="rv-gd-top${r.owner?.id === selected ? " mine" : ""}" data-player="${esc(r.id)}"><b class="rv-prow-pos" data-pos="${esc(r.p.position)}">${esc(r.p.position)}</b><span><strong>${esc(player(r.id))}</strong><small>${r.owner ? (r.owner.id === selected ? "Your roster" : esc(r.owner.name)) : "Free agent"}</small></span><em>${r.value != null ? f(r.value) : f(r.avg)}<small>${r.value != null ? "proj" : "PPG"}</small></em></button>`;
  const mine = [...teamPlayers(away.abbr, { D, T, projections, identity, averages }), ...teamPlayers(home.abbr, { D, T, projections, identity, averages })].filter((r) => r.owner?.id === selected);
  const mineProj = mine.filter((r) => myStarters.has(r.id) && r.value != null).reduce((t, r) => t + r.value, 0);
  const fantasy = `<div class="rv-gd-card"><small class="rv-k">Fantasy outlook ${hasProjections ? '<span class="rv-src sleeper">Sleeper</span>' : ""}</small><div class="rv-gd-tops"><div>${top(away).map(card).join("") || "<p>No projections yet.</p>"}</div><div>${top(home).map(card).join("") || "<p>No projections yet.</p>"}</div></div>${mine.length ? `<div class="rv-gd-stake"><strong>Your stake</strong><span>${mine.length} of your players in this game · ${mine.filter((r) => myStarters.has(r.id)).length} starting${hasProjections && mineProj ? ` · ${f(mineProj)} projected from starters` : ""}</span></div>` : `<div class="rv-gd-stake"><strong>Your stake</strong><span>None of your rostered players are in this game.</span></div>`}</div>`;
  const overview = `<section data-profile-panel="overview"><div class="premium-player-summary rv-gd-strip"><div><small>Favorite <span class="rv-src market">Market</span></small><strong>${favorite ? esc(favorite) : "Pick'em"}</strong></div><div><small>Posted total <span class="rv-src market">Market</span></small><strong>${total}</strong></div><div><small>${esc(away.abbr)} win chance <span class="rv-src market">No-vig</span></small><strong>${g.awayWin == null ? "—" : pct(g.awayWin)}</strong></div><div><small>${esc(home.abbr)} win chance <span class="rv-src market">No-vig</span></small><strong>${g.homeWin == null ? "—" : pct(g.homeWin)}</strong></div></div>
    <div class="rv-gd-card"><small class="rv-k">Implied scores <span class="rv-src market">Market</span></small>${bar(away, g.awayTotal, color(away.abbr))}${bar(home, g.homeTotal, color(home.abbr))}<p>${venue ? `Venue: ${venue}. ` : ""}Implied points split the posted total using the spread.${ou ? ` Final total ${g.homeScore + g.awayScore} · ${ou} ${f(g.total)}.` : ""}</p></div>${compare}${fantasy}</section>`;

  const col = (t) => {
    const list = teamPlayers(t.abbr, { D, T, projections, identity, averages });
    const rows = list.map((r) => `<button class="rv-prow rv-gd-row${r.owner?.id === selected ? " mine" : ""}" data-player="${esc(r.id)}" data-pos="${esc(r.p.position)}"><span class="rv-prow-id"><b class="rv-prow-pos">${esc(r.p.position)}</b><span><strong>${esc(player(r.id))}</strong><small>${r.owner ? (r.owner.id === selected ? "<em class=\"you\">Your roster</em>" : esc(r.owner.name)) : "Free agent"}${r.p.injury_status ? ` · <em>${esc(r.p.injury_status)}</em>` : ""}</small></span></span><span class="rv-gd-val">${r.value != null ? `<b>${f(r.value)}</b><small>proj</small>` : `<b>${f(r.avg)}</b><small>PPG</small>`}</span></button>`).join("");
    return `<div class="rv-gd-col"><h3 style="--c:${color(t.abbr)}">${t.logo ? `<img src="${esc(t.logo)}" alt="" onerror="this.remove()">` : ""}${esc(t.name)}</h3>${rows || "<p class=\"rv-prow-empty\">No fantasy-relevant players found.</p>"}</div>`;
  };
  const players = `<section data-profile-panel="players" hidden><p class="rv-gd-note">${hasProjections ? 'Sleeper projected points <span class="rv-src sleeper">Sleeper</span> for every relevant player on both teams. Tap a player for the full profile.' : "Projections are not available yet, so players show their points per game (PPG) instead."}</p><div class="rv-gd-cols">${col(away)}${col(home)}</div></section>`;

  const more = extra ? `<section data-profile-panel="more" hidden><details class="market-game rv-gd-more" open><summary hidden></summary>${extra}</details></section>` : "";
  const weather = !extra && g.id ? `<section data-profile-panel="more" hidden><details class="market-game rv-gd-more" open><summary hidden></summary><section class="slate-weather"><h3>Game weather</h3><game-weather data-season="${esc(g.season || "")}" data-game-id="${esc(g.id)}"><p>Open to check game weather.</p></game-weather></section></details></section>` : "";
  const hasMore = !!(extra || g.id);

  return `<div class="premium-player-head rv-ph rv-gd-head" style="--away:${color(away.abbr)};--home:${color(home.abbr)}"><span class="rv-gd-sides">${side(away, "away", g.awayScore)}<span class="rv-gd-at">${final ? `<b>${g.awayScore} – ${g.homeScore}</b><small>FINAL</small>` : "AT"}</span>${side(home, "home", g.homeScore)}</span><span class="rv-ph-tags"><span class="rv-ph-slot">WEEK ${week}</span><span class="rv-ph-slot rv-ph-slot-num">${esc(gameKickoff(g))}</span></span></div>
  <div class="premium-profile-tabs" role="tablist" aria-label="Game"><button role="tab" data-profile-tab="overview" aria-selected="true">Overview</button><button role="tab" data-profile-tab="players" aria-selected="false">Players</button>${hasMore ? `<button role="tab" data-profile-tab="more" aria-selected="false">${extra ? "Lines &amp; weather" : "Weather"}</button>` : ""}</div>${overview}${players}${more}${weather}`;
}
