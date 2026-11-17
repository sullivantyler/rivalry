import { mean } from "./analytics.js";
export const quantile = (a, q) => {
  if (!a.length) return null;
  const s = [...a].sort((a, b) => a - b),
    i = (s.length - 1) * q,
    l = Math.floor(i);
  return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l);
};
/** Paired week bootstrap preserves league-wide scoring conditions within each sample. */
export function powerEvidence(teams, n = 1500) {
  const count = Math.min(...teams.map((t) => t.games.length));
  if (!Number.isFinite(count) || count < 1) return [];
  let state = 619;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const rating = (t) => mean(t.games.map((g) => g.expected));
  const ranked = [...teams].sort(
    (a, b) => rating(b) - rating(a) || a.id - b.id,
  );
  const priorRating=t=>mean(t.games.slice(0,-1).map(g=>g.expected));
  const ranks = new Map(teams.map((t) => [t.id, []]));
  for (let k = 0; k < n; k++) {
    const indices = Array.from({ length: count }, () =>
      Math.floor(random() * count),
    );
    const sample = teams.map((t) => ({
      id: t.id,
      rating: mean(indices.map((i) => t.games[i].expected)),
    }));
    sample.sort((a, b) => b.rating - a.rating || a.id - b.id);
    sample.forEach((t, i) => {
      const tied = sample.filter((x) => Math.abs(x.rating - t.rating) < 1e-10);
      const start = sample.findIndex(
        (x) => Math.abs(x.rating - t.rating) < 1e-10,
      );
      ranks.get(t.id).push(start + (tied.length + 1) / 2);
    });
  }
  return ranked.map((t, i) => {
    const scores = t.games.map((g) => g.points),
      distribution = ranks.get(t.id),
      actualRank =
        ranked.filter((x) => rating(x) > rating(t) + 1e-10).length + 1;
    return {
      id: t.id,
      rank: actualRank,
      rating: rating(t) * 100,
      previous: teams.filter(x=>priorRating(x)>priorRating(t)+1e-10).length+1,
      movement:
        count > 1 ? teams.filter(x=>priorRating(x)>priorRating(t)+1e-10).length+1-actualRank : 0,
      rankLow: quantile(distribution, 0.1),
      rankHigh: quantile(distribution, 0.9),
      top: mean(distribution.map((r) => (r === 1 ? 1 : 0))),
      floor: quantile(scores, 0.2),
      ceiling: quantile(scores, 0.8),
      recent: mean(t.games.slice(-3).map((g) => g.expected)) * 100,
      recentDelta:
        (mean(t.games.slice(-3).map((g) => g.expected)) - rating(t)) * 100,
      hardLuck: t.games.filter((g) => g.expected >= 0.75 && g.result === 0)
        .length,
      thinWins: t.games.filter((g) => g.expected < 0.5 && g.result === 1)
        .length,
      eliteWeeks: t.games.filter((g) => g.expected >= 0.75).length,
      samples: count,
    };
  });
}
