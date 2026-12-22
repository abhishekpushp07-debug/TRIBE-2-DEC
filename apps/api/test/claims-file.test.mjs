// VD-709.01, VD-709.08 and VD-709.17 through the API: a claim without an account, whether its sender can be reached, who has
// sent wrong ones before, and that only a person takes something down.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { claimBody, decide, playable } from "../../../db/test/claims-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";
import { handset } from "../dist/test/harness.js";

const { db, api, call, close } = await served("claimsfile");
after(close);

/** @param {object} body @param {import("../../../db/test/safety-kit.ts").Sender} [sender] */
const send = (body, sender) => call("POST /public/claims", body, sender);
/** Who claims, told apart by a mark in the mail. @param {string} mark */
const person = (mark) => ({
  name: `Claimant ${mark}`,
  address: `House ${mark}`,
  email: `claimant.${mark}@example.invalid`,
});
/** The case of a thing as staff read it. @param {string} id @param {import("../../../db/test/safety-kit.ts").Staff} staff */
async function caseOf(id, staff) {
  const sql = "select id, version from app.cases where target_id = $1 order by opened_at desc";
  const [c] = await db.admin(sql, [id]);
  const { body } = await call(`GET /staff/cases/${String(c?.id)}`, null, staff);
  return { id: String(c?.id), version: Number(c?.version), claims: rowsOf(body.claims) };
}
/** The whole claim with one part left out, or put in as `value`. @param {string} id @param {string} part @param {unknown} value */
function gap(id, part, value) {
  const body = { ...claimBody([id]), claimant: { ...person("gap") } };
  const [first = "", inner] = part.split(".");
  const row = inner === undefined ? body : body.claimant;
  Object.assign(row, { [inner ?? first]: value });
  return body;
}
const PARTS = ["kind", "ids", "work", "proof", "goodFaith", "accurate", "signature"];
const CONTACT = ["claimant.name", "claimant.address", "claimant.email"];

test("VD-709.01 twenty whole claims without an account give twenty numbers; twenty with a gap name that part; one on nothing is 404; nothing is hidden", async () => {
  const d = await db.drama(20, 21);
  const id = String(d.episodes[0]);
  const good = await Promise.all(d.episodes.slice(0, 20).map((e) => send(claimBody([e]))));
  assert.deepEqual(new Set(good.map((r) => r.status)), new Set([201]));
  const numbers = [...new Set(good.map((r) => r.body.receipt))];
  assert.equal(numbers.length, 20);
  const kept = "select count(*)::int as n from app.claims where receipt = any ($1)";
  assert.deepEqual(await db.admin(kept, [numbers]), [{ n: 20 }]);

  let refused = 0;
  for (const part of [...PARTS, ...CONTACT])
    for (const value of [undefined, part === "goodFaith" || part === "accurate" ? false : ""]) {
      const r = await send(gap(id, part, value));
      assert.equal(r.status, 400, part);
      assert.deepEqual(new Set(rowsOf(r.body.issues).map((i) => i.path)), new Set([part]));
      refused++;
    }
  assert.equal(refused, 20);

  const draft = String(d.episodes[20]);
  for (const ids of [[randomUUID()], [draft], [d.owner], [id, randomUUID()]])
    assert.equal((await send(claimBody(ids))).status, 404);
  assert.equal((await send(claimBody([id], { kind: "drama" }))).status, 404, "no such drama");
  assert.deepEqual(await db.admin("select count(*)::int as n from app.claims"), [{ n: 20 }]);
  assert.equal((await playable(db, d)).length, 20);
});

test("VD-709.17 ten claims whose sender cannot be reached keep their 36 hours, are marked for the staff, and wait for a person", async () => {
  const [d, staff] = [await db.drama(12, 12), await db.staff("reviewer")];
  const ids = d.episodes.slice(0, 10);
  for (const id of ids) assert.equal((await send(claimBody([id]))).status, 201);
  for (const id of ids) {
    const file = await caseOf(id, staff);
    assert.deepEqual([file.claims.length, file.claims[0]?.reached], [1, false]);
  }
  const clock = `select count(*)::int as n from app.cases where target_id = any ($1) and state = 'open'
    and due_at = opened_at + interval '36 hours'`;
  assert.deepEqual(await db.admin(clock, [ids]), [{ n: 10 }]);
  assert.equal((await playable(db, d)).length, 12, "none is hidden while they wait");
  await decide(db, String(ids[0]), "remove");
  for (const id of ids.slice(1)) await decide(db, id, "no_breach");
  assert.deepEqual(await playable(db, d), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test("VD-709.17 a code on the phone shows that the claimant can be reached; it counts on that phone alone and opens no account", async () => {
  const [d, staff] = [await db.drama(8, 8), await db.staff("reviewer")];
  const phone = handset(api.url, db.workers);
  const asked = await phone.start("claim");
  assert.equal(asked.status, 202);
  const { challengeId } = asked.body;
  const reach = { challengeId, device: phone.device };
  const early = String(d.episodes[0]);
  assert.equal((await send(claimBody([early], { reach }))).status, 201, "it is never refused");
  assert.equal((await caseOf(early, staff)).claims[0]?.reached, false, "no code was entered yet");
  const right = await phone.verify(challengeId, await phone.codeOf(challengeId));
  assert.equal(right.status, 200);

  const [mine, other] = [String(d.episodes[1]), String(d.episodes[2])];
  assert.equal((await send(claimBody([mine], { reach }))).status, 201);
  const [claim] = (await caseOf(mine, staff)).claims;
  assert.equal(claim?.reached, true);
  assert.ok(String(claim.claimant).includes(phone.phone), "the staff can call him");
  const { device } = handset(api.url, db.workers);
  assert.equal((await send(claimBody([other], { reach: { challengeId, device } }))).status, 201);
  assert.equal((await caseOf(other, staff)).claims[0]?.reached, false, "another phone's code");

  const joined = await phone.signUp(challengeId, "480913");
  assert.equal(joined.body.code, "CODE_EXPIRED");
  const said = [...api.logs, JSON.stringify((await db.admin("select * from app.claims")).length)];
  assert.doesNotMatch(said.join(), new RegExp(phone.phone.slice(3)));
  const member = await db.person();
  const fourth = String(d.episodes[3]);
  await send(claimBody([fourth]), member);
  assert.equal((await caseOf(fourth, staff)).claims[0]?.reached, true, "an account is reached");
});

test("VD-709.17 five false claims of new people hide nothing and the creator reads each at once; a true one is down before its 36 hours, by a person", async () => {
  const { d, owner } = await owned(db);
  const numbers = [];
  for (const [n, id] of d.episodes.slice(0, 5).entries()) {
    const sender = await db.person();
    const body = claimBody([id], { claimant: person(`new${n}`) });
    numbers.push((await send(body, sender)).body.receipt);
  }
  assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5, 6]);
  const list = rowsOf((await call("GET /me/notices", null, owner)).body.items);
  const told = list.filter((n) => n.kind === "claimed").map((n) => ({ ...Object(n.claim) }).number);
  assert.deepEqual(told.sort(), numbers.sort());
  const soon = `select count(*)::int as n from app.notices n join app.claim_targets t on t.id = n.claim_target_id
    join app.claims c on c.id = t.claim_id where c.receipt = any ($1) and n.created_at < c.created_at + interval '5 minutes'`;
  assert.deepEqual(await db.admin(soon, [numbers]), [{ n: 5 }]);

  const sixth = String(d.episodes[5]);
  await send(claimBody([sixth], { claimant: person("true") }));
  const done = await decide(db, sixth, "remove");
  assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5]);
  const [c] = await db.admin("select in_time, decided_by from app.cases where id = $1", [done]);
  assert.deepEqual([c?.in_time, typeof c?.decided_by], [true, "string"]);
});

/** Who sends: always from the same mail, or a member who names another one each time.
 * @typedef {{ mail: (n: number) => string, sender: import("../../../db/test/safety-kit.ts").Sender }} Who */
/** So many wrong claims of one person, the first `old` of them 91 days ago; then one more, on its own episode. @param {Who} who @param {number} wrong @param {number} old */
async function record({ mail, sender }, wrong, old) {
  const d = await db.drama();
  /** @param {string} id @param {number} n */
  const from = (id, n) => send(claimBody([id], { claimant: person(mail(n)) }), sender);
  for (const [n, id] of d.episodes.slice(0, wrong).entries()) {
    await from(id, n);
    await decide(db, id, { decision: "no_breach", role: "senior" });
    const age =
      "update app.claim_targets set ended_at = now() - $2 * interval '1 day' where target_id = $1";
    await db.admin(age, [id, n < old ? 91 : 89]);
  }
  const last = String(d.episodes[5]);
  await from(last, 9);
  return last;
}

test("VD-709.08 of five claimants the two with three wrong claims in 90 days need a senior, three do not, and the staff read each one's share", async () => {
  /** How many were rejected, how many of those 91 days ago. @type {[number, number][]} */
  const past = [
    [0, 0],
    [2, 0],
    [3, 0],
    [3, 1],
    [4, 0],
  ];
  const [reviewer, member] = [await db.staff("reviewer"), await db.person()];
  const shares = [];
  const answers = [];
  for (const [n, [wrong, old]] of past.entries()) {
    const who = n < 4 ? { mail: () => `p${n}`, sender: {} } : { mail: String, sender: member };
    const file = await caseOf(await record(who, wrong, old), reviewer);
    const [claim] = file.claims;
    shares.push([claim?.filed, claim?.rejected, claim?.recent]);
    await call(`POST /staff/cases/${file.id}/claim`, { version: file.version }, reviewer);
    const decision = { version: file.version + 1, decision: "no_breach" };
    answers.push((await call(`POST /staff/cases/${file.id}/decide`, decision, reviewer)).status);
  }
  assert.deepEqual(answers, [200, 200, 403, 200, 403]);
  assert.deepEqual(shares, [
    [1, 0, 0],
    [3, 2, 2],
    [4, 3, 3],
    [4, 3, 2],
    [5, 4, 4],
  ]);
});
