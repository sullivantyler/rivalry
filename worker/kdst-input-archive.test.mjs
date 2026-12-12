import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {captureKdstPregameInputs,parseKdstInjuryCsv,kdstOperationalStatus} from './kdst-input-archive.js';
import {readFile} from 'node:fs/promises';

function d1(db){
  const wrap=(stmt,args=[])=>({bind(...values){return wrap(stmt,values)},first(){return stmt.get(...args)},all(){return stmt.all(...args)},run(){return stmt.run(...args)}});
  return {prepare(sql){return wrap(db.prepare(sql));},batch(rows){return Promise.all(rows.map(r=>r.run()))}};
}

const schedule='game_id,season,week,game_type,gameday,gametime,stadium,location,roof,home_score,away_score\n'+
  '2026_15_BUF_NYJ,2026,15,REG,2026-12-13,13:00,MetLife Stadium,Home,outdoors,,\n';
const injuryCsv='season,season_type,week,team,gsis_id,position,full_name,report_primary_injury,report_status,practice_primary_injury,practice_status,date_modified\n'+
  '2026,REG,15,BUF,00-0030001,QB,Example Quarterback,Ankle,Questionable,Ankle,Limited,2026-12-11T17:30:00Z\n';
const hourly={time:Array.from({length:4},(_,i)=>`2026-12-13T${18+i}:00`)};
for(const key of ['temperature_2m','apparent_temperature','wind_speed_10m','wind_gusts_10m','precipitation','rain','snowfall','weather_code'])hourly[key]=[35,34,33,32];

test('scheduled pregame archive stores immutable forecast and dated personnel before kickoff only',async()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(await readFile(new URL('../drizzle/0000_forecast_archive.sql',import.meta.url),'utf8'));
  const env={DB:d1(db)};let scheduleCalls=0,weatherCalls=0,injuryCalls=0;
  const fetcher=async url=>{
    const target=String(url);
    if(target.includes('games.csv')){scheduleCalls++;return new Response(schedule);}
    if(target.includes('injuries_2026.csv')){injuryCalls++;return new Response(injuryCsv);}
    if(target.includes('open-meteo.com')){weatherCalls++;return Response.json({hourly});}
    throw Error('Unexpected provider '+target);
  };
  const now=Date.parse('2026-12-11T18:00:00Z');
  const result=await captureKdstPregameInputs(env,{now,fetcher,
    venueMap:{'MetLife Stadium':{lat:40.8,lon:-74.1}},
    kickerData:{capturedAt:'2026-12-11T17:00:00Z',source:'nflverse depth_charts release',
      starters:[{team:'BUF',name:'Example Kicker',gsisId:'00-0030002'},{team:'NYJ',name:'Other Kicker',gsisId:'00-0030003'}]}});
  assert.equal(result.status,'ok');
  assert.equal(result.weatherSaved,1);
  assert.equal(result.injuryPlayers,1);
  assert.equal(result.personnelSaved,2);
  const weather=JSON.parse(db.prepare("SELECT payload FROM forecast_archive WHERE kind='kdst-weather-forecast'").get().payload);
  assert.equal(weather.capturedBeforeKickoff,true);
  assert.equal(weather.observedWeather,false);
  assert.ok(Date.parse(weather.capturedAt)<Date.parse(weather.kickoff));
  assert.equal(weather.hours.length,4);
  const personnel=db.prepare("SELECT payload FROM forecast_archive WHERE kind='kdst-personnel-snapshot'").all().map(row=>JSON.parse(row.payload));
  assert.ok(personnel.some(p=>p.kind==='kdst-injury-snapshot'&&p.players[0].gsisId==='00-0030001'));
  assert.ok(personnel.some(p=>p.kind==='kdst-kicker-depth-snapshot'&&p.teams.length===2));
  assert.equal((await captureKdstPregameInputs(env,{now,fetcher,venueMap:{},kickerData:{}})).status,'throttled');
  const nextHour=await captureKdstPregameInputs(env,{now:now+3600000,fetcher,
    venueMap:{'MetLife Stadium':{lat:40.8,lon:-74.1}},
    kickerData:{capturedAt:'2026-12-11T17:00:00Z',source:'nflverse depth_charts release',starters:[]}});
  assert.equal(nextHour.weatherSaved,0,'identical cached weather must not write a duplicate');
  assert.equal(weatherCalls,1,'existing three-hour game-weather cache should be reused');
  assert.equal(injuryCalls,2,'retry can refresh source; duplicate content remains idempotent');
  assert.equal(scheduleCalls,1,'NFL schedule is cached in D1');
  const afterKickoff=await captureKdstPregameInputs(env,{now:Date.parse('2026-12-13T19:00:00Z'),fetcher,
    venueMap:{},kickerData:{}});
  assert.equal(afterKickoff.futureGames,0);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM forecast_archive WHERE kind='kdst-weather-forecast'").get().n,1,
    'no post-kickoff forecast backfill');
  db.close();
});

test('injury snapshot parser keeps only relevant, dated rows and never infers healthy status',()=>{
  const rows=parseKdstInjuryCsv(injuryCsv,{season:2026,weeks:new Set([15]),teams:new Set(['BUF']),now:Date.parse('2026-12-11T18:00:00Z')});
  assert.equal(rows.length,1);
  assert.equal(rows[0].reportStatus,'Questionable');
  assert.equal(parseKdstInjuryCsv(injuryCsv,{season:2026,weeks:new Set([15]),teams:new Set(['NYJ']),now:Date.parse('2026-12-11T18:00:00Z')}).length,0);
});

test('operational status makes quota-paused archives explicit without claiming predictions are running',()=>{
 const status=kdstOperationalStatus({KDST_ARCHIVE_ENABLED:'false',
  KDST_ARCHIVE_STATUS:'D1 quota not verified.',ODDS_CAPTURE_ENABLED:'false'});
 assert.equal(status.status,'paused');
 assert.equal(status.inputCapture,'disabled');
 assert.equal(status.predictionArchive,'not-running');
 assert.equal(status.marketCapture,'unavailable');
 assert.equal(status.marketSources.propLine,'unavailable');
 assert.equal(status.marketCaptureVerification,'not-verified');
 assert.equal(status.kdstArchivePersistence,'paused');
 assert.equal(status.reason,'D1 quota not verified.');
});

test('operational status recognizes configured PropLine capture without claiming it has run or persisted',()=>{
 const status=kdstOperationalStatus({KDST_ARCHIVE_ENABLED:'false',PROPLINE_CAPTURE_ENABLED:'true',
  PROPLINE_API_KEY:'secret-value',ODDS_CAPTURE_ENABLED:'false'});
 assert.equal(status.marketCapture,'configured');
 assert.deepEqual(status.marketSources,{propLine:'configured',oddsApi:'unavailable'});
 assert.equal(status.marketCaptureVerification,'not-verified');
 assert.equal(status.kdstArchivePersistence,'paused');
 assert.equal(JSON.stringify(status).includes('secret-value'),false);
});
