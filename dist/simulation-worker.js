import { simulate } from "./analytics.js";
self.onmessage = ({
  data: { teams, future, spots, locks, selected, playoff },
}) => {
  try {
    const baseline = simulate(teams, future, spots, {}, 42, 3000, playoff),
      sim = simulate(teams, future, spots, locks, 42, 3000, playoff);
    const groups = new Map();
    for (const m of future[0] || []) {
      if (m.matchup_id == null) continue;
      const g = groups.get(m.matchup_id) || [];
      g.push(m);
      groups.set(m.matchup_id, g);
    }
    const rooting = [];
    for (const [mid, p] of groups) {
      if (p.length !== 2) continue;
      const [a, b] = p;
      const runs = p.map((m) =>
        simulate(
          teams,
          future,
          spots,
          { ["0:" + mid]: m.roster_id },
          42,
          1500,
          playoff,
        ).find((r) => r.id === selected),
      );
      rooting.push({
        a: a.roster_id,
        b: b.roster_id,
        aOdds: runs[0].odds,
        bOdds: runs[1].odds,
        aBye: runs[0].bye / 1500,
        bBye: runs[1].bye / 1500,
        aTitle: runs[0].champion / 1500,
        bTitle: runs[1].champion / 1500,
      });
    }
    self.postMessage({ baseline, sim, rooting });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
