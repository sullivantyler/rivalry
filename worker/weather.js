import { easternUTC } from './matchups.js';
// Game schedules come from nflverse; coordinates are a checked, exact-name stadium map.
// Open-Meteo archive values are modeled historical conditions, not observations.
const WEATHER_SCHEDULE_URL = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv';
const WEATHER_FIELDS = 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,wind_direction_10m,precipitation_probability,precipitation,rain,snowfall,weather_code';
const VERIFIED_NEUTRAL_VENUES = new Set(['Wembley Stadium', 'Tottenham Hotspur Stadium', 'Estadio Banorte']);
const RETRACTABLE_VENUES = new Set(['AT&T Stadium', 'Lucas Oil Stadium', 'Reliant Stadium', 'State Farm Stadium', 'Mercedes-Benz Stadium', 'Bernabeu']);

export function weatherCSVRows(csv) {
  // nflverse games.csv has comma-free values in the fields consumed below.
  const [head, ...lines] = csv.trim().split(/\r?\n/);
  const keys = head?.split(',') ?? [];
  const required = ['game_id','season','week','game_type','gameday','gametime','stadium','location','roof','home_score','away_score'];
  if (!required.every(k => keys.includes(k))) throw Error('Schedule columns unavailable');
  return lines.map(line => {
    const cells = line.split(',');
    return Object.fromEntries(required.map(k => [k,cells[keys.indexOf(k)]]));
  }).filter(row => row.game_type === 'REG');
}

export function weatherVenue(game, venues) {
  const place = venues[game.stadium];
  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return {status:'unavailable',reason:'Verified stadium coordinates are unavailable.'};
  if (game.location === 'Neutral' && !VERIFIED_NEUTRAL_VENUES.has(game.stadium)) return {status:'unavailable',reason:'The neutral-site venue could not be verified.'};
  if (RETRACTABLE_VENUES.has(game.stadium)) return {status:'unknown-roof',reason:'Retractable roof status is unverified.',place};
  if (game.roof === 'dome' || game.roof === 'closed') return {status:'indoor',reason:'Indoor game. Outdoor conditions are not representative of the field.'};
  if (game.roof !== 'outdoors' && game.roof !== 'open') return {status:'unavailable',reason:'The game-day roof status is unavailable.'};
  return {status:'outdoor',place};
}

export function weatherQuarterHours(hourly, kickoff) {
  if (!hourly?.time?.length) return null;
  const start = Date.parse(kickoff);
  if (!Number.isFinite(start)) return null;
  const keys = ['temperature_2m','wind_speed_10m','wind_gusts_10m','precipitation','rain','snowfall','weather_code'];
  const times = hourly.time.map(t => Date.parse(t.endsWith('Z') ? t : t+'Z'));
  const result = [];
  for (let q = 0; q < 4; q++) {
    const target = start + q * 3600000;
    let i = -1, gap = Infinity;
    for (let j = 0; j < times.length; j++) if (Math.abs(times[j]-target) < gap) { i=j; gap=Math.abs(times[j]-target); }
    if (i < 0 || gap > 1800000 || keys.some(k => !Number.isFinite(hourly[k]?.[i]))) return null;
    result.push({quarter:q+1,time:new Date(times[i]).toISOString(),temperature:hourly.temperature_2m[i],
      feelsLike:Number.isFinite(hourly.apparent_temperature?.[i])?hourly.apparent_temperature[i]:null,
      humidity:Number.isFinite(hourly.relative_humidity_2m?.[i])?hourly.relative_humidity_2m[i]:null,
      wind:hourly.wind_speed_10m[i],gust:hourly.wind_gusts_10m[i],
      windDirection:Number.isFinite(hourly.wind_direction_10m?.[i])?hourly.wind_direction_10m[i]:null,
      precipitationProbability:Number.isFinite(hourly.precipitation_probability?.[i])?hourly.precipitation_probability[i]:null,
      precipitation:hourly.precipitation[i],rain:hourly.rain[i],snowfall:hourly.snowfall[i],code:hourly.weather_code[i]});
  }
  return result;
}

export function weatherNotes(hours) {
  if (!hours) return [];
  const notes=[];
  if (hours.some(h=>h.wind>=20||h.gust>=30)) notes.push('Strong wind may affect passing and kicking.');
  if (hours.some(h=>h.precipitation>=0.2)) notes.push('Heavy precipitation may affect ball handling and field conditions.');
  if (hours.some(h=>h.temperature<=32)) notes.push('Freezing conditions may affect field conditions.');
  return notes;
}

export async function weatherSchedule(env, season, {now=Date.now(),fetcher=fetch}={}) {
  const db=env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS nfl_weather_schedule (season INTEGER PRIMARY KEY, fetched_at TEXT NOT NULL, payload TEXT NOT NULL)').run();
  const cached=await db.prepare('SELECT fetched_at,payload FROM nfl_weather_schedule WHERE season=?').bind(season).first();
  if(cached && now-Date.parse(cached.fetched_at)<21600000) return JSON.parse(cached.payload);
  try {
    const response=await fetcher(WEATHER_SCHEDULE_URL,{signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Schedule unavailable');
    const rows=weatherCSVRows(await response.text()).filter(r=>+r.season===season);
    if(!rows.length)throw Error('Season unavailable');
    await db.prepare('INSERT OR REPLACE INTO nfl_weather_schedule VALUES(?,?,?)').bind(season,new Date(now).toISOString(),JSON.stringify(rows)).run();
    return rows;
  } catch(error) {
    if(cached)return JSON.parse(cached.payload);
    throw error;
  }
}

export async function gameWeatherAPI(request,env,venueMap=JSON.parse(assets['/data/weather-venues.json']),{now=Date.now(),fetcher=fetch}={}) {
  const params=new URL(request.url).searchParams;
  const season=Number(params.get('season')), id=params.get('gameId');
  if(!Number.isInteger(season)||season<2020||season>new Date().getUTCFullYear()+1||!/^\d{4}_\d{2}_[A-Z]{2,3}_[A-Z]{2,3}$/.test(id??'')) return Response.json({status:'unavailable',reason:'Invalid game request.'},{status:400});
  const games=await weatherSchedule(env,season,{now,fetcher});
  const game=games.find(g=>g.game_id===id);
  if(!game)return Response.json({status:'unavailable',reason:'Game not found in the verified schedule.'},{status:404});
  const kickoff=Date.parse(easternUTC(game.gameday,game.gametime));
  const final=game.home_score!==''&&game.away_score!==''&&Number.isFinite(+game.home_score)&&Number.isFinite(+game.away_score);
  const venue=weatherVenue(game,venueMap);
  const base={gameId:id,stadium:game.stadium,kickoff:new Date(kickoff).toISOString(),roof:game.roof,final,source:'nflverse schedule · greerreNFL stadium coordinates'};
  if(venue.status==='indoor'||venue.status==='unavailable')return Response.json({...base,status:venue.status,reason:venue.reason});
  if(!final && kickoff<=now)return Response.json({...base,status:'unavailable',reason:'The final result and historical weather are not yet available.'});
  if(!final && kickoff>now+15*86400000)return Response.json({...base,status:'unavailable',reason:'The kickoff is beyond the weather forecast window.'});
  const db=env.DB;
  await db.prepare('CREATE TABLE IF NOT EXISTS nfl_game_weather (game_id TEXT PRIMARY KEY, fetched_at TEXT NOT NULL, payload TEXT NOT NULL)').run();
  const cached=await db.prepare('SELECT fetched_at,payload FROM nfl_game_weather WHERE game_id=?').bind(id).first();
  const previous=cached?JSON.parse(cached.payload):null;
  const sameGame=previous?.stadium===base.stadium && previous?.kickoff===base.kickoff;
  const samePhase=sameGame && (final ? previous.kind==='historical modeled weather' : previous.kind==='forecast');
  const ttl=previous?.status==='unavailable'?900000:final?365*86400000:3*3600000;
  const failedRecently=previous?.lastFailedRefreshAt && now-Date.parse(previous.lastFailedRefreshAt)<900000;
  if(cached && (samePhase && (failedRecently || previous.weatherVersion===3 && now-Date.parse(cached.fetched_at)<ttl) || sameGame && previous?.status==='unavailable' && previous.final===final && now-Date.parse(cached.fetched_at)<ttl))return Response.json(previous);
  const day=new Date(kickoff).toISOString().slice(0,10);
  const next=new Date(kickoff+86400000).toISOString().slice(0,10);
  const endpoint=final?'https://archive-api.open-meteo.com/v1/archive':'https://api.open-meteo.com/v1/forecast';
  const query=new URLSearchParams({latitude:String(venue.place.lat),longitude:String(venue.place.lon),hourly:WEATHER_FIELDS,temperature_unit:'fahrenheit',wind_speed_unit:'mph',precipitation_unit:'inch',timezone:'UTC',start_date:day,end_date:next});
  try {
    const response=await fetcher(endpoint+'?'+query,{signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw Error('Provider unavailable');
    const data=await response.json(),hours=weatherQuarterHours(data.hourly,base.kickoff);
    if(!hours)throw Error('Hourly coverage unavailable');
    const payload={...base,status:'available',weatherVersion:3,roofStatus:venue.status==='unknown-roof'?'unverified':'outdoor',
      altitudeMeters:Number.isFinite(data.elevation)?data.elevation:null,surface:null,
      kind:final?'historical modeled weather':'forecast',source:'Open-Meteo '+(final?'Historical Weather API (modeled/reanalysis)':'Forecast API'),
      retrievedAt:new Date(now).toISOString(),hours,notes:weatherNotes(hours),
      fieldCoverage:{temperature:hours.every(h=>Number.isFinite(h.temperature)),apparentTemperature:hours.every(h=>Number.isFinite(h.feelsLike)),
        wind:hours.every(h=>Number.isFinite(h.wind)),gusts:hours.every(h=>Number.isFinite(h.gust)),windDirection:hours.every(h=>Number.isFinite(h.windDirection)),
        precipitationProbability:hours.every(h=>Number.isFinite(h.precipitationProbability)),precipitationIntensity:hours.every(h=>Number.isFinite(h.precipitation)),
        rainIntensity:hours.every(h=>Number.isFinite(h.rain)),snowIntensity:hours.every(h=>Number.isFinite(h.snowfall)),humidity:hours.every(h=>Number.isFinite(h.humidity))},
      caveat:venue.status==='unknown-roof'?venue.reason:null};
    await db.prepare('INSERT OR REPLACE INTO nfl_game_weather VALUES(?,?,?)').bind(id,payload.retrievedAt,JSON.stringify(payload)).run();
    return Response.json(payload);
  } catch {
    if(samePhase && previous?.status==='available'){
      const fallback={...previous,stale:true,lastFailedRefreshAt:new Date(now).toISOString()};
      await db.prepare('INSERT OR REPLACE INTO nfl_game_weather VALUES(?,?,?)').bind(id,cached.fetched_at,JSON.stringify(fallback)).run();
      return Response.json(fallback);
    }
    const unavailable={...base,status:'unavailable',reason:'Weather data is currently unavailable.'};
    await db.prepare('INSERT OR REPLACE INTO nfl_game_weather VALUES(?,?,?)').bind(id,new Date(now).toISOString(),JSON.stringify(unavailable)).run();
    return Response.json(unavailable);
  }
}
