# Market data capture

RIVALRY keeps raw NFL market quotes separate from forecast calculations. The Odds API supplies available US sportsbook quotes, including FanDuel and DraftKings when that account and bookmaker have published a market. Quote rows preserve the provider event ID, teams, kickoff, bookmaker key and name, market key, player name when supplied, selection, line, decimal price, provider update time, and capture time. `sourceType` distinguishes bookmakers from exchanges. No player identity or game mapping is guessed from a name alone.

`GET /api/market-quotes?offset=0` reads timestamped D1 snapshots in pages of 1,000. Each quote is marked `current` only when its provider update time is within 15 minutes; otherwise it is `stale`. The response reports capture coverage, quota remaining if supplied by the provider, and an explicit partial or failure state. Historical observations remain in `forecast_archive` under `market-quote`; repeated identical provider observations have stable IDs. The endpoint never fetches a paid provider on a visitor request.

The full upcoming slate is discovered from `/events`, then available game odds and player markets are requested. Fetching stops when the provider reports fewer remaining credits than the next player-market request needs. A missing market or bookmaker remains missing; it is never filled with an estimate. The Odds API key is read only from the Worker secret `ODDS_API_KEY`.

The existing owner-authorized prop capture also follows the full slate and stores its raw quotes. Repeated manual captures are limited to one attempt per 15 minutes using D1 state, so repeated clicks do not repeatedly spend provider credits.

The hourly Worker Cron trigger refreshes the existing Kalshi snapshot/archive. It refreshes Odds API quotes only when the Worker has both `ODDS_API_KEY` and `ODDS_CAPTURE_ENABLED=true`. Successful Odds captures are limited to once per 24 hours; failed or partial captures can retry after 15 minutes. Enable automatic Odds capture only after checking the account's credits for the number of NFL games and player markets requested. FanDuel/DraftKings availability depends on that provider's coverage and subscription. No credential belongs in Git or public Worker variables.

Polymarket's documented Gamma sports and event APIs were reviewed. No Polymarket quotes are ingested in 5A: a reliable mapping from its NFL event, market type, outcomes, and executable order-book price to a specific NFL fixture has not been validated against live examples. Adding unverified event guesses would pollute the bookmaker/exchange archive.

The existing `/api/player-market-snapshot` Kalshi endpoint remains available. Fallback snapshots explicitly report `cached: true, stale: true`; their original observation times remain attached. Market Intelligence's existing calculations and interface are unchanged.
