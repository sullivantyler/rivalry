import test from 'node:test';
import assert from 'node:assert/strict';
import {marketGame} from '../dist/markets.js';
import {weatherContent} from '../dist/weather-ui.js';
import {weatherCSVRows,weatherVenue,weatherQuarterHours,weatherNotes} from '../worker/weather.js';
import {gameWeatherAPI} from '../worker/weather.js';
import {DatabaseSync} from 'node:sqlite';

test('completed game results retain zero scores and identity',()=>{
  const game=marketGame({game_id:'2026_01_BUF_NYJ',season:'2026',week:'1',home_score:'0',away_score:'21',gametime:'13:00',stadium:'MetLife Stadium'});
  assert.equal(game.homeScore,0);
  assert.equal(game.awayScore,21);
  assert.equal(game.id,'2026_01_BUF_NYJ');
  assert.equal(marketGame({home_score:'',away_score:''}).homeScore,null);
});
test('schedule parsing retains verified game data',()=>{
  const csv='game_id,season,week,game_type,gameday,gametime,stadium,location,roof,home_score,away_score\n2026_01_BUF_NYJ,2026,1,REG,2026-09-10,20:20,MetLife Stadium,Home,outdoors,0,21';
  assert.equal(weatherCSVRows(csv)[0].home_score,'0');
});
test('venue handling fails closed for neutral and uncertain roof games',()=>{
  const venues={'MetLife Stadium':{lat:40.8,lon:-74.1},'Wembley Stadium':{lat:51.5,lon:-0.2},'AT&T Stadium':{lat:32.7,lon:-97.1}};
  assert.equal(weatherVenue({stadium:'MetLife Stadium',location:'Neutral',roof:'outdoors'},venues).status,'unavailable');
  assert.equal(weatherVenue({stadium:'Wembley Stadium',location:'Neutral',roof:'outdoors'},venues).status,'outdoor');
  assert.equal(weatherVenue({stadium:'AT&T Stadium',location:'Home',roof:'closed'},venues).status,'unknown-roof');
  assert.equal(weatherVenue({stadium:'Unmapped',location:'Home',roof:'outdoors'},venues).status,'unavailable');
});
test('quarter estimates require complete hourly data and chronological timestamps',()=>{
  const times=Array.from({length:6},(_,i)=>`2026-09-10T${String(17+i).padStart(2,'0')}:00`);
  const values=Array(6).fill(60);
  const hourly={time:times,temperature_2m:values,apparent_temperature:values.map(v=>v-2),relative_humidity_2m:values,
    wind_speed_10m:values,wind_gusts_10m:values,wind_direction_10m:values.map(()=>270),
    precipitation_probability:values,precipitation:values,rain:values,snowfall:values,weather_code:values};
  const hours=weatherQuarterHours(hourly,'2026-09-10T17:20:00Z');
  assert.deepEqual(hours.map(h=>h.quarter),[1,2,3,4]);
  assert.equal(hours[0].windDirection,270);
  assert.equal(hours[0].precipitationProbability,60);
  assert.equal(hours[0].humidity,60);
  assert.equal(weatherQuarterHours({...hourly,rain:[null]},'2026-09-10T17:20:00Z'),null);
  assert.equal(weatherQuarterHours(hourly,'2026-09-10T23:40:00Z'),null);
});
test('weather notes and UI retain distinctions and escape fields',()=>{
  assert.ok(weatherNotes([{wind:25,gust:31,precipitation:0.3,rain:0.3,snowfall:0,temperature:30}]).length===3);
  const html=weatherContent({status:'available',stadium:'<script>',kind:'historical modeled weather',hours:[{quarter:1,temperature:50,wind:5,gust:8,precipitation:0}],notes:[],source:'Open-Meteo',retrievedAt:'2026-09-10T00:00:00Z'});
  assert.match(html,/Historical modeled weather/);
  assert.doesNotMatch(html,/<script>/);
});
test('game endpoint uses verified schedule, caches provider result, and labels historical data',async()=>{
  const db=new DatabaseSync(':memory:');
  const wrap=(stmt,args=[])=>({bind(...values){return wrap(stmt,values)},first(){return stmt.get(...args)},run(){return stmt.run(...args)}});
  const env={DB:{prepare(sql){return wrap(db.prepare(sql))}}};
  const gameId='2025_01_BUF_NYJ';
  const csv='game_id,season,week,game_type,gameday,gametime,stadium,location,roof,home_score,away_score\n'+gameId+',2025,1,REG,2025-09-07,13:00,MetLife Stadium,Home,outdoors,0,21';
  const hourly={time:Array.from({length:9},(_,i)=>`2025-09-07T${String(15+i).padStart(2,'0')}:00`)};
  for(const field of ['temperature_2m','apparent_temperature','relative_humidity_2m','wind_speed_10m','wind_gusts_10m',
    'wind_direction_10m','precipitation_probability','precipitation','rain','snowfall','weather_code'])hourly[field]=Array(9).fill(1);
  let scheduleCalls=0,providerCalls=0,failProvider=false;
  const original=globalThis.fetch;
  globalThis.fetch=async input=>{
    if(String(input).includes('games.csv')) {scheduleCalls++;return new Response(csv);}
    providerCalls++;assert.match(String(input),/archive-api.open-meteo.com/);if(failProvider)throw Error('Provider unavailable');return Response.json({hourly});
  };
  try {
    const request=new Request('https://example.org/api/game-weather?season=2025&gameId='+gameId);
    const first=await (await gameWeatherAPI(request,env,{'MetLife Stadium':{lat:40.8,lon:-74.1}})).json();
    assert.equal(first.status,'available');
    assert.equal(first.kind,'historical modeled weather');
    assert.equal(first.final,true);
    assert.equal(first.hours.length,4);
    assert.equal(first.weatherVersion,3);
    assert.equal(first.hours[0].windDirection,1);
    assert.equal(first.fieldCoverage.humidity,true);
    const second=await (await gameWeatherAPI(request,env,{'MetLife Stadium':{lat:40.8,lon:-74.1}})).json();
    assert.deepEqual(second,first);
    assert.equal(scheduleCalls,1);
    assert.equal(providerCalls,1);
    db.prepare('UPDATE nfl_game_weather SET payload=? WHERE game_id=?').run(JSON.stringify({...first,weatherVersion:undefined}),gameId);
    hourly.apparent_temperature=Array(9).fill(66);
    const upgraded=await (await gameWeatherAPI(request,env,{'MetLife Stadium':{lat:40.8,lon:-74.1}})).json();
    assert.equal(upgraded.hours[0].feelsLike,66);
    assert.equal(providerCalls,2);
    db.prepare('UPDATE nfl_game_weather SET payload=? WHERE game_id=?').run(JSON.stringify({...upgraded,kind:'forecast',final:false}),gameId);
    const afterFinal=await (await gameWeatherAPI(request,env,{'MetLife Stadium':{lat:40.8,lon:-74.1}})).json();
    assert.equal(afterFinal.kind,'historical modeled weather');
    assert.equal(providerCalls,3);
    db.prepare('UPDATE nfl_game_weather SET payload=? WHERE game_id=?').run(JSON.stringify({...afterFinal,weatherVersion:undefined}),gameId);
    failProvider=true;
    const fallback=await (await gameWeatherAPI(request,env,{'MetLife Stadium':{lat:40.8,lon:-74.1}})).json();
    assert.equal(fallback.stale,true);
    await gameWeatherAPI(request,env,{'MetLife Stadium':{lat:40.8,lon:-74.1}});
    assert.equal(providerCalls,4,'failed cache upgrade should not retry for every viewer');
  } finally {globalThis.fetch=original;db.close();}
});
