import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {renderLeagueStarters} from '../dist/slate-starters.js';

const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const names={'421':'Stefon Diggs','999':'Taylor Example',BUF:'Buffalo Bills'};
const players={'421':{position:'WR',team:'NE'},'999':{position:'RB',team:'BUF'},BUF:{position:'DEF',team:'BUF'}};
const render=rows=>renderLeagueStarters(rows,players,id=>names[id],esc);

test('league starters retain player routes, Sleeper portraits and real owner labels',()=>{
  const html=render([{id:'421',manager:'seanjourey'},{id:'999',manager:'AReallyLongManagerUsernameThatNeedsToWrap'}]);
  assert.match(html,/class="slate-starter-grid"/);
  assert.match(html,/data-player="421"/);
  assert.match(html,/sleepercdn\.com\/content\/nfl\/players\/thumb\/421\.jpg/);
  assert.match(html,/Stefon Diggs<\/strong><small>Owned by<\/small><span class="slate-starter-owner">seanjourey/);
  assert.match(html,/AReallyLongManagerUsernameThatNeedsToWrap/);
  assert.equal((html.match(/data-player=/g)??[]).length,2);
});
test('team defense uses NFL logo and missing portraits retain initials',()=>{
  const html=render([{id:'BUF',manager:'manager'},{id:'999',manager:null}]);
  assert.match(html,/data-player="BUF"/);
  assert.match(html,/teamlogos\/nfl\/500\/buf\.png/);
  assert.doesNotMatch(html,/players\/thumb\/BUF/);
  assert.match(html,/class="slate-starter-portrait"><span>TE<\/span>/);
  assert.match(html,/Manager unavailable/);
});
test('untrusted names are escaped and empty lineups do not invent cards',()=>{
  assert.match(renderLeagueStarters([{id:'421',manager:'<script>'}],players,()=>'<Player>',esc),/&lt;Player&gt;/);
  assert.doesNotMatch(render([{id:'421',manager:'<script>'}]),/<script>/);
  assert.doesNotMatch(render([]),/data-player=/);
});
test('starter grid keeps two mobile columns and wraps long ownership labels',()=>{
  const css=readFileSync(new URL('../dist/polish.css',import.meta.url),'utf8');
  assert.match(css,/\.slate-starter-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css,/\.slate-starter-owner\{[^}]*overflow-wrap:anywhere/);
});
