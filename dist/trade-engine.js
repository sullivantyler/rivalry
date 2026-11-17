import { optimal, mean, score } from "./analytics.js";
const unique = (a) => [...new Set(a)];
function weeklyPoints(week) {
  const out = {};
  for (const m of week || [])
    for (const [id, p] of Object.entries(m.players_points || {})) {
      if (p != null && Number.isFinite(Number(p))) out[id] = Number(p);
    }
  return out;
}
function fit(data, ids, points) {
  return optimal(
    data.league.roster_positions,
    unique(ids),
    points,
    data.players || {},
  );
}
function resilience(data, ids, points, best) {
  if (!best) return null;
  const attempts = best.lineup.map((p) => ({
    slot: p.slot,
    score: fit(
      data,
      ids.filter((id) => id !== p.id),
      points,
    )?.score,
  }));
  const values = attempts.map((p) => p.score).filter(Number.isFinite);
  return {
    covered: values.length,
    total: best.lineup.length,
    score: values.length ? mean(values) : null,
    missingSlots: attempts
      .filter((p) => !Number.isFinite(p.score))
      .map((p) => p.slot),
  };
}
function direction(delta, threshold = 1) {
  return delta > threshold
    ? "Improved"
    : delta < -threshold
      ? "Reduced"
      : "Little change";
}
/** A bounded asset-reversal experiment, not causal attribution or a market-value grade. */
export function evaluateTrade(data, trade, through) {
  const leg = Number(trade.leg || 0),
    received = Object.keys(trade.adds || {}),
    given = Object.keys(trade.drops || {}),
    assets = unique([...received, ...given]);
  const effective = Number(trade.status_updated || trade.created || 0);
  const later = (data.transactions || []).filter(
    (t) =>
      t.transaction_id !== trade.transaction_id &&
      t.status === "complete" &&
      Number(t.leg) <= through &&
      Number(t.status_updated || t.created || 0) > effective &&
      assets.some(
        (id) =>
          Object.hasOwn(t.adds || {}, id) || Object.hasOwn(t.drops || {}, id),
      ),
  );
  const censoredAt = later.length
    ? Math.min(...later.map((t) => Number(t.leg || 0)))
    : null;
  const pointWeeks = data.weeks.slice(0, through).map(weeklyPoints);
  const sides = (trade.roster_ids || []).map((id) => {
    const incoming = received.filter((p) => trade.adds[p] === id),
      outgoing = given.filter((p) => trade.drops[p] === id);
    const snapshot = data.weeks[leg - 2]?.find((m) => m.roster_id === id);
    let before = snapshot ? {...snapshot, players:[...(snapshot.players||[])]} : null;
    const continuityMissing=(data.issues||[]).some(issue=>issue===`Transactions unavailable for week ${leg}`);
    const earlierMoves=(data.transactions||[]).filter(t=>t.transaction_id!==trade.transaction_id&&t.status==='complete'&&Number(t.leg)===leg&&Number(t.status_updated||t.created||0)<effective).sort((a,b)=>Number(a.status_updated||a.created)-Number(b.status_updated||b.created));
    if(before)for(const move of earlierMoves){const drops=Object.keys(move.drops||{}).filter(p=>move.drops[p]===id),adds=Object.keys(move.adds||{}).filter(p=>move.adds[p]===id);if(drops.some(p=>!before.players.includes(p))||adds.some(p=>before.players.includes(p))){before=null;break}before.players=unique([...before.players.filter(p=>!drops.includes(p)),...adds])}
    if(continuityMissing)before=null;
    let process = {
      available: false,
      reason:
        "At least three completed pre-trade scoring weeks and a continuous roster snapshot, including earlier same-week transactions, are required.",
    };
    if (
      leg >= 4 &&
      before &&
      outgoing.every((p) => before.players?.includes(p)) &&
      incoming.every((p) => !before.players?.includes(p))
    ) {
      const preWeeks = pointWeeks.slice(Math.max(0, leg - 5), leg - 1),
        all = unique([...before.players, ...incoming]);
      const inputs = {};
      for (const p of all) {
        const v = preWeeks.map((w) => w[p]).filter(Number.isFinite);
        if (v.length >= 3) inputs[p] = mean(v);
      }
      const omitted = before.players.filter((p) => !Number.isFinite(inputs[p]));
      const originalIds = before.players.filter((p) =>
        Number.isFinite(inputs[p]),
      );
      const afterIds = unique([
        ...originalIds.filter((p) => !outgoing.includes(p)),
        ...incoming,
      ]);
      const assetsCovered = [...incoming, ...outgoing].every((p) =>
        Number.isFinite(inputs[p]),
      );
      const original = assetsCovered ? fit(data, originalIds, inputs) : null,
        changed = assetsCovered ? fit(data, afterIds, inputs) : null;
      if (original && changed) {
        const depthBefore = resilience(data, originalIds, inputs, original),
          depthAfter = resilience(data, afterIds, inputs, changed);
        process = {
          available: true,
          delta: changed.score - original.score,
          before: original.score,
          after: changed.score,
          beforeLineup: original.lineup,
          afterLineup: changed.lineup,
          depthBefore,
          depthAfter,
          omitted,
          cutoff: leg - 1,
          sampleWeeks: preWeeks.length,
          label: direction(changed.score - original.score),
          reason:
            "Trailing observed production only. No archived projections, market values or historical injury context. Uncovered non-traded players are excluded from both scenarios; their unknown value could change this fit estimate.",
        };
      } else
        process.reason =
          "Some roster players lack three pre-trade recorded scores, eligibility, or a complete legal lineup. No missing values were replaced with zero.";
    }
    const rows = [],
      skipped = [];
    let acquiredStarts = 0,
      acquiredPoints = 0;
    for (let week = leg + 1; week <= through; week++) {
      if (censoredAt != null && week >= censoredAt) break;
      const m = data.weeks[week - 1]?.find((m) => m.roster_id === id);
      if (!m) {
        skipped.push({ week, reason: "No roster snapshot" });
        continue;
      }
      if (
        !incoming.every((p) => m.players?.includes(p)) ||
        outgoing.some((p) => m.players?.includes(p))
      ) {
        skipped.push({
          week,
          reason: "Roster no longer matches the trade asset state",
        });
        continue;
      }
      const actualIds = m.players || [],
        reverseIds = unique([
          ...actualIds.filter((p) => !incoming.includes(p)),
          ...outgoing,
        ]),
        points = pointWeeks[week - 1];
      const withTrade = fit(data, actualIds, points),
        without = fit(data, reverseIds, points);
      if (!withTrade || !without) {
        skipped.push({
          week,
          reason: "Missing scoring, eligibility, or legal lineup",
        });
        continue;
      }
      const starts = incoming.filter((p) => m.starters?.includes(p));
      acquiredStarts += starts.length;
      acquiredPoints += starts.reduce((s, p) => s + points[p], 0);
      rows.push({
        week,
        actual: score(m),
        withTrade: withTrade.score,
        withoutTrade: without.score,
        delta: withTrade.score - without.score,
        withLineup: withTrade.lineup,
        withoutLineup: without.lineup,
        acquiredStarts: starts,
      });
    }
    const delta = rows.reduce((s, r) => s + r.delta, 0),
      avg = rows.length ? delta / rows.length : null;
    const hindsight = {
      available: rows.length > 0,
      weeks: rows,
      skipped,
      censoredAt,
      delta,
      average: avg,
      acquiredStarts,
      acquiredPoints,
      label: rows.length ? direction(avg) : "Insufficient evidence",
      positiveWeeks: rows.filter((r) => r.delta > 1).length,
      negativeWeeks: rows.filter((r) => r.delta < -1).length,
    };
    const confidence =
      rows.length >= 4 && !skipped.length
        ? "Moderate"
        : rows.length
          ? "Limited"
          : "Unavailable";
    let verdict = rows.length
      ? `${hindsight.label} usable production in the observed window`
      : "No defensible outcome verdict yet";
    if (process.available && rows.length) {
      if (process.delta > 1 && avg < -1)
        verdict = "Positive pre-trade signal, negative observed outcome";
      else if (process.delta < -1 && avg > 1)
        verdict = "Negative pre-trade signal, positive observed outcome";
    }
    return { id, incoming, outgoing, process, hindsight, confidence, verdict };
  });
  const covered = sides.every((s) => s.hindsight.available),
    positive = sides.filter((s) => s.hindsight.average > 1).length,
    negative = sides.filter((s) => s.hindsight.average < -1).length;
  let verdict = !covered
    ? "Insufficient evidence"
    : positive === sides.length
      ? "Mutually beneficial in observed replay"
      : positive && negative
        ? "Uneven observed benefit"
        : negative === sides.length
          ? "Both sides lost usable production"
          : "Limited or mixed observed impact";
  if ((trade.draft_picks || []).length)
    verdict = "Incomplete whole-trade valuation: draft picks not valued";
  return {
    id: trade.transaction_id,
    leg,
    sides,
    verdict,
    hasPicks: !!trade.draft_picks?.length,
    coverage:
      Math.min(...sides.map((s) => s.hindsight.weeks.length), 0) ||
      Math.min(...sides.map((s) => s.hindsight.weeks.length)),
    method:
      "Reverse only the exchanged players on each real post-trade weekly roster; preserve other players; optimize both legal lineups. Exclude the trade week and stop at any later transaction involving an exchanged player. This cannot prove what an alternate manager would have done.",
  };
}
