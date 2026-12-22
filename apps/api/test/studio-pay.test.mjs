// VD-619.08: a stand-in payment opens a drama once, and never without its creator's yes.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  asApi,
  asActor,
  failure,
  newAccount,
  newDrama,
  rowsOf,
} from "../../../db/test/drama-lab.ts";
import { get, putFiles } from "../../../db/test/edge-lab.ts";
import { message, order, PAY, paying, say } from "../../../db/test/pay-lab.ts";
import { call, creator, onSale, save, told, turn } from "../../../db/test/sell-lab.ts";

/** @param {string} ref */
const grants = (ref) =>
  rowsOf("select * from app.grants where source = 'purchase' and source_key = $1", [ref]);
/** @param {any} drama @param {import("../../../db/test/drama-lab.ts").SeededAccount} who */
async function playsSix(drama, who) {
  const { status, body } = await call(`POST /api/v1/dramas/${String(drama.id)}/pass`, {
    who,
    at: paying,
  });
  if (status !== 200) return status;
  return (await get(body.passes[0], `${String(drama.episodes[5].package)}/master.m3u8`)).status;
}

test("VD-619.08 paid twice, late and out of order: one grant for each of 20 buyers, and episode 6 plays within 10 s", async () => {
  const drama = await onSale({ access_days: 30 });
  await putFiles(drama);
  const buyers = await Promise.all(Array.from({ length: 20 }, newAccount));
  let slowest = 0;
  for (const [i, who] of buyers.entries()) {
    const placed = await order(drama.id, who);
    assert.equal(placed.status, 201, JSON.stringify(placed.body));
    const { id } = placed.body;
    assert.deepEqual(placed.body, { id, price_rupees: 49, currency: "INR", access_days: 30 });
    assert.equal(await playsSix(drama, who), 403, "an order alone opens nothing");
    const [first, again] = [message("paid", id), message("paid", id)];
    const rest = [message("created", id), message("failed", id), first];
    const mixed = i % 2 === 0 ? [first, first, again, ...rest] : [...rest, again, first];
    const from = performance.now();
    const answers = await Promise.all(mixed.map((text) => say(text)));
    assert.deepEqual([...new Set(answers.map((a) => a.status))], [200]);
    assert.equal(await playsSix(drama, who), 200);
    slowest = Math.max(slowest, performance.now() - from);
    const [grant, ...more] = await grants(id);
    assert.deepEqual(
      [grant.account_id, grant.drama_id, grant.episode_id],
      [who.id, drama.id, null],
    );
    assert.deepEqual([more.length, grant.revoked_at, grant.plan_version], [0, null, "2"]);
    const days = (grant.valid_until - grant.valid_from) / 86_400_000;
    assert.equal(days, 30);
  }
  assert.ok(slowest < 10_000, `the slowest needed ${slowest} ms`);
});

test("VD-619.08 money that went back takes the access back, also when that message comes first", async () => {
  const drama = await onSale();
  for (const kinds of [
    ["paid", "refunded"],
    ["refunded", "paid"],
    ["refunded", "refunded", "paid", "paid"],
  ]) {
    const who = await newAccount();
    const { id } = (await order(drama.id, who)).body;
    for (const kind of kinds) assert.equal((await say(message(kind, id))).status, 200);
    const [grant, ...more] = await grants(id);
    assert.ok(grant.revoked_at !== null && more.length === 0, kinds.join());
    assert.equal(await playsSix(drama, who), 403);
  }
});

test("VD-619.08 an order that was paid after the plan had changed opens what was ordered", async () => {
  const drama = await onSale({ access_days: 7 });
  const who = await newAccount();
  const { id } = (await order(drama.id, who)).body;
  await turn(drama.id, "off");
  await save(drama.id, { price_rupees: 999, access_days: 1 });
  await say(message("paid", id));
  const [grant] = await grants(id);
  assert.equal(grant.plan_version, "2");
  assert.equal((grant.valid_until - grant.valid_from) / 86_400_000, 7);
});

test("VD-619.08 nothing is sold without its creator's yes, in blocks, to oneself or twice", async () => {
  const who = await newAccount();
  const silent = await newDrama(creator.id, { released: 8 });
  assert.deepEqual(told(await order(silent.id, who)), [409, "MOVE_REFUSED"], "no plan");
  await save(silent.id);
  assert.deepEqual(told(await order(silent.id, who)), [409, "MOVE_REFUSED"], "a plan, not on");
  await turn(silent.id, "on");
  await turn(silent.id, "off");
  assert.deepEqual(told(await order(silent.id, who)), [409, "MOVE_REFUSED"], "off again");
  const blocks = await onSale({ block_size: 10 });
  assert.deepEqual(told(await order(blocks.id, who)), [409, "MOVE_REFUSED"], "blocks");
  const drama = await onSale();
  assert.deepEqual(told(await order(drama.id, creator)), [409, "MOVE_REFUSED"], "one's own");
  assert.deepEqual(told(await order(drama.id, null)), [401, "NOT_AUTHENTICATED"]);
  const hidden = await newDrama(creator.id, { released: 0, drafts: 8, state: "draft" });
  await save(hidden.id);
  await turn(hidden.id, "on");
  assert.deepEqual(told(await order(hidden.id, who)), [404, "NOT_FOUND"], "not public");
  const { id } = (await order(drama.id, who)).body;
  await say(message("paid", id));
  assert.deepEqual(told(await order(drama.id, who)), [409, "MOVE_REFUSED"], "open already");
  assert.deepEqual(
    await rowsOf("select from app.sell_orders where drama_id = any($1)", [
      [silent.id, blocks.id, hidden.id],
    ]),
    [],
  );
});

test("VD-619.08 a message that the supplier did not sign, or that names nothing, gives nothing", async () => {
  const drama = await onSale();
  const who = await newAccount();
  const { id } = (await order(drama.id, who)).body;
  const forged = await say(message("paid", id), { secret: `${PAY.PAY_SECRET}-` });
  assert.deepEqual(forged, { status: 401, result: "SIGNATURE_INVALID" });
  const other = await say(message("paid", id, { merchant: "someone" }));
  assert.deepEqual(other, { status: 401, result: "SIGNATURE_INVALID" });
  assert.equal((await say("{}")).status, 401);
  assert.equal((await say(message("paid", "0198c8f2-0000-7000-8000-000000000000"))).status, 200);
  assert.deepEqual(await grants(id), []);
  for (const sql of [
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'purchase', 'x')",
    "insert into app.sell_orders (account_id, drama_id) values ($1, $2)",
  ])
    assert.equal((await failure(asActor(who.id, sql, [who.id, drama.id])))?.code, "42501", sql);
  const [free] = await asApi(
    "select app.apply_payment('payment', 'test', 'no-such-event') as gave",
  );
  assert.equal(free?.gave, false);
});
