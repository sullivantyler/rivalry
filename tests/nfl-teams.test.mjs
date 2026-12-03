import test from 'node:test';
import assert from 'node:assert/strict';
import {teamIdentity} from '../dist/nfl-teams.js';
test('NFL abbreviations resolve to readable names and team logo URLs',()=>{
  assert.equal(teamIdentity('BUF').name,'Buffalo Bills');
  assert.match(teamIdentity('BUF').logo,/espncdn\.com\/i\/teamlogos\/nfl\/500\/buf\.png$/);
  assert.equal(teamIdentity('LA').name,'Los Angeles Rams');
  assert.equal(teamIdentity('JAX').name,'Jacksonville Jaguars');
  assert.equal(teamIdentity('UNKNOWN').logo,null);
});
