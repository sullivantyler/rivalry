import test from 'node:test';
import assert from 'node:assert/strict';
import {dayKey,slateDays,totalFlag,starterCount,filterPills} from '../dist/market-slate.js';
import {playedPoints,ppgOf,isThinSample,aggregatePlayers,filterPlayers,sortPlayers} from '../dist/player-rows.js';
import {barsHtml} from '../dist/rv-bars.js';

const esc=String;
/* ---------- Markets slate ---------- */
const slate=[
  {date:'2026-11-26',total:56},{date:'2026-11-29',total:49},{date:'2026-11-29',total:44},
  {date:'2026-11-30',total:41},{date:'2026-11-29',total:38},{date:'2026-11-27',total:30}
];
test('slate days come out in football-week order and skip missing days',()=>{
  assert.equal(dayKey('2026-11-26'),'Thu');
  assert.equal(dayKey('not a date'),'');
  assert.deepEqual(slateDays(slate),['Thu','Fri','Sun','Mon']);
});
test('the two highest and two lowest totals are flagged; the middle is not',()=>{
  assert.equal(totalFlag(slate,slate[0]),'hi');
  assert.equal(totalFlag(slate,slate[1]),'hi');
  assert.equal(totalFlag(slate,slate[2]),null);
  assert.equal(totalFlag(slate,slate[4]),'lo');
  assert.equal(totalFlag(slate,slate[5]),'lo');
  assert.equal(totalFlag(slate,{date:'2026-11-29',total:null}),null);
});
test('small slates are not flagged as low (everything would be)',()=>{
  const small=slate.slice(0,4);
  assert.equal(totalFlag(small,small[3]),null);
});
test('starter counts are per roster',()=>{
  const players=[{rid:1},{rid:2},{rid:1}];
  assert.equal(starterCount(players,1),2);
  assert.equal(starterCount(players,3),0);
});
test('filter pills: all games always, My starters only with starters, one pill per game day',()=>{
  const withMine=filterPills({games:slate,hasMine:true,esc});
  assert.match(withMine,/value="all" checked/);
  assert.match(withMine,/value="mine"/);
  for(const d of ['Thu','Fri','Sun','Mon'])assert.match(withMine,new RegExp(`value="${d}"`));
  assert.doesNotMatch(withMine,/value="Sat"/);
  assert.doesNotMatch(filterPills({games:slate,hasMine:false,esc}),/value="mine"/);
  assert.equal(filterPills({games:slate.slice(0,3),hasMine:true,esc}),'');
});

/* ---------- Players page ---------- */
const team=(games)=>({games:games.map(players_points=>({raw:{players_points,starters:Object.keys(players_points).filter(id=>id.startsWith('s'))}}))});
const teams=[team([{s1:20,b1:0,s2:15},{s1:10,b1:8}]),team([{s1:30,b2:12}])];
test('aggregation sums starts across every league team',()=>{
  const rows=aggregatePlayers(teams);
  const s1=rows.find(r=>r.id==='s1');
  assert.deepEqual(s1.values,[20,10,30]);
  assert.equal(s1.starts,3);
  assert.equal(rows.find(r=>r.id==='b1').starts,0);
});
test('zero weeks are missed games unless the values came from real game logs',()=>{
  const rows=aggregatePlayers(teams);
  assert.equal(playedPoints(rows.find(r=>r.id==='b1').values).length,1);
  const exact=aggregatePlayers(teams,id=>id==='b1'?[{points:0},{points:8}]:null);
  assert.equal(playedPoints(exact.find(r=>r.id==='b1').values).length,2);
  assert.equal(ppgOf(exact.find(r=>r.id==='b1').values),4);
  assert.equal(ppgOf([0,0]),null);
});
test('fewer than three games is flagged as a small sample',()=>{
  assert.equal(isThinSample([10,12]),true);
  assert.equal(isThinSample([10,12,9]),false);
  assert.equal(isThinSample(Object.assign([0,5],{exact:true})),true);
});
test('players filter by name, position and NFL team',()=>{
  const rows=aggregatePlayers(teams);
  const names={s1:'Sam One',s2:'Sue Two',b1:'Bo One',b2:'Bea Two'};
  const info={s1:{position:'QB',team:'DAL'},s2:{position:'RB',team:'DAL'},b1:{position:'WR',team:'NYG'},b2:{position:'WR',team:'DAL'}};
  const args={nameOf:id=>names[id],infoOf:id=>info[id]};
  assert.deepEqual(filterPlayers(rows,{...args,search:'one'}).map(r=>r.id).sort(),['b1','s1']);
  assert.deepEqual(filterPlayers(rows,{...args,position:'WR'}).map(r=>r.id).sort(),['b1','b2']);
  assert.deepEqual(filterPlayers(rows,{...args,team:'NYG'}).map(r=>r.id),['b1']);
  assert.equal(filterPlayers(rows,{...args,search:'zzz'}).length,0);
});
test('players sort by PPG, peak or starts',()=>{
  const rows=[{id:'a',values:[10,10],starts:5},{id:'b',values:[30,2],starts:1},{id:'c',values:[14],starts:9}];
  assert.deepEqual(sortPlayers(rows,'ppg').map(r=>r.id),['b','c','a']);
  assert.deepEqual(sortPlayers(rows,'peak').map(r=>r.id),['b','c','a']);
  assert.deepEqual(sortPlayers(rows,'starts').map(r=>r.id),['c','a','b']);
});

/* ---------- Weekly bars ---------- */
test('weekly bars need two games and scale to the best week',()=>{
  assert.equal(barsHtml([{week:'1',opp:'DAL',pts:10,status:'Started'}]),'');
  const html=barsHtml([
    {week:'1',opp:'DAL',pts:20,status:'Started'},
    {week:'2',opp:'—',pts:null,status:'Bye'},
    {week:'3',opp:'NYG',pts:10,status:'Bench'},
    {week:'4',opp:'PHI',pts:0,status:'Started'}
  ]);
  assert.match(html,/height:100%/);          // best week fills the plot
  assert.match(html,/height:50%/);           // half of it
  assert.match(html,/height:3%/);            // a real 0-point game still shows a sliver
  assert.match(html,/class="off"/);          // bye week is a flat tick
  assert.match(html,/class="bench"/);        // bench weeks are dimmed
  assert.match(html,/10\.0 avg over 3 games · peak 20\.0/);
  assert.match(html,/--avg:50\.0/);
});

import { tradeSummary, tradeHeroHtml } from '../dist/trade-hero.js';
test('Trades hero summarises the ledger', () => {
  const ledger = [
    { roster_ids: [1, 2], adds: { a: 1, b: 2 }, leg: 3 },
    { roster_ids: [1, 3], adds: { c: 1 }, leg: 7 },
  ];
  const s = tradeSummary(ledger, (id) => `Team ${id}`);
  assert.deepEqual(s, { count: 2, moved: 3, latest: 7, topName: 'Team 1', topCount: 2 });
  assert.match(tradeHeroHtml(s, 1, (x) => x), /Team 1/);
  assert.equal(tradeSummary([], String).topCount, 0);
});

import { pctValue, ownerName } from '../dist/rv-playoffs.js';
test('Playoffs helpers read percentages and the owner name', () => {
  assert.equal(pctValue('25.5%'), 25.5);
  assert.equal(pctValue('44.5% final'), 44.5);
  assert.equal(pctValue('8.9–5.1'), null);
  assert.equal(pctValue('140%'), 100);
  assert.equal(ownerName("ultimatetds's odds, every scenario"), 'ultimatetds');
  assert.equal(ownerName('nothing'), '');
});

import { niceMax, dotLanes, convert, seedCells, stageHtml } from '../dist/playoff-stage.js';
test('Playoff stage maths', () => {
  assert.equal(niceMax(25.5), 28);
  assert.equal(niceMax(0), 10);
  const lanes = dotLanes([0, 1, 2, 50]);
  assert.equal(new Set(lanes.slice(0, 3)).size, 3);
  assert.equal(lanes[3], 0);
  assert.equal(convert(1, 0), null);
  assert.equal(convert(1, 2), 0.5);
  const sc = seedCells({ n: 10, seeds: [5, 3, 0] }, 2);
  assert.deepEqual(sc.cells, [0.5, 0.3]);
  assert.ok(Math.abs(sc.miss - 0.2) < 1e-9);
});
test('Playoff stage renders path, field and seed map', () => {
  const rows = [{ id: 1, n: 10, odds: 0.9, semifinals: 6, finals: 4, champion: 2, bye: 3, seeds: [4, 3, 2, 0], expectedSeed: 1.9 }];
  const html = stageHtml({ rows, selected: 1, teams: [{ id: 1, name: 'Ann' }], slots: 2, esc: (x) => x, pctText: (v) => `${Math.round(v * 100)}%`, avatar: () => '' });
  assert.match(html, /Ann, stage by stage/);
  assert.match(html, /data-title-team="1"/);
  assert.match(html, /rv-st-grid/);
  assert.equal(stageHtml({ rows, selected: 9, teams: [], slots: 2, esc: String, pctText: String, avatar: () => '' }), '');
});

import { weekState, gameModel, boardHtml } from '../dist/matchup-board.js';
test('Matchups board model and markup', () => {
  assert.equal(weekState(3, 5, 6), 'final');
  assert.equal(weekState(6, 5, 6), 'live');
  assert.equal(weekState(7, 5, 6), 'next');
  const pair = [{ roster_id: 1, matchup_id: 9, points: 70 }, { roster_id: 2, matchup_id: 9, points: 50 }];
  const score = (r) => r.points;
  const m = gameModel(pair, { score, final: true, live: false });
  assert.equal(m.lead, 0); assert.equal(m.gap, 20); assert.ok(Math.abs(m.share - 58.3333) < 0.001);
  const ctx = { score, final: false, live: true, team: (id) => ({ name: 'T' + id, id }), avatar: () => '', esc: String, f: (n) => n.toFixed(2), record: () => '1-0', week: 4, mineId: 2 };
  const html = boardHtml([pair], ctx);
  assert.match(html, /mb-spot/); assert.match(html, /Your matchup/); assert.match(html, /data-match="4:9"/);
  assert.doesNotMatch(boardHtml([pair], { ...ctx, mineId: 99 }), /mb-spot/);
});

import { outcomeStatus } from '../dist/rv-playoffs.js';
test('Clinching outcome status', () => {
  assert.equal(outcomeStatus('Open on record'), 'open');
  assert.equal(outcomeStatus('Eliminated'), 'out');
  assert.equal(outcomeStatus('Clinched playoff spot'), 'in');
  assert.equal(outcomeStatus('Unknown'), 'other');
});

import { bracketModel, roundNames, bracketHtml } from '../dist/playoff-stage.js';
test('Bracket model matches the simulator for 4, 6 and 8 teams', () => {
  assert.equal(bracketModel(4).length, 2);
  assert.deepEqual(bracketModel(6)[0].map((g) => g.map((s) => s.seed)), [[3, 6], [4, 5]]);
  assert.deepEqual(bracketModel(6)[1][0], [{ seed: 1 }, { from: [0, 1] }]);
  assert.deepEqual(bracketModel(8)[0].map((g) => g.map((s) => s.seed)), [[1, 8], [4, 5], [2, 7], [3, 6]]);
  assert.deepEqual(bracketModel(5), []);
  assert.deepEqual(roundNames(6, 3), ['Wild card', 'Semifinals', 'Final']);
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, n: 10, champion: i, expectedSeed: i + 1 }));
  const teams = rows.map((r) => ({ id: r.id, name: 'T' + r.id }));
  const html = bracketHtml({ rows, selected: 1, teams, slots: 6, esc: String, pctText: (v) => `${v}`, avatar: () => '' });
  assert.match(html, /Wild card/); assert.match(html, /bye/); assert.match(html, /is-mine/);
});
