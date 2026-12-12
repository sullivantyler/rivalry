import test from 'node:test';
import assert from 'node:assert/strict';
import { splitRooting, lowImpactLabel } from '../dist/rv-rooting.js';

test('strong preferences lead, biggest swing first', () => {
  const { lead, low } = splitRooting([
    { delta: 0.02, strong: false }, { delta: 0.2, strong: true }, { delta: 0.05, strong: true }, { delta: 0.01, strong: false },
  ]);
  assert.deepEqual(lead.map((x) => x.delta), [0.2, 0.05]);
  assert.deepEqual(low.map((x) => x.delta), [0.02, 0.01]);
});
test('handles empty and malformed input', () => {
  assert.deepEqual(splitRooting(undefined), { lead: [], low: [] });
  assert.deepEqual(splitRooting([null, { delta: NaN, strong: true }]), { lead: [], low: [] });
});
test('low impact label pluralises', () => {
  assert.equal(lowImpactLabel(1), '1 game barely moves this objective');
  assert.equal(lowImpactLabel(6), '6 games barely move this objective');
});
