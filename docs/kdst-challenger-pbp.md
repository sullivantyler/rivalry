# Priority 2B research: PBP-driven D/ST and kicker challengers

Branch: `research/kdst-challenger`. This is an offline research branch; it does not replace production V1 or change the deployed site.

## Reproduce the work

```text
node scripts/build-kdst-pbp-features.mjs
node scripts/evaluate-kdst-pbp.mjs
node scripts/evaluate-kdst-drive.mjs
node scripts/evaluate-kdst-kicker.mjs
```

The builder downloads public nflverse PBP releases for 2016–2026 and the schedules release. Raw CSVs stay under ignored `work/`; the compact, inspectable source artifact is `data/kdst-research/pbp-team-games.json`. Metric reports are in `reports/`.

The extract contains **470,006** regular-season PBP rows, **5,666** team-game rows, **62,856** drives, **6,947** team-game QB rows, **24,214** FG/PAT attempts, **11,095** player-attributed FG attempts, **13,119** player-attributed PAT attempts, and **2,562** joined Sleeper D/ST label rows from 2022–2026. The D/ST PBP outcomes themselves provide earlier-fold sack and interception labels. Among the FG attempts, **197 blocked kicks** are excluded from kicker make-probability scoring; **10,898** made/missed attempts have a GSIS kicker ID and distance, spanning 111 identifiers.

## Feature and leakage controls

Each team-game row records offense plays/dropbacks, sack and turnover events, EPA/play, success rate, drive count/outcomes, opponent-40/30/20 reach counts, fourth-down go/FG/punt/conversion counts, field-goal distances, and available QB dropback/pass/sack/interception/touchdown counts. Each also joins schedule date, kickoff, venue, roof/surface and available schedule weather/market fields. The quoted schedule line has no reliable original timestamp, and weather fields are not archived pregame forecasts; both are retained only as provenance and are explicitly excluded from forecasts. Injuries, historical active status, and point-in-time depth charts are unavailable across the full training period, so they are excluded.

For the D/ST and FG-opportunity evaluations, training is expanding/rolling-origin and target-week results are excluded from features. The D/ST component candidate is standardized ridge regression (lambda 1, intercept unpenalized) refit within each season fold. Team FG attempts are a separate nonnegative ridge candidate using prior team/opponent drive, field-position-reach and FG/TD-rate summaries. Kicker makes are evaluated separately by kick distance; a distance-only baseline is compared with distance-specific empirical-Bayes shrinkage using a method-of-moments prior concentration and only prior-season/prior-week attempts. Blocked kicks are not called kicker misses. No predictor uses target-game weather or schedule closing lines.

## Results

All methods are compared over the same eligible game or kick cases. The full RMSE, bias, Brier score, log loss, calibration and counts are in the three JSON reports.

| Fold | Sack MAE: PBP / V1 / mean | INT MAE: PBP / V1 / mean | Team FG attempt MAE: PBP / V1 / mean | Kicker Brier: distance / EB |
|---|---|---|---|---|
| 2023 | 1.455 / 1.474 / 1.475 | 0.725 / 0.728 / 0.726 | 1.040 / 1.041 / 1.038 | 0.0995 / 0.1003 |
| 2024 | 1.411 / 1.416 / 1.416 | 0.728 / 0.730 / 0.729 | 1.001 / 1.011 / 1.005 | 0.1109 / 0.1113 |
| 2025 | 1.454 / 1.443 / 1.437 | 0.695 / 0.697 / 0.696 | 0.984 / 0.981 / 0.982 | 0.1013 / 0.1017 |
| 2026 | 1.391 / 1.395 / 1.399 | 0.684 / 0.686 / 0.683 | 0.999 / 0.993 / 0.994 | 0.1039 / 0.1061 |

The PBP sack/INT candidate is only slightly different from the incumbent and loses to simple means in some folds. Team FG-attempt opportunity is similarly close; the PBP candidate is not consistently better. Individual kicker empirical-Bayes adjustment had worse Brier score than the distance-only model in all four folds (and also worse log loss); the shrinkage result should not be used. No candidate meets a promotion standard, so production V1 remains the champion.

The 2025–2026 seasons were already examined during V1 development and are not untouched holdouts. These are diagnostics, not a claim of generalizable model improvement. Reserve a future prospective period and archive all inputs before kickoff before making a promotion decision.

## Remaining Priority 2B scope

This branch now contains a descriptive fourth-down decision challenger, market/weather ablations and prospective input archival in addition to the prior D/ST and kicker experiments. It is **not a full production model**: no drive-chain model jointly predicts scoring-range entry, stall, touchdown, FG decision, attempt distance and fantasy points; no individual kicker active-status inference, PAT model, league-scored kicker forecast, uncertainty calibration, decision-value analysis or production grading is included. Current depth-chart rank is not proof of an active kicker. No new challenger is connected to production; retain V1 until prospective validation supports a change.

## Market and weather ablations (closing-line / observed-weather only)

The follow-on comparison is reproduced by `node scripts/evaluate-kdst-market-weather.mjs`; the result is `reports/kdst-market-weather-walkforward.json`. It covers 2,020 defense-team games in the 2023–2026 folds. Forecast target is opponent points allowed, not full fantasy D/ST points. The direct closing-implied opponent score achieved pooled MAE **7.12** points (RMSE **8.84**), versus V1's **7.74** (RMSE **9.70**) and the expanding mean's **7.77** (RMSE **9.75**). A rolling ridge model combining closing implied score, spread, total, home/away and prior team scoring features achieved MAE **7.12** (RMSE **8.86**). This is a meaningful close-line retrospective gain on this sample, but not evidence for early-week prediction or an untouched holdout: nflverse explicitly labels these fields as closing spread/total, and 2025–2026 were previously examined. Do not report this as a deployable early forecast or promote it without timestamped pregame feeds.

The observed-weather experiment predicts offensive pass EPA/dropback and tests wind, temperature, precipitation text tags, roof and interactions with prior passing efficiency on the same **1,812** matched cases. Adding observed conditions changed pooled MAE from **0.18747** to **0.18736** and RMSE from **0.23809** to **0.23755**, a negligible retrospective gain that varied by season and uses game-time conditions. It is hindsight-only, not usable pregame weather input. Four kick-weather folds cover 3,769 attempts. Adding observed weather and distance interactions worsened pooled Brier from **0.10396** to **0.10440** and log loss from **0.33796** to **0.33877**. Only 2 of 5,666 games have a parsed gust observation (4 kick attempts); gust effect is unestimable. Rain/snow labels come from text descriptions, not measured precipitation totals. Full details and samples are in `reports/kdst-kicker-weather-walkforward.json`.

## Prospective input archive

The existing hourly Worker schedule now invokes a bounded pregame archive alongside the existing market capture: it stores each eligible Open-Meteo forecast in the existing D1 `forecast_archive` before kickoff, including source retrieval time, four hourly periods, game/venue identity and indoor/roof availability. An hourly lease and content-derived IDs prevent overlapping and duplicate rows; the weather endpoint's existing three-hour cache limits repeated provider fetches. It also archives the dated all-team kicker depth-chart artifact and daily nflverse official injury rows for teams/weeks with upcoming games. Injury snapshots contain only listed players; an empty list is explicitly not evidence of a healthy roster. The depth-chart record is kicker-only and explicitly is not proof of game-day activation. No database migration or new provider secret is needed. Existing market captures remain governed by their existing Odds API / PropLine configuration and are archived separately; the research code does not make public-view provider requests.

The capture code and regression tests are in this branch, but no new Worker production deployment or D1 records have been verified from this research branch. A sample successful scheduled run must be observed after merge/deployment before these inputs can count as prospective validation evidence. Market requests continue to use existing capture gates and quota protections; this change adds no public-page provider requests.

The free nflverse source documentation calls `spread_line` and `total_line` closing values and defines the positive spread sign as favoring the home team; it also describes schedule weather fields as game conditions, not forecast archives. See [nflfastR reference manual](https://nflverse.r-universe.dev/nflfastR/doc/manual.html).

## Fourth-down policy challenger

`node scripts/evaluate-kdst-fourth-down.mjs` evaluates 40,473 valid regular-season fourth-down decisions from 2016–2026, with 14,458 held-out decisions in 2023–2026. Outcome classes are the observed go, field-goal and punt choices. A chronological multinomial logistic model using situation alone had pooled log loss **0.42298** and multiclass Brier **0.08313**. Adding prior team and head-coach action rates reduced them to **0.41786 / 0.08206**. Adding a prior team field-goal make rate shrunk by distance reduced them to **0.39904 / 0.07917** on the same rows. This is a consistent retrospective improvement over situation alone, but it predicts observed coaching behavior; it does not estimate expected-points optimality or prove a better decision policy. Historical kicker evidence is team-level and is not game-day active confirmation. Closing market/weather, observed same-week conditions and same-week outcomes are excluded.

`node scripts/build-kdst-pbp-features.mjs` includes a bounded schedule fallback from cached PBP play rows when the separate schedules request is unavailable, keeping the historic dataset reproducible without inventing missing rows. The schedule close fields remain correctly labeled as retrospective closing lines.

## Defensive sack and interception factor ablation

The D/ST challenger now compares its prior dropback/sack-rate ridge baseline with an opponent-adjusted variant that adds opponent pass EPA, interception tendency, and aggregate prior quarterback sack/interception rates. Across the same 2,020 held-out team-games, the richer model lowered sack-count MAE from **1.431** to **1.427** and RMSE from **1.777** to **1.773**. The absolute change is small. Interception MAE moved from **0.7100** to **0.7114** and RMSE was essentially flat (**0.8690** to **0.8689**), so the added factors did not improve interceptions. It is not a reliable general improvement and remains research-only. The data does not identify a point-in-time starting QB for each matchup, and it lacks archived game-script forecasts; opponent team QB rates are a proxy and closing spreads remain excluded.

## Separate scoring-opportunity component challenger

`node scripts/evaluate-kdst-opportunity-components.mjs` evaluates five distinct outcomes using weekly expanding historical features: scoring-range entries (opponent 40), non-TD/non-FG drive endings after such an entry, touchdown drives, field-goal attempts, and mean kick distance conditional on a kick. Ridge and Poisson count models are compared with an expanding mean over the same chronological 2023–2026 cases. The four team-game count targets each have **2,020** held-out rows; conditional kick distance has **1,794** eligible team-games with attempts. It is not a linked drive simulator: predicted component counts are not summed into a kicker or D/ST fantasy score, and conditional attempt distance says nothing about whether a kicker is active.

| Target | Ridge MAE / RMSE | Poisson MAE / RMSE | Expanding-mean MAE / RMSE |
|---|---:|---:|---:|
| Scoring-range entries | 1.2195 / 1.5374 | 1.2194 / 1.5374 | 1.2224 / 1.5380 |
| Non-TD/non-FG range-drive endings | 1.3585 / 1.6548 | 1.3584 / 1.6542 | 1.3828 / 1.6811 |
| Touchdown drives from range | 1.1475 / 1.4200 | 1.1477 / 1.4201 | 1.1687 / 1.4353 |
| Field-goal attempts | 1.0056 / 1.3090 | 1.0060 / 1.3091 | 1.0060 / 1.3098 |
| Attempt distance, conditional on kick | 6.6937 / 8.2839 | n/a | 6.7304 / 8.3273 |

The apparent improvement over expanding means is small for range entries and FG attempts, and modest for drive-ending and TD counts; ridge and Poisson are essentially tied. Conditional attempt distance is also only modestly better. These are exploratory retrospective component metrics, not validated fantasy projections or promotion evidence. Ridge/Poisson output is evaluated per component; the architecture still needs a coherent sequence model that predicts possession/drive states, decisions, attempts and fantasy scoring jointly. No game-script market, archived forecast weather, or game-day kicker availability is used. The report records each target's exact fold metrics and test counts in `reports/kdst-opportunity-components-walkforward.json`.
