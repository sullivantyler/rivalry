import test from 'node:test';
import assert from 'node:assert/strict';
import {premiumShell,premiumHome} from '../dist/premium-ui.js';

const escape = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const t=(id,name)=>({id,name,manager:name,owner_id:String(id),wins:3,losses:1,ties:0,pf:420,ap:.75,expected:2.8,players:['123']});
const data={league:{name:'Real League',season:'2026',league_id:'12345678901234567',settings:{},roster_positions:['RB']},rosters:[{roster_id:1,starters:['123']}],players:{123:{full_name:'Real Runner',position:'RB',team:'ATL'}},weeks:[[{roster_id:1,matchup_id:8,points:121.5,starters:['123'],players_points:{123:21.4}},{roster_id:2,matchup_id:8,points:115.2,starters:[],players_points:{}}]],transactions:[],nflSchedule:{weeks:{1:['ATL','DET']}},fetchedAt:'2026-12-01T00:00:00Z'};
function context(overrides={}){return {esc:escape,f:n=>Number(n).toFixed(1),pct:n=>`${(n*100).toFixed(1)}%`,avatar:team=>`<i>${team.name}</i>`,record:team=>`${team.wins}–${team.losses}`,player:id=>data.players[id]?.full_name||id,pairs:rows=>rows.length?[rows]:[],completed:overrides.completed||(()=>1),state:()=>({D:data,T:[t(1,'First'),t(2,'Second')],page:'overview',selected:1,asOf:1,busy:false,personalized:true,sampleMode:false,...overrides})};}
test('premium shell retains all working routes and read-only league controls',()=>{
 const html=premiumShell(context(),'<p>Existing analytics</p>');
 for(const route of ['overview','matchups','standings','lab','players','market','roster','trades','history'])assert.match(html,new RegExp(`data-page="${route}"`));
 assert.match(html,/data-action="import"/);assert.match(html,/id="asof"/);assert.match(html,/data-action="refresh"/);
 assert.match(html,/class="premium-week-group"/);
 assert.match(html,/Existing analytics/);assert.doesNotMatch(html,/data-page="draft"/);
});
test('home uses real scores and player points without inventing projections',()=>{
 const html=premiumHome(context());
 assert.match(html,/121\.5/);assert.match(html,/115\.2/);assert.match(html,/21\.4/);
 assert.match(html,/Real Runner/);assert.match(html,/Open Atlanta Falcons at Detroit Lions game details/);
 assert.doesNotMatch(html,/Projected 21\.4/);assert.doesNotMatch(html,/68%/);
});
test('missing player points remain unavailable while the starter stays visible',()=>{
 const d=structuredClone(data);delete d.weeks[0][0].players_points[123];
 const html=premiumHome(context({D:d}));
 assert.match(html,/Real Runner/);assert.match(html,/No verified score/);
});
test('NFL slate uses the flat team schedule returned by the import pipeline',()=>{
 const html=premiumHome(context());
 assert.match(html,/Open Atlanta Falcons at Detroit Lions game details/);
 assert.equal((html.match(/class="rv-market-card"/g)||[]).length,1);
});
test('scheduled score placeholders do not appear as played points',()=>{
 const d=structuredClone(data);
 d.weeks[0][0].points=0;d.weeks[0][1].points=0;
 d.weeks[0][0].players_points={123:0};
 const html=premiumHome(context({D:d,asOf:1,completed:()=>0}));
 assert.match(html,/Projection unavailable/);
 assert.doesNotMatch(html,/0\.0<\/b><span>Actual points/);
});


