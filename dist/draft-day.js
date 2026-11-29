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
