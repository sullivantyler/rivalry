/* Compare two players side by side. Pure HTML builders and stat math. */
import { teamIdentity } from "./nfl-teams.js";
import { headshotUrl } from "./player-market-projection.js";
import { portraitUrl, splitName } from "./rv-portrait.js";
import { teamColor } from "./rivalry-home.js";

const mean = (v) => (v.length ? v.reduce((s, x) => s + x, 0) / v.length : null);
const sd = (v) => { if (v.length < 2) return null; const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };

/* games = rows from buildGameRows(): only status "played" rows with points count as games. */
export function compareStats(games) {
  const played = games.filter((g) => g.status === "played" && Number.isFinite(g.points));
  const pts = played.map((g) => g.points);
  return {
    games: played.length,
    missed: games.filter((g) => g.status === "dnp").length,
    ppg: mean(pts),
    last3: mean(pts.slice(-3)),
    best: pts.length ? Math.max(...pts) : null,
    floor: pts.length ? Math.min(...pts) : null,
    sd: sd(pts),
    booms: pts.filter((p) => p >= 20).length,
    points: pts.reduce((s, p) => s + p, 0),
  };
}

/* One row per stat. higher = which direction wins. */
export const COMPARE_ROWS = [
  ["ppg", "Points per game", true], ["last3", "Last 3 played", true], ["best", "Best week", true],
  ["floor", "Floor", true], ["sd", "Consistency (lower is steadier)", false], ["booms", "20+ point games", true],
  ["games", "Games played", true], ["missed", "Missed games", false],
];

export function winner(a, b, higher) {
  if (a == null || b == null || a === b) return 0;
  return (a > b) === higher ? -1 : 1;
}

function side({ id, D, esc, owner, pos }) {
  const p = D.players?.[id] || {}, team = teamIdentity(p.team), name = p.full_name || [p.first_name, p.last_name].filter(Boolean).join(" ") || id;
  const nm = splitName(name), photo = p.position === "DEF" ? team.logo : portraitUrl(p) || headshotUrl(id);
  return `<div class="rv-cmp-side ${pos}" style="--c:${teamColor(team.abbr)}">${photo ? `<img class="rv-cmp-photo${p.position === "DEF" ? " logo" : ""}" src="${esc(photo)}" alt="" onerror="this.remove()">` : ""}<span class="rv-cmp-id"><small>${esc(p.position || "—")} · ${esc(team.abbr || "FA")}${p.injury_status ? ` · ${esc(p.injury_status)}` : ""}</small><strong>${nm.first ? `<i>${esc(nm.first)}</i>` : ""}${esc(nm.last)}</strong><em>${owner ? esc(owner) : "Free agent"}</em></span><button class="rv-cmp-change" data-compare-slot="${pos === "left" ? "a" : "b"}">Change</button></div>`;
}

export function compareHtml({ A, B, sa, sb, gamesA, gamesB, D, esc, f, ownerA, ownerB }) {
  const rows = COMPARE_ROWS.map(([k, label, higher]) => {
    const a = sa[k], b = sb[k], w = winner(a, b, higher), max = Math.max(a ?? 0, b ?? 0, 0.0001);
    const val = (v) => (v == null ? "—" : Number.isInteger(v) ? String(v) : f(v));
    return `<div class="rv-cmp-row"><span class="rv-cmp-val${w === -1 ? " win" : ""}"><b>${val(a)}</b><i style="width:${((a ?? 0) / max * 100).toFixed(1)}%"></i></span><small>${label}</small><span class="rv-cmp-val right${w === 1 ? " win" : ""}"><b>${val(b)}</b><i style="width:${((b ?? 0) / max * 100).toFixed(1)}%"></i></span></div>`;
  }).join("");
  const weeks = Math.max(gamesA.length, gamesB.length);
  const top = Math.max(...[...gamesA, ...gamesB].map((g) => (g.status === "played" && Number.isFinite(g.points) ? g.points : 0)), 1);
  const bar = (g, cls) => `<i class="${cls}${g && g.status === "played" && Number.isFinite(g.points) ? "" : " off"}" style="height:${g && g.status === "played" && Number.isFinite(g.points) ? Math.max(4, Math.round((Math.max(g.points, 0) / top) * 96)) : 4}px" title="${g && g.status === "played" ? f(g.points) : g ? (g.status === "bye" ? "Bye" : "Did not play") : ""}"></i>`;
  const chart = weeks ? `<div class="rv-cmp-chart" role="img" aria-label="Week-by-week points for both players">${Array.from({ length: weeks }, (_, i) => `<span><span class="rv-cmp-bars">${bar(gamesA[i], "a")}${bar(gamesB[i], "b")}</span><small>${i + 1}</small></span>`).join("")}</div>` : "<p>No games yet.</p>";
  return `<div class="rv-cmp-head">${side({ id: A, D, esc, owner: ownerA, pos: "left" })}<span class="rv-cmp-vs">VS</span>${side({ id: B, D, esc, owner: ownerB, pos: "right" })}</div><section class="rv-cmp-body"><div class="rv-cmp-stats">${rows}</div><div class="rv-gd-card"><small class="rv-k">Week by week <span class="rv-src sleeper">Sleeper</span></small>${chart}<p class="rv-cmp-key"><i class="a"></i>${esc(D.players?.[A]?.last_name || "Player 1")} <i class="b"></i>${esc(D.players?.[B]?.last_name || "Player 2")} · missed games and byes show as a flat stub, never a zero.</p></div></section>`;
}
