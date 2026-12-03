import { learnScores } from "./adaptive.js";
import { mean, outcome, sd } from "./analytics.js";
const valid = (r) => r && Number.isFinite(r.custom_points ?? r.points);
const value = (r) => r.custom_points ?? r.points;
export function forecast(weeks, a, b, model = "empirical") {
  const scores = (id) =>
    weeks
      .map((w) => w.find((r) => r.roster_id === id))
      .filter(valid)
      .map(value);
  const x = scores(a),
    y = scores(b);
  if (x.length < 4 || y.length < 4) return null;
  let left = x,
    right = y;
  let aMean = mean(x), bMean = mean(y);
  let recency = 0;
  if (model === "adaptive") {
    const pool = weeks.flatMap((week) => week.filter(valid).map(value));
    const aFit = learnScores(x, pool, {matchup:true}), bFit = learnScores(y, pool, {matchup:true});
    left = aFit.draws;
    right = bFit.draws;
    aMean = aFit.expected;
    bMean = bFit.expected;
    recency = Math.min(aFit.recency, bFit.recency);
  }
  if (model === "pooled") {
    const ids = [...new Set(weeks.flatMap((w) => w.map((r) => r.roster_id)))];
    const residuals = ids.flatMap((id) => {
      const s = scores(id);
      return s.length >= 4 ? s.map((v) => v - mean(s)) : [];
    });
    left = residuals.map((v) => mean(x) + v);
    right = residuals.map((v) => mean(y) + v);
  }
  let wins = 0;
  for (const l of left) for (const r of right) wins += outcome(l, r);
  const rawP = wins / (left.length * right.length);
  // Historical score pairs are dependent observations, not n² independent games.
  const evidence = Math.min(x.length, y.length);
  const confidence = evidence / (evidence + 6);
  return {
    p: .5 + (rawP - .5) * confidence,
    a: aMean,
    b: bMean,
    recentA: mean(x.slice(-3)), recentB: mean(y.slice(-3)),
    volatilityA: sd(x), volatilityB: sd(y),
    confidence,
    recency,
    n: Math.min(x.length, y.length),
    model,
  };
}
export function backtest(weeks, model = "empirical") {
  const rows = [];
  for (let i = 4; i < weeks.length; i++) {
    const groups = new Map();
    for (const r of weeks[i])
      if (r.matchup_id != null) {
        const g = groups.get(r.matchup_id) || [];
        g.push(r);
        groups.set(r.matchup_id, g);
      }
    for (const pair of groups.values())
      if (pair.length === 2 && pair.every(valid)) {
        const [a, b] = pair,
          f = forecast(weeks.slice(0, i), a.roster_id, b.roster_id, model);
        if (f)
          rows.push({
            week: i + 1,
            a: a.roster_id,
            b: b.roster_id,
            p: f.p,
            result: outcome(value(a), value(b)),
            recordP: recordBaseline(weeks.slice(0,i),a.roster_id,b.roster_id),
          });
      }
  }
  return summarize(rows);
}
function recordBaseline(weeks,a,b) {
  const rate = id => {
    let wins = 1, games = 2;
    for (const week of weeks) {
      const own = week.find(r=>r.roster_id===id);
      if (!valid(own) || own.matchup_id == null) continue;
      const rival = week.find(r=>r.matchup_id===own.matchup_id&&r.roster_id!==id);
      if (!valid(rival)) continue;
      wins += outcome(value(own),value(rival));
      games++;
    }
    return wins/games;
  };
  return .5+(rate(a)-rate(b))/2;
}
export function summarize(rows) {
  return {
    rows,
    n: rows.length,
    brier: rows.length ? mean(rows.map((r) => (r.p - r.result) ** 2)) : null,
    baseline: rows.length ? mean(rows.map((r) => (0.5 - r.result) ** 2)) : null,
    recordBaseline: rows.length ? mean(rows.map((r) => (r.recordP - r.result) ** 2)) : null,
    bins: Array.from({ length: 5 }, (_, i) => {
      const group = rows.filter((r) => Math.min(4, Math.floor(r.p * 5)) === i);
      return {
        lo: i * 0.2,
        hi: (i + 1) * 0.2,
        n: group.length,
        p: group.length ? mean(group.map((r) => r.p)) : null,
        actual: group.length ? mean(group.map((r) => r.result)) : null,
      };
    }),
  };
}
