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

import { weekState, gameModel, weekNotes, featuredGame, matchupsPageHtml, boxScoreHtml, outlookHtml, slotRows } from '../dist/rv-mu.js';
const muPair = [{ roster_id: 1, matchup_id: 9, points: 70, starters: ['a', 'b'], players: ['a', 'b', 'c'], players_points: { a: 40, b: 30, c: 9 } }, { roster_id: 2, matchup_id: 9, points: 50, starters: ['d', 'e'], players: ['d', 'e'], players_points: { d: 35, e: 15 } }];
const muCtx = (over = {}) => ({ pairs: [muPair], week: 4, weeks: 14, completedWeeks: 3, currentWeek: 4, score: (r) => r.points, team: (id) => ({ id, name: 'T' + id }), avatar: () => '', esc: String, f: (n, d = 1) => Number(n).toFixed(d), record: () => '1–0', mineId: 1, final: false, live: true, ...over });
test('Matchups week state and game model', () => {
  assert.equal(weekState(3, 5, 6), 'final'); assert.equal(weekState(6, 5, 6), 'live'); assert.equal(weekState(7, 5, 6), 'next');
  const m = gameModel(muPair, { score: (r) => r.points, final: true, live: false });
  assert.equal(m.lead, 0); assert.equal(m.gap, 20); assert.ok(Math.abs(m.share - 58.3333) < 0.001);
  assert.equal(gameModel([{ points: 0 }, { points: 0 }], { score: (r) => r.points }).lead, -1);
});
test('Matchups notes and featured game ignore unplayed games', () => {
  const none = [[{ roster_id: 1, points: 0 }, { roster_id: 2, points: 0 }]];
  assert.equal(weekNotes(none, { score: (r) => r.points }), null);
  const n = weekNotes([muPair], { score: (r) => r.points });
  assert.equal(n.high.value, 70); assert.equal(n.close.value, 20);
  assert.equal(featuredGame([muPair], { score: (r) => r.points, mineId: 2 }).mine, true);
  assert.equal(featuredGame([muPair], { score: (r) => r.points, mineId: 9 }).mine, false);
  assert.equal(featuredGame([], { score: () => 0, mineId: 1 }), null);
});
test('Matchups page is the field plus a picker, and handles an empty week', () => {
  const three0 = [muPair, muPair.map((r) => ({ ...r, matchup_id: 10 })), muPair.map((r) => ({ ...r, matchup_id: 11 }))];
  const field = (pair, mine) => `<i class="stub-field" data-id="${pair[0].matchup_id}" data-mine="${mine}"></i>`;
  const html = matchupsPageHtml(muCtx({ fieldFor: field }));
  assert.match(html, /data-week="5"/); assert.match(html, /class="stub-field"/);
  assert.doesNotMatch(html, /Open box score|Around the league|mu-feature/);
  assert.doesNotMatch(html, /mu-picks/, 'one game needs no picker');
  assert.match(matchupsPageHtml(muCtx({ pairs: [], week: 9 })), /No matchups are posted for week 9/);
  assert.match(matchupsPageHtml(muCtx({ week: 6 })), /data-action="current-week"/);
  const many = matchupsPageHtml(muCtx({ pairs: three0, mineId: 99, fieldFor: field, pickId: 11 }));
  assert.equal((many.match(/data-mu-pick=/g) || []).length, 3);
  assert.match(many, /data-id="11"/); assert.match(many, /data-mu-pick="11" aria-pressed="true"/);
  assert.match(many, /data-mu-pick="10" aria-pressed="false"/);
});
test('Box score lines up starters by slot and shows the outlook only when given', () => {
  const rows = slotRows(muPair[0], muPair[1], ['QB', 'RB'], (m, id) => m.players_points[id] ?? 0);
  assert.equal(rows[0].slot, 'QB'); assert.equal(rows[0].edge, 1); assert.equal(rows[1].edge, 1);
  const base = { pair: muPair, week: 4, final: true, slots: ['QB', 'RB'], pts: (m, id) => m.players_points[id] ?? 0, f: (n, d = 1) => Number(n).toFixed(d), esc: String, team: (id) => ({ id, name: 'T' + id }), avatar: () => '', record: () => '1–0', playerName: (id) => 'P' + id };
  const html = boxScoreHtml({ ...base, outlook: outlookHtml({ name: 'T1', win: .6, tie: .01, close: .2, blowout: .1, samples: 25 }, String, (v) => `${Math.round(v * 100)}%`) });
  assert.match(html, /bx2-lineup/); assert.match(html, /Matchup outlook/); assert.match(html, /T1 won by 20\.00/);
  assert.doesNotMatch(boxScoreHtml(base), /Matchup outlook/);
  assert.match(outlookHtml(null, String, String), /Not enough completed games/);
});

import { stageChances, ringsSvg, titleRank, bracketModel, roundNames, seedCells, resultsModel, rootingModel, statusKind, tabsHtml, scenarioHtml, bracketHtml, heroHtml } from '../dist/rv-po.js';
const poRow = (id, o = {}) => ({ id, n: 10, odds: .9, semifinals: 6, finals: 4, champion: 2, bye: 3, seeds: [4, 3, 2, 0], expectedSeed: id, expectedWins: 7, cutoff: { 7: 10 }, ...o });
test('Playoff rings nest the four stages and never exceed a full turn', () => {
  const st = stageChances(poRow(1));
  assert.deepEqual(st.map((s) => s.key), ['playoffs', 'semi', 'final', 'title']);
  assert.deepEqual(st.map((s) => s.v), [.9, .6, .4, .2]);
  const svg = ringsSvg(st);
  assert.equal((svg.match(/po-ring-track/g) || []).length, 4);
  assert.match(ringsSvg(stageChances(poRow(1, { odds: 1.4 }))), /stroke-dasharray/);
  assert.equal(titleRank([poRow(1), poRow(2, { champion: 5 })], 2), 1);
});
test('Bracket model matches the simulator for 4, 6 and 8 teams', () => {
  assert.equal(bracketModel(4).length, 2);
  assert.deepEqual(bracketModel(6)[0].map((g) => g.map((s) => s.seed)), [[3, 6], [4, 5]]);
  assert.deepEqual(bracketModel(6)[1][0], [{ seed: 1 }, { from: [0, 1] }]);
  assert.deepEqual(bracketModel(8)[0].map((g) => g.map((s) => s.seed)), [[1, 8], [4, 5], [2, 7], [3, 6]]);
  assert.deepEqual(bracketModel(5), []);
  assert.deepEqual(roundNames(6, 3), ['Wild card', 'Semifinals', 'Final']);
  const rows = Array.from({ length: 6 }, (_, i) => poRow(i + 1));
  const html = bracketHtml({ rows, selected: 1, slots: 6, team: (id) => ({ id, name: 'T' + id }), esc: String, pct: (v) => String(v), avatar: () => '' });
  assert.match(html, /data-title-team="1"/); assert.match(html, /Wild card/);
  const sc = seedCells({ n: 10, seeds: [5, 3, 0] }, 2);
  assert.deepEqual(sc.cells, [.5, .3]); assert.ok(Math.abs(sc.miss - .2) < 1e-9);
});
test('Scenario results compare against the baseline', () => {
  const base = [poRow(1, { odds: .5 }), poRow(2, { odds: .5 })], sim = [poRow(1, { odds: .8 }), poRow(2, { odds: .2 })];
  const m = resultsModel({ sim, baseline: base, selected: 1, lockCount: 1, places: 13, slots: 6 });
  assert.equal(m.rows[0].id, 1); assert.equal(m.biggest.up[0].id, 1); assert.equal(m.biggest.down[0].id, 2);
  assert.equal(resultsModel({ sim, baseline: base, selected: 1, lockCount: 0, places: 13, slots: 6 }).biggest, null);
  assert.equal(resultsModel({ sim: null, baseline: base }), null);
});
test('Rooting guide splits strong from weak games and honours the goal', () => {
  const rows = [{ id: 1, goal: 'playoffs', a: { seed: 2 }, b: { seed: 4 } }];
  const rooting = [
    { a: 5, b: 6, aOdds: .7, bOdds: .4, aTitle: .2, bTitle: .1, aBye: 0, bBye: 0, rows },
    { a: 7, b: 8, aOdds: .5, bOdds: .49, aTitle: .1, bTitle: .1, aBye: 0, bBye: 0, rows },
  ];
  const m = rootingModel({ rooting, selected: 1, goal: 'auto', name: String });
  assert.equal(m.lead.length, 1); assert.equal(m.low.length, 1); assert.equal(m.lead[0].pick, 5);
  assert.equal(rootingModel({ rooting: [], selected: 1, goal: 'auto' }), null);
  assert.equal(rootingModel({ rooting, selected: 99, goal: 'seed', name: String }).goal, 'seed');
});
test('Playoff status kinds, tabs and scenario hooks', () => {
  assert.equal(statusKind('Open on record'), 'open'); assert.equal(statusKind('Eliminated on record'), 'out');
  assert.equal(statusKind('Clinched on record'), 'in'); assert.equal(statusKind('Tied at the cutoff after points'), 'tied');
  assert.match(tabsHtml('odds'), /data-lab-tab="odds"[^>]*aria-pressed="true"/);
  const html = scenarioHtml({ esc: String, avatar: () => '', team: (id) => ({ id, name: 'T' + id }), record: () => '1–0', supported: true, games: [{ key: '0:3', a: 1, b: 2, winner: 1, scores: [100, 90] }], lockChips: [{ key: '0:3', label: 'W9 · T1' }], weekOptions: '<option value="0">Week 9</option>', reseed: false, finalWeeks: 1, busy: false, locks: { '0:3': 1 }, results: '' });
  assert.match(html, /data-lock="0:3:1"/); assert.match(html, /data-lock="0:3:0"/); assert.match(html, /form class="scenario-score" data-key="0:3" data-ids="1:2"/);
  assert.match(html, /id="scenario-week"/); assert.match(html, /id="reseed"/); assert.match(html, /id="final-weeks"/); assert.match(html, /data-action="simulate"/);
  assert.match(scenarioHtml({ esc: String, supported: false, locks: {}, lockChips: [], games: [] }), /complete head-to-head schedule/);
  const hero = heroHtml({ rows: [poRow(1)], selected: 1, teamName: 'Ann', teamOptions: '<option>Ann</option>', pct: (v) => `${Math.round(v * 100)}%`, esc: String, slots: 6 });
  assert.match(hero, /20%<\/span> to win the title/); assert.match(hero, /id="lab-team"/);
  assert.match(heroHtml({ rows: null, selected: 1, teamName: 'Ann', teamOptions: '', pct: String, esc: String, slots: 6, busy: true }), /Simulating the season/);
});
