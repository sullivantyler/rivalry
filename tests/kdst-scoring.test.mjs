import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreKdst} from '../dist/kdst-scoring.js';
test('fractional projected opponent counts do not create gaps in tier coverage',()=>{
 const result=scoreKdst({pointsAllowed:27.4,yardsAllowed:399.6},{pts_allow_21_27:1,pts_allow_28_34:-1,yds_allow_350_399:1,yds_allow_400_449:-1},'DEF');
 assert.equal(result.status,'complete');
 assert.deepEqual(result.missing,[]);
});

test('custom kicker distance tiers and XP score from recorded stats',()=>{
  const result=scoreKdst({fg_made_40_49:2,pat_made:3},{fgm_40_49:4,xpm:1},'K');
  assert.equal(result.points,11);assert.equal(result.status,'complete');
});
test('missing positive-weight stat remains partial rather than zero',()=>{
  const result=scoreKdst({fg_made_40_49:0},{fgm_40_49:4,xpm:1},'K');
  assert.equal(result.points,0);assert.equal(result.status,'partial');assert.deepEqual(result.missing,['xpm']);
});
test('unsupported defense rules are exposed and points tiers score once',()=>{
  const result=scoreKdst({def_sacks:3,pointsAllowed:10},{sack:2,pts_allow_7_13:3,pts_allow_14_20:1,def_st_ff:1,fum_rec_td:6},'DEF');
  assert.equal(result.points,9);assert.equal(result.status,'partial');assert.deepEqual(result.unsupported,['def_st_ff','fum_rec_td']);
});
