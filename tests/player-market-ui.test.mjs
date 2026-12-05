import test from 'node:test';
import assert from 'node:assert/strict';
import {renderPlayerMarketProfiles} from '../dist/player-market-ui.js';
import {buildPlayerProfiles} from '../dist/player-market-projection.js';

const base={playerId:'421',name:'Matthew Stafford',position:'QB',team:'LA',home:'LA',away:'SF',
  kickoff:'2026-12-06T18:00:00Z',sportsbook:[],exchange:[],touchdowns:[],marketCount:2,
  projectedPoints:null,partialPoints:null,projectionStatus:'unavailable',includedStats:[],missingStats:[],unsupportedScoring:[],bonuses:[]};
const esc=s=>String(s);
test('player card shows verified headshot, fallback, opponent, and one grouped profile',()=>{
  const p={...base,sportsbook:[{stat:'pass_yd',status:'partial',consensusLine:249.5,expected:null,bookmakerCount:1,quotes:[],thresholds:[],freshness:'current'},
    {stat:'pass_td',status:'partial',consensusLine:1.5,expected:null,bookmakerCount:1,quotes:[],thresholds:[],freshness:'current'}]};
  const html=renderPlayerMarketProfiles({profiles:[p],rankedCount:0},esc);
  assert.equal((html.match(/data-player-profile/g)??[]).length,1);
  assert.match(html,/sleepercdn\.com\/content\/nfl\/players\/thumb\/421\.jpg/);
  assert.match(html,/San Francisco 49ers/);
  assert.match(html,/249\.5/);
  assert.match(html,/1\.5/);
  assert.match(html,/No complete core projections/);
  assert.doesNotMatch(html,/249\.5 fantasy points/);
});
test('complete rankings precede separate partial market browsing',()=>{
  const complete={...base,playerId:'1',name:'Projected QB',projectedPoints:25,partialPoints:25,
    projectionStatus:'complete',includedStats:['pass_yd'],marketCount:1};
  const partial={...base,playerId:'2',name:'Observed QB',partialPoints:8,projectionStatus:'partial',marketCount:1,
    sportsbook:[{stat:'pass_int',status:'available',freshness:'current',expected:1.2,bookmakerCount:2}]};
  const html=renderPlayerMarketProfiles({profiles:[complete,partial],rankedCount:1},esc);
  assert.ok(html.indexOf('Projected QB')<html.indexOf('Observed QB'));
  assert.match(html,/Core market projections/);
  assert.match(html,/Market observations/);
  assert.match(html,/25\.0 core pts/);
  assert.match(html,/1\.2 projected interceptions/);
  assert.match(html,/Partial projection/);
});
test('core ranking labels omitted league rules and keeps full projection unavailable',()=>{
  const p={...base,coreProjectedPoints:15.4,coreProjectionStatus:'complete',
    projectedPoints:null,partialPoints:15.4,projectionStatus:'partial',
    includedStats:['rec_yd','rec','rec_td'],missingStats:[],
    unsupportedScoring:['fum_lost'],coreOmittedScoring:['fum_lost']};
  const html=renderPlayerMarketProfiles({profiles:[p],rankedCount:1},esc);
  assert.match(html,/15\.4 core pts/);
  assert.match(html,/Core market projections/);
  assert.match(html,/Full league projection unavailable/);
  assert.match(html,/fum_lost/);
});
test('Sleeper Rams alias resolves the actual opponent instead of the Rams',()=>{
  const html=renderPlayerMarketProfiles({profiles:[{...base,team:'LAR',home:'KC',away:'LA'}]},esc);
  assert.match(html,/Los Angeles Rams<\/span> · vs Kansas City Chiefs/);
  assert.doesNotMatch(html,/vs Los Angeles Rams/);
});
test('profile keeps evidence in three clear sections with optional technical details',()=>{
  const row={stat:'pass_yd',estimate:225,baseline:210,created:'2026-12-03T12:00:00Z',observations:[],thresholds:[],history:[]};
  const html=renderPlayerMarketProfiles({profiles:[{...base,exchange:[row],missingStats:['pass_td']}]},esc);
  assert.match(html,/Market expectations/);
  assert.match(html,/Prop details/);
  assert.match(html,/Historical observations/);
  assert.match(html,/<details[^>]*><summary>Quote and capture details/);
  assert.equal((html.match(/No points estimate/g)??[]).length,0);
  assert.match(html,/Passing yards/);
});

test('normal player mapping shows archived partial RB receptions and distinguishes a stale threshold',()=>{
  const kickoff='2026-12-06T18:00:00Z',created='2026-12-05T03:13:26Z';
  const player={full_name:'Bijan Robinson',position:'RB',team:'ATL'};
  const snapshot={gameId:'2026_13_DET_ATL',playerId:'9509',player:'Bijan Robinson',playerTeam:'ATL',
    home:'ATL',away:'DET',kickoff,created,sourceCapturedAt:'2026-12-05T03:01:01Z',
    expected:{rec:4.202,rush_td:0.7},coreStatus:'partial',fullStatus:'partial'};
  const stale={eventId:'game-a',playerId:'9509',player:'Bijan Robinson',playerTeam:'ATL',
    home:'Atlanta Falcons',away:'Detroit Lions',kickoff,stat:'rec',status:'unavailable',
    freshness:'stale',expected:null,consensusLine:3.5,bookmakerCount:2};
  const data=buildPlayerProfiles({markets:[stale],snapshots:[snapshot],players:{9509:player},
    scoring:{rec:1,rush_td:6,rush_yd:.1},games:[{id:'2026_13_DET_ATL',week:13,home:'ATL',away:'DET',date:'2026-12-06'}],
    season:2026,week:13,now:Date.parse('2026-12-05T04:00:00Z')});
  assert.equal(data.profiles.length,1);
  assert.equal(data.profiles[0].projectedPoints,null);
  const html=renderPlayerMarketProfiles(data,esc);
  assert.match(html,/4\.2 projected receptions/);
  assert.match(html,/Partial projection/);
  assert.match(html,/Pregame capture/);
  assert.match(html,/0\.7/);
  assert.match(html,/Stale betting threshold/);
  assert.match(html,/3\.5/);
  assert.doesNotMatch(html,/4\.2 core pts/);
});

test('QB, WR and TE cards show existing stat means including valid zero',()=>{
  for(const [position,stat,value] of [['QB','pass_int',0],['WR','rec_yd',74.6],['TE','rec',3.8]]){
    const p={...base,position,name:'Test '+position,playerId:'421',team:'LA',
      sportsbook:[{stat,status:'available',freshness:'current',expected:value,
        consensusLine:value+0.5,distribution:stat.endsWith('_yd')?'normal':'poisson',
        bookmakerCount:2,quotes:[]}],partialPoints:null};
    const html=renderPlayerMarketProfiles({profiles:[p]},esc);
    assert.match(html,new RegExp(value.toFixed(1).replace('.','\\.')+' projected '));
    assert.match(html,/Partial projection/);
    assert.doesNotMatch(html,/Betting threshold: /);
  }
});

test('threshold-only and anytime-TD observations are not projected means',()=>{
  const p={...base,sportsbook:[{stat:'rush_yd',status:'partial',freshness:'current',
    expected:null,consensusLine:87.4,bookmakerCount:2}],
    touchdowns:[{probability:.665,at:'2026-12-05T03:00:00Z'}]};
  const html=renderPlayerMarketProfiles({profiles:[p]},esc);
  assert.match(html,/Unavailable/);
  assert.match(html,/Betting threshold: Rush yds 87\.4/);
  assert.match(html,/Kalshi contract probability/);
  assert.doesNotMatch(html,/87\.4 projected/);
});

test('a stale quote without a pregame capture names the stale state',()=>{
  const p={...base,sportsbook:[{stat:'rec',status:'unavailable',freshness:'stale',
    expected:null,consensusLine:3.5,bookmakerCount:2}]};
  const html=renderPlayerMarketProfiles({profiles:[p]},esc);
  assert.match(html,/Market data stale/);
  assert.match(html,/Stale betting threshold/);
  assert.doesNotMatch(html,/projected receptions/);
});
