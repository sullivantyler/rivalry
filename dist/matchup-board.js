// Matchups scoreboard: pure markup builders (no DOM) so node --test can reach them.

export function weekState(i, completedWeeks, currentWeek) {
  if (i <= completedWeeks) return 'final';
  if (i === currentWeek) return 'live';
  return 'next';
}

export function weekStripHtml({ weeks, active, completedWeeks, currentWeek }) {
  return Array.from({ length: weeks }, (_, k) => {
    const i = k + 1;
    const st = weekState(i, completedWeeks, currentWeek);
    return `<button data-week="${i}" class="${active === i ? 'active' : ''} wk-${st}" aria-label="Week ${i}, ${st === 'next' ? 'upcoming' : st}"${active === i ? ' aria-current="true"' : ''}><span>W${i}</span><i aria-hidden="true"></i></button>`;
  }).join('');
}

export function gameModel(pair, { score, final, live }) {
  const [a, b] = pair;
  const sa = score(a), sb = score(b);
  const total = sa + sb;
  const gap = Math.abs(sa - sb);
  const lead = gap === 0 ? -1 : sa > sb ? 0 : 1;
  return {
    sa, sb, gap, lead,
    share: total > 0 ? (sa / total) * 100 : 50,
    state: final ? 'final' : live ? 'live' : 'next',
    played: total > 0,
  };
}

const stateLabel = { final: 'Final', live: 'Live', next: 'Scheduled' };

export function spotlightHtml(pair, ctx) {
  const { team, avatar, esc, f, record, week, mineId } = ctx;
  const m = gameModel(pair, ctx);
  const side = (row, i) => {
    const t = team(row.roster_id);
    const win = m.lead === i;
    return `<div class="mb-sp-side${win ? ' lead' : ''}${row.roster_id === mineId ? ' mine' : ''}">${avatar(t, true)}<b>${esc(t.name)}</b><small>${record(t)}</small><strong>${m.played ? f(i ? m.sb : m.sa, 2) : '—'}</strong></div>`;
  };
  const verdict = !m.played ? 'Kickoff pending' : m.gap === 0 ? 'Level' : `${esc(team(pair[m.lead].roster_id).name)} ${m.state === 'final' ? 'won' : 'leads'} by ${f(m.gap, 2)}`;
  return `<div class="mb-spot mb-${m.state}" data-match="${week}:${pair[0].matchup_id}" role="button" tabindex="0" aria-label="Open your box score"><div class="mb-sp-top"><span class="mb-tag"><i></i>${stateLabel[m.state]}</span><span class="mb-yours">Your matchup</span><span class="mb-open">Box score ↗</span></div><div class="mb-sp-body">${side(pair[0], 0)}<span class="mb-sp-vs">VS</span>${side(pair[1], 1)}</div><div class="mb-split" aria-hidden="true"><i style="width:${m.share.toFixed(1)}%"></i></div><p class="mb-verdict">${verdict}</p></div>`;
}

export function rowCardHtml(pair, ctx) {
  const { team, avatar, esc, f, record, week } = ctx;
  const m = gameModel(pair, ctx);
  const row = (r, i) => {
    const t = team(r.roster_id);
    return `<div class="mb-row${m.lead === i ? ' lead' : ''}">${avatar(t)}<span class="mb-who"><b>${esc(t.name)}</b><small>${record(t)}</small></span><strong>${m.played ? f(i ? m.sb : m.sa, 2) : '—'}</strong></div>`;
  };
  const foot = !m.played ? 'Not started' : m.gap === 0 ? 'Level' : `${m.state === 'final' ? 'Won' : 'Up'} by ${f(m.gap, 2)}`;
  return `<div class="mb-card mb-${m.state}" data-match="${week}:${pair[0].matchup_id}" role="button" tabindex="0" aria-label="Open box score"><div class="mb-c-top"><span class="mb-tag"><i></i>${stateLabel[m.state]}</span><span class="mb-open">Box score ↗</span></div>${row(pair[0], 0)}${row(pair[1], 1)}<div class="mb-split" aria-hidden="true"><i style="width:${m.share.toFixed(1)}%"></i></div><p class="mb-foot">${foot}</p></div>`;
}

export function boardHtml(pairs, ctx) {
  const mineId = ctx.mineId;
  const mineIdx = pairs.findIndex((p) => p.some((r) => r.roster_id === mineId));
  const spot = mineIdx >= 0 ? spotlightHtml(pairs[mineIdx], ctx) : '';
  const rest = pairs.filter((_, i) => i !== mineIdx).map((p) => rowCardHtml(p, ctx)).join('');
  return spot + `<div class="mb-grid">${rest}</div>`;
}

// Browser only: keep the active week centred in the strip after each render.
if (typeof document !== 'undefined') {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const strip = document.querySelector('.mb-weeks');
      const on = strip?.querySelector('.active');
      if (strip && on) strip.scrollLeft = on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2;
    });
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target.closest?.('[data-match][role="button"]');
    if (el && e.target === el) { e.preventDefault(); el.click(); }
  });
}
