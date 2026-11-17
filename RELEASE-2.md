# RIVALRY · Deeper intelligence

This release adds championship simulation, a completed-trade analytical engine, rebuilt power evidence, and connected visual exploration to the existing nine-section product.

## Championship paths

Each of 3,000 reproducible paths finishes the regular season against actual remaining opponents, then runs a 4-, 6-, or 8-team championship bracket. Outputs include qualification, first place, six-team-format byes, seed distribution, expected wins, qualification by final record, semifinals, finals, and championships.

Title cards lead to each manager's advancement funnel, conditional final-opponent distribution, and an inspectable sampled winning bracket. Multiweek regular-season winner locks compare against an unlocked baseline. The personalized rooting guide optimizes playoff, bye, or title chances and flags differing objectives.

Standings ties use wins, points for, higher points against, then a seeded lottery. Playoff ties advance the higher seed. Reseeding and one/two-week final duration are explicitly editable **model assumptions**, not inferred from undocumented API enum values. Earlier rounds last one week. Models extending beyond NFL week 18 are rejected. During actual playoffs, rewind to the last regular-season week for a historical model; recorded champions remain in History.

Scores are independently resampled from completed team weeks. This is not a player-projection model and omits injuries, roster changes, player correlations and future NFL matchups. Sampled zero/100 percent does not prove elimination or clinching.

## Trade intelligence

Every completed trade has per-side evidence and verdicts, an asset receipt, and a bounded comparison window.

**Pre-trade fit:** start from the preceding weekly roster, apply completed same-week moves before the trade, and verify continuity. Use up to four earlier completed scoring weeks, requiring at least three observations for each traded player. Compare legal optimal lineups before/after. Uncovered non-traded players may be excluded equally from both scenarios, with their names disclosed. This historical production proxy is not an archived projection, fairness appraisal, or proof of good process.

**Retrospective outcome:** on each real post-trade weekly roster, reverse only the exchanged players and optimize both legal lineups using actual league-scored points. Exclude the trade week. Stop before any later imported transaction involving an exchanged asset. Missing scoring/eligibility or inconsistent ownership excludes the week rather than inventing a zero. Open a week to inspect both complete lineups.

**Depth:** remove each optimal starter one at a time and count whether a complete legal replacement lineup remains. Compare before/after coverage; do not treat this as injury probability.

Verdicts distinguish mutually beneficial replay, uneven benefit, mixed/minimal impact, insufficient evidence, and conflicting pre-trade versus retrospective signals. A ±1 point/week practical band defines “little change”; it is not statistical significance. Draft picks prevent a whole-trade valuation. Actual FAAB transfers are retained and receive zero grading value. Injury causation, market fairness, manager intent, and alternate future roster choices are not inferred.

The separate multi-player hypothetical exchange tool remains available; no transaction can be submitted to Sleeper.

## Power rankings and manager evidence

The arbitrary 70/30 blend is removed. Observed rating is season all-play percentage scaled to 100; recent form is separate. Paired resampling of whole league weeks produces an 80% rank-sensitivity band and outright-first frequency. Cards show weekly movement, top-quartile weeks, high-score losses, recent-form divergence, and 20th/80th percentile scoring bounds. Current and previous ranks use the same tie policy.

Profiles add high-score heartbreak receipts, five-point close-game records, below-median wins, and sustained above-middle scoring stretches. These overlapping observations are not summed into a misleading composite luck score.

## Integration and verification

New modules: `dist/championship.js`, `dist/trade-engine.js`, and `dist/power.js`. The existing Web Worker now computes title paths and objective-specific rooting interventions. Import supports weeks 1–18, and completed seasons honor their recorded scoring boundary.

Tests cover title-count/finalist conservation, bracket advancement, playoff ties, aggregate finals, points-against seeding, tied-rank movement, future-data exclusion from process estimates, same-week roster reconstruction, missing continuity, downstream asset censorship, and unvalued picks. Existing tests still reconcile all 12 managers and 108 real completed lineups to Sleeper.

## Still unavailable

Reliable historical pregame projections; historical injury timing; supplemental NFL schedule/injury feeds; player projection accuracy; injury-adjusted predictive roster strength; market/draft-pick valuation; exact elimination proofs; and causal no-trade histories. Division and extra-median formats retain explicit head-to-head-only labeling and disable the standard playoff model.

Historical eligibility uses the retrieved player database, not an independently archived eligibility feed. Ownership changes within a season are not fully recoverable. Snapshots remain timestamped, with refresh in the open browser, not an unattended backend. Preferences and bookmarks are device-local.

## Primary sources

- [Sleeper API](https://docs.sleeper.com/)
- [Standings and playoff tiebreakers](https://support.sleeper.com/en/articles/4238872-can-i-set-tiebreakers)
- [Playoff seeding](https://support.sleeper.com/en/articles/2203518-how-do-playoff-teams-get-determined)
