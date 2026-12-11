const BASE = "https://api.sleeper.app/v1/";
import {parseNflSchedule} from './availability.js';
const scheduleCache = new Map();
async function nflSchedule(season) {
  const cached=scheduleCache.get(season);
  if(cached && Date.now()-cached.at<3600000)return cached.value;
  const response=await fetch('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv',{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw Error('NFL schedule returned '+response.status);
  const value=parseNflSchedule(await response.text(),season);
  scheduleCache.set(season,{value,at:Date.now()});
  return value;
}
export async function get(path) {
  let error;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(BASE + path, {
        signal: AbortSignal.timeout(20000),
      });
      if (!r.ok) throw Error(`Sleeper returned ${r.status}`);
      return await r.json();
    } catch (e) {
      error = e;
      if (attempt < 2)
        await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw error;
}
export async function leaguesForUsername(username, request = get) {
  const name = String(username ?? '').trim();
  if (!name) throw Error('Enter a Sleeper username.');
  let user;
  try { user = await request('user/' + encodeURIComponent(name)); }
  catch (error) {
    if (/404/.test(error.message)) throw Error('No Sleeper user was found with that username.');
    throw Error('Sleeper username lookup is unavailable. Please try again.');
  }
  if (!user?.user_id) throw Error('No Sleeper user was found with that username.');
  let leagues;
  try { leagues = await request(`user/${encodeURIComponent(user.user_id)}/leagues/nfl/2026`); }
  catch { throw Error('Sleeper league lookup is unavailable. Please try again.'); }
  if (!Array.isArray(leagues)) throw Error('Sleeper returned an invalid league list.');
  const result = leagues.filter((league) => league?.league_id && league.sport === 'nfl');
  Object.defineProperty(result, 'user', { value: { user_id: String(user.user_id), name: user.display_name || user.username || name } });
  return result;
}
export async function loadLeague(id, progress = () => {}) {
  if (!/^\d{15,22}$/.test(id))
    throw Error("Enter a valid numeric Sleeper league ID.");
  progress("Reading league settings…");
  let league;
  try { league = await get("league/" + id); }
  catch (error) {
    if (/404/.test(error.message)) throw Error('No Sleeper NFL league was found for that ID.');
    throw error;
  }
  if (!league || league.sport !== "nfl")
    throw Error("This ID does not identify a supported NFL league.");
  const [rosters, users, state] = await Promise.all([
    get(`league/${id}/rosters`),
    get(`league/${id}/users`),
    get("state/nfl"),
  ]);
  if (!Array.isArray(rosters) || !Array.isArray(users))
    throw Error("Sleeper returned incomplete roster or manager data.");
  const weeks = [],
    transactions = [],
    issues = [];
  for (let w = 1; w <= 18; w += 4) {
    progress(`Syncing matchups and transactions · week ${w}…`);
    await Promise.all(
      Array.from({ length: Math.min(4, 19 - w) }, async (_, i) => {
        const week = w + i;
        const raw = await get(`league/${id}/matchups/${week}`);
        const regularEnd = (league.settings.playoff_week_start || 19) - 1;
        weeks[week - 1] = validateWeek(
          raw,
          rosters.length,
          week,
          week >= (league.settings.start_week || 1) &&
            week <= Math.min(completed({ league }), regularEnd),
        );
        try {
          transactions.push(
            ...(await get(`league/${id}/transactions/${week}`)),
          );
        } catch {
          issues.push(`Transactions unavailable for week ${week}`);
        }
      }),
    );
  }
  let players = {};
  try {
    progress("Loading player identities…");
    players = await get("players/nfl");
  } catch {
    issues.push("Player identities unavailable; lineup optimization disabled.");
  }
  let nflScheduleData=null;
  try {
    nflScheduleData=await nflSchedule(league.season);
    if((nflScheduleData.weeks[Math.min(18,completed({league})+1)]?.length??0)<13)throw Error('Incomplete current-week NFL schedule');
  } catch {
    nflScheduleData=null;
    issues.push('NFL schedule unavailable; weekly lineup estimates disabled.');
  }
  const [bracket, drafts] = await Promise.all(
    ["winners_bracket", "drafts"].map(async (p) => {
      try {
        return await get(`league/${id}/${p}`);
      } catch {
        issues.push(p + " unavailable");
        return [];
      }
    }),
  );
  return {
    league,
    rosters,
    users,
    state,
    weeks,
    transactions,
    players,
    nflSchedule:nflScheduleData,
    bracket,
    drafts,
    issues,
    fetchedAt: new Date().toISOString(),
  };
}
export function validateWeek(raw, rosterCount, week, isCompleted) {
  const rows = Array.isArray(raw) ? raw : [];
  if (!isCompleted) return rows;
  if (
    rows.length !== rosterCount ||
    new Set(rows.map((r) => r.roster_id)).size !== rosterCount
  )
    throw Error(`Incomplete completed-week data for week ${week}.`);
  if (
    rows.some(
      (r) =>
        (r.custom_points ?? r.points) == null ||
        !Number.isFinite(Number(r.custom_points ?? r.points)),
    )
  )
    throw Error(`Missing or invalid completed score in week ${week}.`);
  return rows;
}
export async function discoverHistory(league) {
  const chain = [league],
    seen = new Set([league.league_id]);
  let current = league;
  while (
    current.previous_league_id &&
    chain.length < 100 &&
    !seen.has(current.previous_league_id)
  ) {
    let previous;
    try { previous = await get("league/" + current.previous_league_id); }
    catch { /* Keep the known link visible as missing coverage. */ }
    if (!previous?.league_id) {
      chain.push({league_id:current.previous_league_id,season:'Unknown',name:'Unavailable linked season',settings:{},unavailable:true});
      break;
    }
    chain.push(previous);
    seen.add(previous.league_id);
    current = previous;
  }
  return chain;
}
export function completed(data) {
  const l = data.league;
  return Math.max(
    0,
    Math.min(
      18,
      Number(l.settings.last_scored_leg ?? (l.status === "complete" ? 17 : 0)),
    ),
  );
}
