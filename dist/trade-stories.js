import { rosterReport } from './league-intelligence.js';
import { optimal } from './analytics.js';

// Follow player custody only while the manager owns the asset. Picks and FAAB
// are displayed in the original receipt and cannot be joined by player ID.
export function assetTrail(data, initial, manager, through) {
  const timestamp = tx => Number(tx.status_updated || tx.created);
  const later = data.transactions.filter(tx => tx.status === 'complete' &&
    tx.leg <= through && timestamp(tx) > timestamp(initial)).sort((a,b) => timestamp(a)-timestamp(b));
  const held = new Set(Object.keys(initial.adds || {}).filter(id => initial.adds[id] === manager));
  const steps = [];
  for (const tx of later) {
    const left = [...held].filter(id => tx.drops?.[id] === manager);
    if (!left.length) continue;
    left.forEach(id => held.delete(id));
    const gained = tx.type === 'trade' ? Object.keys(tx.adds || {}).filter(id => tx.adds[id] === manager) : [];
    gained.forEach(id => held.add(id));
    steps.push({ tx, left, gained });
  }
  return steps;
}

export function tradeFits(data, through, manager) {
  const reports = rosterReport(data, through);
  const first = reports.find(r => r.id === manager);
  if (!first?.lineup) return [];
  const points = Object.fromEntries(reports.flatMap(r => r.players.filter(p => Number.isFinite(p.points)).map(p => [p.id,p.points])));
  const positions = new Set(['QB','RB','WR','TE']);
  const eligible = p => positions.has(p.pos) && !p.unavailable && Number.isFinite(p.points);
  const bench = r => r.players.filter(p => eligible(p) && !p.starting);
  const upgrade = (r, p) => Math.max(0, ...r.players.filter(x => x.starting && x.pos === p.pos).map(x => p.points - x.points));
  const fits = [];
  for (const partner of reports.filter(r => r.id !== manager && r.lineup)) {
    const choices = [];
    for (const give of bench(first)) for (const get of bench(partner)) {
      if (give.pos === get.pos) continue;
      const benefit = Math.min(upgrade(first, get), upgrade(partner, give));
      if (benefit > 0) choices.push({give,get,benefit});
    }
    const after = (r, out, incoming) => optimal(data.league.roster_positions,
      [...r.players.filter(p => !p.unavailable && Number.isFinite(p.points) && p.id !== out.id).map(p => p.id), incoming.id],points,data.players);
    for (const choice of choices.sort((a,b)=>b.benefit-a.benefit).slice(0,2)) {
      const a=after(first,choice.give,choice.get), b=after(partner,choice.get,choice.give);
      if (!a || !b) continue;
      const gainA=a.score-first.lineup.score, gainB=b.score-partner.lineup.score;
      if (Math.min(gainA,gainB) <= 0) continue;
      fits.push({...choice, partner:partner.id,gainA,gainB,
        depthA:bench(first).filter(p=>p.pos===choice.give.pos).length-1,
        depthB:bench(partner).filter(p=>p.pos===choice.get.pos).length-1});
      break;
    }
  }
  return fits.sort((a,b)=>Math.min(b.gainA,b.gainB)-Math.min(a.gainA,a.gainB));
}
