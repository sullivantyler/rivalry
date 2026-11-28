# RIVALRY analytics update

The main navigation adds Current Teams, Draft Intelligence, Boom Tracker and NFL Market Intelligence. Weekly Scenarios appears first on its page, with the existing historical counterfactual tools below it.

- Boom Tracker uses Sleeper player scores and starting slots. Player events, distinct weeks and scored-week coverage are reported independently.
- Draft Intelligence measures weekly positional VORP, compares nearby same-position picks in hindsight, and reports the actual points starters delivered to the manager who drafted them. Current Teams compares eligible lineups with the same league scoring history.
- Weekly Scenarios uses the real remaining schedule, fixed completed results, repeatable draws and conditional winner score pairs. Exact scores affect points-for tiebreaks. The simulator displays championship and seed distributions, plus differences against its unlocked baseline.
- Adaptive matchup forecasts select a recency weight on chronological score errors and expose the existing rolling matchup backtest. Player and scenario estimates reuse the score model.
- NFL Market Intelligence uses the nflverse regular-season NFL games archive. Implied team totals use the posted spread and game total. Win probabilities normalize paired moneylines to remove the overround.

Draft-day decision grades require dated pre-draft expectations and injury evidence. Market-assisted fantasy forecasts and validation require time-stamped player props and aligned pregame snapshots. The static deployment has no durable automated forecast ledger. Playoff results display Sleeper's bracket once the regular season is over. Division and median-match playoff formats, mathematical elimination proofs, and live bracket advancement odds are outside this release.

