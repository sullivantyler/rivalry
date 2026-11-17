# RIVALRY / Field Notes

November 17, 2026. This release includes the championship and deeper trade work documented in [Release 2](RELEASE-2.md), plus a researched visual and analytical upgrade. See [competitive research](COMPETITIVE-RESEARCH.md) for primary sources, premium-access boundaries and product decisions.

## Implemented

- An editorial identity: warm paper, ink navigation, vermilion accents, numbered navigation, compact statistical hierarchy, restrained surfaces, redesigned scorecards, responsive tables and mobile trade reports. All nine existing sections remain connected.
- Matchup center now includes next-week scoring estimates, two explicit models, readable evidence, rolling-origin backtests, Brier loss against a neutral baseline, probability calibration buckets and per-prediction CSV export.
- Player room now includes a lineup desk. CSV projections stay local and separate from actuals. Users map columns, identify their source and attest to scoring/season/week. Validation rejects unknown IDs, invalid values, duplicates, inconsistent rows and wrong weeks/seasons atomically. A supplied `season` column must match. Normalized exports preserve source, season and week.
- Legal starting-lineup optimization and single-week available add/drop comparisons use imported projections. Reserved and taxi players cannot occupy active lineup slots. Unknown coverage blocks an analysis instead of creating zero values. Computation runs in a worker.
- Hypothetical trades can use either observed recent production or an imported projection source. Both rosters receive before/after legal-lineup comparisons; changing evidence clears stale results. This is marginal lineup value, not a market-price or dynasty valuation.
- Championship simulation supports 4/6/8-team brackets, reseeding assumptions, one/two-week finals, advancement funnels, final-opponent distributions and inspectable sampled title paths. Completed trades have pre-trade fit, post-trade roster replay, depth coverage and explicit incomplete-evidence verdicts.

## What the forecasting experiment actually found

Evaluated on bundled completed regular-season weeks. Every test prediction uses only earlier weeks; testing begins in week 5. Lower Brier loss is better. Ties are half-win outcomes. Neutral baseline is 0.250 in these no-tie samples.

| Season | Matchups | Team score resampling | League residual pool |
|---|---:|---:|---:|
| 2023 | 40 | 0.234 | 0.239 |
| 2024 | 40 | 0.263 | 0.253 |
| 2025 | 60 | 0.236 | 0.232 |
| 2026 through week 9 | 30 | 0.245 | 0.262 |

Neither model wins consistently. Both fail to beat the neutral baseline in 2024. The interface reports this rather than selecting a winner on the same test data. These small, dependent samples do not establish future superiority. Team score history does not account for current injuries, starters, NFL opponents or roster changes. Championship odds use the original empirical score model, not the selectable matchup residual model.

## Verification

48 automated tests pass, including real source reconciliation, legal lineups, championship conservation, forecast symmetry/lookahead isolation, missing data, CSV season validation, IR/taxi exclusion and trade history continuity. Browser checks covered forecast model switching, championship reseeding/two-week finals, CSV file mapping/import, worker lineup output, projection-backed trades, stale-result clearing, and mobile overview/forecast/trade-detail widths. No browser console errors were observed during those checks. QA projections were labeled as test-only historical values and removed afterward; none ship as real projections.

## Deliberate limits and costs

No subscriptions, premium locks, paid APIs or external AI calls were added. This browser-native release adds no runtime service dependency; hosting, bandwidth and local storage remain operating resources, so free user access is not a promise of zero infrastructure cost.

There is no licensed automatic player projection feed. CSV imports are supplemental inputs, not a requirement for automatically available Sleeper data. Imported players must already be known in the player metadata; newly unknown IDs require a Sleeper refresh. Full player universe data coverage, automatic NFL weekly actuals, historical projection accuracy, FAAB bid prediction, dynasty pick valuation, injury-aware forecasts and exact clinching proofs remain unimplemented. nflverse licensing and availability were researched, but its data was not silently integrated without scoring and identifier validation. Cross-era historical totals remain unadjusted for scoring-rule changes.

The lineup desk models one week, not bench insurance, activation rules, transaction deadlines or future value. Trade experiments are not trade submissions. Projection CSVs are limited to 2 MB to protect browser memory; no commercial usage cap is imposed. Explicit source labels and season/scoring attestation cannot verify the truth of a user's projection source.

Review fixes: reject conflicting CSV season metadata; require explicit source/season/scoring attestation; clear trade results when evidence changes. Additional verification excludes reserve/taxi players from projected active lineups.
