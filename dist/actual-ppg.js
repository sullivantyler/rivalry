// Actual points per game: every NFL game a player appeared in (started, benched or unrostered),
// scored with this league's rules from Sleeper's weekly stat lines.
const FIELD = { 0: "pts_std", 0.5: "pts_half_ppr", 1: "pts_ppr" };

/* Apply the league's scoring_settings to one raw stat line. Returns null when nothing in the line is scored. */
export function leaguePoints(stats, scoring = {}) {
  let total = 0, any = false;
  for (const [key, weight] of Object.entries(scoring)) {
    const value = stats?.[key];
    if (typeof value === "number" && Number.isFinite(value) && typeof weight === "number") { total += value * weight; any = true; }
  }
  return any ? total : null;
}

/* payloads: Map(week -> {playerId: statLine}). wanted: Set of player ids to keep.
   leagueByPlayer: Map(id -> Map(week -> points)) from the league's own records (exact, preferred when present). */
export function buildActualGames(payloads, { scoring = {}, wanted, leagueByPlayer = new Map() } = {}) {
  const field = FIELD[Number(scoring.rec)] || null;
  const out = new Map();
  for (const id of wanted ?? []) out.set(String(id), []);
  for (const [week, payload] of payloads) {
    for (const id of wanted ?? Object.keys(payload || {})) {
      const st = payload?.[id];
      if (!st || typeof st !== "object") continue;
      const played = st.gp === undefined ? typeof st[field] === "number" : Number(st.gp) > 0;
      if (!played) continue;
      const league = leagueByPlayer.get(String(id))?.get(week);
      const computed = leaguePoints(st, scoring);
      const fallback = field && typeof st[field] === "number" ? st[field] : null;
      const points = Number.isFinite(league) ? league : computed ?? fallback;
      if (!Number.isFinite(points)) continue;
      (out.get(String(id)) ?? out.set(String(id), []).get(String(id))).push({ week, points });
    }
  }
  for (const games of out.values()) games.sort((a, b) => a.week - b.week);
  return out;
}

let actual = null;
export const setActual = (map) => { actual = map; };
export const getActual = (id) => actual?.get(String(id)) ?? null;
export const actualReady = () => !!actual;
