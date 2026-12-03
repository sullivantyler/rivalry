import { optimal } from "./analytics.js";
import {weeklyAvailability} from './availability.js';
export function parseCSV(text, maxChars = 2000000) {
  if (text.length > maxChars) throw Error(`CSV exceeds the ${maxChars.toLocaleString()} character limit.`);
  text = text.replace(/^\uFEFF/, "");
  let rows = [],
    row = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (quoted) quoted = false;
      else if (!cell) quoted = true;
      else throw Error("Unexpected quote in CSV.");
    } else if (c === "," && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((v) => v.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw Error("Unclosed quoted CSV field.");
  row.push(cell);
  if (row.some((v) => v.trim())) rows.push(row);
  if (rows.length < 2)
    throw Error("CSV needs headers and at least one data row.");
  if (new Set(rows[0]).size !== rows[0].length)
    throw Error("CSV headers must be unique.");
  if (rows.some((r) => r.length !== rows[0].length))
    throw Error("Every CSV row must have the same number of columns.");
  return rows;
}
export function importProjections(text, mapping, players, week, season) {
  const [head, ...rows] = parseCSV(text),
    ix = Object.fromEntries(
      Object.entries(mapping).map(([k, v]) => [k, head.indexOf(v)]),
    );
  if (
    ["id", "points", "week"].some((k) => ix[k] == null || ix[k] < 0) ||
    new Set(Object.values(ix)).size < 3
  )
    throw Error("Map three distinct columns.");
  const seasonIndex = head.findIndex(
    (h) => h.trim().toLowerCase() === "season",
  );
  const result = {};
  rows.forEach((r, i) => {
    const id = r[ix.id].trim(),
      p = r[ix.points].trim(),
      w = r[ix.week].trim();
    if (seasonIndex >= 0 && r[seasonIndex].trim() !== String(season))
      throw Error(`Row ${i + 2}: CSV season does not match the active season.`);
    if (
      !players[id] ||
      !/^\d+$/.test(w) ||
      Number(w) !== week ||
      p === "" ||
      !Number.isFinite(Number(p)) ||
      Number(p) < 0 ||
      Number(p) > 200
    )
      throw Error(
        `Row ${i + 2}: use a known Sleeper player ID, selected week and points from 0 to 200.`,
      );
    if (Object.hasOwn(result, id))
      throw Error(
        `Row ${i + 2}: duplicate player/week. Remove the duplicate; nothing has been imported.`,
      );
    result[id] = Number(p);
  });
  return result;
}
export function projectionPlan(data, id, points, week) {
  const roster = data.rosters.find((r) => r.roster_id === Number(id));
  if (!roster) return { lineup: null, moves: [], missing: [] };
  const inactive = new Set([...(roster.reserve || []), ...(roster.taxi || [])]);
  const candidates=[...new Set([...Object.keys(points),...(roster.players??[])])];
  const availability = Object.fromEntries(candidates.map(id=>[id,week?weeklyAvailability(data.players[id],data.nflSchedule,week):'available']));
  const ids = (roster.players || []).filter(
      (id) => id !== "0" && !inactive.has(id),
    ),
    missing = ids.filter((id) => availability[id]==='unknown'||(availability[id]==='available'&&(!Number.isFinite(points[id])||!data.players[id])));
  const unavailable=ids.filter(id=>['bye','out'].includes(availability[id]));
  const eligibleIds=ids.filter(id=>availability[id]==='available');
  const safePoints=Object.fromEntries(candidates.map(id=>[id,['bye','out'].includes(availability[id])?0:points[id]]));
  const effectivePoints=Object.fromEntries(candidates.map(id=>[id,availability[id]==='unknown'||safePoints[id]==null?null:safePoints[id]]));
  const lineup = optimal(
    data.league.roster_positions,
    eligibleIds,
    safePoints,
    data.players,
  );
  if (!lineup || missing.length) return { lineup: null, moves: [], missing, unavailable, availability, effectivePoints };
  const owned = new Set(data.rosters.flatMap((r) => r.players || [])),
    moves = [];
  for (const add of Object.keys(points).filter((id) => !owned.has(id) && availability[id]==='available')) {
    let best = null;
    for (const drop of ids) {
      const after = optimal(
        data.league.roster_positions,
        [...eligibleIds.filter((id) => id !== drop), add],
        safePoints,
        data.players,
      );
      if (after && (!best || after.score > best.after.score))
        best = { add, drop, after, gain: after.score - lineup.score };
    }
    if (best && best.gain > 0.005) moves.push(best);
  }
  return {
    lineup,
    missing,
    unavailable,
    availability,
    effectivePoints,
    moves: moves.sort((a, b) => b.gain - a.gain).slice(0, 8),
  };
}
