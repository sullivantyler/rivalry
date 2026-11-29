import { conditionScores, learnScores } from "./adaptive.js";
import { playBracket, seedStandings } from "./championship.js";
export const score = (m) => Number(m.custom_points ?? m.points ?? 0);
export const mean = (a) =>
  a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
export const median = (a) => {
  const s = [...a].sort((a, b) => a - b);
  return s.length
    ? (s[Math.floor((s.length - 1) / 2)] + s[Math.floor(s.length / 2)]) / 2
    : 0;
};
export const sd = (a) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)));
export const outcome = (a, b) => (a > b ? 1 : a === b ? 0.5 : 0);
export function analyze(rosters, users, weeks) {
  return rosters.map((r) => {
    const u = users.find((u) => u.user_id === r.owner_id) || {};
    const t = {
      ...r,
      id: r.roster_id,
      name: u.metadata?.team_name || u.display_name || `Team ${r.roster_id}`,
      manager: u.display_name || "Unassigned",
      avatar: u.avatar,
      wins: 0,
      losses: 0,
      ties: 0,
      pf: 0,
      pa: 0,
      expected: 0,
      apWins: 0,
      apTies: 0,
      apGames: 0,
      medianWins: 0,
      games: [],
    };
    weeks.forEach((week, i) => {
      const m = week.find((m) => m.roster_id === r.roster_id);
      if (!m) return;
      const others = week.filter((x) => x.roster_id !== r.roster_id);
      const opponent =
        m.matchup_id != null
          ? others.find((x) => x.matchup_id === m.matchup_id)
          : null;
      const points = score(m),
        e = others.length
          ? mean(others.map((x) => outcome(points, score(x))))
          : 0;
      let result = null;
      if (opponent) {
        result = outcome(points, score(opponent));
        t[result === 1 ? "wins" : result === 0 ? "losses" : "ties"]++;
        t.pa += score(opponent);
        t.expected += e;
      }
      t.pf += points;
      t.apWins += others.filter((x) => points > score(x)).length;
      t.apTies += others.filter((x) => points === score(x)).length;
      t.apGames += others.length;
      t.medianWins += outcome(points, median(week.map(score)));
      t.games.push({
        week: i + 1,
        points,
        expected: e,
        opponent: opponent?.roster_id,
        against: opponent ? score(opponent) : null,
        result,
        raw: m,
      });
    });
    t.avg = mean(t.games.map((g) => g.points));
    t.volatility = sd(t.games.map((g) => g.points));
    t.form = mean(t.games.slice(-3).map((g) => g.points));
    t.luck = t.wins + t.ties * 0.5 - t.expected;
    t.ap = t.apGames ? (t.apWins + 0.5 * t.apTies) / t.apGames : 0;
    t.power = 100 * t.ap;
    return t;
  });
}
const positions = {
  FLEX: ["RB", "WR", "TE"],
  SUPER_FLEX: ["QB", "RB", "WR", "TE"],
  REC_FLEX: ["WR", "TE"],
  WRRB_FLEX: ["WR", "RB"],
  IDP_FLEX: ["DL", "LB", "DB"],
};
export function optimal(slots, ids, points, players) {
  slots = slots.filter((s) => !["BN", "IR"].includes(s));
  ids = [...new Set(ids.filter((x) => x !== "0"))];
  if (slots.length > 18 || ids.some((id) => !players[id] || points[id] == null))
    return null;
  let states = new Map([[0, { score: 0, lineup: [] }]]);
  for (const id of ids) {
    const next = new Map(states);
    for (const [mask, v] of states)
      slots.forEach((slot, i) => {
        if (mask & (1 << i)) return;
        const eligible = players[id].fantasy_positions || [
          players[id].position,
        ];
        if (!(positions[slot] || [slot]).some((p) => eligible.includes(p)))
          return;
        const key = mask | (1 << i),
          value = v.score + Number(points[id]);
        if (!next.has(key) || next.get(key).score < value)
          next.set(key, {
            score: value,
            lineup: [
              ...v.lineup,
              { id, slot, index: i, points: Number(points[id]) },
            ],
          });
      });
    states = next;
  }
  return states.get((1 << slots.length) - 1) || null;
}
export function swapSchedule(team, donor, weeks) {
  return weeks.flatMap((week, i) => {
    const a = week.find((x) => x.roster_id === team),
      d = week.find((x) => x.roster_id === donor);
    if (!a || !d || d.matchup_id == null) return [];
    let o = week.find(
      (x) => x.matchup_id === d.matchup_id && x.roster_id !== donor,
    );
    if (o?.roster_id === team) o = d;
    if (!o) return [];
    return [
      {
        week: i + 1,
        points: score(a),
        against: score(o),
        opponent: o.roster_id,
        result: outcome(score(a), score(o)),
      },
    ];
  });
}
export function simulate(
  teams,
  future,
  spots,
  locks = {},
  seed = 42,
  n = 3000,
  playoff = null,
) {
  let state = seed >>> 0;
  const rand = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const leagueScores = teams.flatMap((t) => t.games.map((g) => g.points));
  const distributions = new Map(teams.map((t) => {
    const sample = t.games.map((g) => g.points);
    return [t.id, playoff?.adaptive ? learnScores(sample, leagueScores)?.draws ?? [0] : sample];
  }));
  const cutoff = {};
  const draw = (id, quantile) => {
    const sample = distributions.get(id);
    return sample?.[Math.floor(quantile * sample.length)] ?? 0;
  };
  const schedule = future.map((week, wi) => {
    const matches = new Map();
    for (const row of week) {
      if (row.matchup_id == null) continue;
      if (!matches.has(row.matchup_id)) matches.set(row.matchup_id, []);
      matches.get(row.matchup_id).push(row.roster_id);
    }
    return [...matches].filter(([, ids]) => ids.length === 2).map(([mid, [a, b]]) => {
      const lock = locks[wi + ":" + mid];
      const winner = typeof lock === "object" ? lock.winner : lock;
      const exact = typeof lock === "object" ? lock.scores : null;
      if (exact && (exact.length !== 2 || !exact.every(Number.isFinite) ||
        (winner === a ? exact[0] <= exact[1] : exact[1] <= exact[0]))) {
        throw Error("The locked scores must agree with the selected winner.");
      }
      const left = distributions.get(a) ?? [], right = distributions.get(b) ?? [];
      const conditional = winner === a || winner === b
        ? left.flatMap((x) => right.filter((y) => winner === a ? x > y : y > x).map((y) => [x, y]))
        : [];
      const pooled = leagueScores;
      // Widen to the observed league scoring range if team score histories do not overlap.
      if (winner && !exact && !conditional.length) {
        const fallback = Array.from({ length: 32 }, (_, i) =>
          conditionScores(pooled, pooled, winner === a, i / 32));
        conditional.push(...fallback.filter(Boolean));
      }
      if (winner && !exact && !conditional.length)
        throw Error("No eligible observed score pairs. Enter exact scores for this matchup.");
      return { a, b, exact, conditional, live: wi === 0 ? playoff?.liveDraws : null };
    });
  });
  const result = teams.map((t) => ({
    id: t.id,
    qualify: 0,
    first: 0,
    bye: 0,
    seeds: Array(teams.length).fill(0),
    wins: 0,
    records: {},
    champion: 0,
    finals: 0,
    semifinals: 0,
    finalOpponents: {},
    titlePath: null,
  }));
  for (let iteration = 0; iteration < n; iteration++) {
    const rows = teams.map((t) => ({
      id: t.id,
      w: t.wins + 0.5 * t.ties,
      p: t.pf,
      pa: t.pa || 0,
      lottery: rand(),
    }));
    for (const week of schedule) {
      for (const { a, b, exact, conditional, live } of week) {
        const q = rand(), r = rand();
        const [x, y] = exact ?? conditional[Math.floor(q * conditional.length)] ??
          (live ? [live[a][Math.floor(q * live[a].length)], live[b][Math.floor(r * live[b].length)]] : [draw(a, q), draw(b, r)]);
        const ra = rows.find((row) => row.id === a), rb = rows.find((row) => row.id === b);
        if (!ra || !rb) continue;
        ra.w += outcome(x, y);
        rb.w += outcome(y, x);
        ra.p += x;
        rb.p += y;
        ra.pa += y;
        rb.pa += x;
      }
    }
    rows.splice(0, rows.length, ...seedStandings(rows));
    if (rows[spots - 1]) {
      const boundary = rows[spots - 1].w;
      cutoff[boundary] = (cutoff[boundary] ?? 0) + 1;
    }
    rows.forEach((r, rank) => {
      const o = result.find((x) => x.id === r.id);
      o.qualify += rank < spots ? 1 : 0;
      o.first += rank === 0 ? 1 : 0;
      o.bye += spots === 6 && rank < 2 ? 1 : 0;
      o.seeds[rank]++;
      o.wins += r.w;
      const bucket =
        o.records[r.w] || (o.records[r.w] = { total: 0, qualified: 0 });
      bucket.total++;
      bucket.qualified += rank < spots ? 1 : 0;
    });
    if (playoff && [4, 6, 8].includes(spots)) {
      const bracket = playBracket(
        rows.slice(0, spots),
        (id) => {
          return draw(id, rand());
        },
        playoff,
      );
      for (const id of bracket.semifinalists)
        result.find((r) => r.id === id).semifinals++;
      for (const id of bracket.finalists) {
        const row = result.find((r) => r.id === id);
        row.finals++;
        const opponent = bracket.finalists.find((x) => x !== id);
        row.finalOpponents[opponent] = (row.finalOpponents[opponent] || 0) + 1;
      }
      const champion = result.find((r) => r.id === bracket.champion);
      champion.champion++;
      if (!champion.titlePath) champion.titlePath = bracket.rounds;
    }
  }
  return result.map((r) => ({
    ...r,
    n,
    odds: r.qualify / n,
    expectedWins: r.wins / n,
    expectedSeed: r.seeds.reduce((sum, count, index) => sum + count * (index + 1), 0) / n,
    cutoff,

  }));
}

export function duel(a, b) {
  if (!a.length || !b.length) return null;
  let win = 0,
    tie = 0,
    close = 0,
    blowout = 0;
  const margins = [];
  for (const x of a)
    for (const y of b) {
      win += x > y ? 1 : 0;
      tie += x === y ? 1 : 0;
      close += Math.abs(x - y) <= 5 ? 1 : 0;
      blowout += Math.abs(x - y) >= 30 ? 1 : 0;
      margins.push(x - y);
    }
  const n = a.length * b.length;
  return {
    win: win / n,
    tie: tie / n,
    loss: 1 - (win + tie) / n,
    close: close / n,
    blowout: blowout / n,
    samples: n,
    margins,
    meanA: mean(a),
    meanB: mean(b),
  };
}
