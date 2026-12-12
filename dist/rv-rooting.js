// Rooting guide grouping. Pure: no DOM, so node --test can reach it.
// Games with a real preference lead, biggest swing first. Games where the
// result barely moves the objective fold into one "low impact" group.
export function splitRooting(items) {
  const clean = (items ?? []).filter((x) => x && Number.isFinite(x.delta));
  const lead = clean.filter((x) => x.strong).sort((a, b) => b.delta - a.delta);
  const low = clean.filter((x) => !x.strong).sort((a, b) => b.delta - a.delta);
  return { lead, low };
}

export function lowImpactLabel(count) {
  return `${count} ${count === 1 ? 'game barely moves' : 'games barely move'} this objective`;
}
