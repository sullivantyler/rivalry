import { writeFile, mkdir } from "node:fs/promises";
const api = async (p) => {
  const r = await fetch("https://api.sleeper.app/v1/" + p);
  if (!r.ok) throw Error(`${p}: ${r.status}`);
  return r.json();
};
const league = await api("league/1388739529300529152");
const [rosters, users, state] = await Promise.all(
  ["rosters", "users"]
    .map((p) => api(`league/${league.league_id}/${p}`))
    .concat(api("state/nfl")),
);
const weeks = [],
  transactions = [];
for (let w = 1; w <= 18; w++) {
  const [m, t] = await Promise.all([
    api(`league/${league.league_id}/matchups/${w}`),
    api(`league/${league.league_id}/transactions/${w}`),
  ]);
  weeks.push(m);
  transactions.push(...t);
}
const [players, bracket, drafts] = await Promise.all([
  api("players/nfl"),
  api(`league/${league.league_id}/winners_bracket`),
  api(`league/${league.league_id}/drafts`),
]);
const used = new Set([
  ...rosters.flatMap((r) => r.players || []),
  ...weeks.flatMap((w) => w.flatMap((m) => m.players || [])),
  ...transactions.flatMap((t) => [
    ...Object.keys(t.adds || {}),
    ...Object.keys(t.drops || {}),
  ]),
]);
const compact = Object.fromEntries(
  [...used]
    .filter((id) => players[id])
    .map((id) => [
      id,
      Object.fromEntries(
        [
          "full_name",
          "first_name",
          "last_name",
          "position",
          "fantasy_positions",
          "team",
          "injury_status",
          "status",
          "bye_week",
          "espn_id",
          "number",
        ].map((k) => [k, players[id][k]]),
      ),
    ]),
);
await mkdir("dist/data", { recursive: true });
await writeFile(
  "dist/data/initial.json",
  JSON.stringify({
    league,
    rosters,
    users,
    state,
    weeks,
    transactions,
    players: compact,
    bracket,
    drafts,
    fetchedAt: new Date().toISOString(),
  }),
);
console.log(
  JSON.stringify({
    league: league.name,
    season: league.season,
    completed: league.settings.last_scored_leg,
    managers: users.length,
    weeks: weeks.map((w) => w.length),
    trades: transactions.filter((t) => t.type === "trade").length,
    players: used.size,
  }),
);
