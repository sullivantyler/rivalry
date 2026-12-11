/* My Team: hero header and player-card roster, matching the home page. Pure HTML builders. */
import { teamIdentity } from "./nfl-teams.js";
import { headshotUrl } from "./player-market-projection.js";
import { portraitUrl, splitName, injuryCode, SILHOUETTE } from "./rv-portrait.js";
import { teamColor } from "./rivalry-home.js";

const ORDER = ["QB", "RB", "WR", "TE", "K", "DEF"];
const displayName = (p) => p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ");

/* Points per game from league-recorded weeks: a 0.0 week is a missed game. */
import { getActual } from "./actual-ppg.js";
export function recordedPpg(T) {
  const by = new Map();
  for (const t of T) for (const g of t.games) for (const [id, pts] of Object.entries(g.raw?.players_points || {})) {
    const n = Number(pts);
    if (!Number.isFinite(n)) continue;
    const e = by.get(id) || { games: [], last: null };
    e.games.push({ week: g.week, points: n });
    by.set(id, e);
  }
  const out = new Map();
  for (const [id, e] of by) {
    const actual = getActual(id);
    const played = actual ? actual.slice() : e.games.filter((g) => g.points !== 0).sort((a, b) => a.week - b.week);
    out.set(id, { ppg: played.length ? played.reduce((s, g) => s + g.points, 0) / played.length : null, games: played.length, last: played.at(-1) || null });
  }
  return out;
}

export function rosterCard({ id, D, esc, f, stats }) {
  const p = D.players?.[id] || {}, name = displayName(p) || id, team = teamIdentity(p.team), logo = team.logo;
  const photo = p.position === "DEF" ? logo : portraitUrl(p) || headshotUrl(id), alt = p.position === "DEF" || !portraitUrl(p) ? null : headshotUrl(id);
  const nm = splitName(name), code = injuryCode(p.injury_status), jersey = p.number ?? p.jersey_number, s = stats.get(id);
  return `<button class="rv-player-card rv-pc" data-player="${esc(id)}" data-nfl-team="${esc(team.abbr || "FA")}" style="--team:${teamColor(team.abbr)}" aria-label="Open ${esc(name)} profile"><span class="rv-player-art">${logo ? `<img class="rv-team-mark" src="${esc(logo)}" alt="" loading="lazy" onerror="this.remove()">` : ""}${jersey != null && p.position !== "DEF" ? `<span class="rv-pc-num" aria-hidden="true">${esc(jersey)}</span>` : ""}<span class="rv-player-fallback">${p.position === "DEF" ? "" : SILHOUETTE}</span>${photo ? `<img class="rv-player-cutout${p.position === "DEF" ? " rv-pc-logo" : photo === headshotUrl(id) ? " rv-pc-photo" : ""}" src="${esc(photo)}"${alt ? ` data-alt="${esc(alt)}"` : ""} alt="" loading="lazy" onload="this.parentElement.querySelector('.rv-player-fallback')?.remove()" onerror="if(this.dataset.alt&&!this.dataset.tried){this.dataset.tried=1;this.src=this.dataset.alt;this.classList.add('rv-pc-photo')}else this.remove()">` : ""}</span><span class="rv-pc-slot">${esc(p.position || "—")}</span><span class="rv-player-info"><span class="rv-pc-name${nm.last.length > 7 ? " long" : ""}">${nm.first ? `<small>${esc(nm.first)}</small>` : ""}<strong>${esc(nm.last)}</strong></span><small>${esc(p.position || "Player")} · ${esc(team.abbr || "FA")}</small><b>${s?.ppg != null ? f(s.ppg) : "—"}</b><em>PPG</em><time>${s?.last ? `Last: W${s.last.week} · ${f(s.last.points)}` : "No games yet"}</time></span>${code ? `<span class="rv-status" title="${esc(p.injury_status)}">${esc(code)}</span>` : ""}</button>`;
}

export function myTeamHtml({ D, T, t, rank, eff, esc, f, pct, record, avatar }) {
  const stats = recordedPpg(T);
  const ids = [...(t.players || [])].sort((a, b) => {
    const pa = ORDER.indexOf(D.players?.[a]?.position), pb = ORDER.indexOf(D.players?.[b]?.position);
    return (pa < 0 ? 9 : pa) - (pb < 0 ? 9 : pb) || (stats.get(b)?.ppg ?? -1) - (stats.get(a)?.ppg ?? -1);
  });
  const tile = (label, value, sub) => `<div><small>${label}</small><strong>${value}</strong><span>${sub}</span></div>`;
  const hero = `<header class="rv-lh rv-th"><div class="rv-th-id">${avatar(t, true)}<div><p class="rv-lh-k">${rank ? `#${rank} OF ${T.length}` : "MANAGER"} · ${esc(t.manager)}</p><h1>${esc(t.name)}</h1><p class="rv-lh-sub">${record(t)} · ${esc(D.league.name)}</p></div></div><div class="rv-lh-tiles">${tile("Scoring strength", pct(t.ap), "all-play win rate")}${tile("Expected wins", f(t.expected), `${f(t.wins + 0.5 * t.ties)} actual win-equivalents`)}${tile("Consistency", f(t.volatility), "std. deviation · lower is steadier")}${tile("Lineup efficiency", eff.rate === null ? "—" : pct(eff.rate), `${eff.valid} verified weeks · hindsight only`)}</div></header>`;
  const roster = `<section class="rv-lineup rv-th-roster"><header><h2>Roster</h2><span class="rv-section-note">${ids.length} players · points per game this season</span></header><div class="rv-th-grid">${ids.map((id) => rosterCard({ id, D, esc, f, stats })).join("")}</div></section>`;
  return hero + roster;
}
