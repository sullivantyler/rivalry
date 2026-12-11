# D/ST and Kicker Intelligence: initial evidence and limits

## Data

The reproducible extract in `data/kdst-games.json` joins nflverse [team weekly stats](https://github.com/nflverse/nflverse-data/releases/tag/stats_team) with [game schedules](https://github.com/nflverse/nflverse-data/releases/tag/schedules) by game ID and both team IDs. The extract contains 1,281 completed regular-season games from 2022–2026 as of December 11, 2026. Missing stats stay null. `scripts/build-kdst-history.mjs` refreshes it. Upcoming schedules are stored separately from completed outcomes.

Each pregame feature uses only games already completed before the target game. The initial model uses an expanding league average, the team's recent four games, and the opponent's recently allowed value. It learns nonnegative blend weights in ten-percent increments from 2022–2024 games. It selects each statistic against an expanding league-average baseline on 2025 games; components that fail the baseline revert to it. Results from completed 2026 games are the final test. Spreads, implied totals, injuries, offensive-line data, personnel changes, and weather were audited as possible factors but are **not used** by this version because consistent pregame snapshots were unavailable for all training games.

The model predicts stat means, not player availability. Its range resamples **joint** 2025 team-game residuals, then scores the sampled stat outcomes using the imported league's Sleeper settings. The range is an empirical 10th–90th percentile estimate, not a calibrated guarantee. Kicker forecasts are for team kicking opportunity; Sleeper player identity does not prove who will kick. D/ST points allowed currently use the final opponent score, which can include opponent defense/special-teams points that Sleeper excludes. Yards allowed use gross opponent passing plus rushing yards. Unsupported special-teams fumble settings are labeled; the reported total is a supported-scoring subtotal.

## Out-of-sample results

**Feature cutoff:** Historical model features now use games from earlier NFL weeks only. This prevents file order from leaking same-week outcomes into a pregame prediction. Thursday results intentionally do not revise a Sunday forecast from that same week. The model artifact and scores below were regenerated with this cutoff.

The 2026 final test includes 388 team-games completed by the data capture. Stat MAE (model vs expanding-league baseline): sacks 1.382 vs 1.399, interceptions 0.686 vs 0.687, opponent points 7.951 vs 8.014, opponent gross yards 63.714 vs 64.892, PAT makes 1.144 vs 1.161. FG makes at 40–49 yards were 0.597 vs 0.597; the baseline is retained. On the 2026 sample-league scoring rules, a supported-scoring retrospective had D/ST MAE 5.54 vs 5.64 baseline and team kicking MAE 3.63 vs 3.63 baseline (388 team-games each). These **are not full Sleeper fantasy-point accuracy claims**. The ranking accuracy and percentile calibration requested in the specification have not yet been measured.

For direct scoring parity in the imported sample league's Weeks 1–11, kicker reconstruction matched 124/125 starter scores (MAE 0.008). D/ST subtotal differed from Sleeper by 0.581 points MAE across 130 starters. Weeks 12–13 in that snapshot contain zero player score rows inconsistent with completed team games and were excluded pending verification.

## Pregame snapshots and grading

`scripts/archive-kdst.mjs` wrote one immutable pregame capture with 96 team-game projections for 2026 Weeks 15–17 on December 11, 2026 before kickoff. The file records capture time, model version, source build time, game/team identities, and projected stats. It does **not** include league-specific scoring, so future fantasy-point grading must capture the league's scoring settings separately before kickoff. `scripts/grade-kdst.mjs` grades stat errors only after completed games are present and excludes captures at or after kickoff. The first report has 0 graded and 96 awaiting results; historical pregame predictions are not backfilled.

## Playoff strategies

The planner compares a single team held for all selected weeks, the best two-team rotation, and the best option each week. It maximizes the sum of the supported expected-score estimate. It shows league roster ownership but does not assume rostered units can be acquired, guarantee free-agent availability, or price the value of a bench spot. A future version needs confirmed starting kicker identities, better special-teams scoring parity, a waiver cost/bench model, and measured strategy lift before making stronger recommendations.

## Operations and continuation

Refresh data, train, archive before kickoff, then grade after final stats:

```text
node scripts/build-kdst-history.mjs
node scripts/train-kdst.mjs
node scripts/archive-kdst.mjs
node scripts/grade-kdst.mjs
node scripts/backtest-kdst-fantasy.mjs
```

Model promotion is gated by the 2025 baseline check for each stat. These steps are **not yet scheduled**. The current artifact covers the 2026 playoff weeks only; it must not be presented as a live model after those games begin. Before production release, run a real desktop/mobile browser review and confirm the UI under multiple imported leagues. Then add bounded scheduled refreshes, league-scoring pregame captures, official-result grading, percentile calibration, and a measured improvement gate for future retraining.
