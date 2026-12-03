const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
const weights = [0, .25, .5, .75, 1];

export function learnScores(scores, leagueScores, options = {}) {
  const samples = scores.filter(Number.isFinite);
  if (!samples.length) return null;
  const leagueMean = leagueScores.length ? average(leagueScores) : average(samples);
  const predict = (past, weight, prior) =>
    (1 - weight) * average(past) + weight * average(past.slice(-3)) +
    (prior - average(past)) * 2 / (past.length + 2);
  const errors = weights.map((weight) => {
    const residuals = samples.slice(4).map((value, i) => {
      const past = samples.slice(0, i + 4);
      return value - predict(past, weight, average(past));
    });
    return residuals.length ? average(residuals.map((value) => value ** 2)) : 0;
  });
  // Require repeated validation examples and penalize higher recency weights.
  const best = samples.length < 8 ? 0 : errors.reduce((min, error, i) =>
    error + 25 * weights[i] < errors[min] + 25 * weights[min] ? i : min, 0);
  // Matchup outlooks use a modest recent component from week five onward.
  // Other consumers, including playoff simulations, retain their prior behavior.
  const recency = options.matchup ? Math.max(.25, weights[best]) : weights[best];
  const expected = predict(samples, recency, leagueMean);
  const center = average(samples);
  return {
    expected,
    draws: samples.map((value) => Math.round((expected + value - center) * 100) / 100),
    recency,
    validation: Math.max(0, samples.length - 4),
  };
}

export function conditionScores(left, right, leftWins, quantile) {
  const pairs = [];
  for (const a of left) for (const b of right) {
    if (leftWins ? a > b : b > a) pairs.push([a, b]);
  }
  return pairs[Math.floor(quantile * pairs.length)] ?? null;
}

