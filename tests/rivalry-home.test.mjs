import test from 'node:test';
import assert from 'node:assert/strict';
import {rivalryHome,gameHasStarted} from '../dist/rivalry-home.js';

const team=(id,name,pf)=>({id,name,manager:name,wins:id,losses:0,ties:0,pf,expected:id-.3,ap:.6,players:id===1?['8155']:[],games:[]});
const teams=Array.from({length:8},(_,i)=>team(i+1,`Team ${i+1}`,1100+i*10));
const data={league:{name:'Real League',roster_positions:['RB']},rosters:[{roster_id:1,starters:['8155']}],players:{'8155':{full_name:'Breece Hall',position:'RB',team:'NYJ',espn_id:'1234567',number:20}},weeks:[[{roster_id:1,matchup_id:4,starters:['8155'],players_points:{'8155':13.5},points:91},{roster_id:2,matchup_id:4,points:88}]],nflSchedule:{weeks:{1:['NYJ','MIA']}},transactions:[]};
const c={state:()=>({D:data,T:teams,selected:1,asOf:1,personalized:true,sampleMode:false}),completed:()=>1,pairs:rows=>[rows],avatar:t=>`<span class="avatar">${t.name}</span>`,record:t=>`${t.wins}–${t.losses}`,f:n=>Number(n).toFixed(1),pct:n=>`${Math.round(n*100)}%`,esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'),player:id=>data.players[id]?.full_name||id};

test('production homepage uses imported starter scores and shows team logos behind portraits',()=>{
 const html=rivalryHome(c);
 assert.match(html,/Breece Hall/);
 assert.match(html,/13\.5/);
 assert.match(html,/>Points<\/em>/);
 assert.match(html,/rv-player-fallback.*onload="this\.parentElement\.querySelector/);
 assert.match(html,/rv-team-mark/);
 assert.match(html,/rv-player-cutout/);
 assert.match(html,/data-nfl-team="NYJ"/);
 assert.doesNotMatch(html,/data-team="NYJ"/);
 assert.equal((html.match(/class="rv-standing-row /g)||[]).length,8);
 assert.match(html,/rv-standing-head/);
 assert.doesNotMatch(html,/Illustrative proj|Projected PPR/);
});

test('roster shows actual bench players separately without counting reserves or bench points as starters',()=>{
 const league=structuredClone(data);
 league.rosters[0].players=['8155','9001','9002'];
 league.rosters[0].reserve=['9002'];
 league.players['9001']={full_name:'Bench Runner',position:'RB',team:'MIA'};
 league.players['9002']={full_name:'Reserve Runner',position:'RB',team:'BUF'};
 const html=rivalryHome({...c,state:()=>({...c.state(),D:league})});
 assert.match(html,/data-scroll-target="bench"/);
 assert.match(html,/rv-bench-badge">Bench/);
 assert.match(html,/Bench Runner/);
 assert.doesNotMatch(html,/Reserve Runner/);
 assert.match(html,/1 starter · 1 bench/);
 assert.equal((html.match(/class="rv-player-card/g)||[]).length,2);
});

test('missing score remains unavailable rather than becoming a projection',()=>{
 const pending=structuredClone(data);pending.weeks[0][0].players_points={};pending.weeks[0][0].points=null;pending.weeks[0][1].points=null;
 const html=rivalryHome({...c,state:()=>({...c.state(),D:pending})});
 assert.match(html,/No verified score/);
 assert.match(html,/Final · scores unavailable/);
 assert.doesNotMatch(html,/>0\.0<\/b>/);
});

test('selecting the latest completed week shows its actual results instead of the current slate',()=>{
 const historical=structuredClone(data);
 historical.league.season='2026';historical.state={season:'2026',week:14};
 historical.weeks=Array.from({length:13},()=>[]);historical.weeks[12]=data.weeks[0];
 const base={...c,completed:()=>13};
 const current=rivalryHome({...base,state:()=>({...c.state(),D:historical,asOf:13,homeWeekPinned:false})});
 const selected=rivalryHome({...base,state:()=>({...c.state(),D:historical,asOf:13,homeWeekPinned:true})});
 assert.match(current,/Your matchup · Week 14/);
 assert.match(selected,/Your matchup · Week 13/);
 assert.match(selected,/91\.0/);
 assert.match(selected,/13\.5/);
});

test('upcoming games display only valid league and week projections, including zero',()=>{
 const upcoming=structuredClone(data);upcoming.league.league_id='league-1';upcoming.league.season='2026';upcoming.state={season:'2026',week:2};
 upcoming.weeks.push([{roster_id:1,matchup_id:5,starters:['8155'],points:null},{roster_id:2,matchup_id:5,starters:[],points:null}]);
 const pack={league:'league-1',season:'2026',week:2,source:'Verified test source',points:{'8155':0}};
 const context={...c,state:()=>({...c.state(),D:upcoming,projectionPack:pack})};
 const html=rivalryHome(context);
 assert.match(html,/0\.0<\/b><em>Projected points/);
 assert.match(html,/Complete matchup projection unavailable/);
 assert.match(html,/Verified test source/);
 const wrongWeek=rivalryHome({...context,state:()=>({...context.state(),projectionPack:{...pack,week:3}})});
 assert.match(wrongWeek,/Projected points unavailable/);
 assert.doesNotMatch(wrongWeek,/Verified test source/);
});

test('Sleeper weekly player projections take priority and matchup totals use the same player values',()=>{
 const upcoming=structuredClone(data);upcoming.league.league_id='league-1';upcoming.league.season='2026';upcoming.state={season:'2026',week:2};
 upcoming.weeks.push([{roster_id:1,matchup_id:5,starters:['8155'],points:null},{roster_id:2,matchup_id:5,starters:[],points:null}]);
 const html=rivalryHome({...c,completed:()=>1,state:()=>({...c.state(),D:upcoming,sleeperPack:{season:2026,week:2,points:{'8155':18.4},label:'Sleeper PPR'},projectionPack:{league:'league-1',season:'2026',week:2,points:{'8155':5},source:'Imported'}})});
 assert.match(html,/18\.4<\/b><em>Projected points/);
 assert.match(html,/Sleeper PPR · one or more starters lack estimates/);
 assert.doesNotMatch(html,/5\.0<\/b><em>/);
 assert.match(html,/data-scroll-row="players"/);
 assert.match(html,/data-scroll-row="slate"/);
});
test('future kickoff keeps a player projection visible during an already-live NFL week',()=>{
 assert.equal(gameHasStarted({date:'2026-12-13',time:'13:00'},new Date('2026-12-10T22:00:00Z')),false);
 assert.equal(gameHasStarted({date:'2026-12-10',time:'20:15'},new Date('2026-12-11T02:00:00Z')),true);
});

test('real slate observations supply kickoff, totals, implied scores, and NFL feed',()=>{
 const live=structuredClone(data);live.state={season:'2026',week:1};live.league.season='2026';
 const marketGames=[{week:1,away:'NYJ',home:'MIA',date:'2026-12-13',time:'13:00',total:47.5,spread:2.5,awayTotal:22.5,homeTotal:25}];
 const html=rivalryHome({...c,state:()=>({...c.state(),D:live,marketGames})});
 assert.match(html,/Sun, Dec 13 · 1:00 PM ET/);
 assert.match(html,/Posted O\/U<\/small><b>47\.5/);
 assert.match(html,/NYJ <b>22\.5/);
 assert.match(html,/MIA <b>25\.0/);
 assert.match(html,/data-feed-kind="nfl"/);
 assert.match(html,/original posting time is unavailable/);
});

test('homepage labels the existing historical-score forecast separately from roster projections',()=>{
 const league=structuredClone(data);league.league.season='2026';league.state={season:'2026',week:5};
 league.weeks=Array.from({length:4},(_,i)=>[{roster_id:1,matchup_id:i+1,points:110+i*2},{roster_id:2,matchup_id:i+1,points:101+i}]);
 league.weeks.push([{roster_id:1,matchup_id:5,points:null,starters:['8155']},{roster_id:2,matchup_id:5,points:null}]);
 const html=rivalryHome({...c,completed:()=>4,state:()=>({...c.state(),D:league,asOf:4,forecastModel:'adaptive'})});
 assert.match(html,/Historical-score model/);
 assert.match(html,/score outlook from 4 prior weeks each/);
 assert.match(html,/Projected points unavailable/);
});
test('pregame matchup projections set tone while live scores do not reuse stale projections',()=>{
 const league=structuredClone(data);league.league.season='2026';league.state={season:'2026',week:2};
 league.rosters.push({roster_id:2,starters:['9000']});league.players['9000']={full_name:'Opponent Back',position:'RB',team:'MIA'};
 league.weeks.push([{roster_id:1,matchup_id:5,starters:['8155'],points:2.8},{roster_id:2,matchup_id:5,starters:['9000'],points:3.7}]);
 const base={...c,completed:()=>1,state:()=>({...c.state(),D:league,sleeperPack:{season:2026,week:2,label:'Sleeper PPR',points:{'8155':18.4,'9000':10.1}}})};
 const win=rivalryHome(base);
 assert.match(win,/data-projection-tone="unavailable"/);
 assert.match(win,/rv-matchup-score"><b[^>]*>2\.8<\/b><\/span><i>VS<\/i><span class="rv-matchup-score"><b[^>]*>3\.7<\/b>/);
 assert.match(win,/Live projection unavailable/);
 assert.doesNotMatch(win,/Pregame Sleeper PPR estimate · 18\.4–10\.1/);
 assert.doesNotMatch(win,/Projected lead \+8\.3 points|Projected points share:/);
 assert.doesNotMatch(win,/Proj\. 18\.4/);
 assert.doesNotMatch(win,/Historical-score chance/);
 const pregame=structuredClone(league);pregame.weeks[1].forEach(row=>row.points=null);
 const before=rivalryHome({...base,state:()=>({...base.state(),D:pregame})});
 assert.match(before,/data-projection-tone="ahead"/);
 assert.match(before,/18\.4<\/b><i>VS<\/i><b[^>]*>10\.1/);
 assert.doesNotMatch(before,/rv-matchup-score/);
 const close=rivalryHome({...base,state:()=>({...base.state(),D:pregame,sleeperPack:{season:2026,week:2,label:'Sleeper PPR',points:{'8155':12,'9000':10}}})});
 assert.match(close,/data-projection-tone="close"/);
 const behind=rivalryHome({...base,state:()=>({...base.state(),D:pregame,sleeperPack:{season:2026,week:2,label:'Sleeper PPR',points:{'8155':9,'9000':18}}})});
 assert.match(behind,/data-projection-tone="behind"/);
});

test('live matchup shows updated estimate above actual scores when NFL game states and points are fresh',()=>{
 const league=structuredClone(data);league.league.season='2026';league.state={season:'2026',week:2};league.fetchedAt=new Date().toISOString();
 league.players['9000']={full_name:'Opponent Back',position:'RB',team:'MIA'};
 league.weeks.push([{roster_id:1,matchup_id:5,starters:['8155'],players_points:{'8155':2.8},points:2.8},{roster_id:2,matchup_id:5,starters:['9000'],players_points:{'9000':0},points:0}]);
 const liveGames={fetchedAt:Date.now(),byTeam:{NYJ:{state:'in',elapsed:.5},MIA:{state:'pre'}}};
 const html=rivalryHome({...c,completed:()=>1,state:()=>({...c.state(),D:league,liveGames,sleeperPack:{season:2026,week:2,label:'Sleeper PPR',points:{'8155':18.4,'9000':10.1}}})});
 assert.match(html,/Proj\. 8\.8<\/small><b[^>]*>2\.8<\/b>/);
 assert.match(html,/Proj\. 10\.1<\/small><b[^>]*>0\.0<\/b>/);
 assert.doesNotMatch(html,/RIVALRY live estimate · Sleeper points \+ remaining-game projections/);
 assert.doesNotMatch(html,/18\.4<\/small>/);
});
test('the game browser includes the entire known slate',()=>{
 const league=structuredClone(data);league.state={season:'2026',week:1};league.league.season='2026';
 const marketGames=Array.from({length:8},(_,i)=>({week:1,away:['NYJ','MIA','BUF','KC','DET','GB','SF','LA'][i],home:'ATL',date:'2026-12-13',time:'13:00',total:40+i,spread:1,awayTotal:19+i,homeTotal:21}));
 const html=rivalryHome({...c,state:()=>({...c.state(),D:league,marketGames})});
 assert.equal((html.match(/class="rv-market-card"/g)||[]).length,8);
 assert.match(html,/8 games/);
});

test('homepage v2 layout: one scoreboard with labelled sources, roster switch, slate row, standings table below the slate, feed beside',()=>{
 const html=rivalryHome({...c,state:()=>({...c.state(),D:{...data,rosters:[{roster_id:1,starters:['8155'],players:['8155','9']}],players:{...data.players,'9':{full_name:'Bench Guy',position:'WR',team:'MIA'}}}})});
 assert.doesNotMatch(html,/rv-team-overview/);
 assert.match(html,/<dl class="rv-statstrip">/);
 assert.match(html,/Playoff odds <span class="rv-src model">Model<\/span>/);
 assert.match(html,/rv-src sleeper">Sleeper<\/span>/);
 assert.match(html,/data-roster-tab="starters" aria-pressed="true"/);
 assert.match(html,/data-roster-group="bench" hidden/);
 assert.match(html,/rv-src market">Market/);
 const at=name=>html.indexOf(name);
 assert.ok(at('class="rv-matchup')<at('class="rv-lineup')&&at('class="rv-lineup')<at('class="rv-slate')&&at('class="rv-slate')<at('class="rv-standings')&&at('class="rv-standings')<at('class="premium-feed rv-feed'));
 assert.equal((html.match(/<div/g)||[]).length,(html.match(/<\/div>/g)||[]).length);
});
