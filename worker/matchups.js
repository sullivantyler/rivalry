import { learnScores } from '../dist/adaptive.js';

const leagueId = '1388739529300529152';
export const sleeper = async path => {
  const response = await fetch('https://api.sleeper.app/v1/' + path, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error('Sleeper is unavailable.');
  return response.json();
};
export async function leagueContext() {
  return sleeper('league/' + leagueId);
}
export function easternUTC(date, time) {
  const approximate = new Date(date + 'T' + time + ':00Z');
  const offset = new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',timeZoneName:'shortOffset'})
    .formatToParts(approximate).find(p=>p.type==='timeZoneName').value;
  return new Date(approximate.getTime()-Number(offset.replace('GMT',''))*3600000).toISOString();
}
export async function matchupForecasts(now = new Date()) {
  const [league, response] = await Promise.all([leagueContext(), fetch('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv',{signal:AbortSignal.timeout(12000)})]);
  if (!response.ok) throw Error('NFL kickoff schedule unavailable.');
  const [head,...rows] = (await response.text()).trim().split(/\r?\n/);
  const keys = head.split(',');
  const schedule = new Map();
  for (const line of rows) {
    const row = line.split(','), get = key => row[keys.indexOf(key)];
    if (get('season')!==String(league.season) || get('game_type')!=='REG') continue;
    const week = Number(get('week'));
    if (!get('gametime')) { schedule.set(week, ''); continue; }
    const kickoff = easternUTC(get('gameday'), get('gametime'));
    if (!schedule.has(week) || kickoff < schedule.get(week)) schedule.set(week,kickoff);
  }
  const asOf = now.toISOString();
  const target = [...schedule].sort((a,b)=>a[0]-b[0]).find(([week,start])=>start>asOf && week < league.settings.playoff_week_start);
  if (!target) return [];
  const [week,kickoff] = target, complete = Math.min(week-1, league.settings.last_scored_leg);
  if (complete<4) return [];
  const ids = Array.from({length:complete},(_,i)=>i+1).concat(week);
  const all = [];
  // Keep upstream concurrency within the Worker connection limit.
  for (let i=0;i<ids.length;i+=4) all.push(...await Promise.all(ids.slice(i,i+4).map(w=>sleeper('league/'+leagueId+'/matchups/'+w))));
  const pairs = all.pop(), histories = new Map();
  for (const games of all) for (const row of games) {
    const score = row.custom_points ?? row.points;
    if (!Number.isFinite(score)) continue;
    const scores = histories.get(row.roster_id) ?? [];
    scores.push(score); histories.set(row.roster_id,scores);
  }
  const pool = [...histories.values()].flat(), records = [];
  const created = new Date().toISOString();
  if (created>=kickoff) return [];
  for (const id of new Set(pairs.map(p=>p.matchup_id).filter(id=>id!=null))) {
    const pair = pairs.filter(p=>p.matchup_id===id).sort((a,b)=>a.roster_id-b.roster_id);
    if (pair.length!==2) continue;
    const [a,b] = pair.map(p=>histories.get(p.roster_id));
    if (!a || !b || Math.min(a.length,b.length)<4) continue;
    const left=learnScores(a,pool), right=learnScores(b,pool);
    let wins=0;
    for(const l of left.draws) for(const r of right.draws) wins+=l>r?1:l===r?.5:0;
    records.push({id:[leagueId,week,id,'adaptive-v1'].join('/'),kind:'matchup',season:+league.season,
      week,through:complete,created,kickoff,model:'adaptive-v1',a:pair[0].roster_id,b:pair[1].roster_id,
      left:left.expected,right:right.expected,probability:wins/(a.length*b.length)});
  }
  return records;
}

