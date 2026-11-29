export function weeklyEdition(data, through, now = new Date()) {
  const week = Number(data.state?.week), finalized = data.league.settings.last_scored_leg;
  const sameSeason = String(data.state?.season) === String(data.league.season);
  const weekday = new Intl.DateTimeFormat('en-US', {weekday:'short',timeZone:'America/New_York'}).format(now);
  const rows = data.weeks[week - 1] || [];
  const active = sameSeason && through === finalized && week > finalized &&
    ['Thu','Fri','Sat','Sun','Mon'].includes(weekday) && rows.some(r => (r.custom_points ?? r.points) > 0);
  return { week: active ? week : through, active, rows: active ? rows : data.weeks[through-1] || [] };
}
