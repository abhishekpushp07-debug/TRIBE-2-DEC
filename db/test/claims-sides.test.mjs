// VD-709.04, VD-709.05 and VD-709.17 below the API: no claim is lost in a decision, and one claim is one line to a creator.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { claim, decide, giveBack, states, told, withdraw } from "./claims-kit.ts";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("sides");
});
after(() => db.close());
const CASE =
  "select id, version, state, due_at, opened_at from app.cases where target_id = $1 order by opened_at desc";
const DECIDE = "select app.case_decide($1, $2, $3, false) as version";

test("VD-709.04 a claim that arrives while a person looks at another report is not decided with it", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const id = String(d.episodes[0]);
  const c = await db.report(id, "violence", { kind: "episode" });
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  const receipt = await claim(db, [id]);
  const seen = db.as(staff.id, DECIDE, [c.id, Number(c.version) + 1, "no_breach"]);
  await assert.rejects(seen, { code: "TS002" }, "he has not seen the claim");
  assert.deepEqual(await states(db, receipt), ["open"]);
  const [now] = await db.admin(CASE, [id]);
  assert.equal(now?.id, c.id, "it is one case");
  await db.as(staff.id, DECIDE, [now.id, now.version, "remove"]);
  assert.deepEqual(await states(db, receipt), ["removed"]);
});

test("VD-709.04 a claim that arrives in the moment of a decision gets a case of its own with 36 hours", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const id = String(d.episodes[0]);
  const c = await db.report(id, "violence", { kind: "episode" });
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  // A decision that takes a moment to be written, while the claim comes in.
  const locked = db.admin(
    `with l as (update app.cases set state = 'closed', decision = 'no_breach', decided_at = now(), decided_by = $2, in_time = true,
       version = version + 1 where id = $1 returning id) select count(*), pg_sleep(0.6) from l`,
    [c.id, staff.id],
  );
  await new Promise((ok) => setTimeout(ok, 150));
  const receipt = await claim(db, [id]);
  await locked;
  const [own, before] = await db.admin(CASE, [id]);
  assert.notEqual(own?.id, c.id);
  assert.deepEqual([own?.state, before?.state], ["open", "closed"]);
  assert.equal(Number(own?.due_at) - Number(own?.opened_at), 36 * 3_600_000);
  assert.deepEqual(await states(db, receipt), ["open"]);
  await decide(db, id, "remove");
  assert.deepEqual(await states(db, receipt), ["removed"]);
});

test("VD-709.17 a claim on forty episodes of two dramas is two lines, one for each drama, and names the episodes", async () => {
  const [one, two] = [await db.drama(20, 20), await db.drama(20, 20)];
  const receipt = await claim(db, [...one.episodes, ...two.episodes]);
  const facts = `select n.owner_id, app.claim_facts(n) as claim from app.notices n
    join app.claim_targets t on t.id = n.claim_target_id join app.claims c on c.id = t.claim_id where c.receipt = $1`;
  const lines = await db.admin(facts, [receipt]);
  assert.equal(lines.length, 2);
  const twenty = Array.from({ length: 20 }, (_, n) => n + 1);
  for (const d of [one, two]) {
    const mine = lines.find((n) => n.owner_id === d.owner);
    assert.deepEqual({ ...Object(mine?.claim) }.episodes, twenty);
  }
});

test("VD-709.06 an open claim that is taken back closes the case it was alone in, and leaves one with a report to the staff", async () => {
  const d = await db.drama();
  const [alone, joined] = [String(d.episodes[0]), String(d.episodes[1])];
  await db.report(joined, "violence", { kind: "episode" });
  for (const id of [alone, joined])
    assert.equal(await withdraw(db, await claim(db, [id], { mail: randomUUID() })), true);
  assert.equal((await db.admin(CASE, [alone]))[0]?.state, "closed");
  assert.equal((await db.admin(CASE, [joined]))[0]?.state, "open");
});

test("VD-709.05 every step of a claim is told once to the side it concerns", async () => {
  const [d, who] = [await db.drama(), await db.person()];
  const ids = d.episodes.slice(0, 4);
  const made = [];
  for (const id of ids) made.push(await claim(db, [id], { who: who.id, mail: randomUUID() }));
  const [back = "", refused = "", taken = "", open = ""] = made;
  await decide(db, String(ids[0]), "remove");
  await decide(db, String(ids[1]), "no_breach");
  await decide(db, String(ids[2]), "remove");
  await withdraw(db, taken);
  await withdraw(db, open);
  await giveBack(db, 21.01);
  const creator = [];
  const claimant = [];
  for (const receipt of [back, refused, taken, open]) {
    creator.push(await told(db, receipt, d.owner));
    claimant.push(await told(db, receipt, who.id));
  }
  assert.deepEqual(creator, [
    ["claimed"],
    ["claimed", "claim_over"],
    ["claimed"],
    ["claimed", "claim_over"],
  ]);
  assert.deepEqual(claimant, [
    ["your_claim_removed", "your_claim_returned"],
    ["your_claim_rejected"],
    ["your_claim_removed"],
    [],
  ]);
  const by =
    "select kind, count(*)::int as n from app.notices where owner_id = $1 and restriction_id is not null group by kind order by kind";
  assert.deepEqual(await db.admin(by, [d.owner]), [
    { kind: "lifted", n: 2 },
    { kind: "removed", n: 2 },
  ]);
});

test("VD-709.06 an appeal that is won and a claim that is taken back in the same moment never block each other", async () => {
  const second = await db.staff("senior");
  for (let n = 0; n < 12; n++) {
    const d = await db.drama();
    const id = String(d.episodes[0]);
    const receipt = await claim(db, [id], { mail: randomUUID() });
    await decide(db, id, "remove");
    const [notice] = await db.as(d.owner, "select id from app.notices where kind = 'removed'");
    const [a] = await db.as(d.owner, "select app.appeal($1, 'It is mine') as id", [notice?.id]);
    const both = await Promise.allSettled([
      db.as(second.id, "select app.appeal_decide($1, 'overturned')", [a?.id]),
      withdraw(db, receipt),
      giveBack(db, 21.01),
    ]);
    assert.deepEqual(new Set(both.map((r) => r.status)), new Set(["fulfilled"]));
    const [state] = await states(db, receipt);
    assert.ok(["rejected", "withdrawn", "returned"].includes(String(state)), String(state));
    const open = `select count(*)::int as n from app.restrictions r where r.target_id = $1
      and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)`;
    assert.deepEqual(await db.admin(open, [id]), [{ n: 0 }]);
  }
});
