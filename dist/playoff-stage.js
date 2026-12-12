// Playoffs "stage": the selected team's path, the title-odds field and a seed map.
// Pure string/number functions, no DOM, so node --test can reach them.

export function niceMax(v) {
  if (!(v > 0)) return 10;
  const steps = [8, 12, 16, 20, 24, 28, 32, 40, 60, 80, 100];
  return steps.find((s) => s >= v * 1.08) ?? 100;
}

// Greedy lane assignment so neighbouring dots do not overlap.
export function dotLanes(xs, minGap = 8, maxLanes = 5) {
  const order = xs.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]);
  const lastX = [];
  const lane = new Array(xs.length).fill(0);
  for (const [x, i] of order) {
    let l = lastX.findIndex((lx) => x - lx >= minGap);
    if (l < 0) l = lastX.length < maxLanes ? lastX.length : lastX.indexOf(Math.min(...lastX));
    lastX[l] = x;
    lane[i] = l;
  }
  return lane;
}

export function convert(next, prev) {
  return prev > 0 ? next / prev : null;
}

export function seedCells(row, slots) {
  const n = row.n || 1;
  const cells = [];
  for (let i = 0; i < slots; i++) cells.push((row.seeds?.[i] ?? 0) / n);
  return { cells, miss: Math.max(0, 1 - cells.reduce((a, b) => a + b, 0)) };
}

export function stageHtml({ rows, selected, teams, slots, esc, pctText, avatar }) {
  const byId = new Map(teams.map((t) => [t.id, t]));
  const mine = rows.find((r) => r.id === selected);
  if (!mine) return '';
  const P = (v, n) => v / n;
  const node = (label, v, sub, i) =>
    `<li class="rv-st-node" style="--v:${(v * 100).toFixed(1)}"><div class="rv-st-ring"><b>${pctText(v)}</b></div><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</li>`;
  const stages = [
    ['Make playoffs', mine.odds],
    ['Reach semifinal', P(mine.semifinals, mine.n)],
    ['Reach final', P(mine.finals, mine.n)],
    ['Win title', P(mine.champion, mine.n)],
  ];
  const nodes = stages
    .map(([label, v], i) => {
      const c = i ? convert(v, stages[i - 1][1]) : null;
      return node(label, v, c == null ? (i ? '' : `Expected seed ${mine.expectedSeed?.toFixed?.(1) ?? '—'}`) : `${pctText(c)} of the stage before`, i);
    })
    .join('');

  const vals = rows.map((r) => P(r.champion, r.n) * 100);
  const max = niceMax(Math.max(...vals));
  const lanes = dotLanes(vals.map((v) => (v / max) * 100));
  const dots = rows
    .map((r, i) => {
      const t = byId.get(r.id);
      const x = Math.min(100, (vals[i] / max) * 100);
      return `<button class="rv-st-dot${r.id === selected ? ' is-mine' : ''}" data-title-team="${r.id}" style="--x:${x.toFixed(2)};--lane:${lanes[i]}" aria-label="${esc(t?.name ?? r.id)}, ${pctText(vals[i] / 100)} title chance"><span class="rv-st-dot-av">${t ? avatar(t) : ''}</span><em>${esc(t?.name ?? '')} · ${pctText(vals[i] / 100)}</em></button>`;
    })
    .join('');
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => `<i style="--x:${f * 100}"><span>${Math.round(max * f)}%</span></i>`).join('');

  const sorted = [...rows].sort((a, b) => (a.expectedSeed ?? 99) - (b.expectedSeed ?? 99));
  const head = Array.from({ length: slots }, (_, i) => `<span>${i + 1}</span>`).join('') + '<span>Out</span>';
  const body = sorted
    .map((r) => {
      const t = byId.get(r.id);
      const { cells, miss } = seedCells(r, slots);
      const cell = (p, cls = '') => `<span class="rv-st-cell ${cls}${p >= 0.3 && !cls ? ' hot' : ''}" style="--a:${Math.min(1, p * 1.6).toFixed(3)}">${p >= 0.04 ? Math.round(p * 100) : ''}</span>`;
      return `<div class="rv-st-row${r.id === selected ? ' is-mine' : ''}" style="--slots:${slots}"><button class="rv-st-who" data-title-team="${r.id}">${t ? avatar(t) : ''}<strong>${esc(t?.name ?? '')}</strong></button>${cells.map((p) => cell(p)).join('')}${cell(miss, 'out')}</div>`;
    })
    .join('');

  return (
    `<section class="rv-stage" aria-label="Playoff picture">` +
    `<div class="rv-st-card rv-st-path"><div class="rv-st-h"><p>YOUR PATH</p><h2>${esc(byId.get(selected)?.name ?? '')}, stage by stage</h2></div><ol>${nodes}</ol></div>` +
    `<div class="rv-st-card rv-st-field"><div class="rv-st-h"><p>THE FIELD</p><h2>Who lifts the trophy</h2></div><div class="rv-st-plot" style="--lanes:${Math.max(...lanes) + 1}">${ticks}${dots}</div><p class="rv-st-foot">Title chance across 3,000 sampled seasons. Tap a team to open its path.</p></div>` +
    `<div class="rv-st-card rv-st-seeds"><div class="rv-st-h"><p>SEED MAP</p><h2>Where everyone lands</h2></div><div class="rv-st-grid" style="--slots:${slots}"><div class="rv-st-row rv-st-headrow" style="--slots:${slots}"><span></span>${head}</div>${body}</div><p class="rv-st-foot">Share of sampled seasons ending in each seed. Seeds 1–${slots} make the playoffs.</p></div>` +
    `</section>`
  );
}
