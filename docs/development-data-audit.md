# RIVALRY data and development tooling audit (2026-12-11)

## Current stack and decision

RIVALRY is a Node/Cloudflare Worker application. The D/ST and kicker research pipeline uses versioned nflverse team-weekly stats and schedule extracts, a small JavaScript model, a 2025 validation season, and a held-out 2026 test. Its current source extract has 1,281 completed regular-season games from 2022–2026. Sleeper supplies league scoring and ownership; market ingestion and D1 snapshots already exist elsewhere in the application. Keep the production Worker and its data path unchanged.

The most valuable immediate improvement was to enforce a **prior-week cutoff** inside the historical model. The old loop could admit another game from the target week based on file order. The model artifact and held-out results have been regenerated, and the model version changed so archived predictions remain distinguishable. This conservative weekly freeze sacrifices legitimate midweek updates for a clean, reproducible backtest.

## Source assessment

| Source | Useful coverage | Limits and release decision |
| --- | --- | --- |
| nflverse team weekly stats and schedules | Existing free game-level training set; team defense, field-goal distance buckets, PATs, scores, schedule context. | Data updates after games and can receive later stat corrections. Current final score is not exact Sleeper defensive points allowed. Attribute nflverse; use release-specific license notices. |
| nflverse play-by-play | 1999 onward; play-level EPA, drive situation, kick distance, kicker ID, scoring team, returns and defensive touchdowns. Best next source for exact D/ST scoring parity and kicker identity. | Large files; derive compact, versioned local extracts. Do not turn postgame EPA or corrections into pregame features. Review individual release license before redistribution. |
| nflreadpy | Python wrapper for nflverse play-by-play, weekly rosters, player/team stats, injuries, snap counts, depth charts and ID maps; returns Polars frames and has caching. | Adds a Python environment that this checkout does not currently have. Useful for an offline research notebook or ETL only after a measured need; not required by the Worker. Injury reports are snapshots of practice/status, not verified historical point-in-time availability for every prediction. |
| Sleeper public API | Actual league scoring, fantasy rosters and owners, player IDs, matchup scores. | League data is not a verified archive of NFL injury status or market prices. Kicker ownership alone does not prove who will kick. |
| The Odds API historical endpoints | Timestamped NFL featured markets since 2020 and additional markets, including player props, since May 2023. Can validate pregame spread/total features. | Historical data is on paid plans; no calls or purchases approved here. Coverage varies by bookmaker/market and event-level requests consume quota. Existing stored pregame snapshots are the free evidence already available to RIVALRY. |
| Existing PropLine and Kalshi snapshots | Existing market observations with capture times; potential pregame features when rules and identities match. | Coverage starts when capture started, not retroactively. Exchange contracts must not be silently treated as sportsbook quotes. Do not backfill after kickoff. |

The nflverse project states most release data is CC BY 4.0, while FTN charting is CC BY-SA 4.0. Do not assume one license covers every release. Avoid FTN charting in a private model until the share-alike implications have been reviewed. nflverse's nightly updates should be rechecked after midweek NFL stat corrections before grading.

## Tool choices

| Tool | Decision |
| --- | --- |
| Playwright MCP | Configured for Codex. Use it for 375/390/430px and desktop interaction checks of the draft D/ST page after the tool appears in a fresh session and a local or preview URL is reachable. Do not treat installation as a successful browser test. |
| Context7 | Installed in Codex for current package and framework documentation; optional research tool, no application dependency. |
| Cloudflare MCP | Registered and OAuth login completed. Use read-only deployment/build/log diagnostics first; no resource or production change is part of this audit. |
| DuckDB | Strong candidate for local, reproducible joins over multi-season play-by-play Parquet. MIT licensed. Add only when the compact JavaScript extract becomes burdensome. |
| Polars | Good for lazy cleaning and joins; already used internally by nflreadpy. MIT licensed. No immediate need for a second production data pipeline. |
| scikit-learn | Good first offline benchmark for ridge/Poisson/gradient boosting and chronological calibration. BSD licensed. Compare on identical rolling-origin folds and league scoring rules before promotion. |
| XGBoost and Optuna | Defer. More model complexity and search can overfit the small number of NFL team-games; only test after simpler models and fixed holdouts are stable. Never optimize on the final 2026 test. |

## Next D/ST and kicker experiments

1. Build an offline play-by-play-derived table of exact Sleeper D/ST points allowed and individual kicker attempts by distance, with game ID, player ID, source release and build timestamp. Validate it against completed Sleeper weeks before replacing the current approximation.
2. Add strictly pregame team efficiency and opponent opportunity features from earlier weeks only: offensive/defensive EPA, drives, pressure/sack rates and red-zone opportunities. Compare each feature family against the existing baseline on rolling season cutoffs. Reject features that do not improve held-out accuracy or calibration.
3. Resolve current kicker identity from verified roster/status data before presenting team kicking opportunity as an individual player projection. If identity is uncertain, show team opportunity only.
4. Use genuine timestamped pregame market totals/spreads only where archived before the relevant game. The current nflverse schedule closing lines must not enter historical pregame model evaluation.
5. Add exact scoring context to future immutable pregame snapshots, then grade same-case MAE, RMSE, bias, rank order and interval coverage. Preserve every model version and source timestamp.

## Shared research access

Keep a concise repo-local development guide and stable JSON schema for model artifacts first. A future read-only MCP server could expose source provenance, versioned forecasts, backtests and accuracy reports to ChatGPT, Codex and Claude Code. It should never expose secrets, bulk sportsbook archives or a write route. Build it only after the artifact schema and authorization boundary are stable; a server now would duplicate the existing files and APIs.

## Sources

- [nflverse project licensing](https://github.com/nflverse)
- [nflverse release catalog](https://github.com/nflverse/nflverse-data/releases)
- [nflverse update schedule](https://nflreadr.nflverse.com/articles/nflverse_data_schedule.html)
- [nflreadpy supported loaders](https://github.com/nflverse/nflreadpy/blob/main/README.md)
- [The Odds API historical coverage and paid-plan restriction](https://the-odds-api.com/historical-odds-data/)
- [DuckDB license](https://duckdb.org/faq)
- [Polars license](https://docs.pola.rs/)
- [scikit-learn license](https://scikit-learn.org/stable/index.html)
