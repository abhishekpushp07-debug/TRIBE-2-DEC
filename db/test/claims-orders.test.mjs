// VD-709.13: an order of a court beside a claim: in time, at the last hour, too late, void, and what the claimant does meanwhile.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import {
  claim,
  decide,
  giveBack,
  order,
  playable,
  states,
  targets,
  told,
  withdraw,
} from "./claims-kit.ts";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
/** @type {string} */
let senior;
before(async () => {
  db = await lab("orders");
  senior = (await db.staff("senior")).id;
});
after(() => db.close());

const HOUR = 3_600_000;
/** A removed claim of a member on the first episode. */
async function removed() {
  const [d, claimant] = [await db.drama(), await db.person()];
  const id = String(d.episodes[0]);
  const receipt = await claim(db, [id], { who: claimant.id });
  await decide(db, id, "remove");
  return { d, id, receipt, claimant: claimant.id };
}
/** Moves what a removal wrote back, so that its 21 days end in `hours`. @param {string} receipt @param {number} hours */
const endsIn = (receipt, hours) =>
  db.admin(
    `update app.claim_targets t set return_at = now() + $2 * interval '1 hour'
       from app.claims c where c.id = t.claim_id and c.receipt = $1`,
    [receipt, hours],
  );
/** @param {string} receipt */
const courtDay = async (receipt) => Number((await targets(db, receipt))[0]?.court_at);

test("VD-709.13 an order on day 1 and one an hour before the end keep the work down; one a day late takes it down again by its own three hours; its day is kept and both sides are told", async () => {
  const [early, last, late] = [await removed(), await removed(), await removed()];
  /** @param {import("./safety-kit.ts").Drama} d */
  const up = async (d) => (await playable(db, d)).includes(1);
  const receivedAt = new Date(Date.now() - HOUR);
  await order(db, senior, { id: early.id, receivedAt, number: "44/2026" });
  assert.equal(await courtDay(early.receipt), Number(receivedAt));
  await endsIn(early.receipt, -1);
  await endsIn(last.receipt, 1);
  await order(db, senior, { id: last.id, receivedAt });
  await endsIn(late.receipt, -24);
  assert.equal(await giveBack(db, 0.1), 1, "one of three comes back");
  assert.deepEqual([await up(early.d), await up(last.d), await up(late.d)], [false, false, true]);
  assert.deepEqual(await states(db, late.receipt), ["returned"]);

  const { case_id: theirs } = await order(db, senior, { id: late.id, receivedAt });
  const [c] = await db.admin("select category, due_at from app.cases where id = $1", [theirs]);
  assert.deepEqual(
    [c?.category, Number(c?.due_at)],
    ["court_order", Number(receivedAt) + 3 * HOUR],
  );
  assert.equal(await up(late.d), true, "a person looks at the order first");
  await decide(db, late.id, "remove");
  assert.equal(await up(late.d), false);
  assert.equal(await courtDay(late.receipt), Number(receivedAt));
  await withdraw(db, late.receipt);
  assert.equal(await up(late.d), false, "the order is no claim to be taken back");

  for (const x of [early, last, late]) {
    assert.ok((await told(db, x.receipt, x.claimant)).includes("your_claim_order"));
    assert.ok((await told(db, x.receipt, x.d.owner)).includes("claim_order"));
  }
  const why = "select rule from app.notices where kind = 'removed' and owner_id = $1 order by id";
  const rules = (await db.admin(why, [late.d.owner])).map((n) => n.rule);
  assert.deepEqual(rules, ["copyright", "court_order"]);
});

test("VD-709.13 an order that reaches a claim before its decision holds: neither the 21 days nor the claimant bring the work back", async () => {
  const [d, other] = [await db.drama(), await db.drama()];
  const ids = [String(d.episodes[0]), String(other.episodes[0])];
  const [waits, taken] = [await claim(db, ids.slice(0, 1)), await claim(db, ids.slice(1))];
  for (const id of ids) {
    await order(db, senior, { id });
    await decide(db, id, "remove");
  }
  await giveBack(db, 21.01);
  assert.equal(await withdraw(db, taken), true);
  assert.deepEqual(
    [await states(db, waits), await states(db, taken)],
    [["removed"], ["withdrawn"]],
  );
  assert.equal((await playable(db, d)).includes(1), false);
  assert.equal((await playable(db, other)).includes(1), false);
  const strikes = "select voided_at from app.strikes where account_id = $1";
  assert.deepEqual(await db.admin(strikes, [other.owner]), [{ voided_at: null }]);
});

test("VD-709.13 an order that a person finds void lets the 21 days run on", async () => {
  const x = await removed();
  await order(db, senior, { id: x.id });
  assert.equal(await giveBack(db, 21.01), 0);
  await decide(db, x.id, { decision: "no_breach", role: "senior" });
  assert.equal(await giveBack(db, 20), 0);
  assert.equal(await giveBack(db, 21.01), 1);
  assert.equal((await playable(db, x.d)).includes(1), true);
});

test("VD-709.13 a claim on something that was removed for another reason too does not take that reason back with it", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  await db.report(id, "violence", { kind: "episode" });
  const receipt = await claim(db, [id]);
  await decide(db, id, "remove");
  assert.equal(await withdraw(db, receipt), true);
  assert.equal((await playable(db, d)).includes(1), false);
});
