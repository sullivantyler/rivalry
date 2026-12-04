import test from 'node:test';
import assert from 'node:assert/strict';
import * as markets from '../dist/markets.js';
import * as weatherUI from '../dist/weather-ui.js';
import {weatherQuarterHours} from '../worker/weather.js';

const result=(homeScore,awayScore,total)=>markets.overUnderResult?.({homeScore,awayScore,total});

test('posted pregame total settles over, under, and exact push',()=>{
  assert.deepEqual(result(27,24,47.5),{status:'over',actual:51,line:47.5});
  assert.deepEqual(result(10,17,43.5),{status:'under',actual:27,line:43.5});
  assert.deepEqual(result(20,20,40),{status:'push',actual:40,line:40});
});
test('missing scores or posted total cannot produce a betting result',()=>{
  assert.equal(result(null,21,40),null);
  assert.equal(result(20,21,null),null);
  assert.equal(result(20,21,0),null);
});
test('hourly apparent temperature is optional and never substituted with air temperature',()=>{
  const base={time:['2026-09-10T17:00','2026-09-10T18:00','2026-09-10T19:00','2026-09-10T20:00']};
  for(const key of ['temperature_2m','wind_speed_10m','wind_gusts_10m','precipitation','rain','snowfall','weather_code'])base[key]=[70,70,70,70];
  assert.equal(weatherQuarterHours({...base,apparent_temperature:[66,67,68,69]},'2026-09-10T17:00:00Z')?.[0].feelsLike,66);
  assert.equal(weatherQuarterHours(base,'2026-09-10T17:00:00Z')?.[0].feelsLike,null);
});
test('WMO conditions map to clear, cloud, rain, snow, and storm icon names',()=>{
  const condition=weatherUI.weatherCondition;
  assert.equal(condition?.(0)?.icon,'sun');
  assert.equal(condition?.(2)?.icon,'cloud-sun');
  assert.equal(condition?.(3)?.icon,'cloud');
  assert.equal(condition?.(61)?.icon,'cloud-rain');
  assert.equal(condition?.(71)?.icon,'cloud-snow');
  assert.equal(condition?.(95)?.icon,'cloud-lightning');
  assert.equal(condition?.(56)?.label,'Freezing drizzle');
  assert.equal(condition?.(66)?.label,'Freezing rain');
  assert.equal(condition?.(999),null);
});
test('whole-game note includes later storms, snow, and strongest gust without a calm-game claim',()=>{
  const hours=[
    {quarter:1,code:0,wind:5,gust:9,precipitation:0,temperature:60},
    {quarter:2,code:95,wind:10,gust:18,precipitation:0.1,temperature:55},
    {quarter:3,code:71,wind:14,gust:22,precipitation:0.13,temperature:31},
    {quarter:4,code:2,wind:21,gust:39,precipitation:0,temperature:30}
  ];
  const note=weatherUI.weatherInsight(hours);
  assert.match(note,/Q2.*thunderstorm|thunderstorm.*Q2/i);
  assert.match(note,/Q3.*snow|snow.*Q3/i);
  assert.match(note,/39 mph.*Q4|Q4.*39 mph/i);
  assert.doesNotMatch(note,/no significant weather concerns/i);
  const html=weatherUI.weatherContent({status:'available',stadium:'MetLife Stadium',roofStatus:'outdoor',kind:'forecast',hours,source:'Open-Meteo',retrievedAt:'2026-09-10T00:00:00Z'});
  assert.match(html,/Peak gust 39 mph/);
  assert.match(html,/Wind elevated/);
});
test('later freezing precipitation is labeled and included in the game note',()=>{
  const hours=[
    {quarter:1,code:0,wind:4,gust:7,precipitation:0,temperature:38},
    {quarter:2,code:56,wind:5,gust:10,precipitation:0.02,temperature:29},
    {quarter:3,code:66,wind:7,gust:13,precipitation:0.05,temperature:28},
    {quarter:4,code:3,wind:5,gust:10,precipitation:0,temperature:30}
  ];
  assert.match(weatherUI.weatherInsight(hours),/freezing drizzle.*Q2|Q2.*freezing drizzle/i);
  assert.match(weatherUI.weatherInsight(hours),/freezing rain.*Q3|Q3.*freezing rain/i);
  assert.match(weatherUI.weatherInsight(hours[1]),/freezing drizzle/i);
  const html=weatherUI.weatherContent({status:'available',stadium:'MetLife Stadium',roofStatus:'outdoor',kind:'forecast',hours,source:'Open-Meteo',retrievedAt:'2026-09-10T00:00:00Z'});
  assert.match(html,/Freezing drizzle/);
  assert.match(html,/Freezing rain/);
  assert.doesNotMatch(html,/Light rain or drizzle is possible/);
});
test('weather insight distinguishes calm, wind, rain, snow, and uncertain data',()=>{
  const insight=weatherUI.weatherInsight;
  assert.match(insight?.({code:0,wind:6,gust:10,precipitation:0,temperature:67}),/light winds/i);
  assert.match(insight?.({code:61,wind:22,gust:32,precipitation:0.23,temperature:45}),/rain.*gust|gust.*rain/i);
  assert.match(insight?.({code:71,wind:8,gust:15,precipitation:0.12,temperature:25}),/snow/i);
  assert.doesNotMatch(insight?.({code:51,wind:11,gust:27,precipitation:0.02,temperature:73}),/affect ball handling/i);
  assert.doesNotMatch(insight?.({code:999,wind:null,gust:null,precipitation:null,temperature:null}),/no significant|clear/i);
});
test('weather presentation leads with kickoff and keeps four compact periods',()=>{
  const hour={quarter:1,time:'2026-09-10T17:00:00Z',temperature:70,feelsLike:66,wind:22,gust:32,precipitation:0.2,rain:0.2,snowfall:0,code:61};
  const html=weatherUI.weatherContent({status:'available',stadium:'MetLife Stadium',roofStatus:'outdoor',kind:'forecast',hours:[1,2,3,4].map(quarter=>({...hour,quarter})),source:'Open-Meteo',retrievedAt:'2026-09-10T00:00:00Z'});
  assert.match(html,/Feels like 66°F/);
  assert.match(html,/Kickoff/);
  assert.match(html,/Forecast/);
  assert.match(html,/Wind elevated/);
  assert.equal((html.match(/class="slate-weather-hour"/g)||[]).length,4);
  assert.doesNotMatch(html,/Q1[^<]*approx/);
  const old=weatherUI.weatherContent({status:'available',stadium:'MetLife Stadium',kind:'historical modeled weather',hours:[{...hour,feelsLike:undefined}],source:'Open-Meteo',retrievedAt:'2026-09-10T00:00:00Z'});
  assert.match(old,/Historical modeled weather/);
  assert.doesNotMatch(old,/Feels like 70°F/);
  assert.doesNotMatch(weatherUI.weatherContent({status:'available',stadium:'MetLife Stadium',kind:'forecast',hours:[{...hour,wind:8,gust:12,feelsLike:null}],source:'Open-Meteo',retrievedAt:'2026-09-10T00:00:00Z'}),/Wind elevated/);
  assert.match(weatherUI.weatherContent({status:'indoor',stadium:'Ford Field'}),/outdoor weather is not representative/i);
});
