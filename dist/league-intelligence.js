import { mean, optimal, outcome, score } from './analytics.js';
import { learnScores } from './adaptive.js';
import {weeklyAvailability} from './availability.js';

function observations(data, through) {
  return data.weeks.slice(0, through).map((week) => week ?? []);
}

export function boomReport(data, through, threshold = 30, bench = false) {
  return data.rosters.map(({ roster_id: id }) => {
    const events = [];
    let streak = 0, longest = 0, drought = 0, longestDrought = 0;
    let boomWeeks = 0, multi = 0, games = 0;
    observations(data, through).forEach((week, index) => {
      const row = week.find((r) => r.roster_id === id);
      if (!row?.players_points || !Array.isArray(row.starters)) {
        streak = drought = 0;
        return;
      }
      games++;
      const opponent = row.matchup_id == null ? null : week.find((r) =>
        r.matchup_id === row.matchup_id && r.roster_id !== id);
      const hits = Object.entries(row.players_points).filter(([player, points]) =>
        player !== '0' && Number.isFinite(points) && points >= threshold &&
        row.starters.includes(player) !== bench);
      if (hits.length) {
        streak++;
        drought = 0;
        boomWeeks++;
        if (hits.length > 1) multi++;
      } else {
        drought++;
        streak = 0;
      }
      longest = Math.max(longest, streak);
      longestDrought = Math.max(longestDrought, drought);
      for (const [player, points] of hits) {
        events.push({ id: player, points, week: index + 1, teamPoints: score(row),
          result: opponent ? outcome(score(row), score(opponent)) : null,
          decisive: !bench && opponent && score(row) > score(opponent) &&
            score(row) - hits.reduce((total, [, value]) => total + value, 0) <= score(opponent) });
      }
    });
    return { id, events, boomWeeks, multi, longest, longestDrought, games,
      rate: games ? boomWeeks / games : null };
  }).sort((a, b) => b.events.length - a.events.length || b.boomWeeks - a.boomWeeks);
}

function position(data, id) {
  const player = data.players[id];
  return player?.position ?? player?.fantasy_positions?.[0] ?? 'Unknown';
}

function playerHistory(data, through) {
  const history = new Map();
  observations(data, through).forEach((week, i) => {
    const seen = new Set();
    for (const row of week) for (const [id, points] of Object.entries(row.players_points ?? {})) {
      if (id === '0' || seen.has(id) || !Number.isFinite(points)) continue;
      seen.add(id);
      const records = history.get(id) ?? [];
      records.push({ points, week: i + 1, owner: row.roster_id, started: (row.starters ?? []).includes(id) });
      history.set(id, records);
    }
  });
  return history;
}

function replacement(data, values) {
  const groups = new Map();
  for (const [id, value] of values) {
    const pos = position(data, id);
    if (!groups.has(pos)) groups.set(pos, []);
    groups.get(pos).push(value);
  }
  return new Map([...groups].map(([pos, scores]) => {
    scores.sort((a, b) => b - a);
    const required = data.league.roster_positions.filter((slot) => slot === pos).length;
    const rank = data.rosters.length * Math.max(1, required);
    return [pos, scores.length > rank ? scores[rank] : null];
  }));
}

export function rosterReport(data, through, rosters = data.rosters, current = true, targetWeek = null) {
  const history = playerHistory(data, through);
  const points = {};
  const ranges = {};
  const values = new Map();
  for (const [id, records] of history) {
    if (records.length < 3 || records.at(-1).week < through - 3) continue;
    const samples = records.map((row) => row.points);
    const estimate = learnScores(samples, samples);
    if (!estimate) continue;
    points[id] = estimate.expected;
    values.set(id, points[id]);
    const sorted = [...estimate.draws].sort((a, b) => a - b);
    ranges[id] = [.2, .8].map((q) => sorted[Math.floor((sorted.length - 1) * q)]);
  }
  const replacements = replacement(data, values);
  const slots = data.league.roster_positions;
  return rosters.map((roster) => {
    const unavailable = new Set(current ? [...(roster.reserve ?? []), ...(roster.taxi ?? [])] : []);
    const rosterIds = roster.players ?? [];
    const states=Object.fromEntries(rosterIds.map(id=>{
      if(!current)return [id,'available'];
      const state=weeklyAvailability(data.players[id],targetWeek?data.nflSchedule:null,targetWeek);
      return [id,!targetWeek&&state==='unknown'?'available':state];
    }));
    const ids = rosterIds.filter((id) => !unavailable.has(id) && states[id]==='available');
    const known = ids.filter((id) => Number.isFinite(points[id]) && data.players[id]);
    const lineup = known.length === ids.length ? optimal(slots, known, points, data.players) : null;
    const starters = new Set(lineup?.lineup.map((row) => row.id));
    const players = rosterIds.map((id) => {
      const pos = position(data, id);
      const baseline = replacements.get(pos);
      return { id, pos, points: ['bye','out'].includes(states[id])?0:states[id]==='unknown'?null:points[id], starting: starters.has(id),
        status: current ? (states[id]==='bye'?'Bye':states[id]==='out'?'Out':states[id]==='unknown'?'Schedule unavailable':data.players[id]?.injury_status) : null, unavailable: !ids.includes(id),
        vorp: states[id]==='available' && baseline != null && points[id] != null ? points[id] - baseline : null };
    });
    return { id: roster.roster_id, lineup, players,
      unobserved: ids.length - known.length,
      depth: players.filter((p) => !p.starting && !p.unavailable && p.vorp > 0).length,
      floor: lineup ? lineup.lineup.reduce((sum, row) => sum + ranges[row.id][0], 0) : null,
      ceiling: lineup ? lineup.lineup.reduce((sum, row) => sum + ranges[row.id][1], 0) : null };
  }).sort((a, b) => (b.lineup?.score ?? -Infinity) - (a.lineup?.score ?? -Infinity));
}

export function draftReport(data, picks, through) {
  const history = playerHistory(data, through);
  const weekly = Array.from({ length: through }, (_, i) => replacement(data,
    new Map([...history].flatMap(([id, records]) => {
      const record = records.find((row) => row.week === i + 1);
      return record ? [[id, record.points]] : [];
    }))));
  const sorted = [...picks].sort((a, b) => a.pick_no - b.pick_no);
  const rows = sorted.map((pick) => {
    const id = String(pick.player_id), records = history.get(id) ?? [];
    const pos = position(data, id);
    const measured = records.filter((row) => weekly[row.week - 1].get(pos) != null);
    const vorp = measured.length ? measured.reduce((sum, row) =>
      sum + row.points - weekly[row.week - 1].get(pos), 0) : null;
    const started = records.filter((row) => row.started && row.owner === pick.roster_id);
    return { pick, id, pos, vorp, observed: records.length, average: records.length ? mean(records.map((r) => r.points)) : null,
      startsForDrafter: started.length, realized: started.length ? started.reduce((sum, r) => sum + r.points, 0) : 0,
      active: (data.rosters.find((r) => r.roster_id === pick.roster_id)?.players ?? []).includes(id) };
  });
  return rows.map((row, i) => {
    const later = rows.slice(i + 1).filter((r) => r.pos === row.pos && r.vorp != null);
    const cohort = rows.filter((r) => r !== row && r.pos === row.pos && r.vorp != null &&
      Math.abs(r.pick.pick_no - row.pick.pick_no) <= data.rosters.length);
    const comparable = cohort.length >= 2 ? mean(cohort.map((r) => r.vorp)) : null;
    const best = later.reduce((leading, r) => !leading || r.vorp > leading.vorp ? r : leading, null);
    return { ...row, best, comparable,
      opportunity: row.vorp == null || !best ? null : Math.max(0, best.vorp - row.vorp),
      surplus: row.vorp == null || comparable == null ? null : row.vorp - comparable };
  });
}

