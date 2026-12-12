import test from 'node:test';
import assert from 'node:assert/strict';
import { kdstTrainingWindows } from '../scripts/kdst-training-window.mjs';

const game = (season, week) => ({ season, week });

test('training windows expand through the most recently completed season', () => {
  const result = kdstTrainingWindows(
    [game(2023, 1), game(2024, 18), game(2025, 18), game(2026, 13)],
    [{ season: 2026, week: 14, final: false }],
  );
  assert.deepEqual(result, {
    forecastSeason: 2026,
    validationSeason: 2025,
    validationTrainThrough: 2024,
    finalTrainThrough: 2025,
  });
});

test('future forecast season never leaks into its validation window', () => {
  const history = [game(2024, 18), game(2025, 18), game(2026, 13)];
  const withFutureResults = [...history, game(2026, 14)];
  assert.deepEqual(
    kdstTrainingWindows(history, [{ season: 2026, final: false }]),
    kdstTrainingWindows(withFutureResults, [{ season: 2026, final: false }]),
  );
});

test('insufficient season history fails explicitly', () => {
  assert.throws(() => kdstTrainingWindows([game(2026, 1)], [{ season: 2026 }]), /Not enough completed historical seasons/);
});
