import {makeCourtside} from './courtside.js';
import {teamColor} from './rivalry-home.js';
import {missingPortraitMetadataIds,portraitUrl,splitName} from './rv-portrait.js';
import {fetchMarkets} from './markets.js';
import {fetchSleeperProjections} from './sleeper-projections.js';
import {fetchNflGames} from './live-projection.js';
import './rivalry-charts.js';
import {teamIdentity} from './nfl-teams.js';
import {renderKdstResearch as renderKdst} from './kdst-research-ui.js';
import {headshotUrl} from './player-market-projection.js';
import {fetchProjectionArchive} from './market-archive-client.js';
import {registerMarketAccuracyLeague} from './market-accuracy-client.js';
import {nflWeek,retainWeekSelections,needsLeagueRefresh} from './week-refresh.js';
import {installPageUsability,jumpPageFromHash,publicPage,revealCurrentRoute} from './page-jumps.js';
import { installLiveMatchups } from "./live-matchups.js";
import { weeklyEdition } from "./weekly-edition.js";
import {weeklyBoard, weeklyShare} from "./weekly-board.js";
import { assetTrail, tradeFits } from "./trade-stories.js";
import { benchmark } from "./prop-benchmark.js";
import { renderPlayoffLive } from "./playoff-live.js";
import "./market-ledger-ui.js";
import { makeUpgradeUI } from "./upgrade-ui.js";
import { evaluateTrade } from "./trade-engine.js";
import {
  forecastView,
  projectionView,
  projectionResult,
} from "./intelligence-ui.js";
import { backtest } from "./forecast.js";
import { parseCSV, importProjections } from "./projections.js";
import { powerEvidence } from "./power.js";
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
import { gameDialogHtml } from "./rv-game.js";
import { normalizeWeekly, buildGameRows, scoringField, OUT_STATUSES } from "./player-weeks.js";
import { buildActualGames, setActual, getActual } from "./actual-ppg.js";
import { myTeamHtml, recordedPpg } from "./rv-team.js";
import { compareStats, compareHtml } from "./rv-compare.js";
import { snapshotNumbers, rollChanges, rememberOrigin, expandFromCard, closeToCard, closeSheet, installImmersion, toggleGameDay, installDialogMotion, setPlayerList, adjacentPlayer } from "./rv-motion.js";
import { loadLeague, completed, get, discoverHistory, leaguesForUsername } from "./api.js";
import { linkedSnapshots, historyCoverage, ownerMeetings } from './history-data.js';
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
  sampleLeague,
  T = [],
  page = jumpPageFromHash(location.hash) || "overview",
  view = "actual",
  selected = 0,
  other = 0,
  asOf = 0,
  homeWeekPinned = false,
  matchWeek = 1,
  matchWeekPinned = false,
  locks = {},
  sim = null,
  baseline = null,
  busy = false,
  history = [],
  primaryLeagueId = null,
  historyLoading = false,
  historyFailures = new Map(),
  historyGeneration = 0,
  bookmarks = [],
  myOwner = null,
  onboarding = true,
  hasActiveLeague = false,
  selectorMessage = '',
  lookupResults = [],
  recentLeagues = saved('rivalry-recent-leagues', []),
  search = "",
  playerPosition = 'ALL',
  playerNflTeam = 'ALL',
  playerOrder = 'average',
  swing = 5,
  rooting = [],
  simulationBusy = false,
  scenarioWeek = 0,
  archives = new Map(),
  tradeCache = new Map(),
  powerCache = null,
  playoffConfig = { reseed: false, finalWeeks: 1 },
  tradeFilter = "all",
  rootingGoal = "auto",
  forecastModel = "adaptive",
  projectionPack = null,
  projectionManager = 0,
  projectionCSV = "",
  projectionWorker = null,
  scenarioWorker = null;
let lastSyncAt=0,lastWeekCheck=0,weekCheckPending=null;
const pages = [
  ["overview", "◈", "Game day"],
  ["standings", "▤", "Standings"],
  ["managers", "◎", "Manager DNA"],
  ["matchups", "⚑", "Matchup center"],
  ["lab", "⤨", "Weekly Scenarios"],
  ["roster", "◉", "Current Teams"],
  ["kdst", "◈", "D/ST & Kicker"],
  ["boom", "✦", "Boom Tracker"],
  ["market", "▥", "Market Intelligence"],
  ["rivalries", "⇄", "Rivalry atlas"],
  ["trades", "⇆", "Trade intelligence"],
  ["history", "◷", "Time machine"],
  ["players", "◇", "Player room"],
];
const upgrade = makeUpgradeUI({
  esc, f, pct, panel, heading, player: (id) => player(id), teamLink, options, get,
  getState: () => ({ D, T, asOf, selected, archives, history }),
  rerender: (pages) => { if (pages.includes(page)) shell(); },
});
const team = (id) => T.find((t) => t.id === Number(id));
const name = (id) => team(id)?.name || `Team ${id}`;
const player = (id) =>
  D.players?.[id]?.full_name ||
  [D.players?.[id]?.first_name, D.players?.[id]?.last_name]
    .filter(Boolean)
    .join(" ") ||
  `Player ${id}`;
const regularEnd = () =>
  Math.min(18, (D.league.settings.playoff_week_start || 19) - 1);
const weeks = () => D.weeks.slice(0, Math.min(asOf, regularEnd()));
const record = (t) => `${t.wins}–${t.losses}${t.ties ? "–" + t.ties : ""}`;
function avatar(t, large = false) {
  const owner=D?.users?.find(user=>String(user.user_id)===String(t.owner_id));
  const image=/^[a-zA-Z0-9_-]{8,}$/.test(String(owner?.avatar??''))?`https://sleepercdn.com/avatars/thumbs/${owner.avatar}`:null;
  return `<span class="avatar ${large ? "large" : ""}" style="--h:${(t.id * 47) % 360}">${esc(t.manager.slice(0, 2).toUpperCase())}${image?`<img src="${image}" alt="" loading="lazy" onerror="this.remove()">`:''}</span>`;
}
function downloadCSV(filename, rows) {
  const safe = (v) => {
    let s = String(v ?? "");
    if (/^[=+@\-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const url = URL.createObjectURL(
    new Blob([rows.map((r) => r.map(safe).join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function projectionImportDialog() {
  modal(
    "Add your evidence.",
    `<p>Import weekly fantasy-point projections scored for this league. Only use data you are permitted to use. This file stays on this device and never replaces actual Sleeper scores.</p><label>Source / scoring description<input id="projection-source" maxlength="180" placeholder="e.g. My projections · league PPR scoring"></label><div class="controls"><label>Season<input id="projection-season" type="number" value="${esc(D.league.season)}"></label><label>NFL week<input id="projection-week" type="number" min="1" max="18" value="${Math.min(18, completed(D) + 1)}"></label></div><label>Projection CSV<input id="projection-file" type="file" accept=".csv,text/csv"></label><div id="projection-mapping"></div><label style="display:flex;gap:10px;align-items:center;margin-top:20px"><input type="checkbox" id="projection-attest" style="width:auto;margin:0">I confirm this file uses the selected season, week and this league’s scoring.</label><p id="projection-status" role="status"></p>`,
  );
}
document.addEventListener("change", async (e) => {
  if (e.target.id === "forecast-model") {
    forecastModel = e.target.value;
    shell();
  }
  if (e.target.id === "projection-manager") {
    projectionManager = Number(e.target.value);
    projectionWorker?.terminate();
    $("#projection-result").innerHTML = "";
  }
  if (e.target.id === "projection-file")
    try {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 2000000) throw Error("Choose a CSV smaller than 2 MB.");
      projectionCSV = await file.text();
      const [headers, ...rows] = parseCSV(projectionCSV);
      $("#projection-mapping").innerHTML =
        `<p>${rows.length} rows detected. Map columns before importing. Duplicate player/week rows are rejected.</p><div class="controls">${[
          ["id", "Sleeper player ID"],
          ["points", "Projected points"],
          ["week", "NFL week"],
        ]
          .map(
            ([key, label]) =>
              `<label>${label}<select id="map-${key}">${headers.map((h) => `<option value="${esc(h)}" ${h === { id: "player_id", points: "points", week: "week" }[key] ? "selected" : ""}>${esc(h)}</option>`).join("")}</select></label>`,
          )
          .join(
            "",
          )}</div><button class="primary" data-action="projection-save">Validate & import</button>`;
      $("#projection-status").textContent = "";
    } catch (error) {
      $("#projection-mapping").innerHTML = "";
      $("#projection-status").textContent = error.message;
    }
});
document.addEventListener("click", (e) => {
  const action = e.target.closest("button")?.dataset.action;
  if (action === "projection-import") projectionImportDialog();
  if (action === "projection-template")
    downloadCSV("rivalry-projection-template.csv", [
      ["player_id", "points", "week"],
      [
        "REPLACE_WITH_SLEEPER_ID",
        "REPLACE_WITH_PROJECTION",
        Math.min(18, completed(D) + 1),
      ],
    ]);
  if (action === "projection-clear") {
    projectionWorker?.terminate();
    projectionPack = null;
    save('rivalry-projections:'+D.league.league_id, null);
    shell();
  }
  if (action === "projection-save")
    try {
      const source = $("#projection-source").value.trim(),
        season = $("#projection-season").value,
        week = Number($("#projection-week").value);
      if (!$("#projection-attest").checked)
        throw Error(
          "Confirm the season, week and league scoring before importing.",
        );
      if (
        !source ||
        season !== String(D.league.season) ||
        !Number.isInteger(week) ||
        week !== Math.min(18, completed(D) + 1)
      )
        throw Error(
          "Provide a source, the active season and the upcoming NFL week.",
        );
      const points = importProjections(
        projectionCSV,
        Object.fromEntries(
          ["id", "points", "week"].map((k) => [k, $("#map-" + k).value]),
        ),
        D.players,
        week,
        season,
      );
      projectionPack = {
        source,
        season,
        week,
        points,
        league: D.league.league_id,
        at: new Date().toISOString(),
      };
      save('rivalry-projections:'+D.league.league_id, projectionPack);
      $("#dialog").close();
      shell();
      toast("Projection file validated. Actual scores remain separate.");
    } catch (error) {
      $("#projection-status").textContent = error.message;
    }
  if (action === "projection-export" && projectionPack)
    downloadCSV("rivalry-projections.csv", [
      ["player_id", "points", "week", "season", "source"],
      ...Object.entries(projectionPack.points).map(([id, p]) => [
        id,
        p,
        projectionPack.week,
        projectionPack.season,
        projectionPack.source,
      ]),
    ]);
  if (action === "export-forecast") {
    const r = backtest(weeks(), forecastModel);
    downloadCSV("rivalry-forecast-backtest.csv", [
      [
        "season",
        "week",
        "team_a",
        "team_b",
        "probability",
        "observed_win_equivalent",
        "model",
      ],
      ...r.rows.map((x) => [
        D.league.season,
        x.week,
        name(x.a),
        name(x.b),
        x.p,
        x.result,
        forecastModel,
      ]),
    ]);
  }
  if (action === "projection-run" && projectionPack) {
    projectionWorker?.terminate();
    const target = $("#projection-result"),
      snapshot = D,
      pack = projectionPack;
    target.innerHTML = "<p>Comparing legal lineups in the background…</p>";
    const worker = (projectionWorker = new Worker("./projection-worker.js", {
      type: "module",
    }));
    worker.onmessage = ({ data }) => {
      if (target.isConnected && D === snapshot && pack === projectionPack)
        target.innerHTML = data.error
          ? notice(esc(data.error))
          : projectionResult(data.result, esc, player);
      worker.terminate();
    };
    worker.onerror = () => {
      if (target.isConnected)
        target.innerHTML = notice(
          "Analysis could not complete. Try a smaller projection file.",
        );
      worker.terminate();
    };
    worker.postMessage({
      data: D,
      id: projectionManager || selected,
      points: pack.points,
      week: pack.week,
    });
  }
});
function teamLink(t) {
  return `<button class="team-button" data-team="${t.id}">${avatar(t)}<span><span class="team-name">${esc(t.name)}</span>${t.manager!==t.name?`<span class="team-sub">${esc(t.manager)}</span>`:''}</span></button>`;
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
  return `<div class="page-head"><div><div class="eyebrow">${kicker}</div><h1>${title}</h1><p>${subtitle}</p></div><span class="pill"><span class="status-dot"></span>${esc(D.league.season)} SEASON · WEEK ${Math.min(asOf, regularEnd())}</span></div>`;
}
function notice(text) {
  return `<div class="notice">${text}</div>`;
}
function panel(title, body, action = "", note = "") {
  return `<section class="panel"><div class="panel-head"><h2>${title}</h2>${action}</div>${body}${note ? `<div class="note">${note}</div>` : ""}</section>`;
}
function spark(values, color = "var(--lime)", height = 140, labels = values.map((_, i) => i + 1)) {
  if (!values.length) return "<p>No completed scores yet.</p>";
  const lo = Math.min(...values) * 0.8,
    hi = Math.max(...values) * 1.1 || 1;
  const points = values.map((v, i) => [
    12 + (i * 376) / Math.max(values.length - 1, 1),
    height - 12 - ((v - lo) / (hi - lo || 1)) * (height - 30),
  ]);
  return `<div class="rv-chart-wrap"><div class="rv-chart-scale"><span>${f(hi,0)} pts</span><span>${f(lo,0)} pts</span></div><svg class="rv-spark" viewBox="0 0 400 ${height}" role="img" tabindex="0" data-values="${values.map(Number).join(',')}" data-labels="${labels.map(Number).join(',')}" aria-label="Weekly scores: ${values.map((v) => f(v)).join(", ")}"><path d="M12 ${height - 12}H388 M12 ${height / 2}H388 M12 12H388" stroke="#40576a" stroke-dasharray="3 5" fill="none"/><path d="M${points.map((p) => p.join(",")).join("L")}" stroke="${color}" stroke-width="2.5" fill="none"/><line class="rv-spark-crosshair" x1="12" x2="12" y1="10" y2="${height-12}" opacity="0"/><circle class="rv-spark-focus" cx="12" cy="${points[0][1]}" r="6" opacity="0"/>${points.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${color}"><title>Week ${labels[i]}: ${f(values[i])}</title></circle>`).join("")}</svg><div class="rv-chart-weeks"><span>Week ${labels[0]}</span><span>${labels.length>1?'Week '+labels.at(-1):'Actual points'}</span></div></div>`;
}
function bar(label, value, max = 100, text = f(value), color = "var(--lime)") {
  return `<div class="bar-row"><span>${label}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.max(0, (value / max) * 100))}%;background:${color}"></div></div><span class="mono">${text}</span></div>`;
}
function recompute() {
  tradeCache.clear();
  powerCache = null;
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
  scenarioWorker?.terminate();
  scenarioWorker = null;
  simulationBusy = false;
}
function leagueSelector() {
  const recent = recentLeagues.filter((league) => league?.id && league?.name).slice(0, 5);
  return `<main id="main" class="league-selector"><div class="selector-brand"><span class="brand-mark" aria-hidden="true"><i></i><i></i></span>RIVALRY</div><div class="selector-layout"><div><span class="eyebrow">YOUR LEAGUE STARTS HERE</span><h1>Find your league.</h1><p>Enter your Sleeper username to choose from your 2026 NFL leagues, or import a league by ID. No account or password needed.</p></div><div class="selector-panel"><div class="selector-methods"><form id="username-form"><label for="sleeper-username">Sleeper username</label><div class="selector-input"><input id="sleeper-username" autocomplete="username" required placeholder="Your Sleeper username"><button class="primary" type="submit" ${busy?'disabled':''}>Find leagues</button></div></form><form id="import-form"><label for="league-id">Sleeper league ID</label><div class="selector-input"><input id="league-id" inputmode="numeric" pattern="[0-9]{15,22}" required placeholder="Numeric league ID"><button type="submit" ${busy?'disabled':''}>Import by ID</button></div></form></div><p id="selector-status" role="status">${esc(selectorMessage)}</p>${lookupResults.length?`<div class="selector-results"><h2>Choose a league</h2>${lookupResults.map((l)=>`<button data-import-league="${esc(l.league_id)}"><strong>${esc(l.name)}</strong><span>${esc(l.season)} · ${Number(l.total_rosters)||0} teams · ${esc(l.status||'Unknown status')}</span></button>`).join('')}</div>`:''}${recent.length?`<div class="selector-results"><h2>Recent leagues</h2>${recent.map((l)=>`<button data-import-league="${esc(l.id)}"><strong>${esc(l.name)}</strong><span>${esc(l.season)} · ${esc(l.id)}</span></button>`).join('')}</div>`:''}<div class="selector-footer">${linkedUser?`<span class="selector-linked">Linked to <strong>${esc(linkedUser.name)}</strong></span><button data-action="unlink-sleeper">Unlink account</button>`:''}<button data-action="sample-league">Explore the sample league</button>${hasActiveLeague?'<button data-action="cancel-selector">Back to league</button>':''}</div></div></div></main>`;
}
const sections = [
  ["Game week", ["overview", "matchups", "market", "lab"]],
  ["Front office", ["roster", "trades", "players", "boom"]],
  ["League", ["standings", "managers", "rivalries", "history"]],
];
function navigation(compact = false) {
  return sections.map(([section, ids]) => {
    const links = ids.map(id => {
      const [, icon, label] = pages.find(item => item[0] === id);
      if (compact) return '<option value="' + id + '"' + (page === id ? ' selected' : '') + '>' + esc(label) + '</option>';
      return '<button data-page="' + id + '"' + (page === id ? ' class="active" aria-current="page"' : '') +
        '><span class="icon" aria-hidden="true">' + icon + '</span>' + esc(label) + '</button>';
    }).join('');
    return compact ? '<optgroup label="' + section + '">' + links + '</optgroup>' :
      '<div class="nav-group"><span>' + section + '</span>' + links + '</div>';
  }).join('');
}
const homeMarketCache=new Map();
const sleeperProjectionCache=new Map();
const liveGamesCache=new Map();
function requestLiveGames(season,week){
 const key=`${season}:${week}`,old=liveGamesCache.get(key);
 if(old&&(old.loading||Date.now()-old.at<60000))return;
 liveGamesCache.set(key,{...old,loading:true,at:Date.now()});
 fetchNflGames(season,week).then(games=>liveGamesCache.set(key,{games,at:Date.now()}))
  .catch(error=>liveGamesCache.set(key,{error:error.message,at:Date.now()}))
  .finally(()=>{if(page==='overview'&&!homeWeekPinned&&D?.league.season===season&&nflWeek(D)===week)shell()});
}
function requestSleeperProjection(season,week,scoring){
 const key=`${season}:${week}:${scoring?.rec}`;const old=sleeperProjectionCache.get(key);
 if(old&&(old.loading||Date.now()-old.at<600000))return;
 sleeperProjectionCache.set(key,{...old,loading:true,at:Date.now()});
 fetchSleeperProjections(season,week,scoring).then(pack=>sleeperProjectionCache.set(key,{pack,at:Date.now()}))
  .catch(error=>sleeperProjectionCache.set(key,{error:error.message,at:Date.now()}))
  .finally(()=>{if((page==='overview'||page==='kdst')&&D?.league.season===season&&nflWeek(D)===week)shell()});
}
function requestHomeMarkets(season){
 const entry=homeMarketCache.get(season);
 if(entry&&(entry.loading||Date.now()-entry.at<1800000))return;
 homeMarketCache.set(season,{...entry,loading:true,at:Date.now()});
 fetchMarkets(season).then(games=>homeMarketCache.set(season,{games,at:Date.now()}))
  .catch(error=>homeMarketCache.set(season,{games:entry?.games||[],error:error.message,at:Date.now()}))
  .finally(()=>{if(page==='overview'&&D?.league.season===season)shell()});
}
let homeOddsAttemptedKey='';
const court = makeCourtside({esc,f,pct,teamLink,avatar,score,pairs,record,options,completed,powerPanel,player,state:()=>({D,T,page,selected,me:myTeamId(),asOf,homeWeekPinned,busy,view,sim,simulationBusy,projectionPack,sleeperPack:sleeperProjectionCache.get(`${D?.league.season}:${nflWeek(D)}:${D?.league.scoring_settings?.rec}`)?.pack,sleeperProjectionError:sleeperProjectionCache.get(`${D?.league.season}:${nflWeek(D)}:${D?.league.scoring_settings?.rec}`)?.error,liveGames:liveGamesCache.get(`${D?.league.season}:${nflWeek(D)}`)?.games,forecastModel,marketGames:homeMarketCache.get(D?.league.season)?.games,marketLoading:homeMarketCache.get(D?.league.season)?.loading,marketError:homeMarketCache.get(D?.league.season)?.error,personalized:!!myOwner,sampleMode:D?.league.league_id===sampleLeague?.league.league_id})});
let renderedPage = null;
let kdstArtifact=null,kdstLoad=null,kdstFetchAt=0,kdstWeek=0,kdstMode='mean',kdstRange=[],kdstFilter='all';
function requestKdst(){
 if(kdstLoad||kdstArtifact&&Date.now()-kdstFetchAt<1800000)return;
 kdstFetchAt=Date.now();
 kdstLoad=Promise.all([
   fetch(`/data/kdst-model.json?v=${Math.floor(kdstFetchAt/1800000)}`).then(response=>{if(!response.ok)throw Error(`HTTP ${response.status}`);return response.json()}),
   fetch(`/data/kdst-kickers.json?v=${Math.floor(kdstFetchAt/1800000)}`).then(response=>response.ok?response.json():null).catch(()=>null)
 ])
 .then(([data,kickerDepth])=>{kdstArtifact={...data,kickerDepth};if(page==='kdst'||page==='overview')shell()})
 .catch(error=>{if(!kdstArtifact)kdstArtifact={error:error.message};if(page==='kdst')shell()})
 .finally(()=>{kdstLoad=null});
}
let removePageUsability = null;
let handledSectionHash = null;
function shell(){
 page=publicPage(page);
 const pageChanged = renderedPage !== page;
 const openGames=page==='market'?[...document.querySelectorAll('.market-game[open]')].map(node=>node.dataset.gameKey):[];
 const oldFocus=document.activeElement?.id, cursor=document.activeElement?.selectionStart;
 removePageUsability?.();
 if(onboarding){$('#app').innerHTML=leagueSelector();renderedPage=null;return;}
 if(page==='overview'){requestHomeMarkets(D.league.season);if(!homeWeekPinned&&nflWeek(D)>completed(D)){requestSleeperProjection(D.league.season,nflWeek(D),D.league.scoring_settings);requestLiveGames(D.league.season,nflWeek(D));}}
 if(page==='kdst'){requestSleeperProjection(D.league.season,nflWeek(D),D.league.scoring_settings);requestKdst();}
 else if(page==='overview'&&nflWeek(D)>=Number(D.league.settings.playoff_week_start||19))requestKdst();
 const numbersBefore=!pageChanged&&renderedPage?snapshotNumbers():null;
 $('#app').innerHTML=court.shell(render().replaceAll(' ↗',''));
 if(numbersBefore)rollChanges(numbersBefore);
 if(page==='overview')requestAnimationFrame(()=>document.querySelectorAll('[data-scroll-target]').forEach(syncCarousel));
 for(const thumb of document.querySelectorAll('.rv-wk-thumb')){thumb.style.setProperty('--pos',thumb.dataset.from);requestAnimationFrame(()=>requestAnimationFrame(()=>thumb.style.setProperty('--pos',thumb.dataset.to)));}
 if(saved('rivalry-sidebar-collapsed',false))document.querySelector('.premium-app')?.classList.add('sidebar-collapsed');
 if(page==='overview') setFeedFilter('mine');
 for(const key of openGames)for(const node of document.querySelectorAll('.market-game'))if(node.dataset.gameKey===key)node.open=true;
 removePageUsability=installPageUsability(document.querySelector('#main'),page);
 revealCurrentRoute(document.querySelector('.section-nav'));
 renderedPage = page;
 const sectionPage=jumpPageFromHash(location.hash);
 if(pageChanged && sectionPage && sectionPage!==page) window.history.replaceState(null,'',location.pathname+location.search);
 if(pageChanged && sectionPage!==page) window.scrollTo({top:0,left:0,behavior:'instant'});
 if(sectionPage===page && handledSectionHash!==location.hash){
   const hash=location.hash;
   handledSectionHash=hash;
   requestAnimationFrame(()=>document.getElementById(hash.slice(1))?.scrollIntoView({block:'start'}));
 }
 if(!pageChanged&&oldFocus&&document.getElementById(oldFocus)){const node=document.getElementById(oldFocus);node.focus();if(node.setSelectionRange&&typeof cursor==='number')node.setSelectionRange(cursor,cursor);}
 if(['history','rivalries','boom','draft'].includes(page)&&!historyLoading&&history.some(l=>!archives.has(l.league_id)&&!historyFailures.has(l.league_id))) void ensureHistoricalSeasons();
 if(page==='overview'&&!homeWeekPinned&&!sim&&!simulationBusy){const key=D.league.league_id+':'+asOf;if(homeOddsAttemptedKey!==key){homeOddsAttemptedKey=key;queueMicrotask(()=>{if(page==='overview'&&D.league.league_id+':'+asOf===key)runScenario()})}}
}
function setFeedFilter(kind){
 const feed=document.querySelector('.premium-feed-list');
 if(!feed)return;
 for(const button of document.querySelectorAll('[data-feed-filter]'))button.setAttribute('aria-pressed',String(button.dataset.feedFilter===kind));
 for(const row of feed.querySelectorAll('[data-feed-kind]'))row.hidden=kind==='nfl'?row.dataset.feedKind!=='nfl':kind==='mine'&&row.dataset.feedKind!=='mine';
 let empty=feed.querySelector('.premium-feed-empty');
 if(!empty){empty=document.createElement('p');empty.className='premium-feed-empty';feed.append(empty);}
 empty.textContent=kind==='nfl'?'No verified NFL slate observations available.':kind==='mine'?'No recent verified events for this team.':'No verified league activity yet.';
 empty.hidden=!!feed.querySelector('[data-feed-kind]:not([hidden])');
}
function syncCarousel(row){
 const controls=row.closest('.rv-carousel')?.querySelectorAll('[data-scroll-row]');
 if(!controls?.length)return;
 const overflow=row.scrollWidth-row.clientWidth;
 controls[0].disabled=overflow<4||row.scrollLeft<4;
 controls[1].disabled=overflow<4||row.scrollLeft>=overflow-4;
}
document.addEventListener('scroll',event=>{if(event.target?.matches?.('[data-scroll-target]'))syncCarousel(event.target)},true);
document.addEventListener('click',e=>{
 const button=e.target.closest('button');if(!button)return;
 if(button.dataset.scrollRow){const row=document.querySelector(`[data-scroll-target="${button.dataset.scrollRow}"]`);if(row)row.scrollBy({left:Number(button.dataset.direction)*Math.max(150,row.clientWidth*.78),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});return;}
 if(button.dataset.weekPick){const select=document.querySelector('#asof');if(select&&select.value!==button.dataset.weekPick){select.value=button.dataset.weekPick;select.dispatchEvent(new Event('change',{bubbles:true}))}return;}
 if(button.dataset.rosterTab){
  const kind=button.dataset.rosterTab;
  for(const tab of document.querySelectorAll('[data-roster-tab]'))tab.setAttribute('aria-pressed',String(tab.dataset.rosterTab===kind));
  for(const group of document.querySelectorAll('[data-roster-group]'))group.hidden=group.dataset.rosterGroup!==kind;
  document.querySelectorAll('[data-scroll-target]').forEach(syncCarousel);return;}
 if(button.dataset.feedFilter){setFeedFilter(button.dataset.feedFilter);return;}
 if(button.dataset.action==='toggle-sidebar'){
   const app=document.querySelector('.premium-app');if(!app)return;
   if(matchMedia('(max-width:700px)').matches){const open=app.classList.toggle('sidebar-open');button.setAttribute('aria-expanded',String(!!open));}
   else{const collapsed=app.classList.toggle('sidebar-collapsed');save('rivalry-sidebar-collapsed',collapsed);button.setAttribute('aria-expanded',String(!collapsed));}
   return;
 }
 if(button.dataset.action==='feed'){
   if(page!=='overview'){page='overview';shell();}
   document.querySelector('.premium-feed')?.scrollIntoView({block:'start',behavior:'smooth'});return;
 }
 if(button.dataset.action==='global-search'){
   modal('Search RIVALRY',`<label for="global-player-search">Players and league teams</label><input id="global-player-search" class="premium-global-search" type="search" autocomplete="off" placeholder="Search a player or team…"><div id="global-search-results" class="premium-search-results" aria-live="polite"></div>`);
   document.querySelector('#global-player-search')?.focus();return;
 }
 if(button.dataset.action==='open-player-market'){
   const id=button.dataset.playerId;document.querySelector('#dialog')?.close();page='market';shell();
   const input=document.querySelector('[data-player-search]');if(input){input.value=player(id);input.dispatchEvent(new Event('input',{bubbles:true}));input.scrollIntoView({block:'center'});}return;
 }
 if(button.dataset.profileTab){
   const dialog=document.querySelector('#dialog');for(const tab of dialog.querySelectorAll('[data-profile-tab]'))tab.setAttribute('aria-selected',String(tab===button));
   for(const panel of dialog.querySelectorAll('[data-profile-panel]'))panel.hidden=panel.dataset.profilePanel!==button.dataset.profileTab;return;
 }
 if(button.dataset.page)document.querySelector('.premium-app')?.classList.remove('sidebar-open');
});
document.addEventListener('input',e=>{
 if(e.target.id!=='global-player-search'||!D)return;
 const query=e.target.value.trim().toLowerCase(),target=document.querySelector('#global-search-results');if(!target)return;
 if(query.length<2){target.innerHTML='<p>Type at least two letters.</p>';return;}
 const rostered=new Set(T.flatMap(t=>t.players||[]));
 const players=Object.entries(D.players||{}).filter(([id,p])=>rostered.has(id)&&(p.full_name||`${p.first_name||''} ${p.last_name||''}`).toLowerCase().includes(query)).slice(0,12);
 const teams=T.filter(t=>t.name.toLowerCase().includes(query)||t.manager.toLowerCase().includes(query)).slice(0,6);
 target.innerHTML=players.map(([id,p])=>`<button data-player="${esc(id)}">${esc(p.full_name||`${p.first_name||''} ${p.last_name||''}`)} <small>${esc(p.position||'')} · ${esc(p.team||'FA')}</small></button>`).join('')+teams.map(t=>`<button data-team="${t.id}">${esc(t.name)} <small>${esc(t.manager)}</small></button>`).join('')||'<p>No rostered players or league teams match.</p>';
});
document.addEventListener('keydown',e=>{
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();document.querySelector('[data-action="global-search"]')?.click();}
 if(e.key==='Escape')document.querySelector('.premium-app')?.classList.remove('sidebar-open');
});
window.addEventListener('hashchange',()=>{
 const linkedPage=jumpPageFromHash(location.hash);
 if(!linkedPage) return;
 if(linkedPage!==page){page=linkedPage;handledSectionHash=null;shell();}
 else handledSectionHash=location.hash;
});
function render() {
  if (!T.length)
    return '<div class="empty"><h2>No rosters available</h2><p>Import a league with assigned rosters to explore its history.</p></div>';
  return (
    {
      overview: () => court.home()+(kdstArtifact?.projections?.some(p=>String(p.season)===String(D.league.season))&&nflWeek(D)>=Number(D.league.settings.playoff_week_start||19)?'<aside class="kdst-home-link"><div><span>PLAYOFF STREAMING</span><h2>Make every roster spot count.</h2><p>Compare D/ST and kicking opportunities for the remaining playoff weeks, with league scoring and ownership in view.</p></div><button data-page="kdst">Open playoff planner →</button></aside>':''),
      kdst: () => kdstArtifact?.error?`<div class="empty"><h2>D/ST & Kicker Intelligence unavailable</h2><p>${esc(kdstArtifact.error)}</p><button data-action="kdst-retry">Try again</button></div>`:kdstArtifact?renderKdst({artifact:kdstArtifact,data:D,week:kdstWeek||nflWeek(D),currentWeek:nflWeek(D),mode:kdstMode,range:kdstRange,filter:kdstFilter,selected,sleeperPack:sleeperProjectionCache.get(`${D.league.season}:${nflWeek(D)}:${D.league.scoring_settings?.rec}`)?.pack,esc}):'<div class="empty"><h2>Loading D/ST & Kicker Intelligence</h2><p>Reading the validated model artifact.</p></div>',
      standings: court.standings,
      managers: court.managers,
      profile,
      matchups,
      lab,
      rivalries,
      trades,
      history: timeMachine,
      players,
      ...upgrade,
      market: () => upgrade.market(),
    }[page]?.() || overview()
  );
}
function marketBenchmark() {
  const rows = benchmark.stats.map(row => '<tr><td>' + esc(row.label) + '</td><td>' + row.n +
    '</td><td>' + f(row.mae, 2) + '</td><td>' + sign(row.bias) + '</td></tr>').join('');
  return panel('How close were the closing lines?', '<div class="table-wrap"><table><thead><tr><th>Player market</th><th>Graded player-games</th><th>Mean absolute error</th><th>Actual minus line</th></tr></thead><tbody>' +
    rows + '</tbody></table></div>', '<a href="https://theoddsgap.com/data/answers/historical-player-prop-odds">The Odds Gap sample</a>',
    'October 19 to 25, 2026. Each player and game counts once per market. Errors use the units of the recorded statistic. A single week gives limited evidence about long-term accuracy.');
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
  const edition = weeklyEdition(D, asOf);
  const board = pairs(edition.rows);
  const own = team(selected);
  const matchup = board.find(pair => pair.some(row => row.roster_id === selected));
  const opponent = matchup?.find(row => row.roster_id !== selected);
  const title = asOf
    ? `${esc(leader.name)} sets the standard.`
    : "A new season. A clean slate.";
  return (
    '<section class="gameday"><header><span>'+esc(D.league.name)+'</span><span>'+esc(D.league.season)+' &middot; WEEK '+edition.week+'</span></header><h1>Game day</h1>'+
    (matchup ? '<div class="marquee">'+matchup.map(r=>'<div><small>'+ (r.roster_id===selected?'Your team':'Opponent')+'</small><b>'+esc(team(r.roster_id)?.manager)+'</b><strong>'+f(score(r),2)+'</strong></div>').join('')+'</div>' : '<p>Awaiting weekly pairings</p>')+
    '<footer><span>'+(edition.active?'Week in progress':'Weekly result')+'</span>'+ (matchup?'<button data-match="'+edition.week+':'+matchup[0].matchup_id+'">Box score &rarr;</button>':'')+'</footer></section>'+
    '<nav class="gameday-nav" aria-label="Week coverage"><button data-page="market">NFL slate</button><button data-page="matchups">League matchups</button><button data-lab-team="'+selected+'">Playoff race</button></nav>'+
    (edition.active ? '<live-matchups></live-matchups>' : '') +
    (!edition.active && board.length ? '<section class="scoreboard" aria-label="Weekly matchups">' + board.map(([a,b]) =>
      '<button data-match="' + edition.week + ':' + a.matchup_id + '"><small>W' + edition.week + (edition.active ? ' / WEEK IN PROGRESS' : ' / FINAL') + '</small>' +
      [a,b].map((r) => '<span><b>' + esc(team(r.roster_id)?.manager) + '</b><strong>' + f(score(r), 2) + '</strong></span>').join('') + '</button>'
    ).join('') + '</section>' : '') +
    '<div class="week-story"><div><small>' + (edition.active ? 'YOUR MATCHUP' : 'WEEKLY RESULT') + '</small><h2>' +
    (edition.active && opponent ? esc(own.manager) + ' vs ' + esc(team(opponent.roster_id)?.manager) :
      close ? esc(team(close[0].roster_id)?.manager) + ' and ' + esc(team(close[1].roster_id)?.manager) + ' finished ' +
      f(Math.abs(score(close[0])-score(close[1])),2) + ' points apart' : 'League scoreboard') +
    '</h2><p>' + (edition.active ? 'Scores through the latest Sleeper sync. Playoff scenarios use finalized weekly results.' :
      'Open the closest matchup to see the starters and the points that decided it.') + '</p></div><div class="week-links">' +
    ((edition.active ? matchup : close) ? '<button data-match="' + edition.week + ':' + (edition.active ? matchup : close)[0].matchup_id + '">Open box score</button>' : '') +
    '<button class="primary" data-lab-team="' + selected + '">Playoff implications</button></div></div>' +
    `<div class="stats">${stat("League scoring", f(mean(T.map((t) => t.avg))), "Average points / team / completed week")}${stat("Performance leader", pct(leader.ap), esc(leader.manager) + " · all-play win rate", "lime")}${stat("Schedule swing", sign(lucky.luck), esc(lucky.manager) + " · wins above expectation")}${stat("Season high", top ? f(top.points) : "—", top ? esc(top.team.manager) + " · week " + top.week : "Awaiting completed scores")}</div><div class="grid"><div>${standingsPanel(true)}${panel(
      "Last completed matchups",
      paired
        .slice(0, 3)
        .map((p) => matchCard(p, Math.min(asOf, regularEnd())))
        .join(""),
      '<button class="text-button" data-page="matchups">All matchups ↗</button>',
    )}</div><div>${panel("Under the surface", `<article class="story"><span class="eyebrow lime">SCHEDULE STRENGTH</span><h3>${esc(unlucky.name)} has earned more than the record shows.</h3><p>${f(unlucky.expected)} expected wins against ${f(unlucky.wins + unlucky.ties * 0.5)} actual win-equivalents. Replay the season against another schedule.</p><button class="text-button" data-lab-team="${unlucky.id}">Enter the multiverse ↗</button></article><article class="story"><span class="eyebrow blue">CLOSEST MATCHUP</span><h3>${close ? `${f(Math.abs(score(close[0]) - score(close[1])), 2)} points between two different stories.` : "Every result leaves a trail."}</h3><p>${close ? `${esc(name(close[0].roster_id))} and ${esc(name(close[1].roster_id))} delivered the closest matchup in week ${Math.min(asOf, regularEnd())}.` : "Completed results will reveal the turning points."}</p><button class="text-button" data-page="rivalries">Explore the rivalry atlas ↗</button></article><article class="story"><span class="eyebrow">MANAGER PROFILE</span><h3>A league-wide view. A manager-sized focus.</h3><p>Choose your team for a personal scoring fingerprint, legal-lineup hindsight, and the opponents who shape your season.</p></article>`)}</div></div><div class="section-title"><h2>Follow your curiosity</h2><span class="eyebrow">THERE’S MORE TO THE STORY</span></div><div class="feature-grid"><button class="feature" data-page="lab"><span class="symbol">⤨</span><h3>The schedule multiverse</h3><p>Your exact scores. Someone else’s road. Discover how much the draw matters.</p></button><button class="feature" data-page="rivalries"><span class="symbol">⇄</span><h3>Every rivalry has receipts</h3><p>Head-to-head history, close calls, and the matchups worth circling.</p></button><button class="feature" data-page="history"><span class="symbol">◷</span><h3>Rewind the league</h3><p>Follow the moments that made a season. Explore the history behind the names.</p></button></div>`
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
                    b.pf - a.pf ||
                    b.pa - a.pa,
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
    (view === "power" ? powerPanel() : "") +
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
  requestActual();
  const t = team(selected),
    e = efficiency(t),
    rivals = T.filter((x) => x.id !== t.id)
      .map((x) => ({ t: x, games: t.games.filter((g) => g.opponent === x.id) }))
      .filter((x) => x.games.length)
      .sort((a, b) => b.games.length - a.games.length);
  const rank = [...T].sort((a, b) => b.wins + 0.5 * b.ties - a.wins - 0.5 * a.ties || b.pf - a.pf).findIndex((x) => x.id === t.id) + 1;
  return `${t.id !== myTeamId() ? `<div class="rv-viewing"><span>Viewing <strong>${esc(t.name)}</strong></span><button data-action="back-to-me">Back to my team</button></div>` : ''}${myTeamHtml({ D, T, t, rank, eff: e, esc, f, pct, record, avatar })}<div class="split">${panel(
    "A season in scores",
    `<div class="panel-body">${spark(
      t.games.map((g) => g.points),
      "var(--lime)",
      180,
    )}<div class="chart-labels"><span>WEEK 1</span><span>${f(t.avg)} AVG · ${f(t.form)} LAST 3</span><span>WEEK ${t.games.length}</span></div></div>`,
  )}${panel("Your scoring fingerprint", `<div class="panel-body">${bar("All-play strength", t.ap * 100)}${bar("Above-median weeks", t.medianWins, Math.max(t.games.length, 1), f(t.medianWins, 1) + " / " + t.games.length)}${bar("Lineup capture", e.rate === null ? 0 : e.rate * 100, 100, e.rate === null ? "N/A" : pct(e.rate))}<p style="font-size:11px;margin-top:20px">${t.luck < 0 ? `The schedule has cost ${f(-t.luck)} win-equivalents relative to weekly scoring rank.` : `Results are ${f(t.luck)} win-equivalents ahead of weekly scoring rank.`} Scoring variation is descriptive; it does not establish a manager’s decision-making quality.</p><button class="text-button" data-lab-team="${t.id}">Test a different road ↗</button></div>`)}</div>${managerInsights(t)}${panel("Lineup hindsight · legally playable points", `<div class="table-wrap"><table><thead><tr><th>Week</th><th>Opponent</th><th>Actual result</th><th>Starter points</th><th>Optimal legal</th><th>Left available</th></tr></thead><tbody>${e.rows.map((g) => `<tr><td><button class="text-button" data-match="${g.week}:${g.raw.matchup_id}">W${g.week} ↗</button></td><td>${esc(name(g.opponent))}</td><td>${f(g.points)}</td><td>${f(g.starterScore)}</td><td>${g.optimal ? f(g.optimal.score) : "Unavailable"}</td><td class="${g.optimal && g.optimal.score - g.starterScore > 15 ? "red" : ""}">${g.optimal ? f(g.optimal.score - g.starterScore) : "—"}</td></tr>`).join("")}</tbody></table></div>`, "", "Optimal lineups use the roster captured for that week, exact slot eligibility, and each player at most once. Actual result may include commissioner overrides. No historical pregame projections: missed points are hindsight, not proof of a bad decision.")}<div class="split">${panel("Rivalry receipts", `<div class="panel-body">${rivals.map((r) => `<div class="match-line">${teamLink(r.t)}<span>${r.games.filter((g) => g.result === 1).length}–${r.games.filter((g) => g.result === 0).length}${r.games.some((g) => g.result === 0.5) ? "–" + r.games.filter((g) => g.result === 0.5).length : ""} <small>H2H</small></span></div>`).join("") || "<p>No completed head-to-head games.</p>"}</div>`)}</div>`;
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
  const live = !final && w === Number(D.league.settings.leg);
  const top = Math.max(...pair.map(score));
  const gap = Math.abs(score(pair[0]) - score(pair[1]));
  const side = (m, i) => {
    const t = team(m.roster_id);
    const win = final && score(m) === top && gap > 0;
    return `<div class="rv-mc-side ${win ? "win" : ""} ${i ? "right" : ""}">${avatar(t, true)}<button class="team-button rv-mc-name" data-team="${t.id}"><span class="team-name">${esc(t.name)}</span><span class="team-sub">${record(t)}</span></button><b class="rv-mc-score">${f(score(m), 2)}</b></div>`;
  };
  const total = score(pair[0]) + score(pair[1]) || 1;
  const share = (score(pair[0]) / total) * 100;
  const lead = score(pair[0]) >= score(pair[1]) ? pair[0] : pair[1];
  return `<div class="match rv-mc ${final ? "final" : live ? "live" : ""}" data-match="${w}:${pair[0].matchup_id}" role="button" tabindex="0" aria-label="Open box score"><div class="match-meta"><span class="rv-mc-state">${live ? '<i class="rv-live-dot"></i>' : ""}${final ? "Final" : live ? "Live" : "Scheduled"}</span><span class="rv-mc-open">Box score ↗</span></div><div class="rv-mc-body">${side(pair[0], 0)}<span class="rv-mc-vs">VS</span>${side(pair[1], 1)}</div><div class="rv-mc-bar" aria-hidden="true"><i style="width:${share.toFixed(1)}%"></i></div><p class="rv-mc-foot">${final && gap > 0 ? `${esc(team(lead.roster_id).name)} won by ${f(gap, 2)}` : final ? "Tied" : gap > 0 ? `${esc(team(lead.roster_id).name)} leads by ${f(gap, 2)}` : "Level"}</p></div>`;
}
installLiveMatchups(() => ({data:D,teams:T,through:asOf,esc,name}));
function matchups() {
  const archive = `<div class="section-title rv-mu-title"><div><h2>Week ${matchWeek} matchups</h2><span class="eyebrow">${matchWeek <= completed(D) ? "FINAL SCORES" : "LIVE / SCHEDULED"}</span></div>${matchWeek !== nflWeek(D) ? '<button class="rv-mu-return" data-action="current-week">Current week ↗</button>' : ""}</div><div class="week-buttons rv-weeks">${D.weeks.map((_, i) => `<button data-week="${i + 1}" class="${matchWeek === i + 1 ? "active" : ""}">W${i + 1}</button>`).join("")}</div>${notice(matchWeek <= completed(D) ? `Week ${matchWeek} is marked completed by the league’s last-scored-week boundary.` : "These scores are live, scheduled, or not yet verified complete. They do not enter completed-week rankings.")}<div class="rv-mc-grid">${pairs(D.weeks[matchWeek - 1] || []).map((p) => matchCard(p, matchWeek)).join("")}</div>`;
  return (
    (() => {
      const wk = D.weeks[matchWeek - 1] ?? [];
      const prs = pairs(wk).filter((x) => x[0] && x[1]);
      const sc = (r) => Number(r.points ?? 0);
      const played = prs.filter((x) => sc(x[0]) + sc(x[1]) > 0);
      const tile = (k, v, sub) => `<div><small>${k}</small><strong>${v}</strong><span>${sub}</span></div>`;
      const high = [...wk].sort((x, y) => sc(y) - sc(x))[0];
      const close = [...played].sort((x, y) => Math.abs(sc(x[0]) - sc(x[1])) - Math.abs(sc(y[0]) - sc(y[1])))[0];
      const blow = [...played].sort((x, y) => Math.abs(sc(y[0]) - sc(y[1])) - Math.abs(sc(x[0]) - sc(x[1])))[0];
      const nm = (r) => esc(team(r.roster_id)?.manager ?? name(r.roster_id));
      return `<header class="rv-lh rv-mu-hero"><div class="rv-lh-top"><div><p class="rv-lh-k">MATCHUPS · WEEK ${matchWeek}</p><h1>Where the week is decided.</h1><p class="rv-lh-sub">Open any matchup to trace the result to individual players.</p></div></div><div class="rv-lh-tiles">${tile("Matchups", prs.length, matchWeek <= completed(D) ? "final" : "live or scheduled")}${tile("Top score", high && sc(high) ? f(sc(high), 1) : "—", high && sc(high) ? nm(high) : "no scores yet")}${tile("Closest", close ? f(Math.abs(sc(close[0]) - sc(close[1])), 1) : "—", close ? nm(close[0]) + " v " + nm(close[1]) : "no scores yet")}${tile("Biggest margin", blow ? f(Math.abs(sc(blow[0]) - sc(blow[1])), 1) : "—", blow ? nm(sc(blow[0]) > sc(blow[1]) ? blow[0] : blow[1]) : "no scores yet")}</div></header>`;
    })() +
    archive +
    "<live-matchups></live-matchups>"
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
  const future = scenarioFuture();
  const supported =
    !D.league.settings.divisions &&
    !D.league.settings.league_average_match &&
    [4, 6, 8].includes(D.league.settings.playoff_teams) &&
    T.every((t) => t.games.length >= 3) &&
    future.length > 0 && future.every((w) => pairs(w).length * 2 === T.length);
  const row = (sim ?? baseline)?.find((r) => r.id === selected);
  const share = (key) => (row ? pct(row[key] / row.n) : "—");
  const tab = (id, label) => `<button data-lab-tab="${id}" ${labTab === id ? 'class="active" aria-pressed="true"' : 'aria-pressed="false"'}>${label}</button>`;
  const hero = `<header class="rv-lh rv-ph2"><div class="rv-lh-top"><div><p class="rv-lh-k">PLAYOFFS · WEEK ${Math.max(1, completed(D))}</p><h1>The road to the trophy.</h1><p class="rv-lh-sub">${esc(t.name)}'s odds, every scenario and the exact math — one place.</p></div><button class="rv-lh-btn" data-lab-tab="scenarios">Explore a scenario →</button></div><div class="rv-lh-tiles"><div><small>Make playoffs</small><strong>${row ? pct(row.odds) : "—"}</strong><span>${esc(t.name)}</span></div><div><small>First-round bye</small><strong>${row ? share("bye") : "—"}</strong><span>top seed reward</span></div><div><small>Reach final</small><strong>${row ? share("finals") : "—"}</strong><span>championship game</span></div><div><small>Win title</small><strong>${row ? share("champion") : "—"}</strong><span>${sim ? "with your locks" : "model estimate"}</span></div></div></header>`;
  const tabs = `<div class="rv-lab-tabs" role="group" aria-label="Playoff sections">${tab("overview", "Overview")}${tab("scenarios", "Scenarios")}${tab("odds", "Title odds")}${tab("clinch", "Clinching")}${tab("whatif", "What-ifs")}</div>`;
  const views = {
    overview: court.playoffSummary() + (rooting.length?'<details class="deep-dive weekly-disclosure"><summary>Explore matchup stakes & rooting interests</summary>'+weeklyBoard(rooting, completed(D)+scenarioWeek+1, name, esc)+'</details>':''),
    scenarios: panel(
      "Remaining schedule",
      '<div class="panel-body">' + scenarioControls(future, supported) +
      '<div id="sim-results" aria-live="polite">' + simulationResults() + '</div></div>',
      "",
      "Three thousand reproducible model paths. Unlocked scores use adaptive historical distributions. A winner-only lock samples score pairs consistent with that winner. A narrow historical range can use the league scoring distribution. Bracket configuration is a model assumption.",
    ),
    odds: panel("Title odds", '<div class="panel-body">' + titleOdds() + '<div id="rooting-results">' + rootingPanel() + '</div></div>'),
    clinch: renderPlayoffLive({ D, teams: T, selected, asOf, locks, esc }) || '<p class="notice">Clinching scenarios are not available for this league and week.</p>',
    whatif: `<div class="controls"><label>Borrow a schedule<select id="donor">${options(other)}</select></label><button class="text-button" data-action="method">How the experiments work ↗</button></div><div class="split">${panel("Schedule multiverse", `<div class="panel-body"><span class="eyebrow lime">FIXED SCORES · ALTERNATE OPPONENTS</span><h2 style="font-size:42px;margin:16px 0">${f(swaps.find((x) => x.t.id === other)?.w)} win-equivalents</h2><p style="font-size:12px">${esc(t.name)} against ${esc(name(other))}’s opponents, versus ${f(t.wins + t.ties * 0.5)} in reality.</p>${swaps.map((x) => bar(esc(x.t.manager), x.w, Math.max(t.games.length, 1), f(x.w), x.t.id === other ? "var(--lime)" : "#647458")).join("")}</div>`, "", "Scores stay in their original weeks. If the borrowed opponent is you, the donor becomes your opponent. A tie counts as half a win. This is a single-team counterfactual, not a coherent league rescheduling.")} ${panel("The road, week by week", `<div class="table-wrap" style="margin-top:22px"><table><thead><tr><th>Week</th><th>Alternate opponent</th><th>Your score</th><th>Their score</th><th>Result</th></tr></thead><tbody>${comparison.map((g) => `<tr><td>${g.week}</td><td>${esc(name(g.opponent))}</td><td>${f(g.points)}</td><td>${f(g.against)}</td><td class="${g.result === 1 ? "lime" : g.result === 0 ? "red" : ""}">${g.result === 1 ? "W" : g.result === 0 ? "L" : "T"}</td></tr>`).join("")}</tbody></table></div>`)}</div>${panel("The butterfly effect", `<div class="panel-body"><div class="controls"><label>Add points to each of your completed weeks <input type="range" class="range" id="swing" min="0" max="30" step="0.5" value="${swing}"></label><strong class="lime" id="swing-value">+${f(swing)} points</strong></div><div id="butterfly">${butterfly(t)}</div></div>`, "", "Sensitivity analysis, not an assertion that these points were available. Other teams’ scores stay fixed. No probabilities are implied.")} `,
  };
  return hero + tabs + `<div class="rv-lab-view">${views[labTab] ?? views.overview}</div>`;
}
function butterfly(t) {
  const changed = t.games.filter(
    (g) =>
      g.against != null && outcome(g.points + swing, g.against) !== g.result,
  );
  return `<h3>${changed.length} result${changed.length === 1 ? "" : "s"} change with +${f(swing)} points.</h3>${changed.map((g) => `<div class="match-line"><button class="text-button" data-match="${g.week}:${g.raw.matchup_id}">Week ${g.week} vs. ${esc(name(g.opponent))} ↗</button><span>${g.result === 0 ? "Loss" : "Tie"} → ${outcome(g.points + swing, g.against) === 1 ? "Win" : "Tie"}</span></div>`).join("") || '<p style="font-size:12px">None of the completed results cross the win/tie boundary at this score change.</p>'}`;
}
function runScenario() {
  if (
    Number(D.league.settings.playoff_week_start || 15) +
      (D.league.settings.playoff_teams === 4 ? 2 : 3) +
      playoffConfig.finalWeeks -
      2 >
    18
  ) {
    toast(
      "This bracket would extend beyond NFL week 18. Choose a shorter championship.",
    );
    return;
  }
  if (asOf !== completed(D) || !scenarioFuture().length || D.league.settings.divisions ||
    D.league.settings.league_average_match || ![4, 6, 8].includes(D.league.settings.playoff_teams) ||
    T.some((t) => t.games.length < 3) || scenarioFuture().some((w) => pairs(w).length * 2 !== T.length)) return;
  scenarioWorker?.terminate();
  simulationBusy = true;
  shell();
  {
    const worker = scenarioWorker = new Worker("./simulation-worker.js", {
      type: "module",
    });
    const runLeague = D.league.league_id,
      runWeek = asOf,
      runTeam = selected,
      runLocks = JSON.stringify(locks),
      runPlayoff = JSON.stringify(playoffConfig);
    worker.onmessage = ({ data }) => {
      simulationBusy = false;
      worker.terminate();
      scenarioWorker = null;
      if (data.error) {
        toast("Simulation failed: " + data.error);
        shell();
        return;
      }
      if (
        runLeague !== D.league.league_id ||
        runWeek !== asOf ||
        runTeam !== selected ||
        runLocks !== JSON.stringify(locks) ||
        runPlayoff !== JSON.stringify(playoffConfig)
      ) {
        shell();
        return;
      }
      ({ baseline, sim, rooting } = data);
      shell();
    };
    worker.onerror = () => {
      simulationBusy = false;
      worker.terminate();
      scenarioWorker = null;
      toast("Simulation could not run. Please retry.");
      shell();
    };
    worker.postMessage({
      teams: T,
      future: scenarioFuture(),
      week: scenarioWeek,
      spots: D.league.settings.playoff_teams,
      locks,
      selected,
      playoff: { ...playoffConfig, adaptive: true },
    });
  }
}
function scenarioFuture() {
  return D.weeks.slice(Math.min(completed(D), regularEnd()), regularEnd());
}
function scenarioControls(future, supported) {
  if (asOf !== completed(D)) return "<p>Choose the latest completed week to run live scenarios. Completed games are fixed.</p>";
  if (!future.length) {
    const bracket = (D.bracket ?? []).filter((game) => game.t1 && game.t2);
    return '<h3>Sleeper playoff bracket</h3>' + (bracket.length ? bracket.map((game) =>
      '<div class="match-line"><strong>Round ' + esc(game.r) + '</strong><span>' +
      esc(name(game.t1)) + ' vs ' + esc(name(game.t2)) + '</span><span>' +
      (game.w ? esc(name(game.w)) + ' advanced' : 'Pending') + '</span></div>').join('') :
      '<p>Sleeper has not posted playoff pairings.</p>');
  }
  if (!supported) return "<p>Forecasting requires a complete standard head-to-head schedule, 4, 6 or 8 playoff teams, and three completed games per team.</p>";
  const first = completed(D) + 1;
  const index = Math.min(scenarioWeek, future.length - 1);
  const lockRows = Object.entries(locks).map(([key, lock]) => {
    const [week] = key.split(':');
    return '<button type="button" data-lock="' + key + ':0">Remove W' + (first + Number(week)) +
      ' · ' + esc(name(lock.winner ?? lock)) + '</button>';
  }).join('');
  return '<div id="scenario-controls" class="controls upgrade-controls"><label>Perspective<select id="lab-team">' + options() + '</select></label><label>Week<select id="scenario-week">' +
    future.map((_, i) => '<option value="' + i + '"' + (i === index ? ' selected' : '') + '>Week ' + (first + i) + '</option>').join('') +
    '</select></label><label>Bracket<select id="reseed"><option value="false">Fixed bracket</option><option value="true"' +
    (playoffConfig.reseed ? ' selected' : '') + '>Reseed each round</option></select></label><label>Final<select id="final-weeks"><option value="1">One week</option><option value="2"' +
    (playoffConfig.finalWeeks === 2 ? ' selected' : '') + '>Two weeks</option></select></label></div>' +
    '<div class="scenario-grid">' + pairs(future[index]).map(([a, b]) => {
      const key = index + ':' + a.matchup_id;
      const lock = locks[key];
      const selectedWinner = lock?.winner ?? lock;
      return '<article class="scenario-game"><strong>' + esc(name(a.roster_id)) + ' vs ' + esc(name(b.roster_id)) +
        '</strong><div class="toggle-row">' + [a, b].map((row) => {
          const pressed = row.roster_id === selectedWinner;
          return '<button data-lock="' + key + ':' + row.roster_id + '" aria-pressed="' + pressed + '" class="' + (pressed ? 'active' : '') + '">' +
            esc(team(row.roster_id)?.manager ?? name(row.roster_id)) + '</button>';
        }).join('') + '</div><details><summary>Enter exact scores</summary><form class="scenario-score" data-key="' +
        key + '" data-ids="' + a.roster_id + ':' + b.roster_id + '"><label>' + esc(name(a.roster_id)) +
        '<input name="left" type="number" step=".01" required value="' + (lock?.scores?.[0] ?? '') + '"></label><label>' +
        esc(name(b.roster_id)) + '<input name="right" type="number" step=".01" required value="' + (lock?.scores?.[1] ?? '') +
        '"></label><button type="submit">Lock scores</button></form></details></article>';
    }).join('') + '</div><div class="controls upgrade-controls">' + lockRows +
    '<button class="primary" data-action="simulate">' + (simulationBusy ? 'Recalculating…' : 'Run simulation') +
    '</button><button data-action="reset-sim">Reset outcomes</button></div>';
}
function simulationResults(part = 'table') {
  if (!sim) return simulationBusy ? '<p>Recalculating season paths…</p>' : '';
  const pairs = sim.map((r) => [r, baseline.find((b) => b.id === r.id)])
    .sort((a, b) => b[0].odds - a[0].odds);
  const delta = ([r, b]) => r.odds - b.odds;
  const movers = [...pairs].sort((a, b) => delta(b) - delta(a));
  const metric = (a, b) => Math.abs(a - b) < 0.0005 ? pct(a) : pct(b) + ' → ' + pct(a) + ' <small>(' + sign((a - b) * 100) + ' pp)</small>';
  const count = (rows, key) => rows[key] / rows.n;
  const cutoff = (row) => Object.entries(row.cutoff).reduce((sum, [wins, count]) => sum + Number(wins) * count / row.n, 0);
  const row = sim.find((r) => r.id === selected);
  const original = baseline.find((r) => r.id === selected);
  const summary = Object.keys(locks).length && movers.length
    ? '<p class="scenario-impact"><strong>Biggest playoff swing</strong> ' +
      esc(name(movers[0][0].id)) + ' ' + sign(delta(movers[0]) * 100) + ' pp · ' +
      esc(name(movers.at(-1)[0].id)) + ' ' + sign(delta(movers.at(-1)) * 100) + ' pp</p>' : '';
  const wins = (result, places) => f(result.expectedWins) + '–' + f(places - result.expectedWins);
  const places = Math.max(0, regularEnd() - (D.league.settings.start_week || 1) + 1);
  const arrow = (x, y) => x === y ? x : x + ' → ' + y;
  const cutA = f(cutoff(baseline[0])), cutB = f(cutoff(sim[0]));
  return summary + '<p>Expected playoff cutoff ' + arrow(cutA, cutB) +
    ' win equivalents. 0% and 100% describe sampled paths.</p>' +
    '<div class="table-wrap"><table><thead><tr><th>Manager</th><th>Playoffs</th><th>Miss</th><th>First</th><th>Bye</th><th>Title</th><th>Expected W–L equivalents</th><th>Expected seed</th></tr></thead><tbody>' +
    pairs.map(([r, b]) => '<tr><td>' + teamLink(team(r.id)) + '</td><td>' + metric(r.odds, b.odds) +
    '</td><td>' + metric(1 - r.odds, 1 - b.odds) + '</td><td>' + metric(count(r, 'first'), count(b, 'first')) +
    '</td><td>' + (D.league.settings.playoff_teams === 6 ? metric(count(r, 'bye'), count(b, 'bye')) : '—') +
    '</td><td>' + metric(count(r, 'champion'), count(b, 'champion')) + '</td><td>' + arrow(wins(b, places), wins(r, places)) +
    '</td><td>' + arrow(f(b.expectedSeed), f(r.expectedSeed)) + '</td></tr>').join('') + '</tbody></table></div>' +
    '<details class="panel-body"><summary>Seed probabilities for ' + esc(name(selected)) + '</summary>' +
    row.seeds.map((n, i) => bar('Seed ' + (i + 1), n / row.n * 100, 100, metric(n / row.n, original.seeds[i] / original.n))).join('') +
    '</details>';
}
function titleOdds() {
  return sim ? championshipPanel() + thresholdPanel() : (simulationBusy ? '<p>Recalculating season paths…</p>' : '');
}
function rivalries() {
  const t = team(selected),
    op = team(other),
    meetings = ownerMeetings(history, archives, t.owner_id, op.owner_id),
    coverage = historyCoverage(history, archives),
    delta = meetings.reduce((s, g) => s + g.points - g.against, 0);
  const heat = T.map((a) =>
    T.map((b) =>
      a.id === b.id ? null : ownerMeetings(history, archives, a.owner_id, b.owner_id),
    ),
  );
  return (
    `<header class="rv-lh"><div class="rv-lh-top"><div><p class="rv-lh-k">THE LEAGUE · RIVALRIES</p><h1>Some matchups mean more.</h1><p class="rv-lh-sub">A rivalry atlas made from actual meetings, margins and unanswered business.</p></div></div><div class="rv-lh-tiles"><div><small>Meetings</small><strong>${meetings.length}</strong><span>completed regular-season games</span></div><div><small>${esc(t.manager)}</small><strong>${meetings.filter((g) => g.result === 1).length}–${meetings.filter((g) => g.result === 0).length}${meetings.filter((g) => g.result === 0.5).length ? "–" + meetings.filter((g) => g.result === 0.5).length : ""}</strong><span>head-to-head record</span></div><div><small>Point margin</small><strong>${delta >= 0 ? "+" : "−"}${f(Math.abs(delta))}</strong><span>${meetings.length ? "cumulative, " + esc(t.manager) + " perspective" : "no meetings yet"}</span></div><div><small>History loaded</small><strong>${coverage.loaded}/${coverage.total}</strong><span>${coverage.missing.length ? "records may be incomplete" : "linked seasons"}</span></div></div></header>`
    + `<div class="rv-vs-pick"><label>Manager<select id="lab-team">${options()}</select></label><span>VS</span><label>Rival<select id="donor">${options(other)}</select></label></div>`
    + `<section class="rv-vs"><div class="rv-vs-teams"><div class="rv-vs-side">${avatar(t, true)}<b>${esc(t.manager)}</b><strong>${meetings.filter((g) => g.result === 1).length}</strong></div><span class="rv-vs-mid">${meetings.filter((g) => g.result === 0.5).length ? `${meetings.filter((g) => g.result === 0.5).length} tied` : "VS"}</span><div class="rv-vs-side">${avatar(op, true)}<b>${esc(op.manager)}</b><strong>${meetings.filter((g) => g.result === 0).length}</strong></div></div><div class="rv-vs-meetings">${meetings.map((g) => `<div class="rv-vs-game ${g.result === 1 ? "won" : g.result === 0 ? "lost" : ""}"><small>${esc(g.season)} · Week ${g.week}</small><b>${f(g.points, 2)} — ${f(g.against, 2)}</b><button class="text-button" data-season="${esc(g.leagueId)}">Explore season ↗</button></div>`).join("") || "<p>No completed meetings in loaded seasons.</p>"}</div></section>` +
    `${panel("The league relationship map", `<div class="panel-body"><p style="font-size:11px">Rows face columns. Each square shows wins–losses–ties across loaded seasons. Select any square to open that rivalry.</p><div class="table-wrap"><table><thead><tr><th>Manager</th>${T.map((t) => `<th title="${esc(t.name)}">${esc(t.manager.slice(0, 7))}</th>`).join("")}</tr></thead><tbody>${heat.map((row, i) => `<tr><td style="text-align:left">${esc(T[i].manager)}</td>${row.map((g, j) => `<td style="padding:5px">${g === null ? '<span class="muted">—</span>' : `<button class="heat-cell" data-rival="${T[i].id}:${T[j].id}" style="background:${g.length ? (g.filter((x) => x.result === 1).length > g.filter((x) => x.result === 0).length ? "rgba(127,227,180,.18)" : "rgba(255,143,143,.14)") : "rgba(255,255,255,.04)"}" aria-label="${esc(T[i].manager)} versus ${esc(T[j].manager)}">${g.length ? `${g.filter((x) => x.result === 1).length}–${g.filter((x) => x.result === 0).length}–${g.filter((x) => x.result === 0.5).length}` : "·"}</button>`}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>`, "", "Records join managers by Sleeper owner ID. Only completed regular-season games from loaded linked seasons count.")}`
  );
}
function tradeReport(t) {
  const key = t.transaction_id + ":" + asOf;
  if (!tradeCache.has(key))
    tradeCache.set(key, evaluateTrade(D, t, Math.min(asOf, regularEnd())));
  return tradeCache.get(key);
}
function trades() {
  const ledger = D.transactions
    .filter(
      (t) =>
        t.type === "trade" &&
        t.status === "complete" &&
        Number(t.leg) <= asOf &&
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
  const reports = ledger
    .map((t) => ({ t, r: tradeReport(t) }))
    .filter(
      ({ r }) =>
        tradeFilter === "all" ||
        (tradeFilter === "covered"
          ? r.sides.some((s) => s.hindsight.available)
          : r.sides.some((s) => !s.hindsight.available)),
    );
  const covered = reports.filter(({ r }) =>
    r.sides.every((s) => s.hindsight.available),
  ).length;
  return (
    heading("Trade Intelligence","Follow the players, the lineup changes, and what each team gained.","ROSTER MANAGEMENT") +
    '<div class="section-title"><h2>Completed trades</h2></div>' +
    '<div class="controls"><input class="search" id="trade-search" value="' +
    esc(search) +
    '" placeholder="Search a manager or player…" aria-label="Search trades"><label>Evidence<select id="trade-filter"><option value="all" ' +
    (tradeFilter === "all" ? "selected" : "") +
    '>All completed trades</option><option value="covered" ' +
    (tradeFilter === "covered" ? "selected" : "") +
    '>With outcome evidence</option><option value="limited" ' +
    (tradeFilter === "limited" ? "selected" : "") +
    '>Missing evidence</option></select></label></div><div class="trade-grid">' +
    reports
      .map(
        ({ t, r }) =>
          '<article class="trade-card"><div class="match-meta"><span>WEEK ' +
          r.leg +
          " · " +
          new Date(t.created).toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
          }) +
          '</span><span class="badge">' +
          (r.sides.every((s) => s.hindsight.available)
            ? "OBSERVED REPLAY"
            : "PARTIAL EVIDENCE") +
          "</span></div><h2>" +
          r.sides.map((side) => esc(name(side.id))).join(" ⇄ ") +
          '</h2><div class="trade-sides">' +
          r.sides
            .map(
              (side) =>
                '<div><div class="eyebrow">' +
                esc(team(side.id)?.manager || name(side.id)) +
                '</div><strong class="trade-delta ' +
                (side.hindsight.delta >= 0 ? "lime" : "red") +
                '">' +
                (side.hindsight.available ? sign(side.hindsight.delta) : "—") +
                "</strong><small>usable points · " +
                side.hindsight.weeks.length +
                " verified weeks</small><p>" +
                side.incoming.map((id) => esc(player(id))).join(" + ") +
                '</p><span class="trade-signal">PRE-TRADE FIT ' +
                (side.process.available
                  ? sign(side.process.delta) + "/wk"
                  : "UNAVAILABLE") +
                "</span></div>",
            )
            .join("") +
          '</div><button class="trade-open" data-trade="' +
          esc(t.transaction_id) +
          '">Open the full trade story <span>↗</span></button></article>',
      )
      .join("") +
    "</div>" +
    (reports.length
      ? ""
      : '<div class="empty"><h2>No matching trades.</h2><p>Try a different player, manager, or evidence filter.</p></div>')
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
    (() => {
      const top = T.flatMap((t) => t.games.map((g) => ({ ...g, t }))).sort((x, y) => y.points - x.points)[0];
      const tile = (k, v, sub) => `<div><small>${k}</small><strong>${v}</strong><span>${sub}</span></div>`;
      return `<header class="rv-lh rv-hh"><div class="rv-lh-top"><div><p class="rv-lh-k">LEAGUE HISTORY</p><h1>A league worth remembering.</h1><p class="rv-lh-sub">The moments, margins and managers behind every season.</p></div></div><div class="rv-lh-tiles">${tile("Seasons", Math.max(1, history.length), "linked to this league")}${tile("Best week", top ? f(top.points, 1) : "—", top ? esc(top.t.manager) + " · W" + top.week : "no games yet")}${tile("Story moments", moments.length, "weeks on the chronicle")}${tile("Saved", bookmarks.length, "bookmarked moments")}</div></header>`;
    })() +
    `<div class="controls rv-hist-tabs"><button class="primary" data-action="history" ${busy ? "disabled" : ""}>Discover linked seasons ↗</button>${history.map((l) => `<button data-season="${esc(l.league_id)}">${esc(l.season)} · ${esc(l.name)}</button>`).join("")}<button data-action="saved">Saved moments (${bookmarks.length})</button></div>${archivePanel()}${panel("The season chronicle", `<div class="panel-body"><div class="timeline">${moments.map((m) => `<article class="timeline-item"><div class="eyebrow">${esc(D.league.season)} / WEEK ${m.week}</div><h3>${esc(name(m.high.roster_id))} owns the week.</h3><p>${f(score(m.high), 2)} points, the highest score in the league that week.${m.close ? ` The closest matchup finished ${f(Math.abs(score(m.close[0]) - score(m.close[1])), 2)} points apart.` : ""}</p><button class="text-button" data-match="${m.week}:${m.high.matchup_id}">Revisit the performance ↗</button> <button class="text-button ${bookmarks.includes(m.id) ? "bookmarked" : ""}" style="margin-left:20px" data-bookmark="${m.id}">${bookmarks.includes(m.id) ? "★ Saved" : "☆ Save moment"}</button></article>`).join("") || "<p>The first chapter begins after a completed week.</p>"}</div></div>`)}${panel(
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
  requestActual();
  for (const p of map.values()) { const a = getActual(p.id); if (a) p.values = Object.assign(a.map((g) => g.points), { exact: true }); }
  const rows = [...map.values()]
    .filter((p) => player(p.id).toLowerCase().includes(search.toLowerCase()) &&
      (playerPosition==='ALL'||D.players?.[p.id]?.position===playerPosition) &&
      (playerNflTeam==='ALL'||D.players?.[p.id]?.team===playerNflTeam))
    .sort((a, b) => playerOrder==='peak'?Math.max(...b.values)-Math.max(...a.values):
      playerOrder==='starts'?b.starts-a.starts:(ppgOf(b.values)??-1)-(ppgOf(a.values)??-1));
  const nflTeams=[...new Set([...map.keys()].map(id=>D.players?.[id]?.team).filter(Boolean))].sort();
  return (
    heading(
      "Find the player behind the points.",
      "League-scored production from rostered weeks, with the context kept intact.",
    ) +
    notice(
      "PPG is the average over every game a player actually played this season, whether started, benched or unrostered, scored with your league’s rules from Sleeper game logs. Games missed are not counted. Injury labels come from the latest player snapshot.",
    ) +
    `<div class="controls premium-player-filters rv-ptoolbar"><label>Search<input class="search" id="player-search" value="${esc(search)}" placeholder="Search a player…" aria-label="Search players"></label><label>Position<select id="player-position"><option value="ALL">All positions</option>${['QB','RB','WR','TE','K','DEF'].map(pos=>`<option value="${pos}" ${playerPosition===pos?'selected':''}>${pos}</option>`).join('')}</select></label><label>NFL team<select id="player-nfl-team"><option value="ALL">All teams</option>${nflTeams.map(code=>`<option value="${esc(code)}" ${playerNflTeam===code?'selected':''}>${esc(teamIdentity(code).name)}</option>`).join('')}</select></label><label>Sort<select id="player-order"><option value="average" ${playerOrder==='average'?'selected':''}>PPG</option><option value="peak" ${playerOrder==='peak'?'selected':''}>Highest week</option><option value="starts" ${playerOrder==='starts'?'selected':''}>Starts</option></select></label><button class="rv-cmp-open" data-compare="">Compare players</button></div>${panel(
      "The player room",
      `<div class="rv-prooms"><div class="rv-prow rv-prow-head" aria-hidden="true"><span>Player</span><span>Owner</span><span>PPG</span><span>Peak</span><span>Dev.</span><span>Starts</span><span>Games</span></div>${rows
        .slice(0, 100)
        .map((p, i) => {
          const info = D.players?.[p.id] || {}, pos = info.position || "?", avg = ppgOf(p.values) ?? 0, top = Math.max(...rows.map((r) => ppgOf(r.values) ?? 0), 1);
          const owner = T.find((t) => t.players?.includes(p.id))?.name || "Available";
          return `<button class="rv-prow" data-player="${esc(p.id)}" data-pos="${esc(pos)}" aria-label="Open ${esc(player(p.id))} profile"><span class="rv-prow-id"><i class="rv-prow-rank">${i + 1}</i><b class="rv-prow-pos">${esc(pos)}</b><span><strong>${esc(player(p.id))}</strong><small>${esc(info.team || "FA")}${info.injury_status ? ` · <em>${esc(info.injury_status)}</em>` : ""}</small></span></span><span class="rv-prow-owner" data-l="Owner">${esc(owner)}</span><span class="rv-prow-avg${playedPoints(p.values).length < 3 ? " rv-thin" : ""}" data-l="Avg" title="${playedPoints(p.values).length < 3 ? `Small sample: ${playedPoints(p.values).length} game${playedPoints(p.values).length === 1 ? "" : "s"} with recorded points` : "PPG over games with recorded points"}"><b>${f(avg)}</b><i style="width:${Math.max(3, (Math.max(avg, 0) / top) * 100).toFixed(1)}%"></i></span><span data-l="Peak">${f(Math.max(...p.values))}</span><span data-l="Dev.">${f(sd(p.values))}</span><span data-l="Starts">${p.starts}</span><span data-l="Games">${playedPoints(p.values).length}</span></button>`;
        })
        .join("")}${rows.length ? "" : '<p class="rv-prow-empty">No players match these filters.</p>'}</div>`,
      "",
      "Shows up to 100 results. Select a player for week-by-week production, roster ownership, and start/bench usage.",
    )}`
  );
}
const weeklyCache = new Map();
async function fetchPlayerWeeks(id, season) {
  const field = scoringField(D.league.scoring_settings);
  const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(12000) }); if (!r.ok) throw Error(String(r.status)); return r.json(); };
  try {
    const m = normalizeWeekly(await get(`https://api.sleeper.app/stats/nfl/player/${encodeURIComponent(id)}?season_type=regular&season=${season}&grouping=week`), field);
    if (m.size) return m;
  } catch {}
  try {
    const last = Math.min(18, Math.max(completed(D), nflWeek(D)));
    const weeks = await Promise.allSettled(Array.from({ length: last }, (_, i) => get(`https://api.sleeper.app/v1/stats/nfl/regular/${season}/${i + 1}`)));
    const list = weeks.flatMap((w, i) => (w.status === "fulfilled" && w.value?.[id] ? [{ week: i + 1, stats: w.value[id] }] : []));
    const m = normalizeWeekly(list, field);
    if (weeks.some((w) => w.status === "fulfilled")) return m.size ? m : new Map([[0, { played: false }]]);
  } catch {}
  return null;
}
function loadPlayerWeeks(id) {
  const key = D.league.season + ":" + id;
  if (!weeklyCache.has(key)) weeklyCache.set(key, fetchPlayerWeeks(id, D.league.season));
  return weeklyCache.get(key);
}
function playerGameRows(id, info, sleeper) {
  const leagueByWeek = new Map();
  for (const t of T) for (const g of t.games) if (g.raw.players_points?.[id] != null) leagueByWeek.set(g.week, { points: Number(g.raw.players_points[id]), started: !!g.raw.starters?.includes(id), owner: t });
  const sched = D.nflSchedule?.weeks || {};
  const isBye = (w) => { const day = sched[w]; return !!(info.team && Array.isArray(day) && day.length && !day.includes(info.team)); };
  let lastWeek = completed(D);
  if (sleeper) for (const [w, r] of sleeper) if (r.played && w > lastWeek) lastWeek = w;
  return buildGameRows({ lastWeek: Math.min(18, lastWeek), leagueByWeek, sleeper, isBye });
}
/* Points per game: games with recorded points only. A 0.0 week is a missed game, not a scoring game. */
const playedPoints = (values) => (values.exact ? values.filter((v) => Number.isFinite(v)) : values.filter((v) => Number.isFinite(v) && v !== 0));
const ppgOf = (values) => { const v = playedPoints(values); return v.length ? mean(v) : null; };
/* Actual PPG: every game played this season (started, benched or unrostered) from Sleeper game logs, scored with this league's rules. */
let actualKey = "", actualLoad = null;
function requestActual() {
  if (!D || D === sampleLeague) return; // the bundled sample has no matching live game logs
  const last = Math.min(18, Math.max(completed(D), 0));
  const key = [D.league.league_id, D.league.season, last].join(":");
  if (actualKey === key || actualLoad || last < 1) return;
  actualKey = key;
  const wanted = new Set(), leagueByPlayer = new Map();
  for (const t of T) for (const g of t.games) for (const [id, pts] of Object.entries(g.raw?.players_points || {})) {
    wanted.add(id);
    if (!leagueByPlayer.has(id)) leagueByPlayer.set(id, new Map());
    if (g.raw.starters?.includes(id) || Number(pts) !== 0) leagueByPlayer.get(id).set(g.week, Number(pts));
  }
  const season = D.league.season, scoring = D.league.scoring_settings, leagueId = D.league.league_id;
  const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw Error(String(r.status)); return r.json(); };
  actualLoad = Promise.allSettled(Array.from({ length: last }, (_, i) => get(`https://api.sleeper.app/v1/stats/nfl/regular/${season}/${i + 1}`)))
    .then((res) => {
      if (!D || D.league.league_id !== leagueId) return;
      const payloads = new Map();
      res.forEach((r, i) => { if (r.status === "fulfilled" && r.value && typeof r.value === "object") payloads.set(i + 1, r.value); });
      if (!payloads.size) { actualKey = ""; return; }
      setActual(buildActualGames(payloads, { scoring, wanted, leagueByPlayer }));
      if (["players", "profile", "overview"].includes(page)) shell();
    })
    .catch(() => { actualKey = ""; })
    .finally(() => { actualLoad = null; });
}
function formBlock(games, info = {}) {
  const played = games.filter((g) => g.status === "played" && Number.isFinite(g.points));
  const status = info.injury_status || (info.status === "Inactive" ? "Inactive" : "");
  const out = OUT_STATUSES.includes(status);
  const missed = games.filter((g) => g.status === "dnp").map((g) => g.week);
  if (!out && played.length < 2) return `<div class="rv-form"><small class="rv-k">Recent form</small><p>${played.length ? `Only ${played.length} game played so far.` : "No games played yet."}</p></div>`;
  const last = played.slice(-3), avg = played.length ? mean(played.map((g) => g.points)) : 0, recent = last.length ? mean(last.map((g) => g.points)) : 0;
  const diff = recent - avg, rel = avg > 0 ? diff / avg : 0;
  const tone = out ? "out" : diff >= 2 && rel >= 0.15 ? "hot" : diff <= -2 && rel <= -0.15 ? "cold" : "steady";
  const top = Math.max(...last.map((g) => g.points), 1);
  const label = out ? (status === "IR" ? "Injured reserve" : status === "Out" ? "Out" : status) : tone === "hot" ? "Hot" : tone === "cold" ? "Cold" : "Steady";
  const arrow = out ? "✚" : tone === "hot" ? "↑" : tone === "cold" ? "↓" : "→";
  const note = (out ? `Currently ${esc(label.toLowerCase())}. ` : "") + (last.length ? `${diff >= 0 ? "+" : "−"}${f(Math.abs(diff))} vs average of ${f(avg)} over ${played.length} games played.` : "") + (missed.length ? ` Missed: ${missed.map((w) => "W" + w).join(", ")}.` : "");
  return `<div class="rv-form ${tone}"><small class="rv-k">Recent form <span class="rv-src sleeper">Sleeper</span></small><div class="rv-form-head"><b class="rv-form-arrow" aria-hidden="true">${arrow}</b><span class="rv-form-tag">${esc(label)}</span><span class="rv-form-avg">${last.length ? f(recent) : "—"} <small>last ${last.length} played</small></span></div><div class="rv-form-bars">${last.map((g) => `<span><i style="height:${Math.max(5, Math.round((Math.max(g.points, 0) / top) * 46))}px"></i><b>${f(g.points)}</b><small>W${g.week}</small></span>`).join("")}</div><p>${note}</p></div>`;
}
function gameLogsHtml(games) {
  const label = { played: "", dnp: "Did not play", bye: "Bye", nopts: "Played", unknown: "No record" };
  return `<div class="table-wrap"><table><thead><tr><th>Week</th><th>Opp</th><th>Points</th><th>Status</th><th>Roster</th></tr></thead><tbody>${games.map((g) => `<tr${g.status === "dnp" || g.status === "bye" ? ' class="rv-log-off"' : ""}><td>${g.week}</td><td>${esc(g.opp || "—")}</td><td>${g.status === "played" ? f(g.points, 2) : "—"}</td><td>${g.status === "played" ? (g.owner ? (g.started ? "Started" : "Bench") : "Not on a roster") : label[g.status]}</td><td>${g.owner ? esc(g.owner.manager) : "—"}</td></tr>`).join("")}</tbody></table></div>`;
}
function nextGameHtml(info) {
  const season = D.league.season, abbr = info.team;
  if (!abbr || abbr === "FA") return '<div class="rv-next"><small class="rv-k">Next game</small><p>No NFL team on file.</p></div>';
  const week = Math.max(1, homeWeekPinned ? asOf : nflWeek(D));
  const priced = (homeMarketCache.get(season)?.games || []).filter((g) => g.week === week);
  let game = priced.find((g) => [g.away, g.home].includes(abbr));
  if (!game) {
    const sch = D.nflSchedule?.weeks?.[week] || [];
    for (let i = 0; i + 1 < sch.length; i += 2) if ([sch[i], sch[i + 1]].includes(abbr)) game = { away: sch[i], home: sch[i + 1] };
  }
  if (!game) return `<div class="rv-next"><small class="rv-k">Week ${week}</small><p>${esc(teamIdentity(abbr).name)} are on a bye or no game is listed.</p></div>`;
  const home = game.home === abbr, oppAbbr = home ? game.away : game.home, opp = teamIdentity(oppAbbr), mine = teamIdentity(abbr);
  const spread = Number.isFinite(game.spread) && game.spread !== 0 ? (game.spread > 0 ? game.home : game.away) + " −" + f(Math.abs(game.spread)) : null;
  const implied = Number.isFinite(game[home ? "homeTotal" : "awayTotal"]) ? f(game[home ? "homeTotal" : "awayTotal"]) : null;
  let when = "Kickoff time unavailable";
  if (game.date) {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(game.date) ? new Date(game.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" }) : game.date;
    let t = "";
    if (/^\d{1,2}:\d{2}$/.test(game.time || "")) { const [h, m] = game.time.split(":").map(Number); t = ` · ${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"} ET`; }
    when = day + t;
  }
  const priced1 = Number.isFinite(game.total) || spread;
  return `<div class="rv-next"><small class="rv-k">Next game · Week ${week} ${priced1 ? '<span class="rv-src market">Market</span>' : ""}</small><div class="rv-next-vs">${opp.logo ? `<img src="${esc(opp.logo)}" alt="" onerror="this.remove()">` : ""}<span><strong>${home ? "vs" : "@"} ${esc(opp.name || oppAbbr)}</strong><small>${esc(when)}</small></span></div><dl class="rv-next-lines"><div><dt>Spread</dt><dd>${spread ? esc(spread) : "—"}</dd></div><div><dt>Total</dt><dd>${Number.isFinite(game.total) ? f(game.total) : "—"}</dd></div><div><dt>${esc(mine.abbr || abbr)} implied</dt><dd>${implied || "—"}</dd></div></dl>${priced1 ? "" : "<p>Betting lines are not posted yet.</p>"}</div>`;
}
function openGame(away, home, week, extra = "") {
  const season = D.league.season;
  const build = () => {
    const cached = (homeMarketCache.get(season)?.games || []).find((g) => g.week === week && g.away === away && g.home === home);
    const game = cached || { away, home, week, season };
    const averages = new Map();
    for (const t of T) for (const g of t.games) for (const [pid, pts] of Object.entries(g.raw.players_points || {})) { const a = averages.get(pid) || []; a.push(Number(pts)); averages.set(pid, a); }
    for (const [pid, a] of averages) { const act = getActual(pid), v = act ? ppgOf(Object.assign(act.map((g) => g.points), { exact: true })) : ppgOf(a); if (v == null) averages.delete(pid); else averages.set(pid, v); }
    const spack = sleeperProjectionCache.get(`${season}:${week}:${D.league.scoring_settings?.rec}`)?.pack;
    const projections = spack && Number(spack.week) === week && Object.keys(spack.points || {}).length ? spack.points : projectionPack && Number(projectionPack.week) === week ? projectionPack.points : null;
    const myStarters = new Set((D.weeks[week - 1] || []).find((r) => r.roster_id === selected)?.starters || []);
    return gameDialogHtml({ game, week, esc, f, pct, identity: teamIdentity, color: teamColor, selected, projections, hasProjections: !!projections, averages, D, T, player, extra, seasonGames: homeMarketCache.get(season)?.games || [], myStarters });
  };
  modal("NFL game", build());
  const d = $("#dialog");
  d.classList.add("rv-player-dialog", "rv-game-dialog");
  d.dataset.pid = "";
  sheetDrag(d);
  const need = !homeMarketCache.get(season)?.games || !sleeperProjectionCache.get(`${season}:${week}:${D.league.scoring_settings?.rec}`)?.pack;
  if (need) {
    if (!homeMarketCache.get(season)?.games) requestHomeMarkets(season);
    requestSleeperProjection(season, week, D.league.scoring_settings);
    let tries = 0;
    const tick = setInterval(() => {
      if (!d.open || !d.classList.contains("rv-game-dialog") || ++tries > 14) return clearInterval(tick);
      const ready = homeMarketCache.get(season)?.games && sleeperProjectionCache.get(`${season}:${week}:${D.league.scoring_settings?.rec}`)?.pack;
      if (!ready && tries < 14) return;
      clearInterval(tick);
      const tab = d.querySelector('[data-profile-tab][aria-selected="true"]')?.dataset.profileTab;
      const close = d.querySelector(".close")?.outerHTML || "";
      d.innerHTML = `<button class="close" data-action="close" aria-label="Close dialog">✕</button><h2>NFL game</h2>${build()}`;
      sheetDrag(d);
      if (tab && tab !== "overview") d.querySelector(`[data-profile-tab="${tab}"]`)?.click();
    }, 600);
  }
}
document.addEventListener("click", (e) => {
  const sum = e.target.closest("details.market-game > summary");
  if (!sum || sum.closest(".rv-gd-more") || !D) return;
  const det = sum.parentElement, [wk, away, home] = String(det.dataset.gameKey || "").split("-");
  if (!away || !home) return;
  e.preventDefault();
  openGame(away, home, Number(wk), det.querySelector(".market-game-details")?.innerHTML || "");
}, true);
function playerDialog(id, nav = false) {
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
  const identity=teamIdentity(info.team),cutout=info.position==='DEF'?null:portraitUrl(info),photo=info.position==='DEF'?identity.logo:cutout||headshotUrl(id),photoAlt=cutout?headshotUrl(id):null,nameParts=splitName(player(id)),jersey=info.number??info.jersey_number,initials=player(id).split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
  modal(esc(player(id)),`<div class="premium-player-head rv-ph" data-team="${esc(identity.abbr)}" style="--player-team:${esc(teamColor(identity.abbr))}"><span class="rv-ph-art" aria-hidden="true">${identity.logo?`<img class="rv-ph-logo" src="${esc(identity.logo)}" alt="" onerror="this.remove()">`:''}${jersey!=null&&info.position!=='DEF'?`<b class="rv-ph-num">${esc(jersey)}</b>`:''}${photo?`<img class="rv-ph-cutout${info.position==='DEF'?' rv-ph-cutout-logo':''}" src="${esc(photo)}"${photoAlt?` data-alt="${esc(photoAlt)}"`:''} alt="" onerror="if(this.dataset.alt&&!this.dataset.tried){this.dataset.tried=1;this.src=this.dataset.alt}else this.remove()">`:`<span class="rv-ph-initials">${esc(initials)}</span>`}</span><button type="button" class="rv-ph-compare" data-compare="${esc(id)}">Compare</button><span class="rv-ph-nav" hidden><button type="button" data-player-nav="-1" aria-label="Previous player">‹</button><span class="rv-ph-count"></span><button type="button" data-player-nav="1" aria-label="Next player">›</button></span><span class="rv-ph-tags"><span class="rv-ph-slot">${esc(info.position||'—')}</span>${jersey!=null&&info.position!=='DEF'?`<span class="rv-ph-slot rv-ph-slot-num">#${esc(jersey)}</span>`:''}${info.injury_status?`<span class="rv-ph-status">${esc(info.injury_status)}</span>`:''}</span><span class="rv-ph-info"><strong aria-label="${esc(player(id))}">${nameParts.first?`<span class="rv-pf-first">${esc(nameParts.first)}</span>`:''}${esc(nameParts.last)}</strong><span class="rv-ph-meta">${esc(identity.name||'Free agent')}<i></i>${owner?`Owned by ${esc(owner.manager)}`:'Available in this league'}</span></span></div><div class="premium-profile-tabs" role="tablist" aria-label="Player profile"><button role="tab" data-profile-tab="overview" aria-selected="true">Overview</button><button role="tab" data-profile-tab="markets" aria-selected="false">Markets</button><button role="tab" data-profile-tab="injury" aria-selected="false">Injury</button><button role="tab" data-profile-tab="logs" aria-selected="false">Game logs</button></div><section data-profile-panel="overview"><div class="rv-ov-grid"><div id="rv-form-slot" style="display:contents">${formBlock(playerGameRows(id,info,null),info)}</div><div id="rv-next-slot">${nextGameHtml(info)}</div></div><div class="premium-player-summary"><div><small>Points per game <span class="rv-src sleeper">Sleeper</span></small><strong id="rv-ppg">${ppgOf(rows.map(g=>g.points))!=null?f(ppgOf(rows.map(g=>g.points))):'—'}</strong></div><div><small>League starts</small><strong>${rows.filter(g=>g.started).length}</strong></div><div><small>Best week</small><strong>${rows.length?f(Math.max(...rows.map(g=>g.points))):'—'}</strong></div><div><small>Current owner</small><strong>${owner?esc(owner.name):'Available'}</strong></div></div><p>Historical points use this league’s scoring. Missing weeks do not enter the average.</p>${spark(rows.map(g=>g.points),'var(--accent)',140,rows.map(g=>g.week))}</section><section data-profile-panel="markets" hidden><div id="premium-player-archive"><p>Loading eligible pregame market estimates…</p></div><button data-action="open-player-market" data-player-id="${esc(id)}">Explore player markets →</button></section><section data-profile-panel="injury" hidden><p><strong>Current Sleeper designation:</strong> ${esc(info.injury_status||info.status||'No designation reported')}</p><p>Practice history and availability probabilities are unavailable. RIVALRY does not infer them from an undated status.</p></section><section data-profile-panel="logs" hidden><div id="rv-logs-slot">${gameLogsHtml(playerGameRows(id,info,null))}</div><p>Every game of the season. Points are scored with this league’s settings where the player was on a roster, otherwise with Sleeper’s stock scoring. A missed game is not a zero.</p></section>`);
  document.querySelector('#dialog')?.classList.add('rv-player-dialog');
  document.querySelector('#dialog').dataset.pid = id;
  sheetDrag(document.querySelector('#dialog'));
  if (!nav) expandFromCard(document.querySelector('#dialog'));
  installPlayerNav(id);
  void loadPlayerWeeks(id).then((sleeper) => { if (!sleeper || document.querySelector('#dialog')?.dataset.pid !== id) return; const g = playerGameRows(id, info, sleeper); const a = document.querySelector('#rv-form-slot'), b = document.querySelector('#rv-logs-slot'), pg = document.querySelector('#rv-ppg'), pp = g.filter((x) => x.status === 'played' && Number.isFinite(x.points)).map((x) => x.points); if (pg && pp.length) pg.textContent = f(mean(pp)); if (a) a.innerHTML = formBlock(g, info); if (b) b.innerHTML = gameLogsHtml(g); });
  if (!homeMarketCache.get(D.league.season)?.games) { requestHomeMarkets(D.league.season); let tries = 0; const tick = setInterval(() => { const slot = document.querySelector('#rv-next-slot'); if (!slot || !$('#dialog').open || ++tries > 12) return clearInterval(tick); if (homeMarketCache.get(D.league.season)?.games) { slot.innerHTML = nextGameHtml(D.players?.[id] || {}); clearInterval(tick); } }, 700); }
  const archiveTarget=document.querySelector('#premium-player-archive'),leagueId=D.league.league_id,season=D.league.season,week=Math.max(1,asOf);
  void fetchProjectionArchive(leagueId,season,week).then(data=>{
    if(!archiveTarget?.isConnected)return;
    const row=data.snapshots.filter(r=>String(r.playerId)===String(id)).sort((a,b)=>Date.parse(b.created)-Date.parse(a.created))[0];
    if(!row){archiveTarget.innerHTML='<p>No eligible pregame estimate is archived for this player and week.</p>';return;}
    const labels={pass_yd:'Passing yards',pass_td:'Passing TDs',pass_int:'Interceptions',rush_yd:'Rushing yards',rush_td:'Rushing TDs',rec_yd:'Receiving yards',rec_td:'Receiving TDs',rec:'Receptions'};
    archiveTarget.innerHTML=`<p>Week ${week} · Pregame estimates captured ${esc(new Date(row.created).toLocaleString())}. Historical estimates, not live quotes.</p><div class="premium-archive-stats">${Object.entries(row.expected||{}).filter(([key,val])=>Object.hasOwn(labels,key)&&Number.isFinite(val)).map(([key,val])=>`<div><small>${labels[key]}</small><strong>${f(val)}</strong><span>Projected mean</span></div>`).join('')||'<p>No supported statistical means.</p>'}</div>`;
  }).catch(error=>{if(archiveTarget?.isConnected)archiveTarget.innerHTML=`<p>Pregame projection archive unavailable: ${esc(error.message)}</p>`;});
}
installDialogMotion(document.querySelector("#dialog"));
installImmersion();
function installPlayerNav(id) {
  const d = $("#dialog"), nav = d.querySelector(".rv-ph-nav");
  const cur = adjacentPlayer(id, 0);
  if (!nav || !cur || cur.total < 2) return;
  nav.hidden = false;
  nav.querySelector(".rv-ph-count").textContent = cur.index + 1 + " / " + cur.total;
  if (d._swipe) return;
  d._swipe = true;
  let x0 = 0, y0 = 0, ok = false;
  d.addEventListener("touchstart", (e) => { ok = e.touches.length === 1 && !e.target.closest(".premium-profile-tabs,.table-wrap,svg"); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  d.addEventListener("touchend", (e) => {
    if (!ok) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) stepPlayer(dx < 0 ? 1 : -1);
  });
  d.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") stepPlayer(1); else if (e.key === "ArrowLeft") stepPlayer(-1); });
}
function stepPlayer(dir) {
  const d = $("#dialog"), id = d.dataset.pid, next = adjacentPlayer(id, dir);
  if (!next) return;
  playerDialog(next.id, true);
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches && d.animate)
    [...d.children].forEach((c) => c.animate?.([{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" }));
}
let cmp = { a: null, b: null };
let labTab = 'overview';
let linkedUser = saved('rivalry-sleeper-user', null);
const myTeamId = () => T.find((t) => t.owner_id === myOwner)?.id ?? T[0]?.id;
function comparePickerHtml(slot, query = "") {
  const other = slot === "a" ? cmp.b : cmp.a, pos = D.players?.[other]?.position, stats = recordedPpg(T), q = query.trim().toLowerCase();
  const rostered = new Set(T.flatMap((t) => t.players || []));
  const list = [...stats.keys()].concat([...rostered]).filter((id, i, arr) => arr.indexOf(id) === i && D.players?.[id] && id !== other)
    .filter((id) => !q || player(id).toLowerCase().includes(q))
    .sort((x, y) => (pos && (D.players[y].position === pos) - (D.players[x].position === pos)) || (stats.get(y)?.ppg ?? -1) - (stats.get(x)?.ppg ?? -1)).slice(0, 40);
  return list.map((id) => { const p = D.players[id], own = T.find((t) => t.players?.includes(id)); return `<button class="rv-cmp-pick" data-compare-pick="${esc(id)}" data-slot="${slot}"><b class="rv-prow-pos" data-pos="${esc(p.position || "")}">${esc(p.position || "?")}</b><span><strong>${esc(player(id))}</strong><small>${esc(p.team || "FA")} · ${own ? esc(own.name) : "Free agent"}</small></span><em>${stats.get(id)?.ppg != null ? f(stats.get(id).ppg) : "—"}<small>PPG</small></em></button>`; }).join("") || "<p>No players match.</p>";
}
function openCompare(a = cmp.a, b = cmp.b, slot = null) {
  cmp = { a, b };
  const need = slot || (!a ? "a" : !b ? "b" : null);
  if (need) {
    modal("Compare players", `<div class="rv-cmp-picker"><h3>${a || b ? `Choose ${need === "a" ? "the first" : "the second"} player` : "Compare two players"}</h3><input id="compare-search" data-slot="${need}" class="premium-global-search" type="search" autocomplete="off" placeholder="Search a player…" aria-label="Search players"><div id="compare-results" class="rv-cmp-results">${comparePickerHtml(need)}</div></div>`);
    const d = $("#dialog"); d.classList.add("rv-player-dialog", "rv-compare-dialog"); d.dataset.pid = ""; sheetDrag(d);
    d.querySelector("#compare-search")?.focus();
    return;
  }
  const render = (sa, sb) => {
    const ia = D.players?.[a] || {}, ib = D.players?.[b] || {};
    const ga = playerGameRows(a, ia, sa), gb = playerGameRows(b, ib, sb);
    return compareHtml({ A: a, B: b, sa: compareStats(ga), sb: compareStats(gb), gamesA: ga, gamesB: gb, D, esc, f, ownerA: T.find((t) => t.players?.includes(a))?.name, ownerB: T.find((t) => t.players?.includes(b))?.name });
  };
  modal("Compare players", `<div id="rv-cmp-slot">${render(null, null)}</div>`);
  const d = $("#dialog"); d.classList.add("rv-player-dialog", "rv-compare-dialog"); d.dataset.pid = ""; sheetDrag(d);
  void Promise.all([loadPlayerWeeks(a), loadPlayerWeeks(b)]).then(([sa, sb]) => { const slotEl = document.querySelector("#rv-cmp-slot"); if ((sa || sb) && slotEl && cmp.a === a && cmp.b === b) slotEl.innerHTML = render(sa, sb); });
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "compare-search" || !D) return;
  const t = document.querySelector("#compare-results");
  if (t) t.innerHTML = comparePickerHtml(e.target.dataset.slot, e.target.value);
});
function sheetDrag(d) {
  if (!d.querySelector(".rv-grab")) d.insertAdjacentHTML("afterbegin", '<span class="rv-grab" aria-hidden="true"></span>');
  if (d._sheet) return;
  d._sheet = true;
  let y0 = 0, dy = 0, t0 = 0, on = false;
  const sheet = () => matchMedia("(max-width:700px)").matches && d.classList.contains("rv-player-dialog");
  d.addEventListener("touchstart", (e) => {
    if (!sheet() || e.touches.length !== 1) return;
    y0 = e.touches[0].clientY; t0 = e.timeStamp; dy = 0; on = d.scrollTop <= 0;
  }, { passive: true });
  d.addEventListener("touchmove", (e) => {
    if (!on) return;
    dy = e.touches[0].clientY - y0;
    if (dy <= 0) { if (d.scrollTop <= 0) { d.style.transform = ""; } return; }
    if (d.scrollTop > 0) { on = false; return; }
    d.style.transition = "none";
    d.style.transform = "translateY(" + dy + "px)";
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = (e) => {
    if (!on) return;
    on = false;
    const v = dy / Math.max(1, e.timeStamp - t0);
    d.style.transition = "transform .28s cubic-bezier(.2,.8,.2,1)";
    if (dy > 110 || (dy > 30 && v > 0.6)) {
      closeSheet(d);
    } else {
      d.style.transform = "";
      setTimeout(() => (d.style.transition = ""), 300);
    }
  };
  d.addEventListener("touchend", end);
  d.addEventListener("touchcancel", end);
}
function modal(title, body) {
  const d = $("#dialog");
  d.className = "";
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
async function ensureHistoricalSeasons(retry = false) {
  if (historyLoading || !primaryLeagueId) return;
  historyLoading = true;
  const generation = historyGeneration, chain = [...history];
  if (retry) historyFailures.clear();
  try {
    for (const league of chain) {
      const id = league.league_id;
      if (archives.has(id) || historyFailures.has(id)) continue;
      try {
        const data = await loadLeague(id);
        if (generation !== historyGeneration) return;
        if (data.league.league_id !== id) throw Error('Sleeper returned a different league');
        archives.set(id, data);
      } catch (error) {
        if (generation !== historyGeneration) return;
        historyFailures.set(id, error.message);
      }
      if (page === 'history' || page === 'rivalries' || page === 'boom' || page === 'draft') shell();
    }
  } finally {
    if (generation === historyGeneration) {
      historyLoading = false;
      if (page === 'history' || page === 'rivalries' || page === 'boom' || page === 'draft') shell();
    }
  }
}
async function sync(id = primaryLeagueId || D.league.league_id,{quiet=false}={}) {
  if (busy) return;
  busy = true;
  const previous = D;
  shell();
  try {
    const next = await loadLeague(id, (text) => { if(onboarding){selectorMessage=text;const status=$('#selector-status');if(status)status.textContent=text;}else if(!quiet) toast(text); });
    let linked;
    try {
      linked = await discoverHistory(next.league);
    } catch {
      linked = [next.league];
      next.issues.push("Historical season discovery unavailable.");
    }
    const sameWindow = next.league.league_id === previous.league.league_id &&
      completed(next) === completed(previous) && nflWeek(next)===nflWeek(previous);
    const unchangedSchedule = sameWindow && next.weeks.every((week, index) =>
      JSON.stringify(pairs(week ?? []).map((pair) => pair.map((row) =>
        [row.matchup_id, row.roster_id]))) ===
      JSON.stringify(pairs(previous.weeks[index] ?? []).map((pair) => pair.map((row) =>
        [row.matchup_id, row.roster_id]))));
    const priorLocks = locks, priorWeek = scenarioWeek;
    const weekSelection=retainWeekSelections({previous,next,asOf,matchWeek,matchPinned:matchWeekPinned});
    const changedLeague = next.league.league_id !== primaryLeagueId;
    const changedView = next.league.league_id !== previous.league.league_id;
    historyGeneration++;
    historyLoading = false;
    historyFailures.clear();
    if (changedLeague) { archives.clear();kdstWeek=0;kdstRange=[];kdstMode='mean';kdstFilter='all'; }
    if(changedLeague)upgrade.resetLeague();
    else if(nflWeek(next)!==nflWeek(previous))upgrade.refreshWeek();
    primaryLeagueId = next.league.league_id;
    history = linked;
    D = next;
    void backfillPlayerIds(D);
    archives.set(D.league.league_id, D);
    asOf = homeWeekPinned&&!changedLeague?Math.min(asOf,completed(next)):weekSelection.asOf;
    matchWeek = weekSelection.matchWeek;
    if(changedLeague){matchWeekPinned=false;homeWeekPinned=false}
    if(changedView){
      selected=0;other=0;page='overview';view='actual';search='';
      myOwner=saved('rivalry-manager:'+id,null);
      bookmarks=saved('rivalry-bookmarks:'+id,[]);
      projectionPack=saved('rivalry-projections:'+id,null);projectionManager=0;projectionCSV='';
    }
    if (linkedUser && (D.users ?? []).some((u) => String(u.user_id) === String(linkedUser.id))) {
      myOwner = String(linkedUser.id);
      save('rivalry-manager:' + id, myOwner);
      if (!changedView) { recompute(); if (page !== 'profile') selected = myTeamId(); }
    }
    save("rivalry-last-id", id);
    void registerMarketAccuracyLeague(D.league.league_id);
    recentLeagues=[{id,name:D.league.name,season:D.league.season},...recentLeagues.filter((league)=>league.id!==id)].slice(0,5);
    save('rivalry-recent-leagues',recentLeagues);
    recompute();
    if (unchangedSchedule && !changedLeague) {
      locks = priorLocks;
      scenarioWeek = priorWeek;
    }
    onboarding=false;hasActiveLeague=true;selectorMessage='';lookupResults=[];
    lastSyncAt=Date.now();
    if (page === "lab") runScenario();
    if(!quiet)toast("League synchronized. All calculations rebuilt from Sleeper.");
  } catch (e) {
    D = previous;
    if(onboarding)selectorMessage=`Import failed: ${e.message}`;
    else if(!quiet)toast(`Sync failed: ${e.message}. The timestamped snapshot remains visible.`);
  } finally {
    busy = false;
    shell();
  }
}
async function checkWeek() {
  if(document.hidden||onboarding||!hasActiveLeague||busy||weekCheckPending||
    $('#dialog').open||D.league.league_id!==primaryLeagueId||Date.now()-lastWeekCheck<60000)return;
  lastWeekCheck=Date.now();
  weekCheckPending=(async()=>{
    try {
      const state=await get('state/nfl');
      if(needsLeagueRefresh(D,state,lastSyncAt,Date.now(),asOf===completed(D)))
        await sync(primaryLeagueId,{quiet:true});
    } catch { /* Preserve the timestamped league snapshot when Sleeper is unavailable. */ }
  })().finally(()=>{weekCheckPending=null;});
  await weekCheckPending;
}
function method() {
  modal(
    "The numbers, explained.",
    `<p><strong>Observed results.</strong> Only weeks through Sleeper’s last_scored_leg enter completed metrics. Regular-season analytics stop before playoff_week_start. Commissioner custom_points overrides raw points, including a zero override.</p><p><strong>Expected wins.</strong> Each completed week: teams outscored + half of tied teams, divided by other teams in that week. Sum only weeks with a head-to-head opponent. This is a schedule-neutral expectation, not a predictive model.</p><p><strong>Luck.</strong> Head-to-head wins + half ties − expected wins. Median outcomes and opponent strength are shown separately; they are not added together into another luck score.</p><p><strong>Performance power.</strong> Season all-play percentage scaled to 100, without blended weights. Recent form is shown separately. Power evidence resamples entire league weeks 1,500 times and displays an 80% rank-sensitivity band. This describes observed performance, not injury-adjusted future strength.</p><p><strong>Lineup efficiency.</strong> Dynamic programming assigns each available player to at most one legal starting slot. Unknown eligibility or missing player points makes the optimum unavailable. No fabricated injury context or pregame judgment.</p><p><strong>Schedule multiverse.</strong> Original scores face the chosen manager’s historical weekly opponents. Self-matchups substitute the schedule donor. These are per-team thought experiments, not an alternate valid league schedule.</p><p><strong>Playoff model.</strong> Seeded adaptive scoring distributions from completed team scores, 3,000 paths, actual future matchups. Team scores sampled independently; no injury, projection, player correlation, or roster-strength adjustment. Standard wins/points seeding only. Equal points-for records use higher points against, then a reproducible lottery. Championship paths use the explicitly selected bracket assumptions; ties advance the higher seed. Winner locks sample plausible scores conditional on the selected result. Exact score locks flow through points-for tiebreaks.</p><p><strong>Privacy.</strong> League IDs, selected owner ID, and bookmarks stay in this browser. Read-only Sleeper access. No trades or roster changes can be submitted.</p><p><a href="https://docs.sleeper.com/" target="_blank" rel="noopener">Sleeper API documentation ↗</a></p>`,
  );
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if (d.compare !== undefined) { openCompare(d.compare || null, null); return; }
  if (d.compareSlot) { openCompare(cmp.a, cmp.b, d.compareSlot); return; }
  if (d.comparePick) { if (d.slot === "a") cmp.a = d.comparePick; else cmp.b = d.comparePick; openCompare(cmp.a, cmp.b); return; }
  if(d.uiTarget){document.getElementById(d.uiTarget)?.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"start"});return;}
  if(d.importLeague){selectorMessage='Importing league…';await sync(d.importLeague);return;}
  if (d.action === "share-weekly") {
    const summary=weeklyShare(rooting,completed(D)+scenarioWeek+1,D.league.name,name);
    try {await navigator.clipboard.writeText(summary); toast("Weekly rooting guide copied.");}
    catch {modal("Group-chat summary", "<textarea readonly rows=14>"+esc(summary)+"</textarea>");}
    return;
  }
  if (d.page) {
    page = d.page;
    selected = myTeamId() ?? selected;
    if(d.view) view=d.view;
    search = "";
    shell();
    window.scrollTo(0, 0);
    if (page === "lab" && !sim) runScenario();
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
    matchWeekPinned = true;
    shell();
  } else if (d.match) {
    const [w, m] = d.match.split(":").map(Number);
    matchupDialog(w, m);
  } else if (d.game) {
    const [away, home, wk] = d.game.split(":");
    openGame(away, home, Number(wk));
  } else if (d.playerNav) {
    stepPlayer(Number(d.playerNav));
  } else if (d.player) {
    rememberOrigin(b.classList.contains("rv-player-card") || b.classList.contains("rv-prow") ? b : null);
    setPlayerList(b);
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
  } else if (d.labTab) {
    labTab = d.labTab;
    shell();
  } else if (d.lock) {
    const [w, m, id] = d.lock.split(":").map(Number);
    if (id) locks[`${w}:${m}`] = locks[`${w}:${m}`] === id ? undefined : id;
    if (!locks[`${w}:${m}`] || !id) delete locks[`${w}:${m}`];
    sim = null;
    rooting = [];
    runScenario();
  } else if (d.season) {
    if (busy) return;
    $("#dialog").close();
    if (history.some((l) => l.league_id === d.season) && archives.has(d.season)) {
      const cached = archives.get(d.season);
      D = cached;
      asOf = completed(D);
      homeWeekPinned = false;
      matchWeek = asOf;
      selected = 0;
      other = 0;
      recompute();
      shell();
      toast("Historical snapshot loaded · " + D.league.season);
    } else if (history.some((l) => l.league_id === d.season)) {
      await ensureHistoricalSeasons(true);
      if (archives.has(d.season)) document.querySelector(`[data-season="${d.season}"]`)?.click();
      else toast('This historical season is unavailable from Sleeper.');
    }
  } else if (d.bookmark) {
    bookmarks = bookmarks.includes(d.bookmark)
      ? bookmarks.filter((x) => x !== d.bookmark)
      : [...bookmarks, d.bookmark];
    save('rivalry-bookmarks:'+D.league.league_id, bookmarks);
    shell();
  } else if (d.action) {
    switch (d.action) {
      case "find-fit": {
        const fits = tradeFits(D, asOf, selected);
        modal("Trade fits for " + esc(name(selected)), '<p>Checks cross-position bench exchanges against both legal lineups. Estimated gains use recorded scoring through week ' + asOf + '.</p>' +
          (fits.length ? fits.map(x => '<article class="story"><h3>' + esc(name(x.partner)) + '</h3><p>Send ' + esc(player(x.give.id)) + ' and receive ' + esc(player(x.get.id)) + '.</p><p>Your lineup gains ' + f(x.gainA) + ' points per week. Their lineup gains ' + f(x.gainB) + '. Remaining bench cover at the position each side gives up: ' + x.depthA + ' for you and ' + x.depthB + ' for them.</p></article>').join('') : '<p>No cross-position bench swap in this search improves both starting lineups.</p>'));
        break;
      }
      case "gameday":
        toggleGameDay();
        break;
      case "close":
        if ($("#dialog").classList.contains("rv-player-dialog")) closeToCard($("#dialog")); else $("#dialog").close();
        break;
      case "refresh":
        await sync();
        break;
      case "current-week":
        asOf=completed(D);homeWeekPinned=false;matchWeek=nflWeek(D);matchWeekPinned=false;recompute();shell();
        break;
      case "week-previous":
        if(!completed(D))break;
        asOf=homeWeekPinned?Math.max(1,asOf-1):completed(D);homeWeekPinned=true;
        matchWeek=asOf;matchWeekPinned=true;recompute();shell();
        break;
      case "week-next":
        if(!homeWeekPinned)break;
        if(asOf>=completed(D)){asOf=completed(D);homeWeekPinned=false;matchWeek=nflWeek(D);matchWeekPinned=false}
        else{asOf++;matchWeek=asOf;matchWeekPinned=true}
        recompute();shell();
        break;
      case "market-current":
        upgrade.currentWeek();
        break;
      case "method":
        method();
        break;
      case "import":
        onboarding=true;selectorMessage='';lookupResults=[];shell();window.scrollTo(0,0);
        break;
      case "unlink-sleeper":
        linkedUser = null;
        localStorage.removeItem('rivalry-sleeper-user');
        for (const k of Object.keys(localStorage)) if (k.startsWith('rivalry-manager:')) localStorage.removeItem(k);
        myOwner = null; selected = 0; recompute(); selected = myTeamId();
        toast('Sleeper account unlinked. Pick a league to link another.');
        shell();
        break;
      case "back-to-me":
        selected = myTeamId(); page = 'profile'; shell(); window.scrollTo(0, 0);
        break;
      case "cancel-selector":
        onboarding=false;selectorMessage='';shell();
        break;
      case "sample-league":
        historyGeneration++;historyFailures.clear();archives.clear();archives.set(sampleLeague.league.league_id,sampleLeague);history=[sampleLeague.league];primaryLeagueId=sampleLeague.league.league_id;
        D=sampleLeague;myOwner=saved('rivalry-manager:'+D.league.league_id,null);selected=0;other=0;bookmarks=saved('rivalry-bookmarks:'+D.league.league_id,[]);projectionPack=saved('rivalry-projections:'+D.league.league_id,null);
        asOf=completed(D);matchWeek=nflWeek(D);matchWeekPinned=false;upgrade.resetLeague();kdstWeek=0;kdstRange=[];kdstMode='mean';kdstFilter='all';
        recompute();page='overview';onboarding=false;hasActiveLeague=true;
        save('rivalry-last-id',D.league.league_id);
        shell();
        void sync(D.league.league_id,{quiet:true});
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
        save('rivalry-manager:'+D.league.league_id, myOwner);
        page = "profile";
        $("#dialog").close();
        shell();
        break;
      case "simulate":
        runScenario();
        break;
      case "game-markets":
        upgrade.focusGame(d.home,d.away);
        break;
      case "retry-draft":
      case "retry-market":
        upgrade.retry(d.action, D);
        break;
      case "reset-sim":
        locks = {};
        sim = null;
        rooting = [];
        runScenario();
        break;
      case "history":
        {
          await ensureHistoricalSeasons(true);
          toast(`Loaded ${historyCoverage(history, archives).loaded} of ${historyCoverage(history, archives).total} linked seasons.`);
          break;
        }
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
          `<p><strong>Source:</strong> Sleeper public API<br><strong>League:</strong> ${esc(D.league.league_id)}<br><strong>Retrieved:</strong> ${esc(new Date(D.fetchedAt).toLocaleString())}<br><strong>League status:</strong> ${esc(D.league.status)}<br><strong>Completed boundary:</strong> week ${completed(D)}<br><strong>Viewing:</strong> through week ${asOf}<br><strong>Imported:</strong> ${D.rosters.length} rosters · ${D.weeks.length} matchup weeks · ${D.transactions.length} transactions</p><p>${(D.issues || []).map(esc).join("<br>") || "All requested core endpoints responded at retrieval."}</p><p>The initial view is a timestamped real-data snapshot. Manual refresh fetches Sleeper again. Automatic refresh runs every five minutes while this page is visible. Failed refreshes retain the prior snapshot with its original timestamp.</p><p>Unavailable: reliable historical pregame projections, injury timing, NFL schedule feed, causal trade attribution, exact playoff clinching. Trade replay and championship estimates are computed with visible assumptions; no unavailable inputs are fabricated.</p>`,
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
  if(e.target.id==='player-position'){playerPosition=e.target.value;shell();return;}
  if(e.target.id==='player-nfl-team'){playerNflTeam=e.target.value;shell();return;}
  if(e.target.id==='player-order'){playerOrder=e.target.value;shell();return;}
  if (e.target.matches("[data-playoff-match]")) {
    const key = "bracket:" + e.target.dataset.playoffMatch;
    if (e.target.value) locks[key] = Number(e.target.value);
    else delete locks[key];
    shell();
    return;
  }
  if (e.target.id === "trade-manager") { selected = Number(e.target.value); shell(); return; }
  if (e.target.id === "mobile-route") {
    document.querySelector('.nav [data-page="' + e.target.value + '"]')?.click();
    return;
  }
  if (upgrade.change(e.target)) return;
  if (e.target.id === 'kdst-week') { kdstWeek=Number(e.target.value); shell(); return; }
  if (e.target.id === 'kdst-mode') { kdstMode=e.target.value; shell(); return; }
  if (e.target.id === 'kdst-filter') { kdstFilter=e.target.value; shell(); return; }
  if (e.target.id === 'kdst-range-start' || e.target.id === 'kdst-range-end') {
    const start=Number(document.querySelector('#kdst-range-start')?.value),end=Number(document.querySelector('#kdst-range-end')?.value);
    kdstRange=start<=end?Array.from({length:end-start+1},(_,i)=>start+i):[];shell();return;
  }
  if (["upgrade-manager", "draft-grade-manager"].includes(e.target.id)) {
    selected = Number(e.target.value);
    shell();
  }
  if (e.target.id === "scenario-week") {
    scenarioWeek = Number(e.target.value);
    rooting = [];
    runScenario();
    shell();
  }
  if (e.target.id === "asof") {
    homeWeekPinned=e.target.value!=="current";
    asOf=homeWeekPinned?Number(e.target.value):completed(D);
    matchWeek=homeWeekPinned?asOf:nflWeek(D);
    matchWeekPinned=homeWeekPinned;
    recompute();
    shell();
  }
  if (e.target.id === "lab-team") {
    selected = Number(e.target.value);
    rooting = [];
    if (other === selected) other = T.find((t) => t.id !== selected)?.id;
    if (page === "lab") runScenario();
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
  if (e.target.matches(".scenario-score")) {
    e.preventDefault();
    const { left, right } = e.target.elements;
    const scores = [left.valueAsNumber, right.valueAsNumber];
    if (!scores.every(Number.isFinite) || scores[0] === scores[1]) {
      toast("Enter two different scores to lock a winner.");
      return;
    }
    const ids = e.target.dataset.ids.split(":").map(Number);
    locks[e.target.dataset.key] = { winner: ids[scores[0] > scores[1] ? 0 : 1], scores };
    sim = null;
    rooting = [];
    runScenario();
    return;
  }
  if (e.target.id === 'username-form') {
    e.preventDefault();
    if(busy)return;
    const username=e.target.querySelector('input').value;
    busy=true;selectorMessage='Looking up 2026 NFL leagues…';shell();
    try {lookupResults=await leaguesForUsername(username);if(lookupResults.user){linkedUser={id:lookupResults.user.user_id,name:lookupResults.user.name};save('rivalry-sleeper-user',linkedUser);}selectorMessage=lookupResults.length?'Select the league you want to import.':'No 2026 NFL leagues were found for this username.';}
    catch(error){lookupResults=[];selectorMessage=error.message;}
    finally{busy=false;shell();}
    return;
  }
  if (e.target.id === "import-form") {
    e.preventDefault();
    const id = $("#league-id").value.trim();
    selectorMessage='Importing league…';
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
// Snapshot players omit espn_id/number; fetch them once so portraits and jersey numbers show on cold load.
async function backfillPlayerIds(data) {
  try {
    const ids = missingPortraitMetadataIds(data.players || {});
    if (!ids.length) return;
    // Prefer our compact endpoint; fall back to Sleeper's full directory.
    let map = null;
    try {
      const r = await fetch("/api/player-ids", { signal: AbortSignal.timeout(30000) });
      if (r.ok) map = (await r.json()).players;
    } catch {}
    if (!map) {
      const full = await get("players/nfl");
      map = Object.fromEntries(Object.entries(full || {}).map(([id, p]) => [id, [p.espn_id ?? null, p.number ?? null]]));
    }
    let changed = false;
    for (const id of ids) {
      const [espn, number] = map?.[id] || [];
      const p = data.players[id];
      if (espn != null && p.espn_id == null) { p.espn_id = espn; changed = true; }
      if (number != null && p.number == null) { p.number = number; changed = true; }
    }
    if (changed && D === data) shell();
  } catch {}
}
try {
  const r = await fetch("./data/initial.json");
  if (!r.ok) throw Error("Initial snapshot unavailable");
  D = await r.json();
  sampleLeague=D;
  asOf = completed(D);
  matchWeek = nflWeek(D);
  history = [D.league];
  archives.set(D.league.league_id, D);
  recompute();
  const last = saved('rivalry-last-id', null);
  if(last === D.league.league_id){primaryLeagueId=last;onboarding=false;hasActiveLeague=true;myOwner=saved('rivalry-manager:'+last,null);bookmarks=saved('rivalry-bookmarks:'+last,[]);projectionPack=saved('rivalry-projections:'+last,null);recompute();}
  shell();
  void backfillPlayerIds(D);
  if(last) await sync(last,{quiet:last===D.league.league_id});
  setInterval(()=>void checkWeek(),300000);
  setInterval(()=>{if(!document.hidden&&page==='overview'&&!homeWeekPinned&&D&&nflWeek(D)>completed(D))requestLiveGames(D.league.season,nflWeek(D));},60000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){void checkWeek();if(page==='kdst')requestKdst();}});
  window.addEventListener('focus',()=>void checkWeek());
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
  const goal = rootingGoal==="auto" ? rooting[0].rows.find(r=>r.id===selected)?.goal || "playoffs" : rootingGoal;
  const key=goal==="title"?"Title":goal==="bye"?"Bye":"Odds";
  const keyA="a"+key, keyB="b"+key;
  return (
    '<h3 style="margin-top:28px">Your weekly rooting guide</h3><div class="controls"><label>What matters most?<select id="rooting-goal"><option value="auto" ' + (rootingGoal === "auto" ? "selected" : "") + '>Situation-based objective</option><option value="playoffs" ' +
    (rootingGoal === "playoffs" ? "selected" : "") +
    '>Make the playoffs</option><option value="seed" ' + (rootingGoal === "seed" ? "selected" : "") + '>Improve final standing</option><option value="bye" ' +
    (rootingGoal === "bye" ? "selected" : "") +
    '>Earn a bye</option><option value="title" ' +
    (rootingGoal === "title" ? "selected" : "") +
    '>Win the championship</option></select></label></div><p class="small-copy">Personalized for ' +
    esc(name(selected)) +
    (" ? " + ({seed:"Final standing",title:"Championship",bye:"First-round bye",playoffs:"Playoff berth"}[goal])) +". Paired 1,500-path interventions keep other manual locks fixed. Differences below 3 percentage points are weak evidence; choose an objective to see why the preferred winner can change.</p>" +
    rooting
      .map((r) => {
        const focus=r.rows.find(row=>row.id===selected);
        const a = goal==="seed"?-focus.a.seed:r[keyA] || 0,
          b = goal==="seed"?-focus.b.seed:r[keyB] || 0,
          delta = Math.abs(a - b),
          different = r.aOdds > r.bOdds !== r.aTitle > r.bTitle;
        return (
          '<div class="match"><div class="match-line"><strong>' +
          (delta < (goal==="seed"?.1:.03)
            ? "No strong preference"
            : esc(name(a >= b ? r.a : r.b))) +
          '</strong><span class="' +
          (delta < (goal==="seed"?.1:.03) ? "muted" : "lime") +
          '">' +
          (goal==="seed"?f(delta):f(delta * 100)) +
          (goal==="seed"?' places':' pp')+' swing</span></div><p class="small-copy">' +
          esc(name(r.a)) +
          " wins: " +
          (goal==="seed"?"seed "+f(-a):pct(a)) +
          " · " +
          esc(name(r.b)) +
          " wins: " +
          (goal==="seed"?"seed "+f(-b):pct(b)) +
          (different
            ? '<br><span class="blue">The playoff and title objectives favor different outcomes in this sample.</span>'
            : "") +
          "</p></div>"
        );
      })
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
  const coverage = historyCoverage(history, archives);
  const aggregates = new Map();
  for (const data of linkedSnapshots(history, archives)) {
    const l = data.league;
    const end = Math.min(
      completed(data),
      (l.settings.playoff_week_start || 19) - 1,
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
  const aggRows = [...aggregates.values()];
  const showSeasons = new Set(aggRows.map((t) => t.seasons)).size > 1;
  const showTitles = aggRows.some((t) => t.titles > 0);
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
            (!d ? 'Season data unavailable' : fin
              ? esc(u?.display_name || "Roster " + fin.w)
              : "Champion not verified") +
            '</p><button class="text-button" data-season="' +
            esc(l.league_id) +
            '">Explore season ↗</button></div>'
          );
        })
        .join("") +
      '</div></div><div class="table-wrap"><table><thead><tr>' + (showSeasons ? '<th>Seasons</th>' : '') + '<th>Manager</th><th>Career record</th><th>Points</th>' + (showTitles ? '<th>Verified titles</th>' : '') + '</tr></thead><tbody>' +
      [...aggregates.values()]
        .sort((a, b) => b.titles - a.titles || b.wins - a.wins)
        .map(
          (t) =>
            "<tr>" + (showSeasons ? "<td>" + t.seasons + "</td>" : "") + "<td>" +
            esc(t.name) +
            "</td><td>" +
            t.wins +
            "–" +
            t.losses +
            (t.ties ? "–" + t.ties : "") +
            "</td><td>" +
            f(t.points) +
            "</td>" + (showTitles ? "<td>" + t.titles + "</td>" : "") + "</tr>",
        )
        .join("") +
      "</tbody></table></div>",
    "",
    `${coverage.loaded} of ${coverage.total} linked seasons loaded${coverage.missing.length ? '; missing: ' + coverage.missing.map(l=>esc(l.season)).join(', ') : ''}. Career totals include loaded seasons only and join managers by stable owner ID. Championships require a recorded title-game winner. Raw points across seasons are descriptive because scoring rules can change.`,
  );
}

function exchangeDialog() {
  modal(
    "The roster-fit experiment.",
    '<p>Explore a hypothetical exchange without submitting a trade. Each player is valued at their average over their last three recorded weeks (a week they scored nothing counts as 0). This is a look back at past scoring, not a projection or a market value. It uses today’s rosters.</p><div class="controls"><label>First manager<select id="exchange-a">' +
      options(selected) +
      '</select></label><label>Second manager<select id="exchange-b">' +
      options(other) +
      '</select></label></div><div id="exchange-assets"></div><button class="primary" data-action="calculate-exchange">Compare legal starting lineups ↗</button><div id="exchange-results"></div>',
  );
  $("#exchange-assets").insertAdjacentHTML(
    "beforebegin",
    `<label>Evidence source<select id="exchange-source"><option value="observed">Last three recorded scores · descriptive</option>${projectionPack?.league === D.league.league_id && projectionPack?.season === D.league.season ? `<option value="projection">Imported W${projectionPack.week} projections · ${esc(projectionPack.source)}</option>` : ""}</select></label><p>Choosing projections changes this to a single-week estimate from your imported source. It is not a dynasty valuation or a prediction that either manager will accept.</p>`,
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
  if (e.target.id === "exchange-source") $("#exchange-results").innerHTML = "";
});
document.addEventListener("click", (e) => {
  const action = e.target.closest("button")?.dataset.action;
  if(action==='kdst-retry'){kdstArtifact=null;requestKdst();shell();return;}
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
        $("#exchange-source")?.value === "projection"
          ? projectionPack.points
          : null,
      );
      $("#exchange-results").innerHTML =
        '<h3 style="margin-top:25px">Usable lineup production</h3><p>' +
        ($("#exchange-source")?.value === "projection"
          ? "Imported projection estimate · " +
            esc(projectionPack.source) +
            " · W" +
            projectionPack.week
          : "Descriptive replay · last three recorded scores") +
        "</p>" +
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

function tradeDialog(id) {
  const t = D.transactions.find((t) => t.transaction_id === id);
  if (!t) return;
  const r = tradeReport(t);
  modal(
    "The trade, under the microscope.",
    '<div class="eyebrow lime">WEEK ' +
      r.leg +
      " · " +
      esc(D.league.season) +
      '</div><h2 style="margin-top:16px">' +
      'Trade evidence' +
      "</h2>" +
      '<details class="panel-body"><summary>Follow the assets after this deal</summary>' + r.sides.map(side => {
        const steps = assetTrail(D,t,side.id,asOf);
        return '<h3>' + esc(name(side.id)) + '</h3>' + (steps.length ? steps.map(({tx,left,gained}) =>
          '<div class="match-line"><span>Week ' + esc(tx.leg) + ' / ' + esc(tx.type) + '</span><span>' + left.map(id => esc(player(id))).join(', ') +
          (gained.length ? ' exchanged in a package for ' + gained.map(id => esc(player(id))).join(', ') : ' left the roster') + '</span>' +
          (tx.type === 'trade' ? '<button data-trade="' + esc(tx.transaction_id) + '">Open deal</button>' : '') + '</div>').join('') : '<p>No later departure recorded in this window.</p>');
      }).join('') + '</details>' +
      notice(r.method) +
      '<div class="trade-detail-grid">' +
      r.sides
        .map((side) => {
          const h = side.hindsight,
            p = side.process;
          return (
            '<section class="panel"><div class="panel-head"><h2>' +
            esc(name(side.id)) +
            '</h2><span class="badge">' +
            side.hindsight.weeks.length +
            ' verified weeks</span></div><div class="panel-body"><div class="asset"><strong>Received</strong><br>' +
            side.incoming.map((id) => esc(player(id))).join("<br>") +
            "<br><strong>Sent</strong><br>" +
            side.outgoing.map((id) => esc(player(id))).join("<br>") +
            (t.waiver_budget || [])
              .filter((v) => v.receiver === side.id || v.sender === side.id)
              .map(
                (v) =>
                  "<br>" +
                  (v.receiver === side.id ? "Received" : "Sent") +
                  " $" +
                  v.amount +
                  " FAAB",
              )
              .join("") +
            (t.draft_picks || [])
              .filter(
                (v) =>
                  v.owner_id === side.id || v.previous_owner_id === side.id,
              )
              .map(
                (v) =>
                  "<br>" +
                  (v.owner_id === side.id ? "Received" : "Sent") +
                  " " +
                  esc(v.season) +
                  " round " +
                  v.round +
                  " pick",
              )
              .join("") +
            '</div><div class="analysis-chapter"><span class="eyebrow">01 / AT THE TIME</span><h3>' +
            (p.available
              ? "Recorded-score lineup comparison"
              : "Comparison unavailable") +
            "</h3>" +
            (p.available
              ? '<strong class="trade-delta ' +
                (p.delta >= 0 ? "lime" : "red") +
                '">' +
                sign(p.delta) +
                "<small> / week</small></strong><p>From " +
                f(p.before) +
                " to " +
                f(p.after) +
                " usable points, using up to " +
                p.sampleWeeks +
                " completed weeks ending at week " +
                p.cutoff +
                ".</p><p>" +
                (p.omitted.length
                  ? "Partial roster coverage: " +
                    p.omitted.map((id) => esc(player(id))).join(", ") +
                    " excluded from both scenarios."
                  : "Every roster player met the observation minimum.") +
                '</p><div class="asset">One-starter-out resilience: ' +
                (p.depthBefore && p.depthAfter
                  ? p.depthBefore.covered +
                    "/" +
                    p.depthBefore.total +
                    " starters replaceable before → " +
                    p.depthAfter.covered +
                    "/" +
                    p.depthAfter.total +
                    " after"
                  : "Unavailable") +
                "<br><small>Remove each optimal starter one at a time and check whether a full legal replacement lineup exists. This measures depth coverage, not injury probability.</small></div>"
              : "") +
            "<p>" +
            esc(p.reason) +
            '</p></div><div class="analysis-chapter"><span class="eyebrow">02 / LOOKING BACK</span><h3>' +
            'Observed lineup evidence' +
            '</h3><strong class="trade-delta ' +
            (h.delta >= 0 ? "lime" : "red") +
            '">' +
            (h.available ? sign(h.delta) : "—") +
            "</strong><p>" +
            h.weeks.length +
            " comparable weeks · " +
            h.positiveWeeks +
            " helped · " +
            h.negativeWeeks +
            " hurt. " +
            h.acquiredStarts +
            " observed acquired-player starts contributed " +
            f(h.acquiredPoints) +
            " actual points.</p><p>" +
            (h.censoredAt !== null
              ? "Replay stops before week " +
                h.censoredAt +
                " because an exchanged asset appears in another completed transaction."
              : "No later exchanged-asset transaction was found in imported data.") +
            '</p><div class="table-wrap"><table><thead><tr><th>Week</th><th>Actual</th><th>With trade</th><th>Without</th><th>Δ</th></tr></thead><tbody>' +
            h.weeks
              .map(
                (w) =>
                  '<tr><td><button class="text-button" data-trade-week="' +
                  esc(id) +
                  ":" +
                  side.id +
                  ":" +
                  w.week +
                  '">W' +
                  w.week +
                  " ↗</button></td><td>" +
                  f(w.actual) +
                  "</td><td>" +
                  f(w.withTrade) +
                  "</td><td>" +
                  f(w.withoutTrade) +
                  '</td><td class="' +
                  (w.delta >= 0 ? "lime" : "red") +
                  '">' +
                  sign(w.delta) +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table></div>" +
            (h.skipped.length
              ? "<details><summary>" +
                h.skipped.length +
                " excluded weeks</summary><p>" +
                h.skipped
                  .map((w) => "Week " + w.week + ": " + esc(w.reason))
                  .join("<br>") +
                "</p></details>"
              : "") +
            "</div></div></section>"
          );
        })
        .join("") +
      "</div>" +
      notice(
        "Interpretation: a ±1 point per-week band is labeled “little change”; it is an explicit practical threshold, not a significance test. An observed benefit is not proof of a smart decision. We cannot attribute results to injury, luck, or manager intent without historical evidence. Draft picks prevent a whole-trade valuation.",
      ),
  );
  $("#dialog").className = "wide";
}
function tradeWeekDialog(id, manager, week) {
  const t = D.transactions.find((t) => t.transaction_id === id),
    side = tradeReport(t).sides.find((s) => s.id === manager),
    row = side.hindsight.weeks.find((w) => w.week === week);
  modal(
    "Week " + week + " · the lineup difference",
    '<button class="text-button" data-trade="' +
      esc(id) +
      '">← Back to the trade story</button><p>Both lineups use the same week’s actual points and league roster slots. The no-trade lineup reverses only the exchanged players.</p><div class="split">' +
      [
        ["With trade", row.withLineup],
        ["Without trade", row.withoutLineup],
      ]
        .map(
          ([title, lineup]) =>
            "<div><h3>" +
            title +
            "</h3>" +
            [...lineup]
              .sort((a, b) => a.index - b.index)
              .map(
                (p) =>
                  '<div class="match-line"><span><small>' +
                  esc(p.slot) +
                  "</small> " +
                  esc(player(p.id)) +
                  "</span><strong>" +
                  f(p.points) +
                  "</strong></div>",
              )
              .join("") +
            "</div>",
        )
        .join("") +
      "</div>",
  );
}
function powerPanel() {
  if (!powerCache) powerCache = powerEvidence(T);
  const rows = powerCache;
  if (!rows.length) return panel('Season performance unavailable', '<p class="panel-body">Complete, aligned weekly scores for every team are required before a league-wide ranking can be shown.</p>');
  return panel(
    "Season performance, with uncertainty.",
    '<div class="panel-body">' +
      notice(
        "SEASON PERFORMANCE · Rank follows all-play rate across completed weeks: each weekly score is compared with every other team that week, with half credit for ties. Current form compares the last three scores with earlier scores. Neither is a future-strength forecast. The 80% rank band resamples entire league weeks 1,500 times.",
      ) +
      '<div class="power-grid">' +
      rows
        .map(
          (r) =>
            '<button class="power-card" data-team="' +
            r.id +
            '"><div class="match-meta"><span>#' +
            r.rank +
            " · " +
            esc(team(r.id).manager) +
            '</span><span class="' +
            (r.movement > 0 ? "lime" : r.movement < 0 ? "red" : "muted") +
            '">' +
            (r.movement > 0
              ? "↑ " + r.movement
              : r.movement < 0
                ? "↓ " + Math.abs(r.movement)
                : "—") +
            "</span></div><h3>" +
            esc(name(r.id)) +
            '</h3><strong class="trade-delta">' +
            f(r.rating) +
            '</strong><small>of 100 · schedule-neutral performance</small><div class="rank-track"><span style="left:' +
            ((r.rankLow - 1) / Math.max(1, T.length - 1)) * 100 +
            "%;width:" +
            Math.max(
              2,
              ((r.rankHigh - r.rankLow) / Math.max(1, T.length - 1)) * 100,
            ) +
            '%"></span></div><div class="chart-labels"><span>80% RESAMPLED RANK ' +
            Math.floor(r.rankLow) +
            "–" +
            Math.ceil(r.rankHigh) +
            "</span><span>" +
            pct(r.top) +
            " OUTRIGHT #1</span></div><p>" +
            r.eliteWeeks +
            ' top-quartile weeks<br>Current form: ' +
            f(r.recent) + ' pts/week (last 3)' +
            (r.earlier === null ? '; earlier comparison unavailable' :
              ' vs. ' + f(r.earlier) + ' earlier · ' + sign(r.recentDelta) + ' pts/week') +
            '<br>Scoring deviation ' + f(team(r.id).volatility) + ' pts</p><div class="power-range"><span>20th-percentile floor <b>' +
            f(r.floor) +
            "</b></span><span>80th-percentile ceiling <b>" +
            f(r.ceiling) +
            "</b></span></div></button>",
        )
        .join("") +
      "</div></div>",
    "",
    "Ratings measure past performance, not injury-adjusted future roster strength. Schedule luck is separate. Rank-band resampling is a sensitivity measure, not a guarantee. Tied teams share a competition rank; “outright #1” excludes ties.",
  );
}
function championshipPanel() {
  if (!sim) return "";
  const ranked = [...sim].sort((a, b) => b.champion - a.champion),
    mine = sim.find((r) => r.id === selected);
  return (
    '<div class="championship-section"><div class="section-title"><div><div class="eyebrow lime">THE ROAD TO THE TROPHY</div><h2>Only one team gets the last word.</h2></div><span class="badge">3,000 COMPLETE SEASON PATHS</span></div><div class="championship-grid">' +
    ranked
      .map(
        (r) =>
          '<button class="title-card" data-title-team="' +
          r.id +
          '"><span class="eyebrow">' +
          esc(team(r.id).manager) +
          "</span><strong>" +
          pct(r.champion / r.n) +
          '</strong><small>championship chance</small><div class="bar-track"><div class="bar-fill" style="width:' +
          (r.champion / r.n) * 100 +
          '%"></div></div><p>' +
          pct(r.finals / r.n) +
          " final · " +
          pct(r.semifinals / r.n) +
          " semifinal</p></button>",
      )
      .join("") +
    '</div><div class="split" style="margin-top:24px"><div><h3>' +
    esc(name(selected)) +
    " · the funnel</h3>" +
    bar("Make playoffs", mine.odds * 100, 100, pct(mine.odds)) +
    bar(
      "Reach semifinal",
      (mine.semifinals / mine.n) * 100,
      100,
      pct(mine.semifinals / mine.n),
    ) +
    bar(
      "Reach final",
      (mine.finals / mine.n) * 100,
      100,
      pct(mine.finals / mine.n),
    ) +
    bar(
      "Win title",
      (mine.champion / mine.n) * 100,
      100,
      pct(mine.champion / mine.n),
    ) +
    "</div><div><h3>Your possible final opponents</h3>" +
    Object.entries(mine.finalOpponents)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([id, count]) =>
        bar(
          esc(team(Number(id)).manager),
          (count / Math.max(mine.finals, 1)) * 100,
          100,
          pct(count / Math.max(mine.finals, 1)),
        ),
      )
      .join("") +
    '<p class="small-copy">Share of your sampled final appearances. Conditional on reaching the final, not the chance of that matchup occurring overall.</p></div></div>' +
    (mine.titlePath
      ? '<details class="sample-path"><summary>Explore one sampled championship path for ' +
        esc(name(selected)) +
        '</summary><p class="small-copy">One illustrative winning path, selected from the simulation. These scores and results are hypothetical, not a prediction or actual result.</p><div class="bracket-rounds">' +
        mine.titlePath
          .map(
            (round, i) =>
              '<section><span class="eyebrow">' +
              (i === mine.titlePath.length - 1
                ? "FINAL"
                : i === mine.titlePath.length - 2
                  ? "SEMIFINAL"
                  : "OPENING ROUND") +
              "</span>" +
              round
                .map(
                  (g) =>
                    '<div class="bracket-game"><div class="' +
                    (g.winner === g.a ? "lime" : "") +
                    '">#' +
                    g.seedA +
                    " " +
                    esc(team(g.a).manager) +
                    " <b>" +
                    f(g.scoreA) +
                    '</b></div><div class="' +
                    (g.winner === g.b ? "lime" : "") +
                    '">#' +
                    g.seedB +
                    " " +
                    esc(team(g.b).manager) +
                    " <b>" +
                    f(g.scoreB) +
                    "</b></div></div>",
                )
                .join("") +
              "</section>",
          )
          .join("") +
        "</div></details>"
      : "<p>No winning path appeared for this team in this sample. That does not prove elimination.</p>") +
    "</div>"
  );
}
document.addEventListener("click", (e) => {
  const d = e.target.closest("button")?.dataset;
  if (!d) return;
  if (d.trade) tradeDialog(d.trade);
  if (d.tradeWeek) {
    const [id, m, w] = d.tradeWeek.split(":");
    tradeWeekDialog(id, Number(m), Number(w));
  }
  if (d.titleTeam) {
    selected = Number(d.titleTeam);
    rooting = [];
    shell();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "reseed" || e.target.id === "final-weeks") {
    if (e.target.id === "reseed")
      playoffConfig.reseed = e.target.value === "true";
    else playoffConfig.finalWeeks = Number(e.target.value);
    sim = null;
    rooting = [];
    shell();
  }
  if (e.target.id === "trade-filter") {
    tradeFilter = e.target.value;
    shell();
  }
});

document.addEventListener("change", (e) => {
  if (e.target.id === "rooting-goal") {
    rootingGoal = e.target.value;
    shell();
  }
});

function managerInsights(t) {
  const highLoss = t.games.filter((g) => g.expected >= 0.75 && g.result === 0),
    thin = t.games.filter((g) => g.expected < 0.5 && g.result === 1),
    close = t.games.filter(
      (g) => g.against !== null && Math.abs(g.points - g.against) <= 5,
    );
  const consecutive = t.games.reduce(
    (a, g) => {
      a.current = g.expected >= 0.5 ? a.current + 1 : 0;
      a.best = Math.max(a.best, a.current);
      return a;
    },
    { current: 0, best: 0 },
  );
  return panel(
    "The wins behind your record.",
    '<div class="panel-body"><div class="metric-grid"><div class="metric"><span class="eyebrow">HIGH-SCORE HEARTBREAK</span><strong class="red">' +
      highLoss.length +
      '</strong><p class="small-copy">Losses despite outscoring at least 75% of the league.</p>' +
      highLoss
        .map(
          (g) =>
            '<button class="text-button" data-match="' +
            g.week +
            ":" +
            g.raw.matchup_id +
            '">Week ' +
            g.week +
            " receipts ↗</button>",
        )
        .join(" ") +
      '</div><div class="metric"><span class="eyebrow">THIN-MARGIN RECORD</span><strong>' +
      close.filter((g) => g.result === 1).length +
      "–" +
      close.filter((g) => g.result === 0).length +
      '</strong><p class="small-copy">Games decided by five points or less. ' +
      thin.length +
      ' wins came while scoring below the league median.</p></div><div class="metric"><span class="eyebrow">SUSTAINED PRESSURE</span><strong class="lime">' +
      consecutive.best +
      ' weeks</strong><p class="small-copy">Longest stretch at or above the league’s middle scoring rank. A repeatability measure, not just a hot weekly ceiling.</p></div></div></div>',
    "",
    "Descriptive observations from the selected window. Close-game results and schedule luck overlap, so these are not added into a composite luck score.",
  );
}
