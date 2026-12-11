// Every NFL game of a player's season, merged from this league's records and Sleeper's per-player weekly stats.
const FIELD = { 0: "pts_std", 0.5: "pts_half_ppr", 1: "pts_ppr" };
export const OUT_STATUSES = ["Out", "IR", "PUP", "Sus", "NA", "Inactive"];
export function scoringField(scoring = {}) { return FIELD[Number(scoring.rec)] || null; }

/* Accepts Sleeper's per-player weekly payload (object keyed by week, or an array of rows). Returns Map(week -> {played, points, opp}). */
export function normalizeWeekly(payload, field) {
  const out = new Map();
  const list = Array.isArray(payload) ? payload : Object.entries(payload || {}).map(([k, v]) => (v && typeof v === "object" ? { week: k, ...v } : null));
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const week = Number(r.week);
    if (!Number.isInteger(week) || week < 1 || week > 18) continue;
    const st = r.stats && typeof r.stats === "object" ? r.stats : {};
    const pts = field ? st[field] : undefined;
    const gp = st.gp;
    const played = gp === undefined ? typeof pts === "number" : Number(gp) > 0;
    out.set(week, { played, points: typeof pts === "number" && Number.isFinite(pts) ? pts : null, opp: r.opponent || null });
  }
  return out;
}

/* leagueByWeek: Map(week -> {points, started, owner}); sleeper: Map or null (unavailable); isBye(week) -> bool. */
export function buildGameRows({ lastWeek, leagueByWeek, sleeper, isBye = () => false }) {
  const rows = [];
  const loaded = !!(sleeper && sleeper.size);
  for (let week = 1; week <= lastWeek; week++) {
    const lr = leagueByWeek.get(week) || null, sp = loaded ? sleeper.get(week) : null;
    const base = { week, owner: lr?.owner || null, started: !!lr?.started, opp: sp?.opp || null, points: null, status: "dnp" };
    if (isBye(week) && !sp?.played) { rows.push({ ...base, status: "bye" }); continue; }
    if (loaded) {
      if (sp?.played) {
        const points = lr && Number.isFinite(lr.points) ? lr.points : sp.points;
        rows.push({ ...base, points, status: Number.isFinite(points) ? "played" : "nopts", source: lr ? "league" : "sleeper" });
      } else rows.push(base);
    } else if (lr) {
      const idle = lr.points === 0 && !lr.started;
      rows.push(idle ? base : { ...base, points: lr.points, status: "played", source: "league" });
    } else rows.push({ ...base, status: "unknown" });
  }
  return rows;
}
