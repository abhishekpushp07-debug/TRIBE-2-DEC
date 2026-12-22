// VD-709: a claim touches what it names, two claims stay apart, the work comes back after 21 days unless a court says no.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("claims");
  assert.equal(await db.has("app.claims"), true, "the claims table exists");
});
after(() => db.close());

let n = 0;
/** One claim as the API files it. @param {string[]} ids @param {string} [claimant] */
async function claim(ids, claimant = "a") {
  const receipt = `R${String(++n).padStart(16, "0")}`;
  const row = {
    receipt,
    key: randomUUID(),
    hash: "a".repeat(64),
    kind: "episode",
    ids,
    work: "My film",
    proof: "https://example.invalid/film",
  };
  const sql = "select outcome from app.file_claim($1, '\\x00', $2, '{}')";
  const [r] = await db.as(null, sql, [row, Buffer.from(claimant)]);
  assert.equal(r?.outcome, "filed");
  return receipt;
}
/** @param {string} id @param {string} decision @param {string} [role] */
async function decide(id, decision, role = "reviewer") {
  const staff = await db.staff(role);
  const [c] = await db.admin(
    "select id, version from app.cases where target_id = $1 and state in ('open', 'acknowledged')",
    [id],
  );
  await db.as(staff.id, "select app.case_claim($1, $2)", [c?.id, c?.version]);
  await db.as(staff.id, "select app.case_decide($1, $2, $3, true)", [
    c?.id,
    Number(c?.version) + 1,
    decision,
  ]);
  return String(c?.id);
}
/** @param {import("./safety-kit.ts").Drama} d */
const playable = async (d) => {
  const sql = "select number from app.episodes where drama_id = $1 order by number";
  return (await db.as(null, sql, [d.id])).map((r) => r.number);
};
/** @param {number} days */
const later = (days) => new Date(Date.now() + days * 86_400_000);
/** @param {number} days */
const giveBack = async (days) =>
  (await db.worker("select app.return_claims($1) as n", [later(days)]))[0]?.n;
/** @param {string} receipt */
const states = async (receipt) =>
  (
    await db.admin(
      "select t.state from app.claim_targets t join app.claims c on c.id = t.claim_id where c.receipt = $1",
      [receipt],
    )
  ).map((r) => r.state);

test("a claim on two episodes hides nothing at once, and its decision hides those two alone", async () => {
  const d = await db.drama();
  const [one, two] = [String(d.episodes[1]), String(d.episodes[2])];
  await claim([one, two]);
  assert.deepEqual(await playable(d), [1, 2, 3, 4, 5, 6]);
  const [c] = await db.admin(
    "select extract(epoch from due_at - opened_at)::int / 3600 as h from app.cases where target_id = $1",
    [one],
  );
  assert.equal(c?.h, 36);
  await decide(one, "remove");
  assert.deepEqual(await playable(d), [1, 3, 4, 5, 6]);
  await decide(two, "remove");
  assert.deepEqual(await playable(d), [1, 4, 5, 6]);
  const [r] = await db.as(null, "select outcome from app.file_claim($1, '\\x00', '\\x00', '{}')", [
    {
      receipt: "R000000000000000Z",
      key: randomUUID(),
      hash: "a".repeat(64),
      kind: "episode",
      ids: [one, randomUUID()],
      work: "x",
      proof: "xxx",
    },
  ]);
  assert.equal(r?.outcome, "unknown", "one unknown target and nothing is saved");
});

test("two claims on one episode stay apart: one taken back keeps it down, both bring it back", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  const [a, b] = [await claim([id]), await claim([id], "b")];
  await decide(id, "remove");
  const back = "select app.claim_withdraw($1) as done";
  await db.as(null, back, [a]);
  assert.equal((await playable(d)).includes(1), false);
  assert.deepEqual([await states(a), await states(b)], [["withdrawn"], ["removed"]]);
  await db.as(null, back, [b]);
  assert.equal((await playable(d)).includes(1), true);
  assert.deepEqual(await db.as(null, back, [b]), [{ done: false }]);
});

test("without a court order the episode comes back 21 days after the removal, and its strike ends", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  const receipt = await claim([id]);
  const caseId = await decide(id, "remove");
  const [before] = await db.admin(
    "select number, media_id, published_at from app.episodes where id = $1",
    [id],
  );
  await giveBack(20);
  assert.equal((await playable(d)).includes(1), false);
  assert.deepEqual(await states(receipt), ["removed"]);
  await Promise.all([giveBack(21.01), giveBack(21.01)]);
  assert.equal(await giveBack(22), 0, "each once");
  assert.equal((await playable(d)).includes(1), true);
  assert.deepEqual(await states(receipt), ["returned"]);
  assert.deepEqual(
    await db.admin("select number, media_id, published_at from app.episodes where id = $1", [id]),
    [before],
  );
  const strike =
    "select s.voided_at is not null as ended from app.strikes s join app.strike_cases x on x.strike_id = s.id where x.case_id = $1";
  assert.deepEqual(await db.admin(strike, [caseId]), [{ ended: true }]);
  const kinds = (await db.as(d.owner, "select kind from app.notices order by created_at, id")).map(
    (r) => r.kind,
  );
  assert.deepEqual(kinds.sort(), ["lifted", "removed", "warning"]);
});

/** An order as staff enter it. @param {string} who @param {string} id @param {object} [more] */
async function order(who, id, more = {}) {
  const row = { kind: "episode", id, receivedAt: new Date(), ...more };
  const [r] = await db.as(who, "select * from app.order_enter($1)", [row]);
  assert.ok(r);
  return r;
}

test("an order that lacks parts names them, and its three hours run from its arrival", async () => {
  const id = String((await db.drama()).episodes[0]);
  const { id: staff } = await db.staff("senior");
  const receivedAt = new Date(Date.now() - 3_600_000);
  const first = await order(staff, id, { receivedAt, number: "44/2026" });
  assert.deepEqual(first.missing, ["officer", "law", "links", "papers"]);
  const [c] = await db.admin("select category, due_at from app.cases where id = $1", [
    first.case_id,
  ]);
  assert.ok(c);
  assert.equal(c.category, "court_order");
  assert.equal(Number(c.due_at), Number(receivedAt) + 3 * 3_600_000);
  const rest = await order(staff, id, { officer: "Registrar", law: "IT Act 79", links: "x" });
  assert.deepEqual([rest.case_id, rest.missing], [first.case_id, ["papers"]]);
  await assert.rejects(order((await db.person()).id, id), { code: "TS003" });
});

test("a court order in time keeps the work down; one that comes late starts a case of its own", async () => {
  const d = await db.drama();
  const [kept, late] = [String(d.episodes[0]), String(d.episodes[1])];
  await claim([kept, late]);
  await decide(kept, "remove");
  await decide(late, "remove");
  const { id: staff } = await db.staff("senior");
  const first = await order(staff, kept);
  await giveBack(21.01);
  const numbers = await playable(d);
  assert.deepEqual([numbers.includes(1), numbers.includes(2)], [false, true]);
  assert.notEqual((await order(staff, late)).case_id, first.case_id);
});

test("after three rejected claims in 90 days a senior looks first", async () => {
  const d = await db.drama();
  for (const id of d.episodes.slice(0, 3)) {
    await claim([id], "serial");
    await decide(id, "no_breach");
  }
  const id = String(d.episodes[3]);
  await claim([id], "serial");
  await assert.rejects(decide(id, "remove"), { code: "TS003" });
  await decide(id, "no_breach", "senior");
  await db.admin("update app.claim_targets set ended_at = now() - interval '91 days'");
  await claim([String(d.episodes[4])], "serial");
  await decide(String(d.episodes[4]), "no_breach");
});

test("the creator answers a claim once, from their own notice; neither side reads the other's contact", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  await claim([id]);
  await decide(id, "remove");
  const [notice] = await db.as(d.owner, "select id from app.notices where kind = 'removed'");
  const counter =
    "select app.claim_counter($1, 'It is my own film', '\\x01', '\\x02', 'R0000000000000M01') as id";
  await assert.rejects(db.as((await db.person()).id, counter, [notice?.id]), { code: "TS001" });
  await db.as(d.owner, counter, [notice?.id]);
  await assert.rejects(db.as(d.owner, counter, [notice?.id]), { code: "TS004" });
  for (const sql of [
    "select claimant from app.claims",
    "select counter from app.claim_targets",
    "select work from app.claims",
  ])
    await assert.rejects(db.as(d.owner, sql), { code: "42501" });
});

test("a claimed episode stays down when a new file arrives", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  await claim([id]);
  await decide(id, "remove");
  const add = `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
    select owner_id, drama_id, episode_id, kind, 1, '{x}', object_key || '-2', 'ready', repeat('d', 64), repeat('d', 32), digest, manifest
      from app.media_assets where episode_id = $1 returning id`;
  const [file] = await db.admin(add, [id]);
  await db.admin("update app.episodes set media_id = $2 where id = $1", [id, file?.id]);
  assert.equal((await playable(d)).includes(1), false);
  assert.equal(
    (await db.admin("select held from app.episodes where id = $1", [id]))[0]?.held,
    true,
  );
});
