// Players page model: aggregate, filter, sort and flag thin samples. Pure functions, no DOM.
import { mean } from "./analytics.js";

export const SMALL_SAMPLE_GAMES = 3;

/* Points per game: games with recorded points only. A 0.0 week is a missed game, not a scoring game.
   Exact values (from Sleeper game logs) keep real zeros. */
export const playedPoints = (values) => (values.exact ? values.filter((v) => Number.isFinite(v)) : values.filter((v) => Number.isFinite(v) && v !== 0));
export const ppgOf = (values) => { const v = playedPoints(values); return v.length ? mean(v) : null; };
export const isThinSample = (values) => playedPoints(values).length < SMALL_SAMPLE_GAMES;

/* One row per player across every league team's weekly records. actualFor(id) may return exact game logs. */
export function aggregatePlayers(teams, actualFor = () => null) {
  const map = new Map();
  for (const t of teams)
    for (const g of t.games)
      for (const [id, points] of Object.entries(g.raw?.players_points || {})) {
        const p = map.get(id) || { id, values: [], starts: 0 };
        p.values.push(Number(points));
        p.starts += g.raw.starters?.includes(id) ? 1 : 0;
        map.set(id, p);
      }
  for (const p of map.values()) {
    const a = actualFor(p.id);
    if (a) p.values = Object.assign(a.map((g) => g.points), { exact: true });
  }
  return [...map.values()];
}

export function filterPlayers(rows, { search = "", position = "ALL", team = "ALL", nameOf, infoOf }) {
  const q = search.toLowerCase();
  return rows.filter((p) => nameOf(p.id).toLowerCase().includes(q) &&
    (position === "ALL" || infoOf(p.id)?.position === position) &&
    (team === "ALL" || infoOf(p.id)?.team === team));
}

export function sortPlayers(rows, order = "ppg") {
  const key = order === "peak" ? (p) => Math.max(...p.values) : order === "starts" ? (p) => p.starts : (p) => ppgOf(p.values) ?? -1;
  return [...rows].sort((a, b) => key(b) - key(a));
}
