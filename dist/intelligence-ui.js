import { forecast, backtest } from "./forecast.js";
import { projectionPlan } from "./projections.js";
const num = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : "—");
const percent = (x) => num(x * 100, 0) + "%";
export function forecastView(data, through, model, esc, name, avatarFor = () => "") {
  const end = Math.min(
      through,
      (data.league.settings.playoff_week_start || 19) - 1,
    ),
    history = data.weeks.slice(0, end),
    test = backtest(history, model),
    comparisons = Object.fromEntries(['adaptive','empirical','pooled'].map(key=>[key,backtest(history,key)])),
    next = data.weeks[end] || [];
  const groups = new Map();
  for (const r of next)
    if (r.matchup_id != null) {
      const g = groups.get(r.matchup_id) || [];
      g.push(r);
      groups.set(r.matchup_id, g);
    }
  return `<section class="forecast-workbench"><div class="section-title"><div><span class="eyebrow">PREDICT / THEN VERIFY</span><h2>The next-week outlook</h2></div><label>Scoring model<select id="forecast-model"><option value="adaptive" ${model === "adaptive" ? "selected" : ""}>Adaptive scoring history</option><option value="empirical" ${model === "empirical" ? "selected" : ""}>Team score resampling</option><option value="pooled" ${model === "pooled" ? "selected" : ""}>League residual pool</option></select></label></div><p>Week ${end + 1} · Pre-week scoring estimate using completed weeks 1–${end}. Historical team scores only. No current roster, injury, bye, or player projection adjustment is made; these can materially change the outlook. A tie counts as half a win.</p><div class="forecast-grid">${
    [...groups.values()]
      .filter((g) => g.length === 2)
      .map(([a, b]) => {
        const f = forecast(history, a.roster_id, b.roster_id, model);
        return `<article class="forecast-card"><div class="eyebrow">W${end + 1} / MATCHUP ${a.matchup_id}</div><div class="rv-fc-teams"><span class="rv-fc-side">${avatarFor(a.roster_id)}<b>${esc(name(a.roster_id))}</b></span><i>VS</i><span class="rv-fc-side">${avatarFor(b.roster_id)}<b>${esc(name(b.roster_id))}</b></span></div>${f ? `<div class="forecast-odds"><strong>${percent(f.p)}</strong><span>win-equivalent chance</span><strong>${percent(1 - f.p)}</strong></div><div class="probability-track"><i style="width:${f.p * 100}%"></i></div><p>${Math.abs(f.p - 0.5) < 0.1 ? "Too close to favor strongly." : esc(name(f.p > 0.5 ? a.roster_id : b.roster_id)) + " has the scoring-history edge."} ${f.n} observations per team at minimum.</p><details><summary>Why this estimate?</summary><p>Estimated score centers: ${num(f.a)} vs ${num(f.b)} points. ${model === "adaptive" ? "Recent scores receive a modest minimum weight; longer histories may choose a larger weight through rolling score validation. Team scores are shrunk toward the league average." : model === "empirical" ? "Every observed score on one team is paired against every score on the other; this model assumes stable team scoring." : "Each team keeps its full-season average, with scoring deviations pooled from league teams."} Last-three averages: ${num(f.recentA)} vs ${num(f.recentB)}. Scoring volatility (standard deviation): ${num(f.volatilityA)} vs ${num(f.volatilityB)}. ${model === "adaptive" ? "Recent-score weight: " + percent(f.recency) + ". " : ""}Observed score-pair odds are pulled toward 50% according to the number of recorded weeks, because score pairs are not independent games. This is a historical-score estimate, not a current-player projection.</p></details>` : "<p>Four recorded weeks per team are required.</p>"}</article>`;
      })
      .join("") || "<p>No scheduled matchups available for the next week.</p>"
  }</div><details class="validation"><summary>Model report card · ${test.n} historical matchups</summary><div class="validation-summary"><div><span class="eyebrow">BRIER LOSS · LOWER IS BETTER</span><strong>${num(test.brier, 3)}</strong></div><div><span class="eyebrow">50/50 BASELINE</span><strong>${num(test.baseline, 3)}</strong></div><div><span class="eyebrow">PRIOR RECORD BASELINE</span><strong>${num(test.recordBaseline, 3)}</strong></div><p>${test.n ? (test.brier < test.baseline ? "This model beat the 50/50 baseline on these held-out matchups. Its result relative to the prior-record baseline and other models is shown below; this is not proof of future accuracy." : "This model has not beaten the 50/50 baseline here. Treat its directional signals cautiously.") : "More completed weeks are needed."} Testing starts in week 5; each forecast and prior-record baseline uses only earlier weeks. Model selection remains manual.</p></div><div class="table-wrap"><table><thead><tr><th>Model</th><th>Brier loss</th><th>Held-out matchups</th></tr></thead><tbody>${Object.entries(comparisons).map(([key,result])=>`<tr><td>${esc({adaptive:"Adaptive scoring history",empirical:"Team score resampling",pooled:"League residual pool"}[key])}</td><td>${num(result.brier,3)}</td><td>${result.n}</td></tr>`).join("")}</tbody></table></div><div class="table-wrap"><table><thead><tr><th>Probability bucket</th><th>Predicted avg</th><th>Actual win-equivalents</th><th>Matchups</th></tr></thead><tbody>${test.bins.map((b) => `<tr><td>${percent(b.lo)}–${percent(b.hi)}</td><td>${b.n ? percent(b.p) : "—"}</td><td>${b.n ? percent(b.actual) : "—"}</td><td>${b.n}</td></tr>`).join("")}</tbody></table></div><p>Small buckets are unstable; games in one week share conditions. This is a rolling historical check, not an independent confidence guarantee. Switch seasons to assess another scoring environment.</p><button class="text-button" data-action="export-forecast">Export every tested prediction ↓</button></details></section>`;
}
export function projectionView(data, pack, manager, esc, name, player) {
  const valid =
    pack &&
    pack.league === data.league.league_id &&
    pack.season === data.league.season &&
    Number(pack.week) === Number(data.league.settings?.last_scored_leg ?? 0) + 1;
  return `<section class="projection-desk"><div class="section-title"><div><span class="eyebrow">DECIDE / YOUR ROSTER</span><h2>The lineup desk</h2></div><button class="primary" data-action="projection-import">Import projections</button></div><p>Bring a weekly projection file you have permission to use. RIVALRY applies your league's legal lineup slots and evaluates available add/drop options. Sleeper results are synced automatically; imports are only for extra projection data.</p>${valid ? `<div class="source-strip"><span><strong>${esc(pack.source)}</strong> · ${esc(pack.season)} W${pack.week} · ${Object.keys(pack.points).length} players · imported ${esc(new Date(pack.at).toLocaleDateString())}</span><button data-action="projection-export">Export CSV</button><button data-action="projection-clear">Remove</button></div><p>Current roster snapshot, not historical ownership. Confirm the source uses this league's scoring. Imported projections are user estimates, not RIVALRY forecasts.</p><label>Manager<select id="projection-manager">${data.rosters.map((r) => `<option value="${r.roster_id}" ${Number(manager) === r.roster_id ? "selected" : ""}>${esc(name(r.roster_id))}</option>`).join("")}</select></label><button data-action="projection-run">Analyze lineup & available upgrades</button><div id="projection-result" aria-live="polite"></div>` : `<div class="empty-desk"><strong>Your inputs. A transparent decision.</strong><p>CSV columns: Sleeper player ID, projected fantasy points, NFL week. You map your own column names before validation. All data stays in this browser; there is no subscription or external AI request.</p><button data-action="projection-template">Download CSV template ↓</button></div>`}</section>`;
}
export function projectionResult(r, esc, player) {
  const inactive=(r.unavailable??[]).map(id=>[id,r.availability[id]]);
  const note=inactive.length ? `<p>${inactive.length} roster player${inactive.length===1?'':'s'} unavailable this week: ${inactive.map(([id,state])=>`${esc(player(id))} (${state==='bye'?'bye':'out'}, 0 projected points)`).join(', ')}.</p>` : '';
  if (!r.lineup)
    return `<div class="notice">No complete comparison is available. Missing projections or player eligibility: ${r.missing.map((id) => esc(player(id))).join(", ") || "a legal starter cannot be filled"}. Missing values are not assumed to score zero.${note}</div>`;
  return `${note}<div class="lineup-result"><div><span class="eyebrow">OPTIMAL IMPORTED-PROJECTION LINEUP</span><h2>${num(r.lineup.score)} <small>points</small></h2>${r.lineup.lineup
    .sort((a, b) => a.index - b.index)
    .map(
      (p) =>
        `<div class="match-line"><span>${esc(p.slot)} · ${esc(player(p.id))}</span><strong>${num(p.points)}</strong></div>`,
    )
    .join(
      "",
    )}</div><div><span class="eyebrow">AVAILABLE UPGRADES / SINGLE WEEK</span><h3>${r.moves.length ? "Moves that improve your starting total" : "No projected starter upgrade in this file"}</h3><p>Candidate players must be unowned in the current league snapshot. Each comparison replaces one roster spot. FAAB price, waiver priority, bench insurance, future weeks and transaction legality are not modeled. Equal-scoring drop options are interchangeable.</p>${r.moves.map((m) => `<article class="upgrade-row"><strong>+${num(m.gain)} pts</strong><div>Add ${esc(player(m.add))}<small>One eligible drop: ${esc(player(m.drop))}</small></div><details><summary>Resulting lineup</summary>${m.after.lineup.map((p) => `<p>${esc(p.slot)} · ${esc(player(p.id))}: ${num(p.points)}</p>`).join("")}</details></article>`).join("")}</div></div>`;
}
