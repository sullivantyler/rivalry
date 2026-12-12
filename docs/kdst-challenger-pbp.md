# Priority 2B research branch: reproducible PBP and schedule challenger

Branch: `research/kdst-challenger`. This is an offline, non-production research slice. It does not replace or modify the validated production V1 artifact.

## Reproduction

Run `node scripts/build-kdst-pbp-features.mjs`, then `node scripts/evaluate-kdst-pbp.mjs`. The extractor downloads nflverse regular-season play-by-play releases for 2016–2026 and the schedules release. Raw PBP is temporary under ignored `work/`; compact aggregates are saved to `data/kdst-research/pbp-team-games.json`. The chronological comparison is `reports/kdst-pbp-walkforward.json`.

The dataset contains 470,006 regular-season PBP rows, 358,264 eligible plays with EPA, 216,269 dropbacks, 62,856 drives and 5,666 team-game rows. Schedule metadata joined for each PBP game, with kickoff, venue, roof/surface, and observed schedule weather/market fields when available. Sleeper actual D/ST labels joined on 2,562 team-game rows from 2022–2026. PBP outcomes supply sack and interception targets for earlier folds as well.

## Features and point-in-time limits

The compact data includes offense plays/dropbacks, sacks allowed, pass attempts, interceptions thrown, turnovers, EPA/play, success rate, drive counts and outcomes, fourth-down attempts/conversions, FG attempts/distances, and opponent dropbacks/sacks/interceptions. Schedule fields include date, kickoff, venue, roof/surface, neutral-site flag, observed weather fields and schedule line/total fields. Schedule market timestamp is explicitly null; historical market values and observed weather are excluded as predictive features because there is no verified pregame capture time or forecast archive. Injuries, active status and depth charts are not historically point-in-time complete and are excluded.

For each target game, rates use earlier seasons plus earlier weeks only; same-week results are excluded from features, including games played earlier that week. The candidate is standardized ridge regression (lambda 1, intercept unpenalized) with coefficients refit inside each chronological season fold. Features are expected opponent dropbacks, team prior sack/INT rate, and opponent offense prior sack/INT allowed rate. It estimates only component means; it is not a full drive simulation, full D/ST fantasy projection or individual kicker model.

## Walk-forward comparison

Each row below contains 544 team-games for 2023–2025 and 388 for the available 2026 season. All methods are compared on identical cases. MAE is sacks/game or interceptions/game. Full MAE/RMSE/bias and training counts are in the JSON report.

| Season | Component | Learned PBP MAE | V1 MAE | Expanding mean MAE |
|---|---|---:|---:|---:|
| 2023 | Sacks | 1.455 | 1.474 | 1.475 |
| 2023 | INT | 0.725 | 0.728 | 0.726 |
| 2024 | Sacks | 1.411 | 1.416 | 1.416 |
| 2024 | INT | 0.728 | 0.730 | 0.729 |
| 2025 | Sacks | 1.454 | 1.443 | 1.437 |
| 2025 | INT | 0.695 | 0.697 | 0.696 |
| 2026 | Sacks | 1.391 | 1.395 | 1.399 |
| 2026 | INT | 0.684 | 0.686 | 0.683 |

This candidate is not consistently better than V1 or the expanding mean. The 2025–2026 seasons were already examined during V1 development and are not untouched holdouts, so these are diagnostic results only. Do not promote the challenger. No model superiority claim is supported.

## Remaining Priority 2B work

This commit completes the bounded first implementation slice, not the whole advanced-model roadmap. The next work is (1) use PBP drive and field-position outcomes in a coherent, chronological environment model, (2) build individual kicker distance-band and conversion estimates from verified player-attributed attempts and dated starter evidence, and (3) predeclare a genuinely prospective evaluation period with archived point-in-time inputs and a same-case champion/challenger grading workflow. No new model was enabled in production; no deployment or production-data migration occurred.

