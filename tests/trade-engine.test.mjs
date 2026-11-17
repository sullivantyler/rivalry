import test from "node:test";
import assert from "node:assert/strict";
import { evaluateTrade } from "../dist/trade-engine.js";
function fixture() {
  const players = Object.fromEntries(
    ["a", "b", "c", "d"].map((id) => [id, { position: "RB" }]),
  );
  const tx = {
    transaction_id: "t",
    type: "trade",
    status: "complete",
    leg: 4,
    created: 100,
    adds: { a: 2, c: 1 },
    drops: { a: 1, c: 2 },
    roster_ids: [1, 2],
    draft_picks: [],
  };
  const weeks = Array.from({ length: 6 }, (_, i) => [
    {
      roster_id: 1,
      players: i < 4 ? ["a", "b"] : ["c", "b"],
      starters: [i < 4 ? "a" : "c"],
      players_points: i < 4 ? { a: 10, b: 8 } : { c: 20, b: 8 },
      points: i < 4 ? 10 : 20,
    },
    {
      roster_id: 2,
      players: i < 4 ? ["c", "d"] : ["a", "d"],
      starters: [i < 4 ? "c" : "a"],
      players_points: i < 4 ? { c: 20, d: 5 } : { a: 10, d: 5 },
      points: i < 4 ? 20 : 10,
    },
  ]);
  return {
    data: {
      league: { roster_positions: ["RB"] },
      players,
      weeks,
      transactions: [tx],
    },
    tx,
  };
}
test("trade hindsight compares usable legal lineups, not sum of assets", () => {
  const { data, tx } = fixture();
  const r = evaluateTrade(data, tx, 6);
  assert.equal(r.sides[0].hindsight.delta, 20);
  assert.equal(r.sides[1].hindsight.delta, -20);
  assert.equal(r.sides[0].hindsight.weeks.length, 2);
});
test("pretrade estimate cannot see post-trade scoring", () => {
  const { data, tx } = fixture();
  const before = evaluateTrade(data, tx, 6).sides[0].process;
  data.weeks[5][0].players_points.c = 999;
  assert.deepEqual(evaluateTrade(data, tx, 6).sides[0].process, before);
  assert.equal(before.delta, 10);
});
test("downstream asset transaction censors hindsight rather than guessing ownership", () => {
  const { data, tx } = fixture();
  data.transactions.push({
    transaction_id: "later",
    type: "trade",
    status: "complete",
    leg: 6,
    created: 200,
    adds: { a: 3 },
    drops: { a: 2 },
  });
  const r = evaluateTrade(data, tx, 6);
  assert.equal(r.sides[0].hindsight.weeks.length, 1);
  assert.equal(r.sides[0].hindsight.censoredAt, 6);
});
test("missing traded player points prevents a fabricated zero", () => {
  const { data, tx } = fixture();
  delete data.weeks[4][1].players_points.a;
  const r = evaluateTrade(data, tx, 6);
  assert.equal(r.sides[0].hindsight.weeks.length, 1);
  assert.equal(r.sides[0].hindsight.skipped.length, 1);
});
test("draft pick trade never receives an unqualified whole-trade verdict", () => {
  const { data, tx } = fixture();
  tx.draft_picks = [{ round: 1 }];
  assert.match(evaluateTrade(data, tx, 6).verdict, /Incomplete/);
});
test("trade before evidence exists has unavailable process estimate", () => {
  const { data, tx } = fixture();
  tx.leg = 1;
  assert.equal(evaluateTrade(data, tx, 6).sides[0].process.available, false);
});
test('pretrade fit applies completed same-week roster moves before the trade',()=>{const {data,tx}=fixture();data.players.x={position:'RB'};for(const week of data.weeks.slice(0,3)){week[1].players.push('x');week[1].players_points.x=30;}data.transactions.push({transaction_id:'waiver',type:'waiver',status:'complete',leg:4,created:50,adds:{x:1},drops:{b:1}});const p=evaluateTrade(data,tx,6).sides[0].process;assert.equal(p.available,true);assert.equal(p.delta,0);assert.equal(p.before,30)});
test('unknown transaction coverage cannot support pretrade roster continuity',()=>{const {data,tx}=fixture();data.issues=['Transactions unavailable for week 4'];assert.equal(evaluateTrade(data,tx,6).sides[0].process.available,false)});
