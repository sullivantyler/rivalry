import {renderMarketProfiles} from './market-profiles.js';
import {buildPlayerProfiles,headshotUrl} from './player-market-projection.js';
import {renderPlayerMarketProfiles,renderMarketAccuracy} from './player-market-ui.js';
import {registerMarketAccuracyLeague} from './market-accuracy-client.js';
import {fetchProjectionArchive} from './market-archive-client.js';
import {weeklyEnvironments} from './week-environments.js';
import { draftDayGrades } from './draft-day.js';
import { renderDraftReview } from './draft-review-ui.js';
import { boomReport, draftReport, rosterReport } from './league-intelligence.js';
import { fetchMarkets, overUnderResult } from './markets.js';
import {teamIdentity} from './nfl-teams.js';
import {renderLeagueStarters} from './slate-starters.js';
import {nflWeek} from './week-refresh.js';
import './weather-ui.js';
import { linkedSnapshots, historyCoverage } from './history-data.js';
import { dayKey, totalFlag, starterCount, filterPills } from './market-slate.js';

export function makeUpgradeUI({ esc, f, pct, panel, heading, player, teamLink, options, getState, rerender, get }) {
  let threshold = 30, bench = false, boomManager = 0, marketWeek = 0;
  const drafts = new Map(), markets = new Map();
  let replayPick = 0;
  const table = (columns, rows) => {
    // Hide any data column that carries no information for every row (dashes, "Unavailable", zeros).
    const blank = (cell) => /^\s*(—|– |Unavailable|Schedule unavailable|— \/ —|0|0\.0)?\s*$/.test(String(cell).replace(/<[^>]*>/g, ''));
    const keep = columns.map((_, c) => c === 0 || rows.length < 2 || !rows.every((row) => blank(row[c])));
    return '<div class="table-wrap"><table><thead><tr>' +
      columns.filter((_, c) => keep[c]).map((column) => '<th scope="col">' + esc(column) + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map((row) => '<tr>' +
        row.filter((_, c) => keep[c]).map((cell) => '<td>' + cell + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  };
  const playerLink = (id) => '<button class="text-button" data-player="' + esc(id) + '">' + esc(player(id)) + '</button>';
  const managerLink = (id) => {
    const { T } = getState();
    const team = T.find((row) => row.id === id);
    return team ? teamLink(team) : 'Roster ' + esc(id);
  };
  const select = (id, label, values, selected) => '<label>' + label + '<select id="' + id + '">' +
    values.map(([value, title]) => '<option value="' + value + '"' + (selected === value ? ' selected' : '') + '>' + esc(title) + '</option>').join('') + '</select></label>';
  function boom() {
    const { D, asOf, T, archives, history } = getState();
    const rows = boomReport(D, asOf, threshold, bench);
    const events = rows.filter((row) => !boomManager || row.id === boomManager)
      .flatMap((row) => row.events.map((event) => ({ ...event, manager: row.id })))
      .sort((a, b) => b.week - a.week || b.points - a.points);
    const playerCounts = new Map();
    events.forEach(({ id }) => playerCounts.set(id, (playerCounts.get(id) ?? 0) + 1));
    const historical = linkedSnapshots(history, archives).filter((archive) => archive.league.league_id !== D.league.league_id)
      .map((archive) => {
        const end = Number(archive.league.settings.last_scored_leg ?? 0);
        return { archive, end, rows: boomReport(archive, end, threshold, bench).filter((row) => row.games).slice(0, 3) };
      });
    const best = [...events].sort((x, y) => y.points - x.points)[0];
    const topPlayer = [...playerCounts].sort((x, y) => y[1] - x[1])[0];
    const topMgr = [...rows].sort((x, y) => y.boomWeeks - x.boomWeeks)[0];
    const lead = (title, big, sub) => '<div><small>' + title + '</small><strong>' + big + '</strong><span>' + sub + '</span></div>';
    const maxRate = Math.max(...rows.map((row) => row.rate ?? 0), 0.01);
    const logRow = (row) => '<div class="rv-boom-row ' + (row.result === 1 ? 'win' : row.result === 0 ? 'loss' : '') + '"><span class="rv-boom-wk">W' + row.week + '</span><button class="rv-boom-player" data-player="' + esc(row.id) + '"><img src="' + esc(headshotUrl(row.id)) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'"><span><strong>' + esc(player(row.id)) + '</strong><small>' + esc(getState().T.find((t) => t.id === row.manager)?.name || '') + '</small></span></button><span class="rv-boom-pts"><b>' + f(row.points, 2) + '</b><small>of ' + f(row.teamPoints) + ' team</small></span><span class="rv-boom-res">' + (row.result != null ? ['Loss', 'Tie', 'Win'][row.result * 2] : '—') + (row.decisive ? ' · decisive' : '') + '</span></div>';
    const shown = events.slice(0, 20), rest = events.slice(20);
    return '<header class="rv-lh"><div class="rv-lh-top"><div><p class="rv-lh-k">PERFORMANCE · WEEK ' + Math.max(1, asOf) + '</p><h1>Boom tracker.</h1><p class="rv-lh-sub">Explosive ' + (bench ? 'bench' : 'starter') + ' performances at ' + threshold + '+ points under each season’s Sleeper scoring rules.</p></div></div><div class="rv-lh-tiles">' +
      lead('Boom performances', events.length, 'at or above ' + threshold + ' points') +
      lead('Biggest game', best ? f(best.points, 2) : '—', best ? esc(player(best.id)) + ' · W' + best.week : 'none yet') +
      lead('Most booms', topPlayer ? topPlayer[1] : '—', topPlayer ? esc(player(topPlayer[0])) : 'none yet') +
      lead('Boomiest manager', topMgr && topMgr.boomWeeks ? topMgr.boomWeeks + '<em> weeks</em>' : '—', topMgr && topMgr.boomWeeks ? esc(getState().T.find((row) => row.id === topMgr.id)?.name || '') : 'none yet') +
      '</div></header>' +
      '<div class="rv-vs-pick rv-boom-controls"><label>Point threshold<input id="boom-threshold" type="number" step=".01" min="0" max="500" value="' + threshold + '"></label>' +
      select('boom-source', 'Lineup', [[0, 'Starters'], [1, 'Bench']], Number(bench)) +
      select('boom-manager', 'Manager', [[0, 'All managers'], ...T.map((row) => [row.id, row.manager])], boomManager) + '</div>' +
      '<section class="rv-boom-lb"><div class="section-title"><h2>Manager leaderboard</h2><span class="eyebrow">BOOM WEEKS COUNT ONCE PER WEEK</span></div><ol>' +
      [...rows].sort((x, y) => (y.rate ?? -1) - (x.rate ?? -1) || y.events.length - x.events.length).map((row, i) => '<li><span class="rv-boom-rank">' + (i + 1) + '</span><span class="rv-boom-mgr">' + managerLink(row.id) + '</span><span class="rv-boom-bar"><i style="width:' + (((row.rate ?? 0) / maxRate) * 100).toFixed(1) + '%"></i></span><span class="rv-boom-rate"><b>' + (row.rate == null ? '—' : pct(row.rate)) + '</b><small>' + row.boomWeeks + ' of ' + row.games + ' weeks</small></span><span class="rv-boom-meta"><b>' + row.events.length + '</b><small>booms</small></span><span class="rv-boom-meta"><b>' + row.longest + '</b><small>streak</small></span><span class="rv-boom-meta"><b>' + row.longestDrought + '</b><small>drought</small></span></li>').join('') +
      '</ol><p class="rv-boom-note">Weeks with available player scores and starter lists form the denominator.</p></section>' +
      '<div class="rv-boom-split"><section><div class="section-title"><h2>Game log</h2><span class="eyebrow">' + events.length + ' PERFORMANCES</span></div>' + (events.length ? '<div class="rv-boom-log">' + shown.map(logRow).join('') + (rest.length ? '<details><summary>Show ' + rest.length + ' more</summary>' + rest.map(logRow).join('') + '</details>' : '') + '</div>' : '<p class="rv-boom-note">No performances match these filters.</p>') + '</section>' +
      '<section><div class="section-title"><h2>Player leaders</h2></div><ol class="rv-boom-leaders">' + [...playerCounts].sort((x, y) => y[1] - x[1]).slice(0, 12).map(([id, count], i) => '<li><button data-player="' + esc(id) + '"><span class="rv-boom-rank">' + (i + 1) + '</span><img src="' + esc(headshotUrl(id)) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'"><strong>' + esc(player(id)) + '</strong><b>' + count + '</b></button></li>').join('') + '</ol></section></div>' +
      panel('Season leaders', '<p class="panel-body">' + historyCoverage(history,archives).loaded + ' of ' + historyCoverage(history,archives).total + ' linked seasons loaded. Only available seasons appear below.</p>' + table(['Season', 'Manager', 'Performances', 'Boom weeks / covered'],
        historical.flatMap(({ archive, rows }) => rows.map((row) => {
          const owner = archive.rosters.find((r) => r.roster_id === row.id)?.owner_id;
          const manager = archive.users.find((u) => u.user_id === owner)?.display_name;
          return ['<button data-season="' + esc(archive.league.league_id) + '">' + esc(archive.league.season) + '</button>',
            esc(manager ?? 'Roster ' + row.id), row.events.length, row.boomWeeks + ' / ' + row.games];
        }))), '', 'Each archive uses its recorded league scoring. Raw counts depend on scoring format and weeks covered.');
  }
  function requestDraft(data) {
    const key = data.league.league_id;
    if (drafts.has(key)) return;
    drafts.set(key, { loading: true });
    Promise.resolve().then(async () => {
      const found = data.drafts?.length ? data.drafts : await get('league/' + key + '/drafts');
      const draft = [...found].filter((row) => row.status === 'complete')
        .sort((a, b) => (b.start_time ?? 0) - (a.start_time ?? 0))[0];
      let snapshot;
      const archiveId = {2023:'936650177375449088',2024:'1048236075115753472',2025:'1180222623565312001',2026:'1388739529317314560'}[data.league.season];
      if (draft && archiveId && Number(data.league.scoring_settings?.rec) === 1 && !data.league.roster_positions?.includes('SUPER_FLEX')) {
        try {
          const response = await fetch('./data/draft-' + archiveId + '.json');
          if (response.ok) snapshot = await response.json();
        } catch { /* The official pick feed remains available independently. */ }
      }
      const sourcePicks = snapshot && snapshot.draftId === draft?.draft_id ? snapshot.picks : (draft ? await get('draft/' + draft.draft_id + '/picks') : []);
      const picks = sourcePicks.map(p => ({...p, roster_id:Number(p.roster_id ?? draft.slot_to_roster_id?.[p.draft_slot])}));
      if (snapshot && snapshot.draftId !== draft.draft_id) snapshot = {...snapshot, draftId:draft.draft_id, picks:undefined};
      const grades = draft ? draftDayGrades(snapshot, draft, picks, data.rosters.length) : [];
      drafts.set(key, { draft, snapshot, grades, allPicks: picks, picks: picks.map((pick) => ({
        ...pick, roster_id: Number(pick.roster_id ?? draft.slot_to_roster_id?.[pick.draft_slot])
      })).filter((pick) => pick.roster_id && pick.player_id && !pick.is_keeper && Number.isFinite(pick.pick_no)) });
    }).catch((error) => drafts.set(key, { error: error.message }))
      .finally(() => rerender(['draft', 'roster']));
  }
  function draft() {
    const { D, T, asOf, selected } = getState();
    requestDraft(D);
    const entry = drafts.get(D.league.league_id);
    const title = heading('Draft Intelligence', 'Compare draft capital, hindsight production, and the points each pick delivered in the drafting manager’s lineup.', 'DRAFT');
    if (!entry.picks?.length) return title + panel('Draft records', '<p class="panel-body">' + esc(entry.loading ? 'Loading official Sleeper picks…' : entry.error ?? 'No completed draft picks are available.') + '</p>' +
      (entry.error ? '<button data-action="retry-draft">Retry draft sync</button>' : ''));
    const rows = draftReport(D, entry.picks, asOf);
    const managers = T.map((team) => {
      const picks = rows.filter((row) => row.pick.roster_id === team.id);
      const measured = picks.filter((row) => row.surplus != null);
      return { team, picks, measured, surplus: measured.length ? measured.reduce((sum, row) => sum + row.surplus, 0) : null,
        realized: picks.reduce((sum, row) => sum + row.realized, 0) };
    }).sort((a, b) => (b.surplus ?? -Infinity) - (a.surplus ?? -Infinity));
    const pickTable = (picks) => table(['Pick', 'Manager', 'Player', 'Pos', 'Weeks observed', 'VORP', 'Pick surplus', 'Drafter starts', 'Best later same-position pick', 'Opportunity cost', 'Current roster'],
      picks.map((row) => [row.pick.pick_no, managerLink(row.pick.roster_id), playerLink(row.id), esc(row.pos), row.observed,
        f(row.vorp), f(row.surplus), row.startsForDrafter, row.best ? playerLink(row.best.id) : '—', f(row.opportunity), row.active ? 'Retained' : 'Elsewhere or dropped']));
    const alternative = p => p ? esc(p.name) + ' (#' + p.slot + ')' : '&mdash;';
    const grades = entry.grades ?? [];
    const gradeTable = list => table(['Pick', 'Manager', 'Player', 'Grade', 'Board rank', 'Pick minus rank', 'Best other available', 'Best same-position alternative'], list.map(g => [
      g.pick.pick_no, managerLink(g.pick.roster_id), playerLink(g.pick.player_id), g.grade ?? 'Unranked', g.chosen?.slot ?? '&mdash;', g.cost ?? '&mdash;', alternative(g.best), alternative(g.same)
    ]));
    const preDraft = grades.length ? '<div class="panel-body"><p>' + grades.filter(g => g.grade).length + ' of ' + grades.length +
      ' non-keeper selections matched the full-PPR consensus board archived ' + esc(entry.snapshot.published.slice(0, 10)) +
      ' UTC. <a href="' + esc(entry.snapshot.source) + '">View archived FantasyPros rankings via DynastyProcess</a>.</p>' +
      '</div>' +
      gradeTable(grades.filter(g => g.pick.roster_id === selected)) +
      '<details class="panel-body"><summary>All draft-day grades</summary>' + gradeTable(grades) + '</details>' :
      '<p class="panel-body">No verified pre-draft ranking snapshot covers this draft.</p>';
    const owner = D.rosters.find(r => r.roster_id === selected)?.owner_id;
    const seasons = [];
    for (const data of linkedSnapshots(getState().history, getState().archives)) {
      if (!owner || Number(data.league.season) > Number(D.league.season)) continue;
      const roster = data.rosters.find(r => r.owner_id === owner);
      if (!roster) continue;
      requestDraft(data);
      const prior = drafts.get(data.league.league_id);
      if (prior?.grades?.length) seasons.push({season:data.league.season, grades:prior.grades, rosterId:roster.roster_id, teamCount:data.rosters.length});
    }
    const review = renderDraftReview({rows, entry, teams:T.length, seasons, replayPick, selected, asOf,
      panel, playerLink, managerLink, player, esc, f, table, options});
    return title + review + panel('Draft-day decision grades', preDraft, '', 'Pick minus board rank measures draft capital saved. The grade adds half the gap to the next available player at the same position when positive (up to half a round), and subtracts half the ranks passed over for the best available alternative. In rounds, A starts at +1, B at +0.25, C at -0.5, D at -1.5. Lower scores earn F. The generic PPR board omits individual defenders and custom scoring. Unmatched picks receive no grade.') + panel('Hindsight rankings', table(['Manager', 'Picks', 'Comparable picks', 'Total pick surplus', 'Actual starter points for drafter'],
      managers.map((row) => [managerLink(row.team.id), row.picks.length, row.measured.length, f(row.surplus), f(row.realized)])),
      '', 'Pick surplus compares observed positional VORP with nearby same-position selections within one round of draft capital. Coverage varies by pick and manager.') +
      panel('Best hindsight values', pickTable(rows.filter((row) => row.surplus != null).sort((a, b) => b.surplus - a.surplus).slice(0, 6))) +
      panel('Most costly in hindsight', pickTable(rows.filter((row) => row.opportunity != null).sort((a, b) => b.opportunity - a.opportunity).slice(0, 6))) +
      panel('Pick-by-pick', '<div class="panel-body controls"><label>Focus manager<select id="upgrade-manager">' + options(selected) + '</select></label></div>' +
        pickTable(rows.filter((row) => row.pick.roster_id === selected)) +
        '<details class="panel-body"><summary>Show all draft selections</summary>' + pickTable(rows) + '</details>', '',
        'VORP sums weekly points above the first player outside estimated positional demand. Observations come from players rostered in Sleeper that week. Missing weeks can reflect injury, bye, or missing coverage.');
  }
  function roster() {
    const { D, T, asOf, selected } = getState();
    requestDraft(D);
    const week=Math.min(18,Number(D.league.settings.last_scored_leg??asOf)+1);
    const rows = rosterReport(D, asOf, D.rosters, true, week);
    const ready = rows.filter((row) => row.lineup);
    const average = ready.length ? ready.reduce((sum, row) => sum + row.lineup.score, 0) / ready.length : null;
    const row = rows.find((candidate) => candidate.id === selected) ?? rows[0];
    const picks = drafts.get(D.league.league_id)?.picks;
    const original = picks?.filter((pick) => pick.roster_id === row.id).map((pick) => String(pick.player_id));
    const originalRating = original?.length ? rosterReport(D, asOf, [{ roster_id: row.id, players: original }], false)[0] : null;
    const current = new Set(row.players.map((p) => p.id));
    const originalSet = new Set(original ?? []);
    const nameOf = (id) => T.find((team) => team.id === id)?.name || 'Roster ' + id;
    const best = ready.length ? ready.reduce((a, b) => (b.lineup.score > a.lineup.score ? b : a)) : null;
    const tile = (k, v, sub) => '<div><small>' + k + '</small><strong>' + v + '</strong><span>' + sub + '</span></div>';
    const heroHtml = '<header class="rv-lh rv-mh"><div class="rv-lh-top"><div><p class="rv-lh-k">ROSTERS · WEEK ' + week + '</p><h1>Every roster, side by side.</h1><p class="rv-lh-sub">Current roster and Week ' + week + ' availability, with recent observed scoring for context.</p></div></div><div class="rv-lh-tiles">' +
      tile('Teams', rows.length, 'in this league') +
      tile('Strongest lineup', best ? f(best.lineup.score) : '—', best ? esc(nameOf(best.id)) : 'not enough scores yet') +
      tile('League average', average == null ? '—' : f(average), 'recent-score lineup estimate') +
      tile('Ready lineups', ready.length + '/' + rows.length, 'with enough recorded scores') + '</div></header>';
    return heroHtml +
      panel('Roster strength', table(['Manager', 'Recent-score lineup estimate', 'vs league average', 'Lower / upper score index', 'Above-replacement bench', 'Missing estimates', 'Actual points / game'],
        rows.map((r) => [managerLink(r.id), f(r.lineup?.score), f(r.lineup ? r.lineup.score - average : null),
          f(r.floor) + ' / ' + f(r.ceiling), r.depth, r.unobserved, f(T.find((team) => team.id === r.id)?.avg)])),
        '', 'Week '+week+' availability uses the NFL schedule and current Sleeper injury labels. Values summarize at least three recorded scores, including one in the past four weeks; they are not weekly player projections. Missing schedule, eligibility or scoring leaves the lineup unavailable. The score indices are not calibrated percentiles.') +
      panel('Lineup and depth', '<div class="panel-body controls"><label>Manager<select id="upgrade-manager">' + options(selected) + '</select></label></div>' +
        table(['Player', 'Position', 'Usage', 'Recent-score estimate', 'VORP', 'Week '+week+' availability'], [...row.players].sort((a, b) => Number(b.starting) - Number(a.starting))
          .map((p) => [playerLink(p.id), esc(p.pos), p.starting ? 'Starter' : 'Depth', p.points==null?'Unavailable':f(p.points), f(p.vorp), esc(p.status ?? (p.unavailable ? 'Reserve / taxi' : 'Available'))]))) +
      panel('Drafted roster vs current roster', original?.length ?
        '<div class="panel-body"><p>' + original.filter((id) => current.has(id)).length + ' of ' + original.length +
        ' picks retained. Drafted lineup replay ' + f(originalRating?.lineup?.score) + ' · Current lineup ' + f(row.lineup?.score) + '.</p>' +
        '<h3>Drafted players no longer on roster</h3><p>' + (original.filter((id) => !current.has(id)).map(playerLink).join(' ') || 'None') + '</p>' +
        '<h3>Added since the draft</h3><p>' + (row.players.filter((p) => !originalSet.has(p.id)).map((p) => playerLink(p.id)).join(' ') || 'None') + '</p></div>' :
        '<p class="panel-body">Completed draft picks are required for this comparison.</p>',
        '<button data-page="trades">Explore trade analysis</button>',
        'Both lineups use the same scoring evidence to compare roster composition. The drafted lineup replay ignores current reserve designations.');
  }
  function requestMarket(season) {
    markets.set(season, { loading: true });
    fetchMarkets(season).then((games) => markets.set(season, { games, retrieved: new Date() }))
      .catch((error) => markets.set(season, { error: error.message }))
      .finally(() => rerender(['market']));
  }
  let marketTab = "slate", history = [], historyError = false;
  let exchange = null, exchangeLoad = null, exchangeAt = 0;
  let sportsbook={markets:[],status:'unavailable'},sportsbookLoad=null,sportsbookAt=0;
  const accuracyByLeague=new Map();
  const projectionSnapshotsByView=new Map();
  function loadProjectionSnapshots(leagueId,season,week){
    const key=[leagueId,season,week].join('/'),entry=projectionSnapshotsByView.get(key);
    if(entry?.loading||entry&&Date.now()-entry.at<300000)return;
    const next={loading:true,data:entry?.data??null,at:Date.now()};
    projectionSnapshotsByView.set(key,next);
    fetchProjectionArchive(leagueId,season,week,{signal:AbortSignal.timeout(25000)})
      .then(data=>{next.data=data;})
      .catch(error=>{next.data={status:'unavailable',reason:error.message,snapshots:[]};})
      .finally(()=>{next.loading=false;next.at=Date.now();rerender(['market']);});
  }
  function loadMarketAccuracy(leagueId){
    const id=String(leagueId??''),entry=accuracyByLeague.get(id);
    if(!/^\d{10,25}$/.test(id)||entry?.loading||entry&&Date.now()-entry.at<300000)return;
    const next={loading:true,data:entry?.data??null,at:Date.now()};accuracyByLeague.set(id,next);
    registerMarketAccuracyLeague(id).then(result=>result.ok?fetch('/api/market-accuracy?leagueId='+encodeURIComponent(id),
      {signal:AbortSignal.timeout(12000)}):Promise.reject(Error(result.reason)))
      .then(res=>res.ok?res.json():Promise.reject()).then(data=>{next.data=data;})
      .catch(error=>{next.data={status:'unavailable',reason:error.message??'Accuracy archive temporarily unavailable.'};})
      .finally(()=>{next.loading=false;next.at=Date.now();rerender(['market']);});
  }
  const lineWeeks=new Map();
  let gameFocus=null;
  async function readMarketHistory(){
    let offset=0;
    const rows=[];
    do {
      const res=await fetch('/api/market-history?offset='+offset,{signal:AbortSignal.timeout(25000)});
      if(!res.ok)throw Error('History unavailable');
      const page=await res.json();
      rows.push(...page.rows);
      offset=page.nextOffset;
    }while(offset!=null);
    return rows;
  }
  function loadLines(season,week){
    const key=season+'/'+week, entry=lineWeeks.get(key);
    if(entry && Date.now()-entry.at<900000)return entry;
    const next={at:Date.now(),rows:entry?.rows??[],loading:true};
    lineWeeks.set(key,next);
    fetch('/api/game-lines?season='+season+'&week='+week,{signal:AbortSignal.timeout(15000)})
      .then(async res=>{if(!res.ok)throw Error();next.rows=(await res.json()).rows;})
      .catch(()=>{next.failed=true;}).finally(()=>{next.loading=false;rerender(['market']);});
    return next;
  }
  function marketDecisions() {
    const {D, T, asOf, selected} = getState();
    if(!exchangeLoad && Date.now()-exchangeAt>300000){
      exchangeLoad=Promise.all([fetch('/api/player-market-snapshot',{signal:AbortSignal.timeout(15000)}).then(r=>r.ok?r.json():Promise.reject())
        .catch(()=>fetch('./data/exchange-latest.json').then(r=>r.json())).then(data=>{exchange=data;})
        .catch(()=>{exchange={rows:[]};}), readMarketHistory().then(rows=>{history=rows;historyError=false;}).catch(()=>{historyError=true;})]).finally(()=>{exchangeAt=Date.now();exchangeLoad=null;rerender(['market']);});
    }
    const current=Number(D.state.week), roster=D.rosters.find(r=>r.roster_id===selected);
    if(!roster)return '';
    const week=D.weeks[current-1]??[], mine=week.find(r=>r.roster_id===selected);
    const opponent=mine?.matchup_id!=null ? week.find(r=>r.roster_id!==selected && r.matchup_id===mine.matchup_id) : null;
    const report=rosterReport(D,asOf).find(r=>r.id===selected);
    const rows=(exchange?.rows??[]).filter(r=>r.season==D.league.season && r.week===current && Date.parse(r.kickoff)>Date.now() &&
      r.thresholds.every(q=>Date.now()-Date.parse(q.at)<48*3600000) && Number.isFinite(r.baseline) &&
      (roster.players?.includes(r.playerId)||opponent?.players?.includes(r.playerId)));
    const estimates=rows.map(r=>({...r,delta:(r.estimate-r.baseline)*(D.league.scoring_settings[r.stat]??0)})).sort((a,b)=>Math.abs(b.delta)-Math.abs(a.delta));
    const own=T.find(t=>t.id===selected), opp=T.find(t=>t.id===opponent?.roster_id);
    const impact=r=>{
      if(!own?.games.length || !opp?.games.length)return '?';
      const side=mine?.starters?.includes(r.playerId)?1:opponent?.starters?.includes(r.playerId)?-1:0;
      if(!side)return 'Bench';
      let change=0;
      for(const x of own.games)for(const y of opp.games){
        const margin=x.points-y.points, win=m=>m===0?.5:Number(m>0);
        change+=win(margin+side*r.delta)-win(margin);
      }
      return f(100*change/(own.games.length*opp.games.length))+' pp';
    };
    return panel('This week for '+esc(own?.manager??'your team'),'<div class="controls panel-body"><label>Manager<select id="upgrade-manager">'+options(selected)+'</select></label></div>'+
      (estimates.length ? table(['Player','Side','Market','Market yardage','Recent mean','Fantasy point swing','Matchup sensitivity','Availability'],estimates.map(r=>
        [playerLink(r.playerId),roster.players.includes(r.playerId)?'Your roster':'Opponent',esc(r.stat),f(r.estimate),f(r.baseline),f(r.delta),impact(r),esc(D.players[r.playerId]?.injury_status??'No designation')])) :
        '<p class="panel-body">'+(exchangeLoad?'Checking player markets. ':'No eligible pregame quotes for this matchup. ')+'Independent lineup estimates appear below.</p>')+
      '<details class="panel-body" '+(!estimates.length?'open':'')+'><summary>Independent starting lineup</summary>'+
      table(['Player','Position','Estimated points'],(report?.players??[]).filter(p=>p.starting).map(p=>[playerLink(p.id),esc(p.pos),f(p.points)]))+'</details>', '',
      'Kalshi bid/ask midpoints interpolate a median yardage threshold. The comparison uses recent player yardage and league scoring. Matchup sensitivity changes only that stat in historical team score pairs. Matched pregame accuracy samples are still needed to establish which forecast is more reliable.');
  }
  function market() {
    const { D, selected } = getState();
    const season = D.league.season;
    if (!markets.has(season)) requestMarket(season);
    const state = markets.get(season);
    const marketHero=(title,sub,tiles)=>'<header class="rv-lh rv-mh"><div class="rv-lh-top"><div><p class="rv-lh-k">MARKETS · WEEK '+esc(String(week))+'</p><h1>'+title+'</h1><p class="rv-lh-sub">'+sub+'</p></div></div>'+(tiles?'<div class="rv-lh-tiles">'+tiles+'</div>':'')+'</header>';

    marketDecisions();
    const currentWeek=nflWeek(D);
    const weeks = [...new Set([...(state.games??[]).map(g=>g.week),currentWeek,...(exchange?.rows??[]).filter(r=>r.season==season).map(r=>r.week)])].filter(w=>w>0).sort((a,b)=>a-b);
    const week = weeks.includes(marketWeek)?marketWeek:currentWeek;
    const tabs=[['slate','NFL slate'],['players','Player profiles']];
    const seg='<div class="rv-seg" role="radiogroup" aria-label="Explore">'+tabs.map(([v,l])=>'<label><input type="radio" name="market-section" value="'+v+'"'+(marketTab===v?' checked':'')+'><span>'+esc(l)+'</span></label>').join('')+'</div>';
    const controls='<div class="controls upgrade-controls market-controls">'+seg+select('market-week','NFL week',weeks.map(w=>[w,'Week '+w+(w===currentWeek?' · current':'')]),week)+(week!==currentWeek?'<button type="button" data-action="market-current">Current week ↗</button>':'')+'</div>';
    let head=(marketTab==='players'?marketHero('Player profiles.','Available player props and league-scored market outlooks.',''):'')+controls;
    if(marketTab==='players'){
      loadMarketAccuracy(D.league.league_id);
      loadProjectionSnapshots(D.league.league_id,season,week);
      if(!sportsbookLoad&&Date.now()-sportsbookAt>300000){
        sportsbookLoad=fetch('/api/market-consensus',{signal:AbortSignal.timeout(15000)})
          .then(async res=>res.ok?res.json():Promise.reject()).then(data=>{sportsbook=data;})
          .catch(()=>{sportsbook={markets:[],status:'unavailable'};})
          .finally(()=>{sportsbookAt=Date.now();sportsbookLoad=null;rerender(['market']);});
      }
      const games=(state.games??[]).filter(g=>g.week===week&&(!gameFocus||(g.home===gameFocus.home&&g.away===gameFocus.away)));
      const snapshotState=projectionSnapshotsByView.get([D.league.league_id,season,week].join('/'))?.data;
      const profiles=buildPlayerProfiles({markets:sportsbook.markets??[],snapshots:snapshotState?.snapshots??[],exchangeRows:[...(exchange?.rows??[]),...history],
        touchdowns:exchange?.touchdowns??[],players:D.players,scoring:D.league.scoring_settings,
        games,season,week});
      const feed=sportsbook.feed??{};
      const feedLabels={'not-configured':'Sportsbook feed not configured','provider-unavailable':'Sportsbook provider temporarily unavailable',
        'no-coverage':'No sportsbook coverage for this slate',stale:'Sportsbook snapshots are stale',
        partial:'Partial sportsbook coverage',current:'Latest sportsbook capture available'};
      const feedTime=value=>value?new Date(value).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}):'Unavailable';
      const feedNote='<p class="panel-body" role="status"><strong>'+esc(feedLabels[feed.status]??'Sportsbook data unavailable')+'</strong>'+
        (feed.bookmakerCount?' · '+esc(String(feed.bookmakerCount))+' bookmaker'+(feed.bookmakerCount===1?'':'s'):'')+
        ' · '+(feed.timestampKind==='provider-observed'?'Provider observed ':'Bookmaker updated ')+esc(feedTime(feed.latestBookmakerUpdate))+
        ' · Captured '+esc(feedTime(feed.lastCapture))+'</p>';
      return head+(sportsbookLoad?'<p class="panel-body" role="status">Checking archived sportsbook quotes…</p>':'')+
        (snapshotState?.status==='unavailable'?'<p class="panel-body" role="status">Pregame projection archive unavailable. '+esc(snapshotState.reason??'Only current market estimates can appear.')+'</p>':'')+
        feedNote+
        (accuracyByLeague.get(String(D.league.league_id))?.data?.status==='unavailable'?'<p class="panel-body">'+
          esc(accuracyByLeague.get(String(D.league.league_id)).data.reason??'Projection accuracy is temporarily unavailable.')+'</p>':
          accuracyByLeague.get(String(D.league.league_id))?.data?
            renderMarketAccuracy(accuracyByLeague.get(String(D.league.league_id)).data,esc):
            '<p class="panel-body" role="status">Checking projection accuracy…</p>')+
        renderPlayerMarketProfiles(profiles,esc)+
        '<p class="panel-body">Sportsbook source: '+esc(feed.source??'The Odds API')+
        ' snapshots. Provider observation times are not bookmaker publication times. Kalshi exchange contracts remain separate. Historical observations and model limitations are shown inside each player.</p>';
    }
    const below = '';
    head=marketHero('The NFL slate.','Game environments and the starters they affect.','')+controls;
    if (!state.games?.length) return head + panel('Weekly slate', '<p class="panel-body">'+esc(state.loading?'Loading the NFL schedule…':state.error??'No archived schedule available.')+'</p>'+(state.error?'<button data-action="retry-market">Retry market sync</button>':''))+below;
    const lines=loadLines(season,week);
    const environments=weeklyEnvironments(state.games,week);
    const games = state.games.filter(g=>g.week===week).sort((a,b)=>(b.total??-1)-(a.total??-1));
    const owners=new Map((D.rosters??[]).map(roster=>[roster.roster_id,
      (D.users??[]).find(user=>user.user_id===roster.owner_id)]));
    const starters=(D.weeks[week-1]??[]).flatMap(row=>(row.starters??[]).map(id=>({id,rid:row.roster_id,
      team:D.players[id]?.team,manager:owners.get(row.roster_id)?.username??owners.get(row.roster_id)?.display_name??null})));
    const value=n=>n==null?'Unavailable':f(n);
    const badge=code=>{const team=teamIdentity(code);return '<span class="market-team"><span class="market-logo"><span class="market-logo-fallback">'+esc(team.abbr)+'</span>'+(team.logo?'<img src="'+esc(team.logo)+'" alt="" loading="lazy" onerror="this.remove()">':'')+'</span><span><strong>'+esc(team.name)+'</strong><small>'+esc(team.abbr)+'</small></span></span>';};
    const gameRow=g=>{
      let gameDate=/^\d{4}-\d{2}-\d{2}$/.test(g.date)?new Date(g.date+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}):g.date;
      if(/^\d{1,2}:\d{2}$/.test(g.time??'')){const [hour,minute]=g.time.split(':').map(Number);gameDate+=' · '+(hour%12||12)+':'+String(minute).padStart(2,'0')+' '+(hour>=12?'PM':'AM')+' ET';}
      const observations=lines.rows.filter(r=>r.home===g.home&&r.away===g.away);
      const first=observations[0],last=observations.at(-1);
      const n=v=>new Date(v).toLocaleString();
      const movement=observations.length>1?'<p>First observed total '+value(first.total)+' on '+esc(n(first.observed))+'. Latest '+value(last.total)+' on '+esc(n(last.observed))+'. Home spread (positive favors home) '+value(first.spread)+' → '+value(last.spread)+'.</p>':first?'<p>One pregame observation · '+esc(n(first.observed))+'. Movement needs a second observation.</p>':'<p>'+ (lines.loading?'Checking recorded pregame lines.':lines.failed?'Pregame line history is unavailable.':'No pregame line observations for this game.')+'</p>';
      const explore='<button data-action="game-markets" data-home="'+esc(g.home)+'" data-away="'+esc(g.away)+'">Explore player markets</button>';
      const comparisons=environments.filter(t=>[g.home,g.away].includes(t.team)).map(t=>'<div class="market-team-stat">'+badge(t.team)+'<div><strong>'+value(t.implied)+'</strong><small>Implied points</small></div><p>'+(t.average==null?'No completed-game average available':f(t.average)+' scored per game across '+t.sample+' prior games')+'</p></div>').join('');
      const players=starters.filter(p=>[g.away,g.home].includes(p.team==='LAR'?'LA':p.team));
      const final=g.homeScore!=null&&g.awayScore!=null;
      const bettingResult=overUnderResult(g);
      const totalTag=bettingResult?'<span class="market-ou-result market-ou-'+bettingResult.status+'" aria-label="Total points '+bettingResult.status+' the posted pregame line of '+esc(bettingResult.line)+'">'+bettingResult.status.toUpperCase()+' '+esc(bettingResult.line)+'</span>':'';
      const score=final?'<span class="market-final-score"><span>'+esc(g.away)+' '+g.awayScore+'</span><span>'+esc(g.home)+' '+g.homeScore+'</span></span>':'';
      const weather=g.id?'<section class="slate-weather"><h3>Game weather</h3><game-weather data-season="'+esc(season)+'" data-game-id="'+esc(g.id)+'"><p>Open to check game weather.</p></game-weather></section>':'';
      const day=dayKey(g.date);
      const mine=starterCount(players,selected);
      const flagKind=totalFlag(games,g),flag=flagKind?'<span class="market-flag '+flagKind+'">'+(flagKind==='hi'?'Top total':'Low total')+'</span>':'';
      const mineChip=mine?'<span class="market-mine" title="Your starters in this game">'+mine+' of your starter'+(mine===1?'':'s')+'</span>':'';
      return '<details class="market-game" data-day="'+esc(day)+'" data-mine="'+(mine?1:0)+'" data-game-key="'+esc(week+'-'+g.away+'-'+g.home)+'"><summary><span class="market-game-date"><span>'+esc(gameDate)+'</span><small>Week '+week+(final?' · Final':'')+'</small><span class="market-chips">'+mineChip+flag+'</span></span><span class="market-matchup">'+badge(g.away)+'<span class="market-at">'+(final?score:'at')+'</span>'+badge(g.home)+'</span><span class="market-total"><small>'+(final?'Final total':'Posted total')+'</small><strong>'+value(final?g.homeScore+g.awayScore:g.total)+'</strong>'+totalTag+'</span><span class="market-chevron" aria-hidden="true">⌄</span></summary><div class="market-game-details">'+(final?'<p class="slate-final-note">Final score from the NFL game archive. Betting lines below are historical pregame context, not current forecasts.</p>':'')+weather+'<div class="market-team-stats">'+comparisons+'</div><div class="market-game-context"><div><small>'+(final?'Pregame posted total':'Posted total')+'</small><strong>'+value(g.total)+'</strong></div><div><small>'+(final?'Pregame home spread':'Home spread')+' · positive favors home</small><strong>'+value(g.spread)+'</strong></div><div><small>'+(final?'Pregame no-vig home chance':'Home win chance · no-vig')+'</small><strong>'+(g.homeWin==null?'Unavailable':pct(g.homeWin))+'</strong></div><div><small>'+(final?'Pregame no-vig away chance':'Away win chance · no-vig')+'</small><strong>'+(g.awayWin==null?'Unavailable':pct(g.awayWin))+'</strong></div></div><div class="market-movement"><h3>Line movement</h3>'+movement+'</div><div class="market-players"><div><h3>League starters</h3>'+explore+'</div>'+renderLeagueStarters(players,D.players,player,esc)+'</div></div></details>';
    };
    const priced=environments.filter(t=>t.implied!=null),featured=[priced[0],priced.at(-1)].filter(Boolean);
    const favorite=games.filter(g=>Number.isFinite(g.spread)&&g.spread!==0).sort((a,b)=>Math.abs(b.spread)-Math.abs(a.spread))[0];
    const tile=(label,team,val,unit)=>'<div><small>'+label+'</small><strong>'+val+(unit?' <em>'+unit+'</em>':'')+'</strong><span>'+esc(teamIdentity(team).name)+'</span></div>';
    const heroTiles='<div><small>Games</small><strong>'+games.length+'</strong><span>'+(games.some(g=>g.homeScore!=null)?'Week '+week+' · '+games.filter(g=>g.homeScore!=null).length+' final':'Week '+week+' slate')+'</span></div>'+
      (featured.length?tile('Highest implied',featured[0].team,f(featured[0].implied),'pts')+tile('Lowest implied',featured.at(-1).team,f(featured.at(-1).implied),'pts'):'')+
      (favorite?tile('Largest favorite',favorite.spread>0?favorite.home:favorite.away,'−'+f(Math.abs(favorite.spread)),'spread'):'');
    head=marketHero('The NFL slate.','Game environments and the starters they affect.',heroTiles)+controls;
    const leads='';
    const _unusedLeads=featured.length?'<div class="market-leads">'+featured.map((t,i)=>'<div><small>'+(i?'Lowest implied score':'Highest implied score')+'</small>'+badge(t.team)+'<strong>'+f(t.implied)+' <span>points</span></strong></div>').join('')+(favorite?'<div><small>Largest favorite</small>'+badge(favorite.spread>0?favorite.home:favorite.away)+'<strong>'+f(Math.abs(favorite.spread))+' <span>point spread</span></strong></div>':'')+'</div>':'<p class="panel-body">Team scoring expectations are unavailable for this slate.</p>';
    const filters=filterPills({games,hasMine:starterCount(starters,selected)>0,esc});
    return head+leads+filters+panel('Scoring environments','<div class="market-slate">'+games.map(gameRow).join('')+'</div>','','Games ordered by posted total. Implied points split the total using the spread. Source: nflverse archive, retrieved '+state.retrieved.toLocaleString()+'. Archive entries do not establish when a line was first available.')+below;
  }
  function change(target) {
    if (target.id === 'draft-replay-pick') { replayPick = +target.value; rerender(['draft']); return true; }
    if (target.id === 'boom-threshold') {
      if (!target.checkValidity() || target.value === '') return true;
      threshold = +target.value;
    } else if (target.id === 'boom-source') bench = target.value === '1';
    else if (target.id === 'boom-manager') boomManager = +target.value;
    else if (target.id === 'market-section' || target.name === 'market-section') {marketTab = target.value==='players'?'players':'slate';gameFocus=null;}
    else if (target.id === 'market-week') {marketWeek = +target.value;gameFocus=null;}
    else return false;
    rerender(['boom', 'market']);
    return true;
  }
  function retry(action, data) {
    if (action === 'retry-market') requestMarket(data.league.season);
    if (action === 'retry-draft') {
      drafts.delete(data.league.league_id);
      requestDraft(data);
    }
    rerender(['draft', 'market']);
  }
  function focusGame(home,away){gameFocus={home,away};marketTab='players';rerender(['market']);}
  function currentWeek(){marketWeek=0;gameFocus=null;rerender(['market']);}
  function refreshWeek(){exchangeAt=0;sportsbookAt=0;}
  function resetLeague(){marketWeek=0;marketTab='slate';gameFocus=null;exchange=null;history=[];refreshWeek();}
  return { focusGame, currentWeek, refreshWeek, resetLeague, boom, draft, roster, market, change, retry };
}

