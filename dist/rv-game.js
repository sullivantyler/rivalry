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

export function gameDialogHtml(c) {
  const { game: g, week, esc, f, pct, identity, color, selected, projections, hasProjections, averages, D, T, player, extra } = c;
  const away = identity(g.away), home = identity(g.home);
  const final = g.homeScore != null && g.awayScore != null;
  const favorite = Number.isFinite(g.spread) && g.spread !== 0 ? (g.spread > 0 ? home.abbr : away.abbr) + " −" + f(Math.abs(g.spread)) : null;
  const total = Number.isFinite(g.total) ? f(g.total) : "—";
  const side = (t, cls, score) => `<span class="rv-gd-team ${cls}">${t.logo ? `<img class="rv-gd-logo" src="${esc(t.logo)}" alt="" onerror="this.remove()">` : ""}<span class="rv-gd-name"><small>${esc(t.abbr)}</small><strong>${esc((t.name || t.abbr).split(" ").slice(-1)[0])}</strong><i>${esc((t.name || "").split(" ").slice(0, -1).join(" "))}</i></span></span>`;
  const implied = (v) => (Number.isFinite(v) ? f(v) : "—");
  const maxImp = Math.max(g.awayTotal || 0, g.homeTotal || 0, 1);
  const bar = (t, v, col) => `<div class="rv-gd-imp"><span>${esc(t.abbr)}</span><i style="--w:${Number.isFinite(v) ? ((v / maxImp) * 100).toFixed(1) : 0}%;--c:${col}"></i><b>${implied(v)}</b></div>`;
  const venue = [g.stadium, g.roof && g.roof !== "outdoors" ? g.roof : null].filter(Boolean).map(esc).join(" · ");
  const ou = final && Number.isFinite(g.total) ? (g.homeScore + g.awayScore > g.total ? "Over" : g.homeScore + g.awayScore < g.total ? "Under" : "Push") : null;

  const overview = `<section data-profile-panel="overview"><div class="premium-player-summary rv-gd-strip"><div><small>Favorite <span class="rv-src market">Market</span></small><strong>${favorite ? esc(favorite) : "Pick'em"}</strong></div><div><small>Posted total</small><strong>${total}</strong></div><div><small>${esc(away.abbr)} win chance</small><strong>${g.awayWin == null ? "—" : pct(g.awayWin)}</strong></div><div><small>${esc(home.abbr)} win chance</small><strong>${g.homeWin == null ? "—" : pct(g.homeWin)}</strong></div></div>
    <div class="rv-gd-card"><small class="rv-k">Implied scores <span class="rv-src market">Market</span></small>${bar(away, g.awayTotal, color(away.abbr))}${bar(home, g.homeTotal, color(home.abbr))}<p>${venue ? `Venue: ${venue}. ` : ""}Implied points split the posted total using the spread.${ou ? ` Final total ${g.homeScore + g.awayScore} · ${ou} ${f(g.total)}.` : ""}</p></div></section>`;

  const col = (t) => {
    const list = teamPlayers(t.abbr, { D, T, projections, identity, averages });
    const rows = list.map((r) => `<button class="rv-prow rv-gd-row${r.owner?.id === selected ? " mine" : ""}" data-player="${esc(r.id)}" data-pos="${esc(r.p.position)}"><span class="rv-prow-id"><b class="rv-prow-pos">${esc(r.p.position)}</b><span><strong>${esc(player(r.id))}</strong><small>${r.owner ? (r.owner.id === selected ? "<em class=\"you\">Your roster</em>" : esc(r.owner.name)) : "Free agent"}${r.p.injury_status ? ` · <em>${esc(r.p.injury_status)}</em>` : ""}</small></span></span><span class="rv-gd-val">${r.value != null ? `<b>${f(r.value)}</b><small>proj</small>` : `<b>${f(r.avg)}</b><small>avg</small>`}</span></button>`).join("");
    return `<div class="rv-gd-col"><h3 style="--c:${color(t.abbr)}">${t.logo ? `<img src="${esc(t.logo)}" alt="" onerror="this.remove()">` : ""}${esc(t.name)}</h3>${rows || "<p class=\"rv-prow-empty\">No fantasy-relevant players found.</p>"}</div>`;
  };
  const players = `<section data-profile-panel="players" hidden><p class="rv-gd-note">${hasProjections ? 'Sleeper projected points <span class="rv-src sleeper">Sleeper</span> for every relevant player on both teams. Tap a player for the full profile.' : "Projections are not available yet, so players show their recorded roster-week averages instead."}</p><div class="rv-gd-cols">${col(away)}${col(home)}</div></section>`;

  const more = extra ? `<section data-profile-panel="more" hidden><details class="market-game rv-gd-more" open><summary hidden></summary>${extra}</details></section>` : "";
  const weather = !extra && g.id ? `<section data-profile-panel="more" hidden><details class="market-game rv-gd-more" open><summary hidden></summary><section class="slate-weather"><h3>Game weather</h3><game-weather data-season="${esc(g.season || "")}" data-game-id="${esc(g.id)}"><p>Open to check game weather.</p></game-weather></section></details></section>` : "";
  const hasMore = !!(extra || g.id);

  return `<div class="premium-player-head rv-ph rv-gd-head" style="--away:${color(away.abbr)};--home:${color(home.abbr)}"><span class="rv-gd-sides">${side(away, "away", g.awayScore)}<span class="rv-gd-at">${final ? `<b>${g.awayScore} – ${g.homeScore}</b><small>FINAL</small>` : "AT"}</span>${side(home, "home", g.homeScore)}</span><span class="rv-ph-tags"><span class="rv-ph-slot">WEEK ${week}</span><span class="rv-ph-slot rv-ph-slot-num">${esc(gameKickoff(g))}</span></span></div>
  <div class="premium-profile-tabs" role="tablist" aria-label="Game"><button role="tab" data-profile-tab="overview" aria-selected="true">Overview</button><button role="tab" data-profile-tab="players" aria-selected="false">Players</button>${hasMore ? `<button role="tab" data-profile-tab="more" aria-selected="false">${extra ? "Lines &amp; weather" : "Weather"}</button>` : ""}</div>${overview}${players}${more}${weather}`;
}
