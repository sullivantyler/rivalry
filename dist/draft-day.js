export function draftDayGrades(snapshot, draft, picks, teams) {
  if (!snapshot || snapshot.draftId !== draft.draft_id || !(Date.parse(snapshot.published) < draft.start_time) || !(teams > 0)) return [];
  const unavailable = new Set(picks.filter(p => p.is_keeper).map(p => String(p.player_id)));
  const board = snapshot.board.map((p, index) => ({ ...p, slot: index + 1 }));
  const result = [];
  for (const pick of [...picks].sort((a, b) => a.pick_no - b.pick_no)) {
    if (pick.is_keeper) continue;
    const id = String(pick.player_id);
    const available = board.filter(p => p.id && !unavailable.has(String(p.id)));
    const chosen = available.find(p => p.id === id);
    const alternatives = available.filter(p => p.id !== id);
    const best = alternatives[0];
    const same = chosen && alternatives.find(p => p.pos === chosen.pos);
    const cost = chosen ? pick.pick_no - chosen.slot : null;
    const gap = same ? same.slot - chosen.slot : null;
    // Credit a tier drop only when the choice leads the remaining position.
    const scarcity = gap > 0 ? Math.min(teams / 2, gap / 2) : 0;
    const bypass = chosen && best ? Math.max(0, chosen.slot - best.slot) : 0;
    const value = chosen ? (cost + scarcity - bypass / 2) / teams : null;
    const grade = value === null ? null : value >= 1 ? 'A' : value >= 0.25 ? 'B' : value >= -0.5 ? 'C' : value >= -1.5 ? 'D' : 'F';
    result.push({ pick, chosen, best, same, cost, gap, grade, value });
    unavailable.add(id);
  }
  return result;
}

export function draftReplay(entry, pickNo, teamCount) {
  const picks = [...(entry.allPicks ?? entry.picks)].sort((a, b) => a.pick_no - b.pick_no);
  const index = picks.findIndex(p => p.pick_no === pickNo);
  if (index < 0) return null;
  const pick = picks[index];
  const earlier = picks.slice(0, index);
  const committed = picks.filter(p => p.is_keeper);
  const already = new Set([...earlier, ...committed].map(p => String(p.player_id)));
  const roster = [...new Map([...earlier, ...committed].filter(p => p.roster_id === pick.roster_id)
    .map(p => [String(p.player_id), p])).values()];
  const board = entry.grades?.length ? entry.snapshot.board.map((p, i) => ({ ...p, slot: i + 1 })) : [];
  const available = board.filter(p => p.id && !already.has(p.id));
  const next = picks.slice(index + 1).find(p => p.roster_id === pick.roster_id && !p.is_keeper);
  const laterPicks = new Map(picks.slice(index + 1).map(p => [String(p.player_id), p.pick_no]));
  const grade = entry.grades?.find(g => g.pick.pick_no === pickNo);
  const errors = (entry.grades ?? []).filter(g => g.pick.pick_no < pickNo && g.chosen).map(g => Math.abs(g.cost)).sort((a,b) => a-b);
  const cushion = errors.length >= 8 ? Math.max(1, errors[Math.floor(errors.length * .75)]) : teamCount;
  function availability(candidate) {
    if (!candidate || !next) return 'No later turn';
    if (candidate.slot < next.pick_no - cushion) return 'Likely gone';
    if (candidate.slot > next.pick_no + cushion) return 'Likely available';
    return 'Uncertain';
  }
  const alternatives = new Map();
  for (const p of [grade?.best, grade?.same, ...available.filter(p => p.id !== String(pick.player_id) && p.slot <= pickNo + teamCount).slice(0, 3)]) {
    if (p) alternatives.set(p.id, p);
  }
  return { pick, roster, available, next, grade, alternatives: [...alternatives.values()], availability, laterPicks, cushion };
}

export function draftAwards(rows, entry, teams) {
  const selections = rows.filter(row => row.surplus != null).map(row => {
    const replay = draftReplay(entry, row.pick.pick_no, teams);
    const wait = replay.grade?.chosen && replay.availability(replay.grade.chosen) === 'Likely available';
    return { ...row, score: row.surplus > 0 && wait ? row.surplus * .75 : row.surplus };
  }).sort((a, b) => b.score - a.score);
  const managers = new Map();
  for (const row of rows) {
    const id = row.pick.roster_id;
    const m = managers.get(id) ?? {id, score: 0, realized: 0, graded: 0, observed: 0, picks: 0};
    m.realized += row.realized;
    if (row.observed) m.observed++;
    m.picks++;
    managers.set(id, m);
  }
  for (const row of selections) {
    const m = managers.get(row.pick.roster_id);
    m.score += row.score;
    m.graded++;
  }
  const list = [...managers.values()];
  return { selections, draft: list.filter(m => m.graded).sort((a,b) => b.score-a.score), realized: list.filter(m => m.observed).sort((a,b) => b.realized-a.realized) };
}

export function draftTendencies(seasons) {
  return seasons.map(({ season, grades, rosterId, teamCount }) => {
    const early = grades.filter(g => g.pick.roster_id === rosterId && g.pick.pick_no <= teamCount * 6 && g.chosen);
    const reaches = early.filter(g => g.cost <= -teamCount).length;
    const premium = early.filter(g => ['QB','TE'].includes(g.chosen.pos) && g.pick.pick_no <= teamCount * 3).length;
    return { season, early: early.length, reaches, premium, repeated: early.length >= 4 && reaches >= 2 };
  });
}
