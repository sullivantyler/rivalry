import { draftReplay, draftAwards, draftTendencies } from './draft-day.js';

export function renderDraftReview({rows, entry, teams, seasons, replayPick, selected, asOf, panel, playerLink, managerLink, player, esc, f, table, options}) {
  const awards = draftAwards(rows, entry, teams);
  const winner = awards.draft[0], realized = awards.realized[0];
  const honors = panel('Draft honors through Week ' + asOf, '<div class="panel-body"><h3>Best Draft</h3><p>' +
    (winner ? managerLink(winner.id) + ' · ' + f(winner.score) + ' adjusted surplus points across ' + winner.graded + '/' + winner.picks + ' comparable selections.' : 'Awaiting comparable scoring.') +
    '</p><h3>Best Draft Picks</h3>' + table(['Pick','Player','Manager','Adjusted surplus'], awards.selections.slice(0,3).map(r => [r.pick.pick_no, playerLink(r.id), managerLink(r.pick.roster_id), f(r.score)])) +
    '<h3>Best Realized Draft Value</h3><p>' + (realized ? managerLink(realized.id) + ' · ' + f(realized.realized) + ' points started for the original drafter.' : 'Awaiting starter scores.') + '</p></div>', '',
    'Draft and pick honors compare positional production above replacement with nearby same-position picks, regardless of later ownership. A player expected to last another turn keeps 75% of positive surplus to account for the opportunity to wait. Coverage differs by manager.');
  const focused = rows.filter(r => r.pick.roster_id === selected);
  const chosen = focused.find(r => r.pick.pick_no === replayPick) ?? focused[0];
  const replay = chosen && draftReplay(entry, chosen.pick.pick_no, teams);
  let replaySection = '';
  if (replay) {
    const after = new Map(rows.map(r => [r.id, r]));
    const next = replay.next?.pick_no;
    replaySection = panel('Replay a draft turn', '<div class="panel-body"><label>Manager <select id="draft-grade-manager">' + options(selected) +
      '</select></label> <label>Selection <select id="draft-replay-pick">' + focused.map(r => '<option value="' + r.pick.pick_no + '"' + (r === chosen ? ' selected' : '') + '>Pick ' + r.pick.pick_no + ' · ' + esc(player(r.id)) + '</option>').join('') +
      '</select></label><h3>Roster before pick ' + chosen.pick.pick_no + '</h3><p>' + (replay.roster.map(p => playerLink(p.player_id)).join(' ') || 'Empty roster') +
      '</p><h3>Selected ' + playerLink(chosen.id) + '</h3><p>' + (chosen.observed ? chosen.observed + ' observed weeks, ' + f(chosen.vorp) + ' points above replacement, ' + chosen.startsForDrafter + ' starts and ' + f(chosen.realized) + ' points for the drafting manager.' : 'Season scoring unavailable.') +
      '</p><p>' + (next ? 'Next actual turn at pick ' + next + '. Pre-pick outlook for the selected player: ' + (replay.grade?.chosen ? replay.availability(replay.grade.chosen) : 'unranked') + '.' : 'This was the manager’s last selection.') + '</p>' +
      table(['Alternative','Board rank','Outlook for next turn','Actual draft outcome','Season VORP'], replay.alternatives.map(p => {
        const picked = replay.laterPicks.get(p.id);
        return [esc(p.name), p.slot, replay.availability(p), picked ? 'Pick ' + picked + (next ? picked >= next ? ' (still there)' : ' (already taken)' : '') : 'Undrafted', f(after.get(p.id)?.vorp)];
      })) + '<details><summary>Available ranked players (' + replay.available.length + ')</summary>' + table(['Board rank','Player','Position'], replay.available.map(p => [p.slot,esc(p.name),esc(p.pos)])) + '</details></div>', '',
      'Alternatives come from the pre-draft consensus board. The next-turn outlook compares board rank with the next turn, allowing ' + replay.cushion + ' picks of uncertainty (75th percentile of earlier rank deviations, or one round until eight ranked picks). The actual outcome shows what happened in this draft.');
  }
  const patterns = draftTendencies(seasons).sort((a,b) => b.season-a.season);
  const repeats = patterns.filter(p => p.repeated).length;
  const premium = patterns.filter(p => p.premium > 0).length;
  const tendencies = panel('Drafting tendencies', '<div class="panel-body"><p>' + managerLink(selected) + ' · ' +
    (repeats >= 2 ? 'Reached at least a round ahead twice in the first six rounds across ' + repeats + ' seasons. Compare next-turn availability before paying up again.' :
    repeats === 1 ? 'One season featured two early reaches. Treat this as a season observation.' : 'No repeated early-reach pattern in the covered seasons.') +
    (premium >= 2 ? ' In ' + premium + ' seasons this manager took a QB or TE in the first three rounds. Review the available RB and WR alternatives on those turns.' : '') +
    '</p></div>' + table(['Season','Ranked picks in first six rounds','One-round reaches','QB or TE picks in first three rounds'],patterns.map(p => [p.season,p.early,p.reaches,p.premium])), '', 'History follows the same Sleeper owner ID. Each reach uses that season’s league size and pre-draft board.');
  // The replay and tendency panels remain implemented for later validation.
  return honors;
}
