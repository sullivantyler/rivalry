export const propMarkets = {
  player_pass_yds: 'pass_yd', player_pass_tds: 'pass_td',
  player_pass_interceptions: 'pass_int', player_rush_yds: 'rush_yd',
  player_rush_tds: 'rush_td', player_reception_yds: 'rec_yd',
  player_reception_tds: 'rec_td', player_receptions: 'rec'
};

function expectedCount(threshold, probability) {
  let low = 0, high = Math.max(32, threshold * 3 + 20);
  for (let i = 0; i < 48; i++) {
    const lambda = (low + high) / 2;
    let term = Math.exp(-lambda), cumulative = term;
    for (let k = 1; k <= threshold; k++) {
      term *= lambda / k;
      cumulative += term;
    }
    const resolved = Number.isInteger(threshold) ? 1 - term : 1;
    if ((1 - cumulative) / resolved < probability) low = lambda;
    else high = lambda;
  }
  return (low + high) / 2;
}

export function propForecasts(event, scoring, created) {
  const captureTime = Date.parse(created), kickoff = Date.parse(event.commence_time);
  if (!event.id || event.sport_key !== 'americanfootball_nfl' || !(kickoff > captureTime)) return [];
  const groups = new Map();
  for (const book of event.bookmakers ?? []) {
    for (const market of book.markets ?? []) {
      const stat = propMarkets[market.key], time = Date.parse(market.last_update);
      if (!stat || !book.key || !Number.isFinite(time) || time > captureTime || captureTime - time > 24 * 3600000) continue;
      for (const over of market.outcomes ?? []) {
        if (over.name !== 'Over' || !over.description || !Number.isFinite(over.point) || over.point < 0) continue;
        const under = market.outcomes.find(o => o.name === 'Under' && o.description === over.description && o.point === over.point);
        if (!under || !(over.price > 1 && under.price > 1)) continue;
        const count = !stat.endsWith('_yd');
        if (count && (over.point>100 || over.point===0)) continue;
        const fairOver = under.price/(over.price+under.price);
        const expected = count ? expectedCount(over.point,fairOver) : over.point;
        const player = groups.get(over.description) ?? new Map();
        const quotes = player.get(stat) ?? new Map();
        quotes.set(book.key, { book: book.key, line: over.point, lastUpdate: market.last_update,
          over: over.price, under: under.price, overProbability: fairOver, expected });
        player.set(stat, quotes);
        groups.set(over.description, player);
      }
    }
  }
  return [...groups].map(([name, stats]) => {
    const components = [...stats].map(([stat, quotes]) => {
      const lines = [...quotes.values()].map(q => q.line).sort((a,b) => a-b);
      const mid = Math.floor(lines.length/2);
      const line = (lines[mid] + lines[Math.floor((lines.length-1)/2)])/2;
      const estimated = [...quotes.values()].map(q =>
        !stat.endsWith('_yd') && q.line > 0 && q.line < 100
          ? expectedCount(q.line, q.overProbability) : q.line
      ).sort((a,b) => a-b);
      const expected = (estimated[mid] + estimated[Math.floor((estimated.length-1)/2)]) / 2;
      return { stat, line, expected, weight: Number(scoring[stat] ?? 0), quotes: [...quotes.values()] };
    });
    return { kind:'player', model:'prop-consensus-v2', name, event: event.id,
      matchup: event.away_team + ' at ' + event.home_team, kickoff:event.commence_time, created,
      points: components.reduce((sum,c) => sum+c.expected*c.weight,0), components };
  });
}
