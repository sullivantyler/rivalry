import test from 'node:test';
import assert from 'node:assert/strict';
import { activeJumpIndex, jumpItems, jumpPageFromHash, jumpSelector, publicPage, revealCurrentRoute, tableScrollHint } from '../dist/page-jumps.js';

test('long analytics pages receive stable, readable subsection links', () => {
  const items = jumpItems('roster', ['Roster strength', 'Lineup and depth', 'Drafted roster vs current roster']);
  assert.deepEqual(items, [
    { id: 'section-roster-1', label: 'Roster strength' },
    { id: 'section-roster-2', label: 'Lineup and depth' },
    { id: 'section-roster-3', label: 'Drafted vs current' },
  ]);
  assert.match(jumpSelector('roster'), /panel-head/);
});

test('short pages and repeated trade cards do not acquire noisy jump navigation', () => {
  assert.deepEqual(jumpItems('overview', ['Your team', 'This week', 'League standings']), []);
  assert.deepEqual(jumpItems('trades', Array(12).fill('Trade evidence')), []);
  assert.deepEqual(jumpItems('draft', ['Draft honors']), []);
});

test('two substantial player tools can be reached without scrolling through the table', () => {
  assert.deepEqual(jumpItems('players', ['The lineup desk', 'The player room']), [
    { id: 'section-players-1', label: 'Lineup desk' },
    { id: 'section-players-2', label: 'Player room' },
  ]);
});

test('selected mobile route is brought into the visible tab strip', () => {
  const active = { clientWidth: 90, getBoundingClientRect: () => ({ left: 310 }) };
  const nav = { clientWidth: 300, scrollWidth: 510, scrollLeft: 0,
    getBoundingClientRect: () => ({ left: 0 }), querySelector: () => active };
  revealCurrentRoute(nav);
  assert.equal(nav.scrollLeft, 205);
});

test('visible subsection follows the last heading above the sticky navigation', () => {
  assert.equal(activeJumpIndex([100, 650, 1300], 120), 0);
  assert.equal(activeJumpIndex([-400, 95, 740], 120), 1);
  assert.equal(activeJumpIndex([-1100, -300, 75], 120), 2);
});

test('direct section links identify only supported pages', () => {
  assert.equal(jumpPageFromHash('#section-draft-3'), null);
  assert.equal(jumpPageFromHash('#section-players-2'), 'players');
  assert.equal(jumpPageFromHash('#section-trades-3'), null);
  assert.equal(jumpPageFromHash('#section-draft-0'), null);
  assert.equal(jumpSelector('draft'), null);
  assert.equal(publicPage('draft'), 'roster');
  assert.equal(publicPage('boom'), 'boom');
});

test('table hint requires actual remaining horizontal overflow', () => {
  assert.equal(tableScrollHint(600, 620, 0), false);
  assert.equal(tableScrollHint(800, 620, 0), true);
  assert.equal(tableScrollHint(800, 620, 40), false);
});
