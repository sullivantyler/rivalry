# RIVALRY

Latest release: [Field Notes — redesigned interface, forecast report cards, projection imports and roster decisions](RELEASE-3.md). [Competitive research and sources](COMPETITIVE-RESEARCH.md). Release 3 includes the championship and trade improvements below.

**Release 2 is implemented.** See [RELEASE-2.md](RELEASE-2.md) for the championship engine, completed-trade analysis, rebuilt power rankings, sources, and current limitations. The overview below documents the foundation; where release-specific behavior differs, RELEASE-2.md is authoritative.

A working, read-only Sleeper intelligence application. Dark editorial interface, responsive navigation, transparent statistical models, and four real imported seasons for league `1388739529300529152`.

## Run

Requires Node.js 22 or later. No runtime dependencies or build step.

```sh
npm start
# http://127.0.0.1:4173
npm test
```

Serve `dist/` over HTTP; ES modules and simulation workers do not work by opening index.html directly from the filesystem. The Sites manifest is in `.openai/hosting.json`.

## Implemented

- League import by numeric ID, read-only browser API requests, retries and timeouts, manual refresh and five-minute visible-page refresh, original retrieval timestamps on failure.
- Nine interconnected sections: league pulse, standings, manager DNA, matchup center, scenario lab, rivalry atlas, trade ledger, time machine, and player room.
- Observed standings, all-play, expected wins, median results, schedule luck, scoring, recent form, and a documented performance rating. Rewind through completed weeks.
- Manager score trajectories, descriptive scoring fingerprints, current roster, legal-lineup hindsight and links to matchup receipts.
- Schedule multiverse: exact original weekly scores against another manager's historical opponents, with explicit self-opponent substitution.
- Butterfly effect: interactive point-swing sensitivity and links to the matchups that would change.
- Reproducible 3,000-path regular-season Monte Carlo bootstrap in a Web Worker. Real remaining opponents; multiweek outcome locks; baseline deltas; playoff qualification, first place, six-team-format byes, seed distributions, expected wins, qualification-by-final-record samples.
- Personalized next-week rooting guide from paired 1,500-path winner interventions. Results distinguish model uncertainty from exact possibilities.
- Empirical matchup baseline with win/tie frequencies, close-game and blowout frequencies. Individual starter and bench box scores.
- Interactive head-to-head relationship matrix and matchup-level receipts.
- Completed trade ledger, players, draft picks, FAAB, search, and post-trade observed starting usage. FAAB receives no grading value.
- Roster-fit exchange experiment: compare optimal legal lineups before/after hypothetical player exchanges using recent observed roster-week production. Multi-asset selection; no trade submission.
- Player search, historical roster-week production, volatility, starts, current owner and current availability labels.
- Four real seasons (2023–2026), 52 completed trades in bundled source snapshots, career records joined by owner ID, bracket-verified titles, weekly chronicle, record shelf, and browser-local saved moments.
- CSV standings export, metric explanations, source health panel, responsive tables, keyboard controls, native modal focus handling, reduced-motion support.

## Important limits

This is a substantial working release, not completion of every requirement in the original expansive brief.

- Simulation is an empirical baseline, not a player-projection model. It omits injuries, roster changes and score correlations. Release 2 adds championship brackets with explicit format assumptions and wins/points-for/points-against/seeded-lottery seeding. Unsupported divisions and extra-median formats disable simulation.
- Sampled 0% or 100% is not mathematical elimination or a clinch. Championship probabilities are implemented; exact outcome enumeration and guaranteed qualifying thresholds remain unimplemented.
- Historical pregame projections, historical injury timing, supplemental NFL schedules, projection accuracy, predictive roster rankings, replacement-level player values, and injury/bye planning remain unimplemented.
- Release 2 adds pre-trade historical-production fit and bounded weekly asset-reversal counterfactuals, with verdicts and coverage. These are not causal grades or market appraisals. The separate roster-fit tool uses current rosters and historical averages, not a prediction or validation of a legal transaction.
- Unknown player eligibility or missing points disables lineup optimization for the affected roster. Player position metadata is the retrieved player snapshot; historic eligibility changes are not independently reconstructed.
- Averages in the player room are per recorded roster-week, retaining zeros. They are not healthy per-game averages.
- Initial snapshots are timestamped real data, not live data. They are refreshed in the open browser, not by a backend job. There is no server-side data store, authentication beyond Sites access, shared bookmarks, or account-based preferences.
- History for the supplied league is bundled. Other leagues can discover linked seasons and import them on demand. Career aggregates cover loaded seasons only. Changing team ownership within a season cannot be fully reconstructed from the current roster owner field.
- Core data import now reads weeks 1–18. Nonstandard schedules and unsupported formats remain explicitly limited; recorded completed boundaries are respected.
- Raw career points are not normalized for changes in scoring rules or league size.

## Architecture

`dist/analytics.js` contains pure calculations and legal lineup assignment using a bitmask dynamic program. `dist/api.js` isolates Sleeper fetching and completed-week handling. `dist/simulation-worker.js` runs reproducible simulation and rooting experiments outside the UI thread. `dist/roster-lab.js` handles hypothetical roster exchanges. `dist/app.js` renders routes and manages interactions. Styling is layered: five legacy stylesheets (`courtside`, `reference`, `polish`, `premium`, `rivalry-ui`) followed by the current `rv-*` sheets (`rv-tokens`, `rv-player-card`, `rv-home`, `rv-polish`, `rv-kdst`), all linked from `dist/index.html`. See `DESIGN_SYSTEM.md` section 0 for what each does. Page logic that needs unit tests lives in small pure modules (`market-slate.js`, `player-rows.js`, `rv-bars.js`, `actual-ppg.js`).

This uses browser-native modules rather than a framework dependency chain. Data attributes connect real interactions. API-sourced text is HTML escaped. CSV export quotes fields and guards spreadsheet formulas. Preferences are stored locally; no credentials are required for Sleeper reads.

## Data and verification

`capture.mjs` refreshes the initial league snapshot from Sleeper. `capture-history.mjs` follows previous-league links and writes historical snapshots. Run these deliberately when updating distributed data. The real-data test fixture currently asserts the nine completed weeks retrieved on November 16, 2026; update its expected counts when refreshing to a later boundary.

Automated tests cover ties, expected-win conservation, commissioner score overrides including zero, legal slots and duplicate-player avoidance, unavailable data, schedule self-opponents, seeded reproducibility, qualification conservation, empirical matchup outcomes, record buckets, and usable-lineup trade value. Integration assertions reconcile all 12 managers' points and records directly to the imported Sleeper totals and validate all 108 completed lineups.

Manual browser checks include desktop and 390px mobile layout, no document-level horizontal overflow, navigation, worker simulation results, rooting guide, archive/championship rendering, roster-fit calculations, and live refresh. Remaining untested requirements and limitations are listed above rather than represented as complete.

API reference: https://docs.sleeper.com/
