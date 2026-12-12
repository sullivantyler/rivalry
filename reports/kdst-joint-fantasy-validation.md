# Priority #2B: Joint D/ST and kicker challenger

## Result

The end-to-end challenger is implemented as `kdst-joint-fantasy-drive-v3` on `research/kdst-challenger`. It simulates each team's drives together, uses historical scoring-range and fourth-down behavior, simulates field-goal distance and conversion plus PATs, and scores the simulated outputs through the imported Sleeper scoring settings. D/ST scoring includes sacks, interceptions, fumbles, points allowed, yards allowed, and existing V1 component estimates for low-frequency defensive and special-teams outcomes.

The walk-forward evaluation does **not** support replacing V1. D/ST has slightly lower MAE and RMSE, but worse CRPS, interval coverage, and pairwise ranking. Kicker projections remain worse than V1 on MAE, RMSE, and CRPS despite a sizable improvement from the fourth-down correction below. Outputs remain research-only.

## Walk-forward fantasy-point results

Predictions use data available before the target week; 2025 forecasts train through 2024, and 2026 forecasts train through 2025. All methods are graded on the same 932 complete team-game cases (544 from 2025; 388 from 2026). The “simple” comparator is the expanding historical component-mean baseline with the same prior-season residual bootstrap. Point error is fantasy points; bias is prediction minus actual. Lower is better except interval coverage, which should be near its nominal 80%.

| Target | Model | MAE | RMSE | Bias | CRPS | 80% interval coverage | Pairwise ranking accuracy |
|---|---|---:|---:|---:|---:|---:|---:|
| D/ST | Joint drive | 5.886 | 7.502 | -0.537 | 4.262 | 69.3% | 59.66% |
| D/ST | Existing V1 | 5.954 | 7.534 | -0.081 | 4.222 | 83.2% | 59.90% |
| D/ST | Simple baseline | 6.139 | 7.767 | -0.099 | 4.356 | 80.9% | 50.50% |
| Team kicker | Joint drive | 3.984 | 4.841 | +1.307 | 2.722 | 86.4% | 54.47% |
| Team kicker | Existing V1 | 3.745 | 4.643 | -0.063 | 2.620 | 83.8% | 51.43% |
| Team kicker | Simple baseline | 3.746 | 4.658 | -0.149 | 2.629 | 84.3% | 47.51% |

Weekly top-projection decision value (mean actual points of the top projected team; 32 evaluated position-weeks): D/ST joint 13.94 vs V1 12.55 vs simple 8.95; team kicker joint 9.81 vs V1 8.84 vs simple 7.69. This is a small cohort and a noisy selection metric, not evidence the joint model is reliably better. Individual kicker evaluation is conditional on the last kicker with a prior attributed kick because historical point-in-time starter identities are unavailable; its MAE is 4.342, RMSE 5.296, bias +1.813, CRPS 2.975, and 79.7% 80% interval coverage. It is not directly comparable to team-level V1.

### Historical closing-line sensitivity (not deployable validation)

Retrospective nflverse schedule closing spreads and totals were tested separately, with no historical timestamp or opening/current line. These values are hindsight-only and are **not** represented as archived pregame market forecasts. On the same 932 cases, closing-line D/ST MAE is 5.766 vs V1 5.954, but CRPS is 4.180 vs 4.222 and 80% coverage is only 71.4% vs 83.2%. Closing-line team-kicker MAE is 3.939 vs V1 3.745; CRPS is 2.703 vs 2.620. This does not justify using the closing-line variant operationally.

## Fourth-down correction

The initial simulation counted a fourth-down event anywhere on a drive that eventually entered scoring range, including events that happened before the offense reached the opponent's 40. Historical event-level data show this inflated in-range event rate from the correct approximately 31–32% of scoring-range drives to about 58–60%. The simulator now counts only fourth-down events whose actual `yardline100` is 40 or less, and uses in-range decisions for its in-range policy estimate. Missed field goals are also excluded from made field-goal drive outcomes. The regression test covers an outside-the-40 decision.

After the fix, team-kicker pooled MAE improved from 6.386 to 3.984 and bias from +5.702 to +1.307; it still does not beat V1. The full chronological evaluation was rerun after the correction.

## Week 14 research comparison

As of 2026-12-12 06:20 UTC (before the first Week 14 kickoff on Dec 13), the local runner generated 28 pre-kickoff comparison records for 14 games: 14 D/ST and 14 team/individual kicker records. They are saved in `kdst-week14-rankings.json` with capture time, pre-kickoff flag, model version, actual bundled Sleeper scoring settings, V1 comparison, source/availability labels, and simulation intervals. These are local research artifacts, **not** D1 archive rows or published recommendations. The bundled settings are for “2 in the Slot FFL” and are not asserted to be the visitor's selected league settings.

The research-only D/ST top five are CHI (11.41), CLE (10.52), LV (10.07), DET (9.86), SEA (9.77). Top individual-kicker experiment values are Chase McLaughlin (12.36), Cam Little (12.00), Spencer Shrader (11.83), Jason Sanders (11.34), and Cairo Santos (11.12). The individual kicker model still overpredicts on the backtest and these values should not be used as trusted recommendations.

## Prospective input and archive status

- The current production quote endpoint was unavailable in the research run (`HTTP 503` from the direct check; the script's later request failed with `ENOTFOUND`). Therefore **0** Week 14 games had eligible fresh paired timestamped sportsbook totals/spreads. Exchanges are excluded. No live sportsbook market effect is claimed.
- Historical closing lines are timestamp-null and were evaluated only as a distinct hindsight sensitivity.
- The scheduled input archive helper has tests for immutable pre-kickoff weather, date-stamped personnel, duplicate throttling, and no post-kickoff writes. No isolated Cloudflare deployment/D1 write was verified: Wrangler credentials were expired and the local Worker runtime could not reach the Cloudflare service. Consequently, no genuine Week 14 forecast or prospective input snapshot is claimed as persisted in D1; the 28 records above are local only.
- Historical observed weather is not substituted for pregame forecasts. A live pregame weather archive was unavailable in this run, so weather was not used in fantasy forecasts.
- Kicker names are taken from the dated nflverse depth chart captured 2026-12-11 17:01 UTC. A depth-chart listing is not proof of game-day active status.

## Artifacts and verification

- `scripts/kdst-joint-sim.mjs`: reusable market eligibility and joint fantasy simulator.
- `scripts/evaluate-kdst-joint-fantasy.mjs`: chronological V1/baseline/closing-line evaluation and Week 14 research report generator.
- `tests/kdst-joint-sim.test.mjs`: market timestamp/identity, reproducibility, no-future-leakage, in-range fourth-down, and missed-field-goal regression checks.
- `reports/kdst-joint-fantasy-walkforward.json`: full metrics and per-game records.
- `reports/kdst-week14-rankings.json`: Week 14 comparison output.
