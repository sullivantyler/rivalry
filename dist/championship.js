export function seedStandings(rows) {
  return [...rows].sort(
    (a, b) =>
      b.w - a.w ||
      b.p - a.p ||
      b.pa - a.pa ||
      (a.lottery ?? a.id) - (b.lottery ?? b.id),
  );
}
/** Standard 4/6/8-team single elimination, optional reseeding and aggregate final. */
export function playBracket(
  seeds,
  draw,
  { reseed = false, finalWeeks = 1 } = {},
) {
  if (![4, 6, 8].includes(seeds.length))
    throw Error("Championship modeling supports 4, 6 or 8 entrants.");
  if (![1, 2].includes(finalWeeks))
    throw Error("Final duration must be one or two weeks.");
  const rank = new Map(seeds.map((t, i) => [t.id, i + 1])),
    rounds = [];
  const play = (a, b, round, isFinal = false) => {
    let sa = 0,
      sb = 0;
    for (let i = 0; i < (isFinal ? finalWeeks : 1); i++) {
      sa += draw(a, round, i);
      sb += draw(b, round, i);
    }
    sa = Math.round(sa * 100) / 100;
    sb = Math.round(sb * 100) / 100;
    return {
      a,
      b,
      scoreA: sa,
      scoreB: sb,
      winner: sa > sb ? a : sa < sb ? b : rank.get(a) < rank.get(b) ? a : b,
      seedA: rank.get(a),
      seedB: rank.get(b),
    };
  };
  let entrants;
  if (seeds.length === 6) {
    const first = [
      play(seeds[2].id, seeds[5].id, 0),
      play(seeds[3].id, seeds[4].id, 0),
    ];
    rounds.push(first);
    entrants = [seeds[0].id, first[1].winner, seeds[1].id, first[0].winner];
  } else {
    const order = seeds.length === 8 ? [0, 7, 3, 4, 1, 6, 2, 5] : [0, 3, 1, 2];
    entrants = order.map((i) => seeds[i].id);
  }
  while (entrants.length > 1) {
    if (reseed) {
      const sorted = [...entrants].sort((a, b) => rank.get(a) - rank.get(b));
      entrants = [];
      while (sorted.length) entrants.push(sorted.shift(), sorted.pop());
    }
    const round = [];
    for (let i = 0; i < entrants.length; i += 2)
      round.push(
        play(
          entrants[i],
          entrants[i + 1],
          rounds.length,
          entrants.length === 2,
        ),
      );
    rounds.push(round);
    entrants = round.map((g) => g.winner);
  }
  const final = rounds.at(-1)[0];
  return {
    champion: entrants[0],
    finalists: [final.a, final.b],
    semifinalists: rounds.at(-2).flatMap((g) => [g.a, g.b]),
    rounds,
  };
}
