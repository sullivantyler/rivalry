import test from 'node:test';
import assert from 'node:assert/strict';
import {buildPlayerProfiles,headshotUrl,scoreMarketStats} from '../dist/player-market-projection.js';

const now=Date.parse('2026-12-03T12:00:00Z');
const kickoff='2026-12-06T18:00:00Z';
const game={week:13,home:'BUF',away:'MIA',date:'2026-12-06'};
const players={'101':{full_name:'Alex Runner',position:'RB',team:'BUF'},
  '102':{full_name:'Alex Runner',position:'RB',team:'MIA'},
  '103':{full_name:'Taylor Receiver',position:'WR',team:'MIA'}};
const market=(player,stat,expected,extra={})=>({eventId:'event-1',player,home:'Buffalo Bills',away:'Miami Dolphins',kickoff,
  stat,marketType:'player_'+stat,status:'available',freshness:'current',expected,
  consensusLine:expected-.5,bookmakerCount:2,thresholds:[{line:expected-.5,fairOver:.5}],quotes:[{provider:'The Odds API',bookmaker:'fanduel',sourceUpdatedAt:'2026-12-03T11:55:00Z'}],
  distribution:stat.endsWith('_yd')?'normal':'poisson',estimatedUncertainty:10,...extra});

test('headshots use verified numeric Sleeper IDs and allow a fallback',()=>{
  assert.equal(headshotUrl('421'),'https://sleepercdn.com/content/nfl/players/thumb/421.jpg');
  assert.equal(headshotUrl('unknown'),null);
});

test('same-name players on opposing teams are not merged without a verified identity',()=>{
  const data=buildPlayerProfiles({markets:[market('Alex Runner','rush_yd',80)],players,scoring:{rush_yd:.1},
    games:[game],season:2026,week:13,now});
  assert.equal(data.profiles.length,1);
  assert.equal(data.profiles[0].playerId,null);
  assert.equal(data.profiles[0].projectionStatus,'unavailable');
});

test('verified provider Sleeper ID resolves a same-name player only on the matching team',()=>{
  const good=buildPlayerProfiles({markets:[market('Alex Runner','rush_yd',80,
    {playerId:'101',source:'PropLine'})],players,scoring:{rush_yd:.1},
    games:[game],season:2026,week:13,now});
  assert.equal(good.profiles[0].playerId,'101');
  const wrong=buildPlayerProfiles({markets:[market('Different Name','rush_yd',80,
    {playerId:'101',source:'PropLine'})],players,scoring:{rush_yd:.1},
    games:[game],season:2026,week:13,now});
  assert.equal(wrong.profiles[0].playerId,null);
});

test('verified player groups all sportsbook statistics and Kalshi thresholds into one profile',()=>{
  const exchange=[{playerId:'103',name:'Taylor Receiver',position:'WR',season:2026,week:13,
    home:'BUF',away:'MIA',kickoff,created:'2026-12-03T11:57:00Z',stat:'rec_yd',estimate:74,
    thresholds:[{line:70,bid:.6,ask:.7,at:'2026-12-03T11:54:00Z'}]}];
  const data=buildPlayerProfiles({markets:[market('Taylor Receiver','rec_yd',78),market('Taylor Receiver','rec',6)],
    exchangeRows:exchange,players,scoring:{rec_yd:.1,rec:1,rec_td:6},games:[game],season:2026,week:13,now});
  assert.equal(data.profiles.length,1);
  assert.equal(data.profiles[0].playerId,'103');
  assert.equal(data.profiles[0].sportsbook.length,2);
  assert.equal(data.profiles[0].exchange.length,1);
  assert.equal(data.profiles[0].partialPoints,13.8);
  assert.equal(data.profiles[0].projectionStatus,'partial');
});

test('repeated Kalshi captures remain one stat with an auditable movement trail',()=>{
  const row={playerId:'103',name:'Taylor Receiver',position:'WR',season:2026,week:13,
    home:'BUF',away:'MIA',kickoff,created:'2026-12-03T11:40:00Z',stat:'rec_yd',estimate:71,
    thresholds:[{line:70,bid:.6,ask:.7,at:'2026-12-03T11:39:00Z'}]};
  const data=buildPlayerProfiles({exchangeRows:[row,{...row,created:'2026-12-03T11:55:00Z',estimate:74}],
    players,scoring:{rec_yd:.1},games:[game],season:2026,week:13,now});
  assert.equal(data.profiles.length,1);
  assert.equal(data.profiles[0].exchange.length,1);
  assert.equal(data.profiles[0].exchange[0].estimate,74);
  assert.equal(data.profiles[0].exchange[0].observations.length,2);
});

test('a median threshold never becomes fantasy points and stale quotes cannot contribute',()=>{
  const data=buildPlayerProfiles({markets:[market('Taylor Receiver','rec_yd',null,{status:'partial',consensusLine:74.5}),
    market('Taylor Receiver','rec',6,{freshness:'stale'})],players,scoring:{rec_yd:.1,rec:1},
    games:[game],season:2026,week:13,now});
  assert.equal(data.profiles[0].partialPoints,null);
  assert.equal(data.profiles[0].projectionStatus,'unavailable');
  assert.equal(data.profiles[0].sportsbook.length,2);
});

test('archived stat means require exact game and verified Sleeper player identity',()=>{
  const snapshot={gameId:'2026_13_MIA_BUF',playerId:'103',player:'Taylor Receiver',
    playerTeam:'MIA',home:'BUF',away:'MIA',kickoff,
    created:'2026-12-03T12:00:00Z',sourceCapturedAt:'2026-12-03T11:59:00Z',
    expected:{rec:4.202},coreStatus:'partial',fullStatus:'partial'};
  const input={snapshots:[snapshot],players,scoring:{rec:1,rec_yd:.1,rec_td:6},
    games:[{...game,id:'2026_13_MIA_BUF'}],season:2026,week:13,now:Date.parse('2026-12-03T13:00:00Z')};
  const valid=buildPlayerProfiles(input);
  assert.equal(valid.profiles[0].archived.expected.rec,4.202);
  assert.equal(valid.profiles[0].projectedPoints,null);
  assert.equal(buildPlayerProfiles({...input,snapshots:[{...snapshot,gameId:'other-game'}]}).profiles.length,0);
  assert.equal(buildPlayerProfiles({...input,snapshots:[{...snapshot,playerId:'101'}]}).profiles.length,0);
  assert.equal(buildPlayerProfiles({...input,snapshots:[{...snapshot,sourceCapturedAt:kickoff}]}).profiles.length,0);
});

test('custom Sleeper scoring and supported yardage bonuses use fitted distributions',()=>{
  const stats=[market('Taylor Receiver','rec_yd',100,{estimatedUncertainty:20}),
    market('Taylor Receiver','rec',5),market('Taylor Receiver','rec_td',1)];
  const scored=scoreMarketStats(stats,{rec_yd:.1,rec:0.5,rec_td:6,bonus_rec_yd_100:2},'WR');
  assert.ok(Math.abs(scored.partialPoints-19.5)<.02); // 10 + 2.5 + 6 + P(Y>=100)*2
  assert.equal(scored.projectionStatus,'complete');
  assert.deepEqual(scored.missingStats,[]);
});

test('unsupported scoring bonuses and missing props prevent a complete fantasy ranking',()=>{
  const scored=scoreMarketStats([market('Taylor Receiver','rec_yd',80)],
    {rec_yd:.1,rec:1,rec_td:6,rec_td_40p:2},'WR');
  assert.equal(scored.projectionStatus,'partial');
  assert.deepEqual(scored.missingStats,['rec_td','rec']);
  assert.ok(scored.unsupportedScoring.includes('rec_td_40p'));
  assert.equal(scored.partialPoints,8);
});

test('all core RB markets rank with omitted custom rules while full league points stay unavailable',()=>{
  const keys=['rush_yd','rush_td','rec_yd','rec','rec_td'];
  const rows=keys.map((stat,i)=>market('Alex Runner',stat,[80,.7,30,4,.2][i]));
  const scored=scoreMarketStats(rows,{rush_yd:.1,rush_td:6,rec_yd:.1,rec:1,rec_td:6,
    fum_lost:-2,rec_2pt:2,bonus_rush_yd_100:0},'RB');
  assert.equal(scored.coreProjectionStatus,'complete');
  assert.ok(Math.abs(scored.coreProjectedPoints-20.4)<1e-9);
  assert.deepEqual(scored.coreOmittedScoring,['fum_lost','rec_2pt']);
  assert.equal(scored.projectionStatus,'partial');
  assert.equal(scored.projectedPoints,null);
});

test('player profiles rank only complete core projections above larger partial totals',()=>{
  const core=['rec_yd','rec','rec_td'].map((stat,i)=>
    market('Taylor Receiver',stat,[80,5,.4][i],{playerId:'103',source:'PropLine'}));
  const data=buildPlayerProfiles({markets:[...core,market('Alex Runner','rush_yd',200,
    {playerId:'101',source:'PropLine'})],players,
    scoring:{rec_yd:.1,rec:1,rec_td:6,rush_yd:.1,fum_lost:-2},
    games:[game],season:2026,week:13,now});
  assert.equal(data.rankedCount,1);
  assert.equal(data.profiles[0].name,'Taylor Receiver');
  assert.equal(data.profiles[0].coreProjectedPoints,15.4);
  assert.equal(data.profiles[0].projectedPoints,null);
  assert.equal(data.profiles[1].coreProjectedPoints,null);
});

test('core projections still reject missing relevant stats and do not use anytime TD contracts',()=>{
  const rows=['rush_yd','rush_td','rec_yd','rec'].map((stat,i)=>
    market('Alex Runner',stat,[80,.7,30,4][i]));
  const scored=scoreMarketStats(rows,{rush_yd:.1,rush_td:6,rec_yd:.1,rec:1,rec_td:6},'RB');
  assert.equal(scored.coreProjectionStatus,'partial');
  assert.equal(scored.coreProjectedPoints,null);
  assert.deepEqual(scored.missingStats,['rec_td']);
});
test('standard, half-PPR, and PPR leagues keep separate core points without invented TDs',()=>{
  const rows=['rec_yd','rec','rec_td'].map((stat,i)=>market('Taylor Receiver',stat,[80,5,.4][i]));
  const results=[0,.5,1].map(receptionRate=>scoreMarketStats(rows,
    {rec_yd:.1,rec:receptionRate,rec_td:6},'WR'));
  assert.deepEqual(results.map(r=>r.coreProjectedPoints),[10.4,12.9,15.4]);
  assert.ok(results.every(r=>r.projectedPoints===r.coreProjectedPoints));
});

test('complete projections sort above partial browsing and league scoring changes stay independent',()=>{
  const all=['rec_yd','rec_td','rec'].map((stat,i)=>market('Taylor Receiver',stat,[100,1,5][i]));
  const data=buildPlayerProfiles({markets:[...all,market('Alex Runner','rush_yd',200)],players,
    scoring:{rec_yd:.1,rec_td:6,rec:1},games:[game],season:2026,week:13,now});
  assert.equal(data.profiles[0].playerId,'103');
  assert.equal(data.profiles[0].projectedPoints,21);
  assert.equal(data.profiles[1].projectedPoints,null);
  const other=scoreMarketStats(all,{rec_yd:.1,rec_td:6,rec:0},'WR');
  assert.equal(other.partialPoints,16);
});

test('wrong week, different game, and expired kickoff do not contaminate profiles',()=>{
  const rows=[market('Taylor Receiver','rec_yd',80),
    market('Taylor Receiver','rec',5,{eventId:'other',home:'New York Jets'}),
    market('Taylor Receiver','rec_td',1,{kickoff:'2026-12-02T18:00:00Z'})];
  const data=buildPlayerProfiles({markets:rows,players,scoring:{rec_yd:.1},
    games:[game],season:2026,week:13,now});
  assert.equal(data.profiles.length,1);
  assert.equal(data.profiles[0].sportsbook.length,1);
});
test('team defenses are excluded from individual player profiles',()=>{
  const data=buildPlayerProfiles({touchdowns:[{season:2026,week:13,home:'BUF',away:'MIA',kickoff,
    name:'BUF Bills D/ST',ticker:'defense'},{season:2026,week:13,home:'BUF',away:'MIA',kickoff,
    name:'Taylor Receiver',ticker:'receiver'}],players,scoring:{rec_td:6},games:[game],season:2026,week:13,now});
  assert.deepEqual(data.profiles.map(p=>p.name),['Taylor Receiver']);
});
test('QB passing and rushing coverage does not require receiver markets',()=>{
  const scoring={pass_yd:.04,pass_td:6,pass_int:-2,rush_yd:.1,rush_td:6,rec_yd:.1,rec:1,rec_td:6};
  const passing=['pass_yd','pass_td','pass_int'].map((stat,i)=>market('Alex Runner',stat,[250,2,1][i]));
  const pocket=scoreMarketStats(passing,scoring,'QB');
  assert.equal(pocket.projectionStatus,'partial');
  assert.deepEqual(pocket.missingStats,['rush_yd','rush_td']);
  const runner=scoreMarketStats([...passing,market('Alex Runner','rush_yd',45)],scoring,'QB');
  assert.equal(runner.projectionStatus,'partial');
  assert.deepEqual(runner.missingStats,['rush_td']);
  const covered=scoreMarketStats([...passing,market('Alex Runner','rush_yd',45),market('Alex Runner','rush_td',.5)],scoring,'QB');
  assert.equal(covered.projectionStatus,'complete');
  assert.deepEqual(covered.missingStats,[]);
});
test('RB receiving and WR rushing roles are not silently treated as zero',()=>{
  const scoring={rush_yd:.1,rush_td:6,rec_yd:.1,rec_td:6,rec:1};
  const runner=scoreMarketStats(['rush_yd','rush_td','rec_yd','rec'].map((s,i)=>market('Alex Runner',s,[70,1,25,3][i])),scoring,'RB');
  assert.equal(runner.projectionStatus,'partial');
  assert.deepEqual(runner.missingStats,['rec_td']);
  const receiver=scoreMarketStats(['rec_yd','rec_td','rec','rush_yd'].map((s,i)=>market('Taylor Receiver',s,[90,1,6,12][i])),scoring,'WR');
  assert.equal(receiver.projectionStatus,'partial');
  assert.deepEqual(receiver.missingStats,['rush_td']);
  const tightEnd=scoreMarketStats(['rec_yd','rec_td','rec'].map((s,i)=>market('Taylor Receiver',s,[70,1,5][i])),scoring,'TE');
  assert.equal(tightEnd.projectionStatus,'complete');
});
test('irrelevant position bonuses do not prevent a complete projection',()=>{
  const scoring={rec_yd:.1,rec:1,rec_td:6,bonus_pass_yd_300:3,bonus_rec_yd_100:2};
  const receiver=scoreMarketStats(['rec_yd','rec_td','rec'].map((s,i)=>market('Taylor Receiver',s,[90,1,5][i])),scoring,'WR');
  assert.equal(receiver.projectionStatus,'complete');
  assert.deepEqual(receiver.missingStats,[]);
});
test('custom first-down and combined-yard bonuses block only applicable positions',()=>{
  const receiving=['rec_yd','rec_td','rec'].map((s,i)=>market('Taylor Receiver',s,[90,1,5][i]));
  const tightEnd=scoreMarketStats(receiving,{rec_yd:.1,rec_td:6,rec:1,bonus_fd_rb:2},'TE');
  assert.equal(tightEnd.projectionStatus,'complete');
  const back=scoreMarketStats(receiving,{rec_yd:.1,rec_td:6,rec:1,bonus_fd_rb:2},'RB');
  assert.equal(back.projectionStatus,'partial');
  assert.ok(back.unsupportedScoring.includes('bonus_fd_rb'));
  const combined=scoreMarketStats(receiving,{rec_yd:.1,rec_td:6,rec:1,bonus_rush_rec_yd_100:2},'TE');
  assert.equal(combined.projectionStatus,'partial');
  assert.ok(combined.unsupportedScoring.includes('bonus_rush_rec_yd_100'));
});
