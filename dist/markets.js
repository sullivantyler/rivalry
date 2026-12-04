import { parseCSV } from './projections.js';

export const GAME_SOURCE = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
const number = (value) => value == null || String(value).trim() === '' || !Number.isFinite(+value) ? null : +value;
const implied = (line) => line === null || line === 0 ? null : line < 0 ? -line / (-line + 100) : 100 / (line + 100);
export function overUnderResult({homeScore,awayScore,total}) {
  if (![homeScore,awayScore,total].every(v=>typeof v==='number'&&Number.isFinite(v)) || total<=0) return null;
  const actual=homeScore+awayScore;
  return {status:actual>total?'over':actual<total?'under':'push',actual,line:total};
}
export function marketGame(row) {
  const total = number(row.total_line), spread = number(row.spread_line);
  const home = implied(number(row.home_moneyline)), away = implied(number(row.away_moneyline));
  return { id: row.game_id, season: +row.season, home: row.home_team, away: row.away_team, week: +row.week, date: row.gameday, time: row.gametime,
    stadium: row.stadium, location: row.location, roof: row.roof,
    homeScore: number(row.home_score), awayScore: number(row.away_score), total, spread, homeTotal: total != null && spread != null ? (total + spread) / 2 : null,
    awayTotal: total != null && spread != null ? (total - spread) / 2 : null,
    homeWin: home != null && away != null ? home / (home + away) : null,
    awayWin: home != null && away != null ? away / (home + away) : null,
    actual: number(row.total) };
}
export async function fetchMarkets(season) {
  const response = await fetch(GAME_SOURCE, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('The NFL game archive is temporarily unavailable.');
  const csv = parseCSV(await response.text(), 15000000);
  const [header, ...rows] = csv;
  if (!header?.includes('total_line')) throw Error('Market columns are unavailable in the source.');
  return rows.map((row) => Object.fromEntries(header.map((key, i) => [key, row[i]])))
    .filter((row) => row.season === String(season) && row.game_type === 'REG')
    .map(marketGame);
}

