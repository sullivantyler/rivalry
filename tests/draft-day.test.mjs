import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { draftDayGrades } from '../dist/draft-day.js';
const read = name => JSON.parse(readFileSync(new URL('../dist/data/' + name, import.meta.url)));
test('archived grades use a prior published board and only players still available', () => {
  for (const filename of readdirSync(new URL('../dist/data/', import.meta.url)).filter(n => n.startsWith('draft-'))) {
    const snap = read(filename);
    const league = snap.season === '2026' ? read('initial.json') : read(snap.season === '2024' ? '1048236075111559168.json' : snap.season === '2025' ? '1180222623565312000.json' : '936650176406716416.json');
    const draft = league.drafts.find(d => d.draft_id === snap.draftId);
    const rows = draftDayGrades(snap, draft, snap.picks, league.rosters.length);
    assert.ok(rows.filter(r => r.grade).length > rows.length * .55);
    const taken = new Set(snap.picks.filter(p => p.is_keeper).map(p => p.player_id));
    for (const row of rows) {
      for (const alt of [row.same, row.best].filter(Boolean)) {
        assert.ok(!taken.has(alt.id));
        assert.notEqual(alt.id, row.pick.player_id);
      }
      taken.add(row.pick.player_id);
    }
    assert.deepEqual(draftDayGrades({...snap, published:new Date(draft.start_time).toISOString()}, draft, snap.picks, 12), []);
  }
});

