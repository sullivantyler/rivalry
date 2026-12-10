import test from 'node:test';
import assert from 'node:assert/strict';
import {rivalryHome} from '../dist/rivalry-home.js';

const team=(id,name,pf)=>({id,name,manager:name,wins:id,losses:0,ties:0,pf,expected:id-.3,ap:.6,players:id===1?['8155']:[],games:[]});
const teams=Array.from({length:8},(_,i)=>team(i+1,`Team ${i+1}`,1100+i*10));
const data={league:{name:'Real League',roster_positions:['RB']},rosters:[{roster_id:1,starters:['8155']}],players:{'8155':{full_name:'Breece Hall',position:'RB',team:'NYJ'}},weeks:[[{roster_id:1,matchup_id:4,starters:['8155'],players_points:{'8155':13.5},points:91},{roster_id:2,matchup_id:4,points:88}]],nflSchedule:{weeks:{1:['NYJ','MIA']}},transactions:[]};
const c={state:()=>({D:data,T:teams,selected:1,asOf:1,personalized:true,sampleMode:false}),completed:()=>1,pairs:rows=>[rows],avatar:t=>`<span class="avatar">${t.name}</span>`,record:t=>`${t.wins}–${t.losses}`,f:n=>Number(n).toFixed(1),pct:n=>`${Math.round(n*100)}%`,esc:s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'),player:id=>data.players[id]?.full_name||id};

test('production homepage uses imported starter scores and shows team logos behind portraits',()=>{
 const html=rivalryHome(c);
 assert.match(html,/Breece Hall/);
 assert.match(html,/13\.5/);
 assert.match(html,/Actual points/);
 assert.match(html,/rv-team-mark/);
 assert.match(html,/rv-player-cutout/);
 assert.match(html,/data-nfl-team="NYJ"/);
 assert.doesNotMatch(html,/data-team="NYJ"/);
 assert.equal((html.match(/class="rv-standing-row /g)||[]).length,6);
 assert.doesNotMatch(html,/Illustrative proj|Projected PPR/);
});

test('missing score remains unavailable rather than becoming a projection',()=>{
 const pending=structuredClone(data);pending.weeks[0][0].players_points={};pending.weeks[0][0].points=null;pending.weeks[0][1].points=null;
 const html=rivalryHome({...c,state:()=>({...c.state(),D:pending})});
 assert.match(html,/No verified score/);
 assert.match(html,/Final · scores unavailable/);
 assert.doesNotMatch(html,/>0\.0<\/b>/);
});
