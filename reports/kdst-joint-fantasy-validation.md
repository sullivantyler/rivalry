# Priority #2B: Joint D/ST and kicker challenger

## Latest corrective run (2026-12-12, model v4)

This section supersedes the earlier v3 results below where they differ. The simulator's field-goal evidence now distinguishes attempts caused by fourth-down decisions, scoring-range drive outcomes, and drives ending outside scoring range. It also estimates the non-scoring-range outcome mixture only from drives that did not enter the opponent 40. That fixed a structural route mismatch which had used scoring-range field-goal outcomes for all drives and substantially inflated kicker attempts.

The corrected chronological evaluation used 120 simulation draws and 1,476 team-games across the 2024, 2025 and available 2026 cohorts. On the currently available 2026 holdout (388 team-game cases), the joint D/ST forecast scored MAE 5.660, RMSE 7.123, bias -0.396, CRPS 4.053, 80% interval coverage 73.2% at mean width 14.56, and pairwise ranking accuracy 57.0%. V1 on the same cases scored MAE 5.734, RMSE 7.188, bias +0.145, CRPS 4.033, coverage 84.8% at width 19.68, and ranking accuracy 57.5%. This is a small point-error improvement, with worse CRPS, interval calibration, and ranking; it does not justify promotion.

For team kickers on the same 388 cases, the joint model scored MAE 3.669, RMSE 4.569, bias -0.459, CRPS 2.615, 80% coverage 84.5% at width 12.50, and ranking accuracy 51.7%. V1 scored MAE 3.640, RMSE 4.491, bias -0.336, CRPS 2.551, coverage 85.1% at width 12.22, and ranking accuracy 51.7%. The challenger remains slightly worse on point and distributional scores.

The adaptive, prior-week calibrated fallback on the 2026 cohort measured D/ST MAE 5.739, CRPS 4.043 and 80% coverage 82.7% (width 19.33); team-kicker MAE 3.646, CRPS 2.555 and coverage 81.4% (width 12.52). This is close to V1, but not a reliable improvement in this cohort, so weights remain gated to V1 whenever a positive chronological validation gain is not established. Pooled across all 1,476 cases, adaptive intervals covered 80.0% for D/ST (width 19.64) and 80.3% for team kickers (width 12.47). For the adaptive D/ST's other nominal intervals, coverage was 50.3% / 89.7% / 94.9% at 50% / 90% / 95%; kicker coverage was 49.9% / 90.1% / 94.8%. These calibration estimates use retrospective folds and are not prospective production validation.

The pooled kicker component audit (1,476 team-games) located the earlier +1.307 fantasy-point bias in drive outcome assignment. After correcting the route categories, predicted vs actual means are: drives 10.748 vs 10.748; scoring-range entries 7.856 vs 8.062; fourth downs 2.477 vs 2.690; FG attempts 2.058 vs 2.010; FG makes 1.809 vs 1.737; PAT attempts 2.205 vs 2.280; team-kicker points 8.315 vs 8.608. The original +1.307 bias is no longer present; the corrected pooled point bias is -0.293. FG-attempt source bias is +0.005 from fourth-down decisions, +0.051 from in-range drive endings, and -0.009 from out-of-range outcomes; the latter reflects very rare missed-FG drives. Every actual kick in this sample was classified. Residual errors remain, so this is diagnosis and correction of a structural error, not a validated promotion.

Training-window selection in `scripts/train-kdst.mjs` now derives the latest forecast season from the actual upcoming slate, validates on the prior completed season using only earlier seasons, and refits the final artifact through that completed season. Calibration residuals are generated from the pre-validation frozen model to avoid training leakage. Version identifiers record the expanding training cutoff. New current-season results can therefore enter the next eligible expanding fit after that season is complete.

The 2026 Week 14 run generated local pregame comparison records for the remaining slate, but none are production D1 captures. No timestamped sportsbook game markets were eligible; the live production quote endpoint returned HTTP 503 with `{"status":"unavailable","quotes":[]}`. The live Worker has a PropLine secret but no Odds API secret, and its configured scheduled `ODDS_CAPTURE_ENABLED` value is not `true`; PropLine supplies player props, not the paired spread/total game environment required by this model. There were 0 current market-assisted game forecasts. Weather/personnel archive helpers passed fixture tests. After a normal Wrangler OAuth refresh, the isolated `rivalry-kdst-research` Worker deployed successfully (version `a86d29c3-9ab7-4c0e-b547-868894295d3c`; `https://rivalry-kdst-research.tysullivan5ty.workers.dev`); its static homepage returns HTTP 200. Applying the schema to `rivalry-preview-db` is still blocked by Cloudflare's account-wide D1 daily row-read quota, so its D1-backed market API returns 503 and no actual D1 records are verified. The isolated Worker has no secrets and its Odds API/PropLine capture toggles are off. No production service was changed. The live market/weather/personnel-driven prediction refresh and autonomous train/validate/promote cycle are therefore not yet established in production.

## Result

The current research-only implementation is `kdst-joint-fantasy-drive-v4` on `research/kdst-challenger`; the earlier v3 numbers below are retained as historical comparison. It simulates each team's drives together, uses historical scoring-range and fourth-down behavior, simulates field-goal distance and conversion plus PATs, and scores the simulated outputs through the imported Sleeper scoring settings. D/ST scoring includes sacks, interceptions, fumbles, points allowed, yards allowed, and existing V1 component estimates for low-frequency defensive and special-teams outcomes.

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
