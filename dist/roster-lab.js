import { optimal, mean } from "./analytics.js";
/** A descriptive roster-fit experiment. Inputs are observed roster-week points, never projections. */
export function rosterExchange(
  data,
  a,
  b,
  sendA,
  sendB,
  through,
  projections = null,
) {
  if (a.roster_id === b.roster_id) throw Error("Choose two different rosters.");
  if (
    sendA.some((id) => !a.players.includes(id)) ||
    sendB.some((id) => !b.players.includes(id))
  )
    throw Error("An asset is not on the selected current roster.");
  const history = new Map();
  data.weeks.slice(0, through).forEach((w) => {
    const seen = new Set();
    w.forEach((m) =>
      Object.entries(m.players_points || {}).forEach(([id, p]) => {
        if (seen.has(id)) return;
        seen.add(id);
        const arr = history.get(id) || [];
        arr.push(Number(p));
        history.set(id, arr);
      }),
    );
  });
  const points =
    projections ||
    Object.fromEntries(
      [...history].map(([id, values]) => [id, mean(values.slice(-3))]),
    );
  const nextA = [...a.players.filter((id) => !sendA.includes(id)), ...sendB];
  const nextB = [...b.players.filter((id) => !sendB.includes(id)), ...sendA];
  const run = (ids) =>
    optimal(data.league.roster_positions, ids, points, data.players);
  return {
    a: { before: run(a.players), after: run(nextA) },
    b: { before: run(b.players), after: run(nextB) },
    points,
  };
}
