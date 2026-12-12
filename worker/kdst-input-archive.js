import {weatherSchedule,weatherVenue,gameWeatherAPI} from './weather.js';
import {easternUTC} from './matchups.js';

const KDST_ARCHIVE_DAY=86400000, KDST_WEATHER_WINDOW=15*KDST_ARCHIVE_DAY;
const kdstArchiveTeamAliases={LA:'LAR',JAC:'JAX',WSH:'WAS'};
const kdstArchiveTeamCode=value=>kdstArchiveTeamAliases[value]||value;

export function kdstOperationalStatus(env={}) {
  const enabled=env.KDST_ARCHIVE_ENABLED==='true';
  const marketSources={
    propLine:env.PROPLINE_CAPTURE_ENABLED==='true'&&Boolean(env.PROPLINE_API_KEY)?'configured':'unavailable',
    oddsApi:env.ODDS_CAPTURE_ENABLED==='true'&&Boolean(env.ODDS_API_KEY)?'configured':'unavailable'
  };
  const marketConfigured=Object.values(marketSources).some(state=>state==='configured');
  return {status:enabled?'scheduled':'paused',
    inputCapture:enabled?'enabled':'disabled',predictionArchive:'not-running',
    marketCapture:marketConfigured?'configured':'unavailable',marketSources,
    marketCaptureVerification:'not-verified',
    kdstArchivePersistence:enabled?'configured-not-verified':'paused',
    reason:enabled?null:(env.KDST_ARCHIVE_STATUS||'Pregame D/ST and kicker archives are paused pending D1 quota health verification.'),
    timestamp:new Date().toISOString()};
}

function kdstArchiveCsvRows(csv) {
  const rows=[];let row=[],field='',quoted=false;
  for(let i=0;i<String(csv).length;i++){
    const ch=csv[i];
    if(quoted){if(ch==='"'&&csv[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}
    else if(ch==='"')quoted=true;
    else if(ch===','){row.push(field);field='';}
    else if(ch==='\n'){row.push(field);rows.push(row);row=[];field='';}
    else if(ch!=='\r')field+=ch;
  }
  if(field||row.length){row.push(field);rows.push(row);}
  if(!rows.length)return [];
  const keys=rows.shift();
  return rows.filter(r=>r.length===keys.length).map(r=>Object.fromEntries(keys.map((key,i)=>[key,r[i]])));
}

async function kdstArchiveFingerprint(value) {
  const bytes=new TextEncoder().encode(JSON.stringify(value));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}

export function parseKdstInjuryCsv(csv,context) {
  return relevantInjuryRows(csv,context);
}

async function archiveKdstInput(db,{id,season,kind,capturedAt,kickoff,payload}) {
  return db.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .bind(id,season,kind,capturedAt,kickoff,JSON.stringify(payload)).run();
}

function kdstUpcomingScheduledGames(rows,now) {
  return rows.map(game=>({...game,kickoff:easternUTC(game.gameday,game.gametime)}))
    .filter(game=>game.game_id&&Number.isFinite(Date.parse(game.kickoff))&&Date.parse(game.kickoff)>now&&Date.parse(game.kickoff)<=now+KDST_WEATHER_WINDOW)
    .sort((a,b)=>Date.parse(a.kickoff)-Date.parse(b.kickoff));
}

function relevantInjuryRows(csv,{season,weeks,teams,now}) {
  const rows=kdstArchiveCsvRows(csv);
  return rows.filter(row=>Number(row.season)===season&&row.season_type==='REG'&&weeks.has(Number(row.week))&&
    teams.has(kdstArchiveTeamCode(row.team))&&row.gsis_id&&Number.isFinite(Date.parse(row.date_modified))&&
    Date.parse(row.date_modified)<=now&&(row.report_status||row.practice_status||row.report_primary_injury))
    .map(row=>({season:Number(row.season),week:Number(row.week),team:kdstArchiveTeamCode(row.team),gsisId:row.gsis_id,
      name:row.full_name,position:row.position,reportStatus:row.report_status||null,
      reportInjury:row.report_primary_injury||null,practiceStatus:row.practice_status||null,
      practiceInjury:row.practice_primary_injury||null,sourceUpdatedAt:new Date(Date.parse(row.date_modified)).toISOString()}));
}

// Called only by the existing scheduled Worker. Public requests never write these snapshots.
// All game-linked records are immutable and guarded by actual kickoff timestamps.
export async function captureKdstPregameInputs(env,{now=Date.now(),fetcher=fetch,
  venueMap=JSON.parse(assets['/data/weather-venues.json']),kickerData=null}={}) {
  if(!env?.DB)return {status:'unavailable',reason:'D1 archive unavailable.'};
  const nowIso=new Date(now).toISOString(),hourBucket=Math.floor(now/3600000);
  const lease=await env.DB.prepare('INSERT OR IGNORE INTO forecast_archive (id,season,kind,created,kickoff,payload) VALUES (?,?,?,?,?,?)')
    .bind('kdst-pregame-input-lease-v1/'+hourBucket,new Date(now).getUTCFullYear(),'kdst-pregame-input-lease',nowIso,nowIso,
      JSON.stringify({attemptedAt:nowIso})).run();
  if(!lease.meta?.changes&&!lease.changes)return {status:'throttled',weatherSaved:0,personnelSaved:0};

  const season=new Date(now).getUTCFullYear(),counts={weatherSaved:0,personnelSaved:0,injuryPlayers:0,
    futureGames:0,weatherUnavailable:0,injuryStatus:'not-attempted',kickerDepthStatus:'unavailable'};
  let games=[];
  try {games=kdstUpcomingScheduledGames(await weatherSchedule(env,season,{now,fetcher}),now);}
  catch(error){return {status:'partial',...counts,reason:'NFL schedule unavailable: '+String(error?.message||error)};}
  counts.futureGames=games.length;
  if(!games.length)return {status:'ok',...counts};

  for(const game of games){
    if(Date.parse(game.kickoff)<=now)continue;
    const venue=weatherVenue(game,venueMap),id=game.game_id;
    let weather={status:venue.status,reason:venue.reason||null,roof:game.roof||null,stadium:game.stadium,
      roofStatus:venue.status==='outdoor'?'verified-open':venue.status==='indoor'?'verified-indoor':'unverified',
      source:'nflverse schedule and verified venue map',gameId:id,kickoff:game.kickoff,kind:'pregame environment'};
    if(venue.status==='outdoor'||venue.status==='unknown-roof'){
      const request=new Request('https://rivalry.invalid/api/game-weather?season='+season+'&gameId='+encodeURIComponent(id));
      try {weather=await (await gameWeatherAPI(request,env,venueMap,{now,fetcher})).json();}
      catch {weather={...weather,status:'unavailable',reason:'Weather forecast request failed.',gameId:id,kickoff:game.kickoff,kind:'forecast'};}
    }
    if(Date.parse(game.kickoff)<=now)continue;
    if(weather.status==='available'&&weather.kind==='forecast'&&Date.parse(weather.retrievedAt)<Date.parse(game.kickoff)){
      const digest=await kdstArchiveFingerprint([weather.gameId,weather.retrievedAt,weather.hours]);
      const payload={...weather,archiveKind:'kdst-weather-forecast',capturedAt:weather.retrievedAt,
        capturedBeforeKickoff:true,observedWeather:false};
      const result=await archiveKdstInput(env.DB,{id:`kdst-weather-forecast-v1/${id}/${digest}`,season,
        kind:'kdst-weather-forecast',capturedAt:weather.retrievedAt,kickoff:game.kickoff,payload});
      if(result.meta?.changes||result.changes)counts.weatherSaved++;
    } else if(venue.status!=='indoor') counts.weatherUnavailable++;
  }

  const teams=new Set(games.flatMap(game=>game.game_id.split('_').slice(-2).map(kdstArchiveTeamCode)));
  const weeks=new Set(games.map(game=>Number(game.week)));
  // The existing compact depth-chart artifact is dated and covers all 32 starting kickers.
  try {
    const depth=kickerData??JSON.parse(assets['/data/kdst-kickers.json']);
    if(depth?.source==='nflverse depth_charts release'&&Number.isFinite(Date.parse(depth.capturedAt))&&
      now-Date.parse(depth.capturedAt)<=48*3600000&&Date.parse(depth.capturedAt)<=now&&Array.isArray(depth.starters)){
      const starters=depth.starters.filter(row=>teams.has(kdstArchiveTeamCode(row.team)));
      if(starters.length){
        counts.kickerDepthStatus='available';
        const payload={kind:'kdst-kicker-depth-snapshot',source:depth.source,sourceCapturedAt:depth.capturedAt,
          archivedAt:nowIso,teams:starters,capturedBeforeKickoff:true,coverage:'Starting-kicker depth chart only; not proof of game-day active status.'};
        const weekKey=[...weeks].sort((a,b)=>a-b).join('-');
        const result=await archiveKdstInput(env.DB,{id:`kdst-kicker-depth-v1/${depth.capturedAt}/${weekKey}`,season,kind:'kdst-personnel-snapshot',
          capturedAt:nowIso,kickoff:games[0].kickoff,payload});
        if(result.meta?.changes||result.changes)counts.personnelSaved++;
      }
    }
  } catch { /* Missing/stale artifact remains explicit through the capture summary. */ }

  // nflverse injury reports are public, dated inputs. Preserve only rows for teams/weeks with
  // upcoming games, and never call a missing release an injury-free roster.
  try {
    const response=await fetcher(`https://github.com/nflverse/nflverse-data/releases/download/injuries/injuries_${season}.csv`,
      {signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error('Injury report HTTP '+response.status);
    const sourceText=await response.text(),players=relevantInjuryRows(sourceText,{season,weeks,teams,now});
    counts.injuryPlayers=players.length;counts.injuryStatus='available';
    const sourceHash=await kdstArchiveFingerprint(players);
    const payload={kind:'kdst-injury-snapshot',source:'nflverse official injury reports',sourceSeason:season,
      archivedAt:nowIso,sourceUpdatedThrough:players.reduce((latest,row)=>row.sourceUpdatedAt>latest?row.sourceUpdatedAt:latest,''),
      games:games.map(g=>({gameId:g.game_id,kickoff:g.kickoff,week:Number(g.week)})),players,
      capturedBeforeKickoff:games.every(g=>Date.parse(g.kickoff)>now),
      caveat:players.length?'Officially listed players only; absence is not a verified healthy status.':'No listed injury rows; do not infer all-clear status.'};
    const day=nowIso.slice(0,10),weekKey=[...weeks].sort((a,b)=>a-b).join('-');
    const result=await archiveKdstInput(env.DB,{id:`kdst-injury-snapshot-v1/${season}/${day}/${weekKey}/${sourceHash}`,season,
      kind:'kdst-personnel-snapshot',capturedAt:nowIso,kickoff:games[0].kickoff,payload});
    if(result.meta?.changes||result.changes)counts.personnelSaved++;
  } catch(error){counts.injuryStatus='unavailable';counts.injuryReason=String(error?.message||error);}
  const partial=counts.injuryStatus!=='available'||counts.kickerDepthStatus!=='available'||counts.weatherUnavailable>0;
  return {status:partial?'partial':'ok',...counts};
}
