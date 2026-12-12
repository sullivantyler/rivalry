// Weekly bars for the player profile. Reads the game log the profile already renders, so it adds no data requests.

/* rows: [{week, opp, pts (number|null), status}] -> HTML string, or "" when fewer than two games were played. */
export function barsHtml(rows) {
  const played = rows.filter((r) => Number.isFinite(r.pts));
  if (played.length < 2) return "";
  const max = Math.max(...played.map((r) => r.pts), 1), avg = played.reduce((s, r) => s + r.pts, 0) / played.length;
  const bars = rows.map((r) => {
    const has = Number.isFinite(r.pts);
    const label = has ? `Week ${r.week}${r.opp && r.opp !== "—" ? " vs " + r.opp : ""}: ${r.pts.toFixed(1)} pts · ${r.status}` : `Week ${r.week}: ${r.status || "no game"}`;
    const cls = !has ? "off" : r.status === "Bench" ? "bench" : "on";
    return `<li class="${cls}" title="${label}" aria-label="${label}"><i style="height:${has ? Math.max(3, (Math.max(r.pts, 0) / max) * 100) : 0}%"></i><span>${r.week}</span></li>`;
  }).join("");
  return `<div class="rv-bars"><div class="rv-bars-head"><small class="rv-k">Week by week</small><span>${avg.toFixed(1)} avg over ${played.length} games · peak ${max.toFixed(1)}</span></div><div class="rv-bars-plot" style="--avg:${((Math.max(avg, 0) / max) * 100).toFixed(1)}"><ol>${bars}</ol><b class="rv-bars-avg" aria-hidden="true"></b></div></div>`;
}

/* Reads the profile's game-log table. Zero-point weeks are real games; "—" means no game. */
export function rowsFromTable(table) {
  return [...table.querySelectorAll("tbody tr")].map((tr) => {
    const c = [...tr.children].map((td) => td.textContent.trim());
    const pts = c[2] === "—" ? NaN : parseFloat(c[2]);
    return { week: c[0], opp: c[1], pts: Number.isFinite(pts) ? pts : null, status: c[3] };
  });
}

function sync(slot) {
  const table = slot.querySelector("table");
  if (!table || slot.querySelector(".rv-bars")) return;
  const html = barsHtml(rowsFromTable(table));
  if (html) slot.insertAdjacentHTML("afterbegin", html);
}

if (typeof document !== "undefined" && typeof MutationObserver !== "undefined") {
  new MutationObserver(() => {
    const slot = document.querySelector("#rv-logs-slot");
    if (slot) sync(slot);
  }).observe(document.documentElement, { childList: true, subtree: true });
}
