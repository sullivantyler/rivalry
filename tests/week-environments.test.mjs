import assert from 'node:assert/strict';
import test from 'node:test';
import {collectGameLines} from '../worker/game-history.js';
import {weeklyEnvironments} from '../dist/week-environments.js';
import {touchdownQuotes} from '../worker/exchange.js';
test('game observations require both market inputs and capture strictly before kickoff',()=>{
 const csv='season,game_type,gametime,gameday,game_id,week,away_team,home_team,total_line,spread_line\n2026,REG,13:00,2026-11-29,a,12,BUF,MIA,42,0';
 assert.equal(collectGameLines(csv,2026,'2026-11-29T17:00:00Z')[0].spread,0);
 assert.deepEqual(collectGameLines(csv,2026,'2026-11-29T18:00:00.000Z'),[]);
 assert.deepEqual(collectGameLines(csv.replace(',42,0',',,0'),2026,'2026-11-29T17:00:00Z'),[]);
});
test('season team baseline uses only scored prior weeks and retains shutouts',()=>{
 const game={home:'PIT',away:'BAL',homeScore:0,awayScore:10};
 const result=weeklyEnvironments([{...game,week:1},{...game,week:2,homeTotal:21,awayTotal:20},{...game,week:3,homeScore:100}],2);
 assert.equal(result[0].average,0);assert.equal(result[0].delta,21);assert.equal(result[1].average,10);
});
test('anytime touchdown prices require a pregame timestamp and a two-sided one-score contract',()=>{
 const fixture={kickoff:'2026-12-01T01:00Z'},observed='2026-11-30T01:00Z';
 const quote={event_ticker:'KXNFLTD-fixture',floor_strike:.5,yes_bid_dollars:'.3',yes_ask_dollars:'.4',updated_time:observed,yes_sub_title:'Runner: 1+'};
 const rows=touchdownQuotes([quote,{...quote,floor_strike:1.5},{...quote,updated_time:fixture.kickoff}],new Map([['fixture',fixture]]),observed);
 assert.equal(rows.length,1);assert.equal(rows[0].probability,.35);
});
