# D/ST and Kicker Intelligence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Produce historically validated, league-aware weekly D/ST and kicker guidance, with playoff planning for remaining weeks.

**Architecture:** Build a compact, reproducible game-level nflverse dataset offline. Train chronological stat-level models and validate them against simple baselines before exposing projections. Score sampled stat outcomes under each Sleeper league's rules; keep unsupported scoring visible. The browser reads the versioned artifact and combines it with current league ownership.

**Tech Stack:** Node.js ESM, existing Cloudflare Worker and static frontend, Sleeper public API, nflverse CSV releases.

**Spec:** User-provided Priority #2 attachment, 2026-12-11.

## Global Constraints

- Historical inputs must precede each game; no future results in training features.
- Do not fabricate unavailable scoring categories, player availability, uncertainty, or backtest improvements.
- Preserve the current RIVALRY design and existing analytics.
- No high-volume D1 writes or paid feeds.

## Review Focus

- Missing or ambiguous team and kicker identities must yield unavailable projections.
- Incomplete scoring support must be labeled partial.
- Training and validation seasons must not overlap.
- In-progress games must not be treated as pregame predictions.
- League switching must clear ownership-specific recommendations.

### Task 1: Historical data and scoring foundation

- [ ] Write tests for game joining, completed-game filtering, stat extraction, and supported scoring.
- [ ] Download and compact multiple nflverse seasons with source metadata.
- [ ] Verify team and kicker coverage and scoring parity where Sleeper actuals exist.

### Task 2: Chronological model

- [ ] Write tests for pregame feature boundaries and deterministic training.
- [ ] Fit stat-level models with regularization, compare against rolling baselines on held-out seasons, and retain only supported models.
- [ ] Store model version, validation metrics, training cutoff, and distribution residuals.

### Task 3: Weekly and playoff decisions

- [ ] Write tests for scoring, uncertainty, week selection, roster ownership, and streaming optimization.
- [ ] Render weekly rankings and playoff plans with clear unavailable states.
- [ ] Verify desktop and mobile interactions with real Sleeper leagues.

### Task 4: Monitoring

- [ ] Archive bounded pregame predictions and grade them only after official results.
- [ ] Refit periodically and promote only after chronological validation improves.
- [ ] Run full tests, production build, and deployed browser verification before release.
