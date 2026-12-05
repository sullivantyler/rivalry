# Priority 4C: Week 13 full-slate projection audit

Audit began 2026-12-04 evening ET. The machine-readable snapshot is
[`priority-4c-summary.json`](priority-4c-summary.json); [`priority-4c-players.csv`](priority-4c-players.csv)
has one row for every player, including zero-market players, the first missing or
rejected step, status for all eight markets, and core/full projection status.
Run `node reports/priority-4c-audit.mjs` to refresh those files from public sources.

## Pool and game coverage

The independent pool is the Sleeper NFL directory's Active QB/RB/WR/TE players
assigned to one of the 14 Week 13 regular-season fixtures in nflverse, plus four
quoted players marked Inactive in Sleeper. The latter are included so every player
the existing market pipeline would consider is accounted for. The report's
market snapshot was captured at 03:01 UTC on December 5 and audited at 03:10 UTC.
This is a broad
team-assigned player pool, not a claim that every player is expected to play.
The 14 games have 637 pool players. KC at LA kicked off on December 3 before
4B's first capture; its 40 players have no genuine pregame 4B snapshot. PropLine
has the other 13 games, with 10 sportsbooks and 25,094 normalized paired
Over/Under quotes in the examined capture. Its coverage report records 565
unverified player outcomes (not 565 distinct players). DFS and exchanges do not
contribute to sportsbook consensus. All 767 derived stat-market rows reconcile
to players in this 637-player pool; none are omitted from the per-player CSV.

| Position | Pool | Complete full | Partial full | Unavailable | Complete core |
| --- | ---: | ---: | ---: | ---: | ---: |
| QB | 93 | 0 | 26 | 67 | 7 |
| RB | 139 | 0 | 60 | 79 | 24 |
| WR | 253 | 0 | 100 | 153 | 59 |
| TE | 152 | 0 | 63 | 89 | 25 |
| **All** | **637** | **0** | **249** | **388** | **115** |

Of 388 unavailable players, 344 have no matched sportsbook market, 40 belong to
the already kicked-off game, and four have matched props but Sleeper status
Inactive. The four were Romeo Doubs, Jalen McMillan, RJ Harvey, and Dyami Brown.
The capture path has been corrected to exclude their future observations.
Among 249 partial full projections, 115 have a complete comparable core
estimate; 134 lack at least one relevant priced statistic or bonus. All 249
remain full-league partial because this league has scoring rules outside the
market model. No missing component is treated as zero.

## Market estimates by position and statistic

Each cell is *usable estimated mean / total players at that position (percent)*.
A zero in a position where the stat is not normally relevant is descriptive,
not a defect. The CSV also identifies posted markets whose fit was rejected.

| Position | Pass yd | Pass TD | INT | Rush yd | Rush TD | Rec yd | Rec TD | Receptions |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| QB (93) | 25 (26.9%) | 24 (25.8%) | 25 (26.9%) | 7 (7.5%) | 25 (26.9%) | 0 | 0 | 0 |
| RB (139) | 0 | 0 | 0 | 34 (24.5%) | 56 (40.3%) | 29 (20.9%) | 39 (28.1%) | 44 (31.7%) |
| WR (253) | 0 | 0 | 0 | 0 | 0 | 67 (26.5%) | 100 (39.5%) | 79 (31.2%) |
| TE (152) | 0 | 0 | 0 | 0 | 0 | 26 (17.1%) | 61 (40.1%) | 41 (27.0%) |

At the 03:01 UTC PropLine capture, 682 of 767 derived stat-market rows had
estimated means; 85 had valid paired prices but failed the distribution fit:
45 receiving yards, 36 rushing yards, three receptions, and one passing TD.
No interception market with paired prices failed its fit: 25/25 had a mean.
Receptions: 164/167 had a mean (146 multi-threshold negative-binomial,
17 single-threshold assumption-based Poisson, one multi-threshold Poisson).
All 81 rushing TD and
200 receiving TD means came from single 0.5-line Poisson assumptions; the
24 accepted passing TD markets used multiple thresholds. Kalshi anytime TD
probability represents at least one touchdown and is *not* an expected TD
count or an input to fantasy points.

The public consensus deliberately omits the raw price ladders. Thus the first
visible failure for the 81 partial rows is the 5B distribution-fit check, but
this report does not claim a narrower residual/monotonicity diagnosis for
each row. Provider access worked at capture time. Other missing rows failed
earlier because no matched valid market was present. All market rows became
stale after 15 minutes, which explains blank UI estimates despite source
counts between hourly captures.

## Capture and grading evidence

At audit start the production D1 archive contained one league scoring context,
zero `market-player-prediction` rows, and zero `market-player-result` rows.
The first scheduled production capture failed because the handcrafted Worker
bundle omitted `teamIdentity`; the failure was recorded at 03:08:45 UTC. After
the bundle fix deployed, a normal scheduled invocation at 03:13:26 UTC wrote
227 genuine pregame predictions from the 03:01:01 UTC PropLine observation.
These cover 227 distinct players across the 13 upcoming games in one registered
Sleeper league. Saved rows include Sleeper player ID, nflverse game ID, kickoff,
market source times, model `market-consensus-4a-v1`, expected stats, core/full
status, and the league's scoring object. Bijan Robinson (Sleeper ID 9509) has
a real archived 4.202 reception mean for ATL–DET, observed before its
December 6 kickoff. At the actual 03:13 capture, the matching PropLine
reception ladder used four sportsbooks, with the latest included quote
observed at 02:58:58 UTC; no original bookmaker publication time was verified
for that row. This is a **pregame capture, not an accuracy result**.

A second invocation at 03:14:27 UTC wrote 161 weaker duplicate snapshots
after some quotes crossed the 15-minute freshness boundary. The archive now
contains 388 immutable rows for 227 unique players, all from the same provider
capture. The first 227 were not overwritten. A regression fix now suppresses
new rows for the same league, game, player, and source observation; it preserves
new league contexts and newer provider captures. The existing 161 duplicates
remain in the archive as historical records. The next production run must
verify the fix in the deployed Worker.

The production archive has 388 snapshots captured before kickoff, zero eligible
for grading yet, zero graded, zero excluded, and 388 awaiting official results.
No Week 13 game with a genuine 4B pregame snapshot had finished. A
real source-to-prediction-to-official-result example cannot be claimed until a
remaining game finishes and the grader writes its result. Partial captures
will contribute covered-stat errors; only complete core captures can enter
core fantasy-point MAE. Full league points remain unavailable while the seven
relevant scoring rules are unsupported. Baseline comparison requires the same
graded player cases. The previous Week 13 KC–LA game cannot be backfilled.

## Specific 4D work, ordered by affected coverage

1. **No listed sportsbook market:** 344 upcoming Active players have no
   matched market. Broader provider coverage may help, but backups and fringe
   players may remain without a projection.
2. **Hourly capture versus 15-minute quote freshness:** 249 currently
   projectable players lose their displayed estimates during most of each
   hour. Keep stale observations labeled as such or revise capture/freshness
   within the free provider quota; never relabel an old quote as live.
3. **Unsupported league scoring:** All 249 market-supported players lack
   complete full-league points; 118 do have complete core points. Seven
   relevant rules for Bijan are fumble loss, fumble recovery, recovered
   fumble TD, receiving two-point conversion, 40+ receiving TD, rushing
   two-point conversion, and 40+ rushing TD. Quantify and support only rules
   with defensible inputs, and continue labeling core separately from full.
4. **Incomplete core inputs:** 134 players with some market evidence lack a
   relevant priced mean or supported yardage-bonus distribution. Receiving
   yards (102 player profiles) and receptions (61) are the largest gaps;
   these counts overlap.
5. **Distribution fit rejection:** 85 stat-market rows
   have paired prices but no mean, primarily yards. Examine private price
   ladders and fit residuals before changing any safeguard.

The capture and accuracy storage queries had no `kind` index and D1 was near
its daily read budget. Migration `0001_archive_kind_created.sql` adds the
index; the same index was applied to production and verified in D1 Console.
