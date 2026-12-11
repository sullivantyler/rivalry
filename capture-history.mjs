import { writeFile, readFile } from "node:fs/promises";
import { loadLeague } from "./dist/api.js";
const current = JSON.parse(await readFile("dist/data/initial.json", "utf8"));
let id = current.league.previous_league_id;
const index = [current.league],
  archives = [];
while (id && archives.length < 12) {
  const d = await loadLeague(id);
  const used = new Set([
    ...d.rosters.flatMap((r) => r.players || []),
    ...d.weeks.flatMap((w) => w.flatMap((m) => m.players || [])),
    ...d.transactions.flatMap((t) => [
      ...Object.keys(t.adds || {}),
      ...Object.keys(t.drops || {}),
    ]),
  ]);
  d.players = Object.fromEntries(
    [...used]
      .filter((id) => d.players[id])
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
          ].map((k) => [k, d.players[id][k]]),
        ),
      ]),
  );
  await writeFile(`dist/data/${id}.json`, JSON.stringify(d));
  archives.push(d);
  index.push(d.league);
  console.log(
    `${d.league.season}: ${d.rosters.length} managers, ${d.transactions.filter((t) => t.type === "trade").length} trades`,
  );
  id = d.league.previous_league_id;
}
await writeFile("dist/data/history.json", JSON.stringify(index));
