// Historical results are joined by Sleeper owner ID within the active league chain.
export function linkedSnapshots(chain, archives) {
  const seen = new Set();
  return chain.flatMap(({ league_id }) => {
    if (seen.has(league_id)) return [];
    seen.add(league_id);
    const snapshot = archives.get(league_id);
    return snapshot?.league?.league_id === league_id ? [snapshot] : [];
  });
}

export function historyCoverage(chain, archives) {
  const loaded = new Set(linkedSnapshots(chain, archives).map((s) => s.league.league_id));
  return { loaded: loaded.size, total: new Set(chain.map((s) => s.league_id)).size,
    missing: chain.filter((s) => !loaded.has(s.league_id)) };
}

export function ownerMeetings(chain, archives, firstOwner, secondOwner) {
  if (!firstOwner || !secondOwner || firstOwner === secondOwner) return [];
  const meetings = [];
  for (const data of linkedSnapshots(chain, archives)) {
    const ids = new Map(data.rosters.map((r) => [r.owner_id, r.roster_id]));
    const first = ids.get(firstOwner), second = ids.get(secondOwner);
    if (first == null || second == null) continue;
    const end = Math.min(Number(data.league.settings?.last_scored_leg ?? 0),
      Number(data.league.settings?.playoff_week_start ?? 19) - 1);
    for (let week = 1; week <= end; week++) {
      const rows = data.weeks?.[week - 1] ?? [];
      const a = rows.find((r) => r.roster_id === first);
      const b = rows.find((r) => r.roster_id === second);
      if (!a || !b || a.matchup_id == null || a.matchup_id !== b.matchup_id) continue;
      const rawPoints = a.custom_points ?? a.points;
      const rawAgainst = b.custom_points ?? b.points;
      if (rawPoints == null || rawAgainst == null) continue;
      const points = Number(rawPoints);
      const against = Number(rawAgainst);
      if (!Number.isFinite(points) || !Number.isFinite(against)) continue;
      meetings.push({ season: data.league.season, leagueId: data.league.league_id,
        week, matchupId: a.matchup_id, points, against,
        result: points > against ? 1 : points < against ? 0 : 0.5 });
    }
  }
  return meetings;
}
