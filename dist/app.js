import { rosterExchange } from "./roster-lab.js";
import {
  analyze,
  score,
  mean,
  sd,
  median,
  optimal,
  simulate,
  swapSchedule,
  outcome,
  duel,
} from "./analytics.js";
import { loadLeague, completed, get, discoverHistory } from "./api.js";
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const f = (n, d = 1) =>
    Number.isFinite(n)
      ? n.toLocaleString("en-US", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        })
      : "—",
  sign = (n) => (n > 0 ? "+" : "") + f(n),
  pct = (n) => f(n * 100) + "%";
const saved = (k, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  save = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };
let D,
  T = [],
  page = "overview",
  view = "actual",
  selected = 0,
  other = 0,
  asOf = 0,
  matchWeek = 1,
  locks = {},
  sim = null,
  baseline = null,
  busy = false,
  history = [],
  bookmarks = saved("rivalry-bookmarks", []),
  myOwner = saved("rivalry-manager", null),
  search = "",
  swing = 5,
  rooting = [],
  simulationBusy = false,
  scenarioWeek = 0,
  archives = new Map();
const pages = [
  ["overview", "◈", "League pulse"],
  ["standings", "▤", "Standings"],
  ["managers", "◎", "Manager DNA"],
  ["matchups", "⚑", "Matchup center"],
  ["lab", "⤨", "Scenario lab"],
  ["rivalries", "⇄", "Rivalry atlas"],
  ["trades", "⇆", "Trade ledger"],
  ["history", "◷", "Time machine"],
  ["players", "◇", "Player room"],
];
const team = (id) => T.find((t) => t.id === Number(id));
const name = (id) => team(id)?.name || `Team ${id}`;
const player = (id) =>
  D.players?.[id]?.full_name ||
  [D.players?.[id]?.first_name, D.players?.[id]?.last_name]
    .filter(Boolean)
    .join(" ") ||
  `Player ${id}`;
const regularEnd = () =>
  Math.min(17, (D.league.settings.playoff_week_start || 18) - 1);
const weeks = () => D.weeks.slice(0, Math.min(asOf, regularEnd()));
const record = (t) => `${t.wins}–${t.losses}${t.ties ? "–" + t.ties : ""}`;
function avatar(t, large = false) {
  return `<span class="avatar ${large ? "large" : ""}" style="--h:${(t.id * 47) % 360}">${esc(t.manager.slice(0, 2).toUpperCase())}</span>`;
}
function teamLink(t) {
  return `<button class="team-button" data-team="${t.id}">${avatar(t)}<span><span class="team-name">${esc(t.name)}</span><span class="team-sub">${esc(t.manager)}</span></span></button>`;
}
function options(id = selected) {
  return T.map(
    (t) =>
      `<option value="${t.id}" ${t.id === Number(id) ? "selected" : ""}>${esc(t.name)}</option>`,
  ).join("");
}
function stat(label, value, sub, cls = "") {
  return `<div class="stat"><span class="eyebrow">${label}</span><div class="value ${cls}">${value}</div><small>${sub}</small></div>`;
}
function heading(title, subtitle, kicker = "LEAGUE INTELLIGENCE") {
  return `<div class="page-head"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${subtitle}</p></div><span class="pill"><span class="status-dot"></span>${esc(D.league.season)} SEASON · THROUGH WK ${Math.min(asOf, regularEnd())}</span></div>`;
}
function notice(text) {
  return `<div class="notice">${text}</div>`;
}
function panel(title, body, action = "", note = "") {
  return `<section class="panel"><div class="panel-head"><h2>${title}</h2>${action}</div>${body}${note ? `<div class="note">${note}</div>` : ""}</section>`;
}
function spark(values, color = "var(--lime)", height = 140) {
  if (!values.length) return "<p>No completed scores yet.</p>";
  const lo = Math.min(...values) * 0.8,
    hi = Math.max(...values) * 1.1 || 1;
  const points = values.map((v, i) => [
    12 + (i * 376) / Math.max(values.length - 1, 1),
    height - 12 - ((v - lo) / (hi - lo || 1)) * (height - 30),
  ]);
  return `<svg viewBox="0 0 400 ${height}" role="img" aria-label="Weekly scores: ${values.map((v) => f(v)).join(", ")}"><path d="M12 ${height - 12}H388 M12 ${height / 2}H388 M12 12H388" stroke="#46503c" stroke-dasharray="3 5" fill="none"/><path d="M${points.map((p) => p.join(",")).join("L")}" stroke="${color}" stroke-width="2.5" fill="none"/>${points.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${color}"><title>Week ${i + 1}: ${f(values[i])}</title></circle>`).join("")}</svg>`;
}
function bar(label, value, max = 100, text = f(value), color = "var(--lime)") {
  return `<div class="bar-row"><span>${label}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.max(0, (value / max) * 100))}%;background:${color}"></div></div><span class="mono">${text}</span></div>`;
}
function recompute() {
  T = analyze(D.rosters, D.users, weeks());
  if (!team(selected))
    selected = T.find((t) => t.owner_id === myOwner)?.id || T[0]?.id;
  if (!team(other) || other === selected)
    other = T.find((t) => t.id !== selected)?.id;
  sim = null;
  baseline = null;
  locks = {};
  rooting = [];
  scenarioWeek = 0;
}
function shell() {
  const oldFocus = document.activeElement?.id;
  $("#app").innerHTML =
    `<aside class="sidebar"><div class="brand">RIVALRY<span>®</span></div><div class="tagline">FANTASY FOOTBALL INTELLIGENCE</div><button class="league-box" data-action="import"><span class="eyebrow">YOUR LEAGUE <span style="float:right">⌄</span></span><strong>${esc(D.league.name)}</strong><small>${D.rosters.length} teams · ${D.league.scoring_settings.rec === 1 ? "PPR" : D.league.scoring_settings.rec === 0.5 ? "Half PPR" : "Custom scoring"}</small></button><div class="nav-section">THE LEAGUE</div><nav class="nav" aria-label="Main navigation">${pages.map(([id, icon, label]) => `<button data-page="${id}" class="${page === id ? "active" : ""}" ${page === id ? 'aria-current="page"' : ""}><span class="icon" aria-hidden="true">${icon}</span>${label}</button>`).join("")}</nav><div class="side-bottom"><span class="status-dot"></span>Powered by real Sleeper data<br><button data-action="method">The numbers, explained ↗</button></div></aside><div class="workspace"><header class="topbar"><div class="breadcrumbs">${esc(D.league.name)} <span>/ ${pages.find((p) => p[0] === page)?.[2] || "Manager profile"}</span></div><div class="brand mobile-brand">RIVALRY</div><div class="top-actions"><span class="sync" title="${esc(D.fetchedAt)}">Snapshot · ${new Date(D.fetchedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span><select id="asof" aria-label="View through completed week">${Array.from({ length: completed(D) }, (_, i) => `<option value="${i + 1}" ${asOf === i + 1 ? "selected" : ""}>Through W${i + 1}</option>`).join("") || '<option value="0">Preseason</option>'}</select><button data-action="refresh" ${busy ? "disabled" : ""}>${busy ? "Syncing…" : "↻ Refresh"}</button><button class="primary" data-action="myteam">My team ↗</button><button data-action="import" aria-label="Switch league">⌄</button></div></header><main id="main">${D.league.settings.league_average_match || D.league.settings.divisions ? notice("FORMAT NOTE ? Records and standings here are head-to-head only, ordered by wins and points. Additional median games and division seeding are not represented as official league standings. Playoff modeling is disabled for these formats.") : ""}${render()}<footer class="footer"><span>RIVALRY® &nbsp; / &nbsp; YOUR LEAGUE. EVERY ANGLE.</span><span>Source retrieved ${new Date(D.fetchedAt).toLocaleString()} · <button class="text-button" data-action="quality">Data health ↗</button></span></footer></main></div>`;
  if (oldFocus && $("#" + oldFocus)) $("#" + oldFocus).focus();
}
function render() {
  if (!T.length)
    return '<div class="empty"><h2>No rosters available</h2><p>Import a league with assigned rosters to explore its history.</p></div>';
  return (
    {
      overview,
      standings,
      managers,
      profile,
      matchups,
      lab,
      rivalries,
      trades,
      history: timeMachine,
      players,
    }[page]?.() || overview()
  );
}
function overview() {
  const leader = [...T].sort((a, b) => b.power - a.power)[0],
    unlucky = [...T].sort((a, b) => a.luck - b.luck)[0],
    lucky = [...T].sort((a, b) => b.luck - a.luck)[0];
  const allGames = T.flatMap((t) => t.games.map((g) => ({ ...g, team: t }))),
    top = [...allGames].sort((a, b) => b.points - a.points)[0];
  const w = weeks().at(-1) || [],
    paired = pairs(w);
  const close = [...paired].sort(
    (a, b) =>
      Math.abs(score(a[0]) - score(a[1])) - Math.abs(score(b[0]) - score(b[1])),
  )[0];
  const title = asOf
    ? `${esc(leader.name)} sets the standard.`
    : "A new season. A clean slate.";
  return (
    heading(
      "Your league. Every angle.",
      "The stories behind the standings. The edges hiding in plain sight.",
      `${esc(D.league.name.toUpperCase())} / THE WEEKLY BRIEF`,
    ) +
    `<section class="hero"><div class="hero-copy"><span class="eyebrow lime">◈ THE BIG PICTURE · OBSERVED PERFORMANCE</span><h2>${title}</h2><p>${asOf ? `A ${pct(leader.ap)} all-play win rate tells a deeper story than a ${record(leader)} record. Explore how scoring strength and the schedule shape this season.` : "Connect your roster, choose your manager, and return when the first matchups are complete."}</p><button class="primary" data-team="${leader.id}">Inside the numbers <span style="margin-left:20px">↗</span></button></div><div class="hero-chart"><div class="eyebrow">${esc(leader.manager)} / SCORING TRAJECTORY</div>${spark(leader.games.map((g) => g.points))}<div class="chart-labels"><span>WEEK 1</span><span>ACTUAL WEEKLY POINTS</span><span>WEEK ${leader.games.length}</span></div></div></section><div class="stats">${stat("League scoring", f(mean(T.map((t) => t.avg))), "Average points / team / completed week")}${stat("Performance leader", pct(leader.ap), esc(leader.manager) + " · all-play win rate", "lime")}${stat("Schedule swing", sign(lucky.luck), esc(lucky.manager) + " · wins above expectation")}${stat("Season high", top ? f(top.points) : "—", top ? esc(top.team.manager) + " · week " + top.week : "Awaiting completed scores")}</div><div class="grid"><div>${standingsPanel(true)}${panel(
      "Last completed matchups",
      paired
        .slice(0, 3)
        .map((p) => matchCard(p, Math.min(asOf, regularEnd())))
        .join(""),
      '<button class="text-button" data-page="matchups">All matchups ↗</button>',
    )}</div><div>${panel("Under the surface", `<article class="story"><span class="eyebrow lime">01 / SCHEDULE TAX</span><h3>${esc(unlucky.name)} has earned more than the record shows.</h3><p>${f(unlucky.expected)} expected wins against ${f(unlucky.wins + unlucky.ties * 0.5)} actual win-equivalents. Replay the season against another schedule.</p><button class="text-button" data-lab-team="${unlucky.id}">Enter the multiverse ↗</button></article><article class="story"><span class="eyebrow blue">02 / THE FINE MARGINS</span><h3>${close ? `${f(Math.abs(score(close[0]) - score(close[1])), 2)} points between two different stories.` : "Every result leaves a trail."}</h3><p>${close ? `${esc(name(close[0].roster_id))} and ${esc(name(close[1].roster_id))} delivered the closest matchup in week ${Math.min(asOf, regularEnd())}.` : "Completed results will reveal the turning points."}</p><button class="text-button" data-page="rivalries">Explore the rivalry atlas ↗</button></article><article class="story"><span class="eyebrow">03 / YOUR PERSONAL EDGE</span><h3>A league-wide view. A manager-sized focus.</h3><p>Choose your team for a personal scoring fingerprint, legal-lineup hindsight, and the opponents who shape your season.</p><button class="text-button" data-action="myteam">Find your manager DNA ↗</button></article>`)}${panel("The evidence standard", `<div class="panel-body"><p style="font-size:12px">Every story starts with a real result. Every model comes with its assumptions.</p><span class="badge">OBSERVED</span> <span class="badge">COUNTERFACTUAL</span> <span class="badge">ESTIMATE</span><p style="font-size:10px;margin:16px 0 0">Completed weeks only in rankings. Live scores stay in the matchup center.</p></div>`, '<button class="text-button" data-action="method">↗</button>')}</div></div><div class="section-title"><h2>Follow your curiosity</h2><span class="eyebrow">THERE’S MORE TO THE STORY</span></div><div class="feature-grid"><button class="feature" data-page="lab"><span class="symbol">⤨</span><h3>The schedule multiverse</h3><p>Your exact scores. Someone else’s road. Discover how much the draw matters.</p></button><button class="feature" data-page="rivalries"><span class="symbol">⇄</span><h3>Every rivalry has receipts</h3><p>Head-to-head history, close calls, and the matchups worth circling.</p></button><button class="feature" data-page="history"><span class="symbol">◷</span><h3>Rewind the league</h3><p>Follow the moments that made a season. Explore the history behind the names.</p></button></div>`
  );
}
function standingsPanel(compact = false) {
  const sorted = [...T].sort((a, b) =>
    view === "allplay"
      ? b.ap - a.ap
      : view === "expected"
        ? b.expected - a.expected
        : view === "luck"
          ? b.luck - a.luck
          : view === "scoring"
            ? b.pf - a.pf
            : view === "form"
              ? b.form - a.form
              : view === "power"
                ? b.power - a.power
                : view === "median"
                  ? b.medianWins - a.medianWins
                  : b.wins + 0.5 * b.ties - a.wins - 0.5 * a.ties ||
                    b.pf - a.pf,
  );
  const modes = compact
    ? ["actual", "allplay", "expected"]
    : [
        "actual",
        "allplay",
        "expected",
        "median",
        "luck",
        "scoring",
        "form",
        "power",
      ];
  return panel(
    "Beyond the standings",
    `<div class="tabs" role="group" aria-label="Standings model">${modes.map((v) => `<button data-view="${v}" class="${view === v ? "active" : ""}">${{ actual: "Record", allplay: "All-play", expected: "Expected", median: "vs. Median", luck: "Luck", scoring: "Scoring", form: "Recent form", power: "Power" }[v]}</button>`).join("")}</div><div class="table-wrap"><table><thead><tr><th>#</th><th>Manager / team</th><th>H2H record</th><th>${view === "form" ? "Last 3 avg" : view === "power" ? "Rating" : view === "median" ? "Median W" : "Points for"}</th><th>All-play</th><th>Luck Δ</th></tr></thead><tbody>${sorted.map((t, i) => `<tr><td class="rank">${String(i + 1).padStart(2, "0")}</td><td>${teamLink(t)}</td><td>${record(t)}</td><td>${f(view === "form" ? t.form : view === "power" ? t.power : view === "median" ? t.medianWins : t.pf)}</td><td>${pct(t.ap)}</td><td class="${t.luck >= 0 ? "lime" : "red"}">${sign(t.luck)}</td></tr>`).join("")}</tbody></table></div>`,
    compact
      ? '<button class="text-button" data-page="standings">Explore ↗</button>'
      : '<button class="text-button" data-action="export">Export CSV ↓</button>',
    `Through ${weeks().length} completed regular-season weeks. Luck = actual win-equivalents − expected wins. <button class="text-button" data-action="method">Methodology ↗</button>`,
  );
}
function standings() {
  return (
    heading(
      "The record isn’t the whole story.",
      "Separate scoring strength from the schedule. Choose the lens that matters.",
    ) +
    standingsPanel() +
    panel(
      "Luck has a direction",
      `<div class="panel-body">${[...T]
        .sort((a, b) => b.luck - a.luck)
        .map((t) =>
          bar(
            esc(t.manager),
            Math.abs(t.luck),
            Math.max(...T.map((t) => Math.abs(t.luck)), 1),
            sign(t.luck),
            t.luck >= 0 ? "var(--lime)" : "var(--red)",
          ),
        )
        .join("")}</div>`,
      "",
      `Green: more head-to-head win-equivalents than all-play expectation. Coral: fewer. This is a schedule outcome measure, not a judgment of skill.`,
    )
  );
}
function managers() {
  return (
    heading(
      "Meet the minds behind the rosters.",
      "Manager identities built from outcomes, not made-up personality scores.",
    ) +
    `<div class="feature-grid">${T.map((t) => `<button class="feature" data-team="${t.id}">${avatar(t, true)}<h3 style="margin-top:18px">${esc(t.name)}</h3><p>${esc(t.manager)} · ${record(t)}</p><div class="week-buttons"><span class="badge">${t.ap >= 0.65 ? "PACESETTER" : t.luck < -0.8 ? "UNDER THE RADAR" : t.volatility > 30 ? "HIGH VARIANCE" : "BUILDING A CASE"}</span></div><p>${f(t.avg)} PPG · ${pct(t.ap)} all-play<br>${f(t.volatility)} point scoring deviation</p></button>`).join("")}</div>`
  );
}
function efficiency(t) {
  let actual = 0,
    max = 0,
    valid = 0;
  const rows = t.games.map((g) => {
    const o = optimal(
      D.league.roster_positions,
      g.raw.players || [],
      g.raw.players_points || {},
      D.players || {},
    );
    const starterScore = (g.raw.starters || []).reduce(
      (s, id) => s + Number(g.raw.players_points?.[id] ?? 0),
      0,
    );
    if (o) {
      valid++;
      actual += starterScore;
      max += o.score;
    }
    return { ...g, optimal: o, starterScore };
  });
  return { actual, max, valid, rows, rate: max > 0 ? actual / max : null };
}
function profile() {
  const t = team(selected),
    e = efficiency(t),
    rivals = T.filter((x) => x.id !== t.id)
      .map((x) => ({ t: x, games: t.games.filter((g) => g.opponent === x.id) }))
      .filter((x) => x.games.length)
      .sort((a, b) => b.games.length - a.games.length);
  return `<button class="text-button back" data-page="managers">← All managers</button><div class="profile-head">${avatar(t, true)}<div><div class="eyebrow">MANAGER DNA / ${esc(t.manager)}</div><h1>${esc(t.name)}</h1><span class="muted">${record(t)} · ${esc(D.league.name)}</span></div></div><div class="stats">${stat("Scoring strength", pct(t.ap), "All-play win rate", "lime")}${stat("Expected wins", f(t.expected), `${f(t.wins + 0.5 * t.ties)} actual win-equivalents`)}${stat("Consistency", f(t.volatility), "Scoring standard deviation · lower is steadier")}${stat("Lineup efficiency", e.rate === null ? "Unavailable" : pct(e.rate), `${e.valid} verified weeks · hindsight only`)}</div><div class="split">${panel(
    "A season in scores",
    `<div class="panel-body">${spark(
      t.games.map((g) => g.points),
      "var(--lime)",
      180,
    )}<div class="chart-labels"><span>WEEK 1</span><span>${f(t.avg)} AVG · ${f(t.form)} LAST 3</span><span>WEEK ${t.games.length}</span></div></div>`,
  )}${panel("Your scoring fingerprint", `<div class="panel-body">${bar("All-play strength", t.ap * 100)}${bar("Above-median weeks", t.medianWins, Math.max(t.games.length, 1), f(t.medianWins, 1) + " / " + t.games.length)}${bar("Lineup capture", e.rate === null ? 0 : e.rate * 100, 100, e.rate === null ? "N/A" : pct(e.rate))}<p style="font-size:11px;margin-top:20px">${t.luck < 0 ? `The schedule has cost ${f(-t.luck)} win-equivalents relative to weekly scoring rank.` : `Results are ${f(t.luck)} win-equivalents ahead of weekly scoring rank.`} Scoring variation is descriptive; it does not establish a manager’s decision-making quality.</p><button class="text-button" data-lab-team="${t.id}">Test a different road ↗</button></div>`)}</div>${panel("Lineup hindsight · legally playable points", `<div class="table-wrap"><table><thead><tr><th>Week</th><th>Opponent</th><th>Actual result</th><th>Starter points</th><th>Optimal legal</th><th>Left available</th></tr></thead><tbody>${e.rows.map((g) => `<tr><td><button class="text-button" data-match="${g.week}:${g.raw.matchup_id}">W${g.week} ↗</button></td><td>${esc(name(g.opponent))}</td><td>${f(g.points)}</td><td>${f(g.starterScore)}</td><td>${g.optimal ? f(g.optimal.score) : "Unavailable"}</td><td class="${g.optimal && g.optimal.score - g.starterScore > 15 ? "red" : ""}">${g.optimal ? f(g.optimal.score - g.starterScore) : "—"}</td></tr>`).join("")}</tbody></table></div>`, "", "Optimal lineups use the roster captured for that week, exact slot eligibility, and each player at most once. Actual result may include commissioner overrides. No historical pregame projections: missed points are hindsight, not proof of a bad decision.")}<div class="split">${panel("Rivalry receipts", `<div class="panel-body">${rivals.map((r) => `<div class="match-line">${teamLink(r.t)}<span>${r.games.filter((g) => g.result === 1).length}–${r.games.filter((g) => g.result === 0).length}${r.games.some((g) => g.result === 0.5) ? "–" + r.games.filter((g) => g.result === 0.5).length : ""} <small>H2H</small></span></div>`).join("") || "<p>No completed head-to-head games.</p>"}</div>`)}${panel("Current roster", `<div class="panel-body">${(t.players || []).map((id) => `<div class="match-line"><button class="text-button" data-player="${esc(id)}">${esc(player(id))} ↗</button><small>${esc(D.players?.[id]?.position || "?")} · ${esc(D.players?.[id]?.team || "FA")} ${esc(D.players?.[id]?.injury_status || "")}</small></div>`).join("")}</div>`, "", "Current roster and current availability as of retrieval; not a reconstruction of the selected historical week.")}</div>`;
}
function pairs(w) {
  const groups = new Map();
  w.forEach((m) => {
    if (m.matchup_id == null) return;
    const a = groups.get(m.matchup_id) || [];
    a.push(m);
    groups.set(m.matchup_id, a);
  });
  return [...groups.values()].filter((a) => a.length === 2);
}
function matchCard(pair, w) {
  const final = w <= completed(D);
  return `<div class="match"><div class="match-meta"><span>WEEK ${w} · ${final ? "COMPLETED" : w === Number(D.league.settings.leg) ? "IN PROGRESS / UNVERIFIED" : "SCHEDULED"}</span><button class="text-button" data-match="${w}:${pair[0].matchup_id}">Box score ↗</button></div>${pair.map((m) => `<div class="match-line">${teamLink(team(m.roster_id))}<span class="match-score ${final && score(m) === Math.max(...pair.map(score)) ? "lime" : ""}">${f(score(m), 2)}</span></div>`).join("")}</div>`;
}
function matchups() {
  return (
    heading(
      "Where the week is decided.",
      "Open any matchup to trace the result to individual player contributions.",
    ) +
    `<div class="week-buttons">${D.weeks.map((_, i) => `<button data-week="${i + 1}" class="${matchWeek === i + 1 ? "active" : ""}">W${i + 1}</button>`).join("")}</div>${notice(matchWeek <= completed(D) ? `Week ${matchWeek} is marked completed by the league’s last-scored-week boundary.` : "These scores are live, scheduled, or not yet verified complete. They do not enter completed-week rankings.")}<div class="split">${pairs(
      D.weeks[matchWeek - 1] || [],
    )
      .map((p) => panel("Matchup " + p[0].matchup_id, matchCard(p, matchWeek)))
      .join("")}</div>`
  );
}
function matchupDialog(w, id) {
  const pair = pairs(D.weeks[w - 1] || []).find((p) => p[0].matchup_id === id);
  if (!pair) return;
  modal(
    `Week ${w} · Matchup ${id}`,
    `<p>${w <= completed(D) ? "Completed result" : "Live or scheduled; not a completed result"} · league-scored fantasy points.</p>${w > completed(D) ? duelPanel(pair) : ""}<div class="split">${pair
      .map(
        (m) =>
          `<div><h3>${esc(name(m.roster_id))} <span class="lime">${f(score(m), 2)}</span></h3>${(m.starters || []).map((id, i) => `<div class="match-line"><span><small>${esc(D.league.roster_positions[i])}</small> <button class="text-button" data-player="${esc(id)}">${esc(player(id))}</button></span><span>${f(m.players_points?.[id], 2)}</span></div>`).join("")}<details><summary>Bench contributions</summary>${(
            m.players || []
          )
            .filter((id) => !m.starters.includes(id))
            .map(
              (id) =>
                `<div class="match-line"><span>${esc(player(id))}</span><span>${f(m.players_points?.[id], 2)}</span></div>`,
            )
            .join("")}</details></div>`,
      )
      .join("")}</div>`,
  );
}
function lab() {
  const t = team(selected),
    swaps = T.map((d) => ({ t: d, games: swapSchedule(t.id, d.id, weeks()) }))
      .map((x) => ({ ...x, w: x.games.reduce((s, g) => s + g.result, 0) }))
      .sort((a, b) => b.w - a.w),
    comparison = swapSchedule(selected, other, weeks());
  const future = D.weeks.slice(Math.min(asOf, regularEnd()), regularEnd());
  const supported =
    !D.league.settings.divisions &&
    !D.league.settings.league_average_match &&
    D.league.settings.playoff_seed_type === 1 &&
    T.every((t) => t.games.length >= 3) &&
    future.every((w) => pairs(w).length * 2 === T.length);
  return (
    heading(
      "Change one thing. Discover everything.",
      "Counterfactual tools for the questions a standings table can’t answer.",
      "THE SCENARIO LAB",
    ) +
    `<div class="controls"><label>Your perspective<select id="lab-team">${options()}</select></label><label>Borrow a schedule<select id="donor">${options(other)}</select></label><button class="text-button" data-action="method">How the experiments work ↗</button></div><div class="split">${panel("Schedule multiverse", `<div class="panel-body"><span class="eyebrow lime">FIXED SCORES · ALTERNATE OPPONENTS</span><h2 style="font-size:42px;margin:16px 0">${f(swaps.find((x) => x.t.id === other)?.w)} win-equivalents</h2><p style="font-size:12px">${esc(t.name)} against ${esc(name(other))}’s opponents, versus ${f(t.wins + t.ties * 0.5)} in reality.</p>${swaps.map((x) => bar(esc(x.t.manager), x.w, Math.max(t.games.length, 1), f(x.w), x.t.id === other ? "var(--lime)" : "#647458")).join("")}</div>`, "", "Scores stay in their original weeks. If the borrowed opponent is you, the donor becomes your opponent. A tie counts as half a win. This is a single-team counterfactual, not a coherent league rescheduling.")} ${panel("The road, week by week", `<div class="table-wrap" style="margin-top:22px"><table><thead><tr><th>Week</th><th>Alternate opponent</th><th>Your score</th><th>Their score</th><th>Result</th></tr></thead><tbody>${comparison.map((g) => `<tr><td>${g.week}</td><td>${esc(name(g.opponent))}</td><td>${f(g.points)}</td><td>${f(g.against)}</td><td class="${g.result === 1 ? "lime" : g.result === 0 ? "red" : ""}">${g.result === 1 ? "W" : g.result === 0 ? "L" : "T"}</td></tr>`).join("")}</tbody></table></div>`)}</div>${panel("The butterfly effect", `<div class="panel-body"><div class="controls"><label>Add points to each of your completed weeks <input type="range" class="range" id="swing" min="0" max="30" step="0.5" value="${swing}"></label><strong class="lime" id="swing-value">+${f(swing)} points</strong></div><div id="butterfly">${butterfly(t)}</div></div>`, "", "Sensitivity analysis, not an assertion that these points were available. Other teams’ scores stay fixed. No probabilities are implied.")} ${panel(
      "The playoff runway",
      `<div class="panel-body">${notice("MODEL ESTIMATE · Seed 42 · 3,000 runs. Scores are resampled from each team’s completed weeks; remaining real opponents are preserved. This baseline does not include player projections or injuries. Standings use wins, then points for. Locked winners are interventions, not conditional probability estimates.")}${
        !supported
          ? "<p>Simulation unavailable: this model requires at least three completed weeks per team, a complete future schedule, standard points-for seeding, no divisions, and no extra median matchup. We will not guess unsupported league rules.</p>"
          : future.length === 0
            ? "<p>The regular season is complete. There are no future regular-season games to simulate.</p>"
            : `<h3>Lock an outcome. Recalculate the race.</h3><div class="split"><label class="muted">Scenario week <select id="scenario-week">${future.map((_, i) => `<option value="${i}" ${scenarioWeek === i ? "selected" : ""}>Week ${Math.min(asOf, regularEnd()) + i + 1}</option>`).join("")}</select></label>${pairs(
                future[scenarioWeek] || future[0],
              )
                .map(
                  (p) =>
                    `<div class="asset"><small>WEEK ${Math.min(asOf, regularEnd()) + scenarioWeek + 1}</small><div class="toggle-row" style="margin-top:10px">${p.map((m) => `<button data-lock="${scenarioWeek}:${m.matchup_id}:${m.roster_id}" class="${locks[scenarioWeek + ":" + m.matchup_id] === m.roster_id ? "active" : ""}">${esc(team(m.roster_id)?.manager)}</button>`).join("")}<button data-lock="${scenarioWeek}:${p[0].matchup_id}:0">Unlock</button></div></div>`,
                )
                .join(
                  "",
                )}</div><div class="controls" style="margin-top:20px"><button class="primary" data-action="simulate">Run 3,000 season paths ↗</button><button data-action="reset-sim">Reset outcomes</button></div><div id="sim-results">${simulationResults()}</div><div id="rooting-results">${rootingPanel()}</div>`
      }</div>`,
      "",
      "These are regular-season qualification estimates. Championship odds and exact clinch/elimination proofs require additional playoff and tie-break modeling and are not represented as available.",
    )}`
  );
}
function butterfly(t) {
  const changed = t.games.filter(
    (g) =>
      g.against != null && outcome(g.points + swing, g.against) !== g.result,
  );
  return `<h3>${changed.length} result${changed.length === 1 ? "" : "s"} change with +${f(swing)} points.</h3>${changed.map((g) => `<div class="match-line"><button class="text-button" data-match="${g.week}:${g.raw.matchup_id}">Week ${g.week} vs. ${esc(name(g.opponent))} ↗</button><span>${g.result === 0 ? "Loss" : "Tie"} → ${outcome(g.points + swing, g.against) === 1 ? "Win" : "Tie"}</span></div>`).join("") || '<p style="font-size:12px">None of the completed results cross the win/tie boundary at this score change.</p>'}`;
}
function simulationResults() {
  if (!sim)
    return "<p>Select outcomes above, then run the model to see qualification, byes, and seed distributions.</p>";
  return `<div class="table-wrap"><table><thead><tr><th>#</th><th>Manager</th><th>Playoffs</th><th>Δ baseline</th><th>First</th><th>Bye</th><th>Expected wins</th></tr></thead><tbody>${[
    ...sim,
  ]
    .sort((a, b) => b.odds - a.odds)
    .map(
      (r, i) =>
        `<tr><td>${i + 1}</td><td>${teamLink(team(r.id))}</td><td class="lime">${pct(r.odds)}</td><td>${sign((r.odds - baseline.find((b) => b.id === r.id).odds) * 100)} pp</td><td>${pct(r.first / r.n)}</td><td>${D.league.settings.playoff_teams === 6 ? pct(r.bye / r.n) : "N/A"}</td><td>${f(r.expectedWins)}</td></tr>`,
    )
    .join(
      "",
    )}</tbody></table></div>${thresholdPanel()}<details style="margin-top:18px"><summary>Seed distribution for ${esc(name(selected))}</summary>${sim
    .find((r) => r.id === selected)
    .seeds.map((n, i) =>
      bar("Seed " + (i + 1), (n / 3000) * 100, 100, pct(n / 3000)),
    )
    .join(
      "",
    )}</details><p style="font-size:10px;margin-top:15px">Monte Carlo sampling error is at most roughly ±1.8 percentage points at 95% confidence; model error can be substantially larger. Stable seed makes comparisons reproducible.</p>`;
}
function rivalries() {
  const t = team(selected),
    op = team(other),
    meetings = t.games.filter((g) => g.opponent === op.id),
    delta = meetings.reduce((s, g) => s + g.points - g.against, 0);
  const heat = T.map((a) =>
    T.map((b) =>
      a.id === b.id ? null : a.games.filter((g) => g.opponent === b.id),
    ),
  );
  return (
    heading(
      "Some matchups mean more.",
      "A rivalry atlas made from actual meetings, margins, and unanswered business.",
    ) +
    `<div class="controls"><label>Manager<select id="lab-team">${options()}</select></label><span>vs.</span><label>Rival<select id="donor">${options(other)}</select></label></div><section class="hero"><div class="hero-copy"><span class="eyebrow lime">THE HEAD-TO-HEAD FILE</span><h2>${esc(t.manager)} <span class="muted">vs.</span><br>${esc(op.manager)}</h2><p>${meetings.length} completed regular-season meetings in this season. ${meetings.length ? `${f(Math.abs(delta))} cumulative points separate these teams.` : "Their next meeting is a blank page."}</p><span class="badge">${meetings.filter((g) => g.result === 1).length} WINS · ${meetings.filter((g) => g.result === 0).length} LOSSES · ${meetings.filter((g) => g.result === 0.5).length} TIES</span></div><div class="hero-chart">${meetings.map((g) => `<div class="match"><div class="eyebrow">WEEK ${g.week}</div><div class="match-line"><span>${f(g.points, 2)} — ${f(g.against, 2)}</span><button class="text-button" data-match="${g.week}:${g.raw.matchup_id}">See the receipts ↗</button></div></div>`).join("") || "<p>No completed meetings in the selected window.</p>"}</div></section>${panel("The league relationship map", `<div class="panel-body"><p style="font-size:11px">Rows face columns. Each square shows wins–losses–ties. Select any square to open that rivalry.</p><div class="table-wrap"><table><thead><tr><th>Manager</th>${T.map((t) => `<th title="${esc(t.name)}">${esc(t.manager.slice(0, 7))}</th>`).join("")}</tr></thead><tbody>${heat.map((row, i) => `<tr><td style="text-align:left">${esc(T[i].manager)}</td>${row.map((g, j) => `<td style="padding:5px">${g === null ? '<span class="muted">—</span>' : `<button class="heat-cell" data-rival="${T[i].id}:${T[j].id}" style="background:${g.length ? (g.filter((x) => x.result === 1).length > g.filter((x) => x.result === 0).length ? "#38492b" : "#302b26") : "#20241f"}" aria-label="${esc(T[i].manager)} versus ${esc(T[j].manager)}">${g.length ? `${g.filter((x) => x.result === 1).length}–${g.filter((x) => x.result === 0).length}–${g.filter((x) => x.result === 0.5).length}` : "·"}</button>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`, "", "The atlas follows the selected season and completed-week window. Historic seasons can be loaded from the time machine; usernames are linked by stable Sleeper owner IDs, never by display-name guesses.")}`
  );
}
function trades() {
  const ledger = D.transactions
    .filter(
      (t) =>
        t.type === "trade" &&
        t.status === "complete" &&
        (!search ||
          [
            ...(t.roster_ids || []).map(name),
            ...Object.keys(t.adds || {}).map(player),
          ]
            .join(" ")
            .toLowerCase()
            .includes(search.toLowerCase())),
    )
    .sort((a, b) => b.created - a.created);
  return (
    heading(
      "Every deal. Every asset.",
      "The full transaction receipt, with outcomes kept separate from decision quality.",
    ) +
    notice(
      "Trade history is imported from available season transaction weeks. Historical projection snapshots and complete intervening roster moves are not available in this build, so at-the-time grades and causal “winner” labels are intentionally unavailable. FAAB is displayed at its actual transferred amount and has zero grading value.",
    ) +
    `<div class="controls"><input class="search" id="trade-search" value="${esc(search)}" placeholder="Search a manager or player…" aria-label="Search trades"><button class="primary" data-action="roster-lab">Roster-fit experiment ↗</button><span class="muted">${ledger.length} completed trades</span></div>${panel(
      "The trade ledger",
      ledger
        .map(
          (t) =>
            `<article class="ledger"><div class="match-meta"><span>${new Date(t.created).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} · TRANSACTION ${esc(t.transaction_id)}</span><span class="badge">OBSERVED</span></div><h3>${(t.roster_ids || []).map((id) => esc(name(id))).join(" ⇄ ")}</h3><div class="ledger-assets">${(
              t.roster_ids || []
            )
              .map(
                (id) =>
                  `<div class="asset"><strong>${esc(name(id))} receives</strong><br>${
                    Object.entries(t.adds || {})
                      .filter(([, owner]) => owner === id)
                      .map(
                        ([pid]) =>
                          `<button class="text-button" data-player="${esc(pid)}">${esc(player(pid))} ↗</button>`,
                      )
                      .join("<br>") || ""
                  }${(t.draft_picks || [])
                    .filter((p) => p.owner_id === id)
                    .map(
                      (p) =>
                        `<br>${esc(p.season)} round ${p.round} · original ${esc(name(p.roster_id))}`,
                    )
                    .join("")}${(t.waiver_budget || [])
                    .filter((b) => b.receiver === id)
                    .map((b) => `<br>$${b.amount} FAAB`)
                    .join("")}</div>`,
              )
              .join(
                "",
              )}</div><details><summary>Acquired-player usage evidence</summary><p>Observed starts after the transaction’s rostered week. This excludes the trade week to avoid uncertain within-week timing, and is not a no-trade counterfactual.</p>${Object.entries(
              t.adds || {},
            )
              .map(([pid, id]) => {
                const rows = (team(id)?.games || []).filter(
                  (g) =>
                    g.week > Number(t.leg || 0) &&
                    g.raw.starters?.includes(pid),
                );
                return `<div class="match-line"><span>${esc(player(pid))}</span><span>${rows.length} starts · ${f(rows.reduce((s, g) => s + Number(g.raw.players_points?.[pid] ?? 0), 0))} points</span></div>`;
              })
              .join("")}</details></article>`,
        )
        .join("") ||
        '<div class="empty"><p>No completed trades match this search.</p></div>',
    )}`
  );
}
function timeMachine() {
  const moments = weeks()
    .flatMap((w, i) => {
      const p = pairs(w);
      const high = [...w].sort((a, b) => score(b) - score(a))[0];
      const close = [...p].sort(
        (a, b) =>
          Math.abs(score(a[0]) - score(a[1])) -
          Math.abs(score(b[0]) - score(b[1])),
      )[0];
      return high
        ? [{ id: `${D.league.league_id}:${i + 1}`, week: i + 1, high, close }]
        : [];
    })
    .reverse();
  return (
    heading(
      "A league worth remembering.",
      "Not just old scores. The moments, margins, and managers that made them.",
      "THE TIME MACHINE",
    ) +
    `<div class="controls"><button class="primary" data-action="history" ${busy ? "disabled" : ""}>Discover linked seasons ↗</button>${history.map((l) => `<button data-season="${esc(l.league_id)}">${esc(l.season)} · ${esc(l.name)}</button>`).join("")}<button data-action="saved">Saved moments (${bookmarks.length})</button></div>${notice("Use “Through W…” in the top bar to rewind completed-week standings and stories. Historical season loading follows Sleeper’s previous-league links. Current roster and player status panels remain labeled as current snapshots.")}${archivePanel()}${panel("The season chronicle", `<div class="panel-body"><div class="timeline">${moments.map((m) => `<article class="timeline-item"><div class="eyebrow">${esc(D.league.season)} / WEEK ${m.week}</div><h3>${esc(name(m.high.roster_id))} owns the week.</h3><p>${f(score(m.high), 2)} points, the highest score in the league that week.${m.close ? ` The closest matchup finished ${f(Math.abs(score(m.close[0]) - score(m.close[1])), 2)} points apart.` : ""}</p><button class="text-button" data-match="${m.week}:${m.high.matchup_id}">Revisit the performance ↗</button> <button class="text-button ${bookmarks.includes(m.id) ? "bookmarked" : ""}" style="margin-left:20px" data-bookmark="${m.id}">${bookmarks.includes(m.id) ? "★ Saved" : "☆ Save moment"}</button></article>`).join("") || "<p>The first chapter begins after a completed week.</p>"}</div></div>`)}${panel(
      "The record shelf",
      `<div class="panel-body"><div class="metric-grid">${[
        ...T.flatMap((t) => t.games.map((g) => ({ ...g, t }))),
      ]
        .sort((a, b) => b.points - a.points)
        .slice(0, 6)
        .map(
          (g, i) =>
            `<div class="metric"><span class="eyebrow">#${i + 1} / SINGLE-WEEK SCORE</span><strong class="lime">${f(g.points, 2)}</strong>${teamLink(g.t)}<p style="font-size:10px;margin-top:10px">Week ${g.week} · ${esc(D.league.season)}</p></div>`,
        )
        .join("")}</div></div>`,
      "",
      "Records cover the selected completed regular-season window, not unimported seasons.",
    )}`
  );
}
function players() {
  const map = new Map();
  for (const t of T)
    for (const g of t.games)
      for (const [id, points] of Object.entries(g.raw.players_points || {})) {
        const p = map.get(id) || { id, values: [], starts: 0 };
        p.values.push(Number(points));
        p.starts += g.raw.starters?.includes(id) ? 1 : 0;
        map.set(id, p);
      }
  const rows = [...map.values()]
    .filter((p) => player(p.id).toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => mean(b.values) - mean(a.values));
  return (
    heading(
      "Find the player behind the points.",
      "League-scored production from rostered weeks, with the context kept intact.",
    ) +
    notice(
      "Averages below are per recorded roster-week, including recorded zeros. They are not healthy per-game averages: historical bye and injury classifications are unavailable. Current injury labels come from the latest player snapshot.",
    ) +
    `<div class="controls"><input class="search" id="player-search" value="${esc(search)}" placeholder="Search a player…" aria-label="Search players"></div>${panel(
      "The player room",
      `<div class="table-wrap" style="margin-top:20px"><table><thead><tr><th>Pos</th><th>Player</th><th>Roster-week avg</th><th>Peak</th><th>Deviation</th><th>Starts</th><th>Weeks</th></tr></thead><tbody>${rows
        .slice(0, 100)
        .map(
          (p) =>
            `<tr><td>${esc(D.players?.[p.id]?.position || "?")}</td><td><button class="text-button" data-player="${esc(p.id)}">${esc(player(p.id))} ↗</button><span class="team-sub">${esc(D.players?.[p.id]?.team || "FA")} ${esc(D.players?.[p.id]?.injury_status || "")}</span></td><td>${f(mean(p.values))}</td><td>${f(Math.max(...p.values))}</td><td>${f(sd(p.values))}</td><td>${p.starts}</td><td>${p.values.length}</td></tr>`,
        )
        .join("")}</tbody></table></div>`,
      "",
      "Shows up to 100 results. Select a player for week-by-week production, roster ownership, and start/bench usage.",
    )}`
  );
}
function playerDialog(id) {
  const info = D.players?.[id] || {},
    owner = T.find((t) => t.players?.includes(id)),
    rows = T.flatMap((t) =>
      t.games
        .filter((g) => g.raw.players_points?.[id] != null)
        .map((g) => ({
          ...g,
          owner: t,
          points: Number(g.raw.players_points[id]),
          started: g.raw.starters?.includes(id),
        })),
    ).sort((a, b) => a.week - b.week);
  modal(
    esc(player(id)),
    `<p>${esc(info.position || "Unknown position")} · ${esc(info.team || "Free agent")} · Current status: ${esc(info.injury_status || info.status || "Unavailable")}<br>Current league owner: ${owner ? esc(owner.name) : "Unrostered"}</p>${spark(
      rows.map((g) => g.points),
      "var(--blue)",
    )}<div class="table-wrap"><table><thead><tr><th>Week</th><th>Roster</th><th>Points</th><th>Usage</th></tr></thead><tbody>${rows.map((g) => `<tr><td>${g.week}</td><td>${esc(g.owner.manager)}</td><td>${f(g.points, 2)}</td><td>${g.started ? "Started" : "Bench"}</td></tr>`).join("")}</tbody></table></div><p>Scoring follows this league’s settings. Recorded zeros are retained; historical injury/bye reasons and pregame projections are unavailable.</p>`,
  );
}
function modal(title, body) {
  const d = $("#dialog");
  d.innerHTML = `<button class="close" data-action="close" aria-label="Close dialog">✕</button><h2>${title}</h2>${body}`;
  if (!d.open) d.showModal();
}
function toast(text) {
  $("#toast").textContent = text;
  $("#toast").style.display = "block";
  clearTimeout(window.toastTimer);
  window.toastTimer = setTimeout(
    () => ($("#toast").style.display = "none"),
    4500,
  );
}
async function sync(id = D.league.league_id) {
  if (busy) return;
  busy = true;
  const previous = D;
  shell();
  try {
    const next = await loadLeague(id, (text) => toast(text));
    let linked;
    try {
      linked = await discoverHistory(next.league);
    } catch {
      linked = [next.league];
      next.issues.push("Historical season discovery unavailable.");
    }
    history = linked;
    D = next;
    archives.set(D.league.league_id, D);
    asOf = completed(D);
    matchWeek = Math.min(17, Number(D.league.settings.leg) || asOf || 1);
    save("rivalry-last-id", id);
    recompute();
    toast("League synchronized. All calculations rebuilt from Sleeper.");
  } catch (e) {
    D = previous;
    toast(
      `Sync failed: ${e.message}. The timestamped snapshot remains visible.`,
    );
  } finally {
    busy = false;
    shell();
  }
}
function method() {
  modal(
    "The numbers, explained.",
    `<p><strong>Observed results.</strong> Only weeks through Sleeper’s last_scored_leg enter completed metrics. Regular-season analytics stop before playoff_week_start. Commissioner custom_points overrides raw points, including a zero override.</p><p><strong>Expected wins.</strong> Each completed week: teams outscored + half of tied teams, divided by other teams in that week. Sum only weeks with a head-to-head opponent. This is a schedule-neutral expectation, not a predictive model.</p><p><strong>Luck.</strong> Head-to-head wins + half ties − expected wins. Median outcomes and opponent strength are shown separately; they are not added together into another luck score.</p><p><strong>Performance power.</strong> 70% season all-play percentage + 30% last-three-week all-play percentage, scaled to 100. This is observed performance, not predictive roster strength. Recent form is the mean of the last three completed scores.</p><p><strong>Lineup efficiency.</strong> Dynamic programming assigns each available player to at most one legal starting slot. Unknown eligibility or missing player points makes the optimum unavailable. No fabricated injury context or pregame judgment.</p><p><strong>Schedule multiverse.</strong> Original scores face the chosen manager’s historical weekly opponents. Self-matchups substitute the schedule donor. These are per-team thought experiments, not an alternate valid league schedule.</p><p><strong>Playoff model.</strong> Seeded empirical bootstrap from completed team scores, 3,000 paths, actual future matchups. Team scores sampled independently; no injury, projection, player correlation, or roster-strength adjustment. Standard wins/points seeding only. Final exact standings ties use roster ID deterministically as a modeling convention. Locked winners modify sampled scores minimally to enforce the chosen winner.</p><p><strong>Privacy.</strong> League IDs, selected owner ID, and bookmarks stay in this browser. Read-only Sleeper access. No trades or roster changes can be submitted.</p><p><a href="https://docs.sleeper.com/" target="_blank" rel="noopener">Sleeper API documentation ↗</a></p>`,
  );
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.page) {
    page = d.page;
    search = "";
    shell();
    window.scrollTo(0, 0);
  } else if (d.team) {
    selected = Number(d.team);
    rooting = [];
    page = "profile";
    $("#dialog").close();
    shell();
    window.scrollTo(0, 0);
  } else if (d.view) {
    view = d.view;
    shell();
  } else if (d.week) {
    matchWeek = Number(d.week);
    shell();
  } else if (d.match) {
    const [w, m] = d.match.split(":").map(Number);
    matchupDialog(w, m);
  } else if (d.player) {
    playerDialog(d.player);
  } else if (d.labTeam) {
    selected = Number(d.labTeam);
    rooting = [];
    page = "lab";
    other = T.find((t) => t.id !== selected)?.id;
    shell();
    window.scrollTo(0, 0);
  } else if (d.rival) {
    [selected, other] = d.rival.split(":").map(Number);
    rooting = [];
    shell();
    window.scrollTo(0, 0);
  } else if (d.lock) {
    const [w, m, id] = d.lock.split(":").map(Number);
    if (id) locks[`${w}:${m}`] = id;
    else delete locks[`${w}:${m}`];
    sim = null;
    rooting = [];
    shell();
  } else if (d.season) {
    if (busy) return;
    $("#dialog").close();
    if (archives.has(d.season)) {
      const cached = archives.get(d.season);
      if (!history.some(l => l.league_id === d.season)) {
        busy = true;
        try { history = await discoverHistory(cached.league); }
        catch { history = [cached.league]; }
        finally { busy = false; }
      }
      D = cached;
      asOf = completed(D);
      matchWeek = asOf;
      recompute();
      shell();
      toast("Historical snapshot loaded · " + D.league.season);
    } else await sync(d.season);
  } else if (d.bookmark) {
    bookmarks = bookmarks.includes(d.bookmark)
      ? bookmarks.filter((x) => x !== d.bookmark)
      : [...bookmarks, d.bookmark];
    save("rivalry-bookmarks", bookmarks);
    shell();
  } else if (d.action) {
    switch (d.action) {
      case "close":
        $("#dialog").close();
        break;
      case "refresh":
        await sync();
        break;
      case "method":
        method();
        break;
      case "import":
        modal(
          "Bring your league to life.",
          `<p>Enter a Sleeper NFL league ID. Scores, managers, settings, transactions, and available historical links are imported automatically.</p><form id="import-form"><label for="league-id">Sleeper league ID</label><input id="league-id" inputmode="numeric" pattern="[0-9]{15,22}" required value="${esc(D.league.league_id)}"><button class="primary" type="submit">Import league ↗</button></form>`,
        );
        break;
      case "myteam":
        modal(
          "Choose your perspective.",
          `<p>Your selection is remembered on this device.</p><label for="my-manager">Your manager</label><select id="my-manager">${options(T.find((t) => t.owner_id === myOwner)?.id || selected)}</select><button class="primary" data-action="set-manager">Open my intelligence ↗</button>`,
        );
        break;
      case "set-manager":
        selected = Number($("#my-manager").value);
        rooting = [];
        myOwner = team(selected)?.owner_id;
        save("rivalry-manager", myOwner);
        page = "profile";
        $("#dialog").close();
        shell();
        break;
      case "simulate":
        if (simulationBusy) break;
        simulationBusy = true;
        b.disabled = true;
        b.textContent = "Exploring season paths…";
        {
          const worker = new Worker("./simulation-worker.js", {
            type: "module",
          });
          const runLeague = D.league.league_id,
            runWeek = asOf,
            runTeam = selected,
            runLocks = JSON.stringify(locks);
          worker.onmessage = ({ data }) => {
            simulationBusy = false;
            worker.terminate();
            if (data.error) {
              toast("Simulation failed: " + data.error);
              shell();
              return;
            }
            if (
              runLeague !== D.league.league_id ||
              runWeek !== asOf ||
              runTeam !== selected ||
              runLocks !== JSON.stringify(locks)
            ) {
              shell();
              return;
            }
            ({ baseline, sim, rooting } = data);
            shell();
            toast("Season paths and your rooting guide are ready.");
          };
          worker.onerror = () => {
            simulationBusy = false;
            worker.terminate();
            toast("Simulation could not run. Please retry.");
            shell();
          };
          worker.postMessage({
            teams: T,
            future: D.weeks.slice(Math.min(asOf, regularEnd()), regularEnd()),
            spots: D.league.settings.playoff_teams,
            locks,
            selected,
          });
        }
        break;
      case "reset-sim":
        locks = {};
        sim = null;
        rooting = [];
        shell();
        break;
      case "history":
        {
          busy = true;
          b.disabled = true;
          try {
            let l = D.league;
            const found = [l],
              seen = new Set([l.league_id]);
            while (
              l.previous_league_id &&
              found.length < 12 &&
              !seen.has(l.previous_league_id)
            ) {
              toast("Discovering season history…");
              l = await get("league/" + l.previous_league_id);
              if (!l) break;
              seen.add(l.league_id);
              found.push(l);
            }
            history = found;
            toast(`Found ${found.length} linked seasons.`);
          } catch (e) {
            toast("Historical discovery failed: " + e.message);
          } finally {
            busy = false;
            shell();
          }
        }
        break;
      case "saved":
        modal(
          "Your saved moments.",
          bookmarks.length
            ? bookmarks
                .map((id) => {
                  const [league, week] = id.split(":");
                  return `<p>League ${esc(league)} · Week ${esc(week)} <button class="text-button" data-season="${esc(league)}">Open season ↗</button></p>`;
                })
                .join("")
            : "<p>Save a moment from the season chronicle to keep it here.</p>",
        );
        break;
      case "quality":
        modal(
          "Data health & provenance",
          `<p><strong>Source:</strong> Sleeper public API<br><strong>League:</strong> ${esc(D.league.league_id)}<br><strong>Retrieved:</strong> ${esc(new Date(D.fetchedAt).toLocaleString())}<br><strong>League status:</strong> ${esc(D.league.status)}<br><strong>Completed boundary:</strong> week ${completed(D)}<br><strong>Viewing:</strong> through week ${asOf}<br><strong>Imported:</strong> ${D.rosters.length} rosters · ${D.weeks.length} matchup weeks · ${D.transactions.length} transactions</p><p>${(D.issues || []).map(esc).join("<br>") || "All requested core endpoints responded at retrieval."}</p><p>The initial view is a timestamped real-data snapshot. Manual refresh fetches Sleeper again. Automatic refresh runs every five minutes while this page is visible. Failed refreshes retain the prior snapshot with its original timestamp.</p><p>Unavailable: reliable historical pregame projections, injury timing, NFL schedule feed, causal trade grades, exact playoff clinching, championship probabilities. No substitute values are generated.</p>`,
        );
        break;
      case "export":
        {
          const rows = [
            [
              "manager",
              "team",
              "wins",
              "losses",
              "ties",
              "points_for",
              "all_play_rate",
              "expected_wins",
              "luck",
            ],
            ...T.map((t) => [
              t.manager,
              t.name,
              t.wins,
              t.losses,
              t.ties,
              t.pf,
              t.ap,
              t.expected,
              t.luck,
            ]),
          ];
          const csv = rows
            .map((r) =>
              r
                .map(
                  (v) =>
                    '"' +
                    String(v)
                      .replace(/^[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\r\n");
          const url = URL.createObjectURL(
            new Blob([csv], { type: "text/csv" }),
          );
          const a = document.createElement("a");
          a.href = url;
          a.download = `rivalry-${D.league.season}-week-${asOf}.csv`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          toast("Standings exported with the selected week boundary.");
        }
        break;
    }
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "scenario-week") {
    scenarioWeek = Number(e.target.value);
    shell();
  }
  if (e.target.id === "asof") {
    asOf = Number(e.target.value);
    recompute();
    shell();
  }
  if (e.target.id === "lab-team") {
    selected = Number(e.target.value);
    rooting = [];
    if (other === selected) other = T.find((t) => t.id !== selected)?.id;
    shell();
  }
  if (e.target.id === "donor") {
    other = Number(e.target.value);
    shell();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "swing") {
    swing = Number(e.target.value);
    $("#swing-value").textContent = "+" + f(swing) + " points";
    $("#butterfly").innerHTML = butterfly(team(selected));
  }
  if (["trade-search", "player-search"].includes(e.target.id)) {
    const id = e.target.id,
      start = e.target.selectionStart;
    search = e.target.value;
    shell();
    $("#" + id).setSelectionRange(start, start);
  }
});
document.addEventListener("submit", async (e) => {
  if (e.target.id === "import-form") {
    e.preventDefault();
    const id = $("#league-id").value.trim();
    $("#dialog").close();
    await sync(id);
  }
});
window.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    !["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName)
  ) {
    e.preventDefault();
    const input = $(".search");
    if (input) input.focus();
  }
});
try {
  const r = await fetch("./data/initial.json");
  if (!r.ok) throw Error("Initial snapshot unavailable");
  D = await r.json();
  asOf = completed(D);
  matchWeek = Math.min(17, Number(D.league.settings.leg) || asOf || 1);
  archives.set(D.league.league_id, D);
  try {
    const index = await (await fetch("./data/history.json")).json();
    history = index;
    await Promise.all(
      index
        .filter((l) => l.league_id !== D.league.league_id)
        .map(async (l) => {
          const r = await fetch("./data/" + l.league_id + ".json");
          if (r.ok) archives.set(l.league_id, await r.json());
        }),
    );
  } catch {}
  recompute();
  shell();
  const last = saved("rivalry-last-id", D.league.league_id);
  if (last !== D.league.league_id) await sync(last);
  setInterval(() => {
    if (
      !document.hidden &&
      !busy &&
      !$("#dialog").open &&
      asOf === completed(D)
    )
      sync();
  }, 300000);
} catch (e) {
  $("#app").innerHTML =
    `<div class="boot"><div class="brand">RIVALRY</div><h2>Connection interrupted.</h2><p>${esc(e.message)}</p><button onclick="location.reload()">Try again</button></div>`;
}

function thresholdPanel() {
  const r = sim?.find((x) => x.id === selected);
  if (!r) return "";
  return (
    '<h3 style="margin-top:24px">Your qualification frontier</h3><p style="font-size:11px">Playoff qualification within sampled paths at each final win-equivalent total. This is not an exact clinching threshold.</p>' +
    Object.entries(r.records)
      .sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([wins, v]) =>
        bar(
          wins + " wins · " + v.total + " paths",
          (v.qualified / v.total) * 100,
          100,
          pct(v.qualified / v.total),
        ),
      )
      .join("")
  );
}
function rootingPanel() {
  if (!rooting.length) return "";
  return (
    '<h3 style="margin-top:28px">Your next-week rooting guide</h3><p style="font-size:11px">Personalized for ' +
    esc(name(selected)) +
    ". Paired 1,500-run interventions per matchup, without your manual locks. The two columns show your qualification chance when each side is forced to win. Differences under about 3 percentage points are weak evidence.</p>" +
    rooting
      .map(
        (r) =>
          '<div class="match"><div class="match-line"><strong>' +
          esc(name(r.aOdds >= r.bOdds ? r.a : r.b)) +
          '</strong><span class="lime">' +
          f(Math.abs(r.aOdds - r.bOdds) * 100) +
          ' pp swing</span></div><p style="font-size:11px;margin:0">' +
          esc(name(r.a)) +
          " wins: " +
          pct(r.aOdds) +
          " · " +
          esc(name(r.b)) +
          " wins: " +
          pct(r.bOdds) +
          "<br>Bye chance: " +
          pct(r.aBye) +
          " vs. " +
          pct(r.bBye) +
          "</p></div>",
      )
      .join("")
  );
}
function duelPanel(pair) {
  const a = team(pair[0].roster_id),
    b = team(pair[1].roster_id),
    d = duel(
      a.games.map((g) => g.points),
      b.games.map((g) => g.points),
    );
  if (!d || a.games.length < 3 || b.games.length < 3)
    return notice(
      "Not enough completed history for an empirical matchup model.",
    );
  return (
    notice(
      "EMPIRICAL BASELINE · Every historical score from one team is paired with every score from the other. Descriptive resampling, not a roster-aware projection or pregame archived forecast.",
    ) +
    '<div class="stats">' +
    stat(
      esc(a.manager),
      pct(d.win),
      "Win frequency in resampled score pairs",
      "lime",
    ) +
    stat("Tie", pct(d.tie), d.samples + " score pairs") +
    stat("Within 5 points", pct(d.close), "Close-game frequency") +
    stat("30+ point margin", pct(d.blowout), "Either team wins by 30+") +
    "</div>"
  );
}

function archivePanel() {
  if (!history.length) return "";
  const aggregates = new Map();
  for (const l of history) {
    const data = archives.get(l.league_id);
    if (!data) continue;
    const end = Math.min(
      completed(data),
      (l.settings.playoff_week_start || 18) - 1,
    );
    const rows = analyze(data.rosters, data.users, data.weeks.slice(0, end));
    const final = (data.bracket || []).find((m) => m.p === 1 && m.w != null);
    for (const t of rows) {
      if (!t.owner_id) continue;
      const row = aggregates.get(t.owner_id) || {
        name: t.manager,
        wins: 0,
        losses: 0,
        ties: 0,
        points: 0,
        seasons: 0,
        titles: 0,
      };
      row.wins += t.wins;
      row.losses += t.losses;
      row.ties += t.ties;
      row.points += t.pf;
      row.seasons++;
      row.titles += final?.w === t.id ? 1 : 0;
      aggregates.set(t.owner_id, row);
    }
  }
  return panel(
    "The league legacy",
    '<div class="panel-body"><div class="metric-grid">' +
      history
        .map((l) => {
          const d = archives.get(l.league_id);
          const fin = d?.bracket?.find((m) => m.p === 1 && m.w != null),
            r = d?.rosters.find((r) => r.roster_id === fin?.w),
            u = d?.users.find((u) => u.user_id === r?.owner_id);
          return (
            '<div class="metric"><span class="eyebrow">' +
            esc(l.season) +
            " SEASON</span><strong>" +
            (fin ? "♛" : "◷") +
            "</strong><p>" +
            (fin
              ? esc(u?.display_name || "Roster " + fin.w)
              : "Champion not verified") +
            '</p><button class="text-button" data-season="' +
            esc(l.league_id) +
            '">Explore season ↗</button></div>'
          );
        })
        .join("") +
      '</div></div><div class="table-wrap"><table><thead><tr><th>Seasons</th><th>Manager</th><th>Career record</th><th>Points</th><th>Verified titles</th></tr></thead><tbody>' +
      [...aggregates.values()]
        .sort((a, b) => b.titles - a.titles || b.wins - a.wins)
        .map(
          (t) =>
            "<tr><td>" +
            t.seasons +
            "</td><td>" +
            esc(t.name) +
            "</td><td>" +
            t.wins +
            "–" +
            t.losses +
            (t.ties ? "–" + t.ties : "") +
            "</td><td>" +
            f(t.points) +
            "</td><td>" +
            t.titles +
            "</td></tr>",
        )
        .join("") +
      "</tbody></table></div>",
    "",
    "Loaded seasons only. Regular-season career totals are joined by stable owner ID. Championships require a recorded winner in the title-game bracket; no inferred titles. Raw points across seasons are descriptive, since scoring rules can change.",
  );
}

function exchangeDialog() {
  modal(
    "The roster-fit experiment.",
    '<p>Explore a hypothetical exchange without submitting a trade. Player values are the mean of their last three recorded roster-week scores through the selected week, including zeros. These are descriptive inputs, not projections or market values. Current rosters are used.</p><div class="controls"><label>First manager<select id="exchange-a">' +
      options(selected) +
      '</select></label><label>Second manager<select id="exchange-b">' +
      options(other) +
      '</select></label></div><div id="exchange-assets"></div><button class="primary" data-action="calculate-exchange">Compare legal starting lineups ↗</button><div id="exchange-results"></div>',
  );
  exchangeAssets();
}
function exchangeAssets() {
  const a = team($("#exchange-a").value),
    b = team($("#exchange-b").value);
  $("#exchange-assets").innerHTML =
    '<div class="split">' +
    [a, b]
      .map(
        (t, i) =>
          '<div class="asset"><h3>' +
          esc(t.manager) +
          " sends</h3>" +
          (t.players || [])
            .map(
              (id) =>
                '<label style="display:flex;align-items:center;gap:8px;margin:7px 0"><input style="width:auto;margin:0" type="checkbox" name="send-' +
                i +
                '" value="' +
                esc(id) +
                '">' +
                esc(player(id)) +
                " <small>" +
                esc(D.players?.[id]?.position || "?") +
                "</small></label>",
            )
            .join("") +
          "</div>",
      )
      .join("") +
    "</div><p>Draft picks and FAAB are excluded from this production experiment. Unknown player scoring or eligibility makes the comparison unavailable. Roster-size and transaction legality are not validated here.</p>";
  $("#exchange-results").innerHTML = "";
}
document.addEventListener("change", (e) => {
  if (["exchange-a", "exchange-b"].includes(e.target.id)) exchangeAssets();
});
document.addEventListener("click", (e) => {
  const action = e.target.closest("button")?.dataset.action;
  if (action === "roster-lab") exchangeDialog();
  if (action === "calculate-exchange") {
    const a = team($("#exchange-a").value),
      b = team($("#exchange-b").value);
    const ids = (i) =>
      [
        ...document.querySelectorAll('input[name="send-' + i + '"]:checked'),
      ].map((e) => e.value);
    try {
      const r = rosterExchange(
        D,
        a,
        b,
        ids(0),
        ids(1),
        Math.min(asOf, regularEnd()),
      );
      $("#exchange-results").innerHTML =
        '<h3 style="margin-top:25px">Usable lineup production</h3>' +
        ["a", "b"]
          .map((key, i) => {
            const v = r[key];
            return (
              '<div class="story"><h3>' +
              esc([a, b][i].name) +
              "</h3>" +
              (!v.before || !v.after
                ? "<p>Unavailable: at least one player lacks recorded scoring, eligibility, or a complete legal lineup.</p>"
                : '<div class="metric"><strong class="' +
                  (v.after.score >= v.before.score ? "lime" : "red") +
                  '">' +
                  sign(v.after.score - v.before.score) +
                  "</strong><small>" +
                  f(v.before.score) +
                  " before → " +
                  f(v.after.score) +
                  " after</small></div><details><summary>Proposed legal starting lineup</summary>" +
                  v.after.lineup
                    .sort((a, b) => a.index - b.index)
                    .map(
                      (p) =>
                        '<div class="match-line"><span>' +
                        esc(p.slot) +
                        " · " +
                        esc(player(p.id)) +
                        "</span><span>" +
                        f(p.points) +
                        "</span></div>",
                    )
                    .join("") +
                  "</details>") +
              "</div>"
            );
          })
          .join("");
    } catch (error) {
      $("#exchange-results").innerHTML = notice(esc(error.message));
    }
  }
});
