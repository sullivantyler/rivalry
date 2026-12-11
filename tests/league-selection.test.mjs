import test from 'node:test';
import assert from 'node:assert/strict';
import { leaguesForUsername } from '../dist/api.js';

test('username lookup resolves user and lists only their 2026 NFL leagues', async () => {
  const paths = [];
  const leagues = await leaguesForUsername(' footballfan ', async (path) => {
    paths.push(path);
    if (path === 'user/footballfan') return { user_id: '123' };
    return [{ league_id: '900', sport: 'nfl', name: 'Home league', season: '2026', total_rosters: 12, status: 'in_season' }, { league_id: '901', sport: 'nba' }];
  });
  assert.deepEqual(paths, ['user/footballfan', 'user/123/leagues/nfl/2026']);
  assert.deepEqual(leagues.map((league) => league.name), ['Home league']);
});

test('username lookup distinguishes missing users, empty leagues and failures', async () => {
  await assert.rejects(() => leaguesForUsername(' ', async () => null), /Enter a Sleeper username/);
  await assert.rejects(() => leaguesForUsername('missing', async () => null), /No Sleeper user/);
  assert.deepEqual(await leaguesForUsername('found', async (path) => path.startsWith('user/found') ? { user_id: '123' } : []), []);
  await assert.rejects(() => leaguesForUsername('error', async () => { throw Error('network'); }), /lookup is unavailable/);
});

test('username lookup reports which Sleeper user was found, so the app can stay on that manager', async () => {
  const leagues = await leaguesForUsername('footballfan', async (path) => path === 'user/footballfan'
    ? { user_id: 123, display_name: 'FootballFan' }
    : [{ league_id: '900', sport: 'nfl' }]);
  assert.deepEqual(leagues.user, { user_id: '123', name: 'FootballFan' });
  assert.equal(leagues.length, 1);
});
