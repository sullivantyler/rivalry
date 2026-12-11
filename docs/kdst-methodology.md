# D/ST and Kicker Intelligence: initial evidence and limits

## Data

The reproducible extract in `data/kdst-games.json` joins nflverse [team weekly stats](https://github.com/nflverse/nflverse-data/releases/tag/stats_team) with [game schedules](https://github.com/nflverse/nflverse-data/releases/tag/schedules) by game ID and both team IDs. The extract contains 1,281 completed regular-season games from 2022–2026 as of December 11, 2026. Missing stats stay null. `scripts/build-kdst-history.mjs` refreshes it. Upcoming schedules are stored separately from completed outcomes.

Each pregame feature uses only games already completed before the target game. The initial model uses an expanding league average, the team's recent four games, and the opponent's recently allowed value. It learns nonnegative blend weights in ten-percent increments from 2022–2024 games. It selects each statistic against an expanding league-average baseline on 2025 games; components that fail the baseline revert to it. Results from completed 2026 games are the final test. Spreads, implied totals, injuries, offensive-line data, personnel changes, and weather were audited as possible factors but are **not used** by this version because consistent pregame snapshots were unavailable for all training games.

The model predicts stat means, not player availability. Its range resamples **joint** 2025 team-game residuals, then scores the sampled stat outcomes using the imported league's Sleeper settings. The range is an empirical 10th–90th percentile estimate, not a calibrated guarantee. Kicker forecasts are for team kicking opportunity. A separate bounded [nflverse depth-chart release](https://github.com/nflverse/nflverse-data/releases/tag/depth_charts) supplies a dated rank-one placekicker for all 32 teams; it is displayed as roster evidence and marked older after 48 hours. Depth-chart rank does not confirm game-day active status or individual workload, and it does not convert the team forecast to an individual projection. D/ST points allowed currently use the final opponent score, which can include opponent defense/special-teams points that Sleeper excludes. Yards allowed use gross opponent passing plus rushing yards. Unsupported special-teams fumble settings are labeled; the reported total is a supported-scoring subtotal.

Fractional predicted opponent points/yards are rounded only when checking whether a scoring tier is covered; each residual-sampled integer outcome is scored in its actual tier. Missing source statistics now prevent a zero-valued ranking from being invented. Current-week Sleeper projected points are shown separately where the existing Sleeper feed supplies them; future-week Sleeper points are not inferred.

## Out-of-sample results

**Feature cutoff:** Historical model features now use games from earlier NFL weeks only. This prevents file order from leaking same-week outcomes into a pregame prediction. Thursday results intentionally do not revise a Sunday forecast from that same week. The model artifact and scores below were regenerated with this cutoff.

The 2026 final test includes 388 team-games completed by the data capture. Stat MAE (model vs expanding-league baseline): sacks 1.382 vs 1.399, interceptions 0.686 vs 0.687, opponent points 7.951 vs 8.014, opponent gross yards 63.714 vs 64.892, PAT makes 1.144 vs 1.161. FG makes at 40–49 yards were 0.597 vs 0.597; the baseline is retained. On the 2026 sample-league scoring rules, a supported-scoring retrospective had D/ST MAE 5.54 vs 5.64 baseline and team kicking MAE 3.63 vs 3.63 baseline (388 team-games each). These **are not full Sleeper fantasy-point accuracy claims**. The ranking accuracy and percentile calibration requested in the specification have not yet been measured.

For decision context on the same 2026 cases, defense forecasts ordered 56.7% of 5,450 non-tied within-week team pairs correctly; the top forecast averaged 9.32 supported actual points across 14 weeks versus 6.57 for the baseline's top forecast. Team kicking ordered 51.9% of 5,044 pairs correctly; its top option averaged 9.07 versus 7.93. Empirical 10th–90th intervals covered 81.7% of defense and 83.5% of team-kicking supported results (388 cases each). These top-choice differences are based on only 14 weeks and do not prove a reliable waiver advantage or calibrated individual-kicker predictions.

For direct scoring parity in the imported sample league's Weeks 1–11, kicker reconstruction matched 124/125 starter scores (MAE 0.008). D/ST subtotal differed from Sleeper by 0.581 points MAE across 130 starters. Weeks 12–13 in that snapshot contain zero player score rows inconsistent with completed team games and were excluded pending verification.

## Pregame snapshots and grading

`scripts/archive-kdst.mjs` wrote three immutable pregame captures on December 11, 2026: 96 original team-game projections for Weeks 15–17 and two 156-projection weekly-cutoff captures for eligible games in Weeks 14–18. The later captures preserve the earlier ones. Files record capture time, model version, source build time, game/team identities, and projected stats. They do **not** include league-specific scoring, so future fantasy-point grading must capture the league's scoring settings separately before kickoff. `scripts/grade-kdst.mjs` grades stat errors only after completed games are present and excludes captures at or after kickoff. The current report has 0 graded and 408 awaiting results; historical pregame predictions are not backfilled.

## Playoff strategies

The personalized planner compares the selected manager's current roster with adding one currently unrostered unit, and a single unrostered hold. It uses the league's playoff start and standard bracket length where available; custom ranges may extend outside those weeks. It offers expected, conservative and upside scoring views. Already-started games cannot enter current-week pickup comparisons, and a bye or missing forecast cannot fill a week. It shows the supported-score improvement before bench-spot cost; waiver priority, roster moves, future ownership and an exact bench opportunity cost are unavailable. Kicking is still a **team opportunity**, not a verified individual starter. A future version needs confirmed starting kicker identities, better special-teams scoring parity, a waiver cost/bench model, and measured strategy lift before making stronger recommendations.

## Operations and continuation

Refresh data, train, archive before kickoff, then grade after final stats:

```text
node scripts/build-kdst-history.mjs
node scripts/train-kdst.mjs
node scripts/archive-kdst.mjs
node scripts/grade-kdst.mjs
node scripts/backtest-kdst-fantasy.mjs
```

Model promotion is gated by the 2025 baseline check for each stat. The branch now contains a bounded GitHub Actions refresh workflow, scheduled three times daily. It fetches nflverse data and a 512-KB range containing the newest complete depth-chart snapshot, regenerates model and immutable team-stat archives only when game or schedule source data changes, grades completed team games, runs the test suite, and commits changed artifacts. This workflow has been exercised locally against the live nflverse releases, including a no-change game-data rerun, but has **not executed on GitHub** because it only becomes scheduled on the default branch after merge. Its first hosted run and automatic Cloudflare deployment still require verification. The artifact is a dated pregame snapshot, not a continuously updated live model. Before a full fantasy-point release, add league-scoring pregame captures, official-result scoring parity, verified game-day kicker availability and individual accuracy modeling, and a measured promotion gate for future retraining.
The browser UI rereads a newly published artifact at most once every 30 minutes while active and labels an artifact older than seven days. This is a frontend freshness check, not scheduled model training or capture. The current artifact contains only future games at its generation time (Week 14 remaining games through Week 18); default playoff planning follows the imported league's standard bracket weeks. Local Chrome desktop and 390px mobile checks covered the research page, week/filter controls and two different league rosters. iPhone Safari and a Cloudflare preview have not been tested. The draft branch must remain unmerged until the model/data limitations above are addressed or the product scope is explicitly narrowed.
