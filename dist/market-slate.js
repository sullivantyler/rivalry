// NFL slate helpers: game-day keys, "top/low total" flags, your-starter counts and the filter pills. Pure functions.
const DAY_ORDER = ["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"];
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const dayKey = (date) => (ISO_DAY.test(date ?? "") ? new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }) : "");

/* Game days present on the slate, in football-week order (Thursday first, Monday last). */
export const slateDays = (games) => DAY_ORDER.filter((d) => games.some((g) => dayKey(g.date) === d));

/* games must already be sorted by posted total, highest first. The two highest and two lowest totals get a flag. */
export function totalFlag(games, game) {
  if (game.total == null) return null;
  const rank = games.indexOf(game);
  if (rank < 0) return null;
  if (rank < 2) return "hi";
  if (games.length > 4 && rank >= games.length - 2) return "lo";
  return null;
}

export const starterCount = (players, rosterId) => players.filter((p) => p.rid === rosterId).length;

/* Filter pills (CSS-only radios). "My starters" appears only when the viewed team has starters this week. */
export function filterPills({ games, hasMine, esc }) {
  if (games.length <= 3) return "";
  const chip = (v, label, on) => '<label class="market-filter"><input type="radio" name="market-day" value="' + esc(v) + '"' + (on ? " checked" : "") + "><span>" + esc(label) + "</span></label>";
  return '<div class="market-filters" role="radiogroup" aria-label="Filter games">' + chip("all", "All games", true) + (hasMine ? chip("mine", "My starters", false) : "") + slateDays(games).map((d) => chip(d, d, false)).join("") + "</div>";
}
