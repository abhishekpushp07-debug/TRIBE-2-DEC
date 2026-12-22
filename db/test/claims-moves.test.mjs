// VD-709.06: every move of a claim from every state, and what its creator does meanwhile.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { claim, decide, giveBack, playable, states, targets, withdraw } from "./claims-kit.ts";
import { lab, signIn } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("moves");
});
after(() => db.close());

/** The refusal a promise ends with, or null. @param {Promise<unknown>} work */
async function refusal(work) {
  try {
    await work;
    return null;
  } catch (error) {
    return error instanceof Error && "code" in error ? String(error.code) : "error";
  }
}
/** @typedef {{ d: import("./safety-kit.ts").Drama, id: string, receipt: string }} Claimed */
/** A claim on the first episode of a new drama. @returns {Promise<Claimed>} */
async function claimed() {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  return { d, id, receipt: await claim(db, [id], { mail: randomUUID() }) };
}
/** Staff decide the claim's own case once more, whatever became of it. @param {Claimed} x @param {string} decision */
async function decideAgain({ receipt }, decision) {
  const [t] = await targets(db, receipt);
  const staff = await db.staff("senior");
  const [c] = await db.admin("select id, version from app.cases where id = $1", [t?.case_id]);
  const take = "select app.case_claim($1, $2)";
  const taken = await refusal(db.as(staff.id, take, [c?.id, c?.version]));
  const sql = "select app.case_decide($1, $2, $3, false)";
  return taken ?? refusal(db.as(staff.id, sql, [c?.id, Number(c?.version) + 1, decision]));
}
/** The creator appeals against the removal and a second person agrees. @param {Claimed} x */
async function appealWon({ d }) {
  const [n] = await db.as(d.owner, "select id from app.notices where kind = 'removed'");
  const ask = "select app.appeal($1, 'It is my own film') as id";
  const appeal = db.as(d.owner, ask, [n?.id ?? d.id]);
  const refused = await refusal(appeal);
  if (refused !== null) return refused;
  const second = await db.staff("senior");
  const [a] = await appeal;
  return refusal(db.as(second.id, "select app.appeal_decide($1, 'overturned')", [a?.id]));
}
/** The five acts. The answer is a refusal, or null for an act that did something. @type {Record<string, (x: Claimed) => Promise<string | null>>} */
const ACTS = {
  remove: (x) => decideAgain(x, "remove"),
  reject: (x) => decideAgain(x, "no_breach"),
  "take back": async (x) => ((await withdraw(db, x.receipt)) ? null : "nothing"),
  "21 days": async () => ((await giveBack(db, 21.01)) > 0 ? null : "nothing"),
  "appeal won": appealWon,
};
/** The five states, each brought about by the acts that lead there. @type {Record<string, (x: Claimed) => Promise<unknown>>} */
const STATES = {
  open: () => Promise.resolve(),
  removed: (x) => decide(db, x.id, "remove"),
  rejected: (x) => decide(db, x.id, "no_breach"),
  withdrawn: (x) => withdraw(db, x.receipt),
  returned: async (x) => {
    await decide(db, x.id, "remove");
    await giveBack(db, 21.01);
  },
};
/** The six moves there are; every other act changes nothing. @type {Record<string, Record<string, string>>} */
const MOVES = {
  open: { remove: "removed", reject: "rejected", "take back": "withdrawn" },
  removed: { "take back": "withdrawn", "21 days": "returned", "appeal won": "rejected" },
};

test("VD-709.06 five states by five acts: six moves happen, nineteen are refused, and the state always says what a guest finds", async () => {
  let refused = 0;
  for (const [from, bring] of Object.entries(STATES))
    for (const [act, run] of Object.entries(ACTS)) {
      const x = await claimed();
      await bring(x);
      assert.deepEqual(await states(db, x.receipt), [from]);
      const answer = await run(x);
      const to = MOVES[from]?.[act];
      const said = `${act} from ${from}: ${String(answer)}`;
      assert.equal(answer === null, to !== undefined, said);
      if (to === undefined) refused++;
      assert.deepEqual(await states(db, x.receipt), [to ?? from], said);
      const down = (await states(db, x.receipt))[0] === "removed";
      assert.equal((await playable(db, x.d)).includes(1), !down, said);
      if (down) await withdraw(db, x.receipt); // or the next round of 21 days finds it
    }
  assert.equal(refused, 19);
});

test("VD-709.06 the table refuses every other move itself, and the API's login has no way to it", async () => {
  const allowed = Object.entries(MOVES).flatMap(([from, to]) =>
    Object.values(to).map((state) => `${from} ${state}`),
  );
  const set = "update app.claim_targets set state = $2 where id = $1";
  /** @type {string[]} */
  const wrong = [];
  for (const [from, bring] of Object.entries(STATES)) {
    const x = await claimed();
    await bring(x);
    const id = (await targets(db, x.receipt))[0]?.id;
    const closed = Object.keys(STATES).filter((to) => !allowed.includes(`${from} ${to}`));
    for (const to of closed.filter((state) => state !== from)) {
      const code = await refusal(db.admin(set, [id, to]));
      if (code !== "TS004") wrong.push(`${from} to ${to}: ${String(code)}`);
    }
    assert.equal(await refusal(db.as(x.d.owner, set, [id, "withdrawn"])), "42501");
    await withdraw(db, x.receipt);
  }
  assert.deepEqual(wrong, []);
});

test("VD-709.06 the creator's delete, hide and leaving end no claim: it is decided all the same and stays down when he is back", async () => {
  const d = await db.drama();
  const last = String(d.episodes[5]);
  const receipt = await claim(db, [last], { mail: randomUUID() });
  const gone = await db.as(d.owner, "delete from app.episodes where id = $1 returning id", [last]);
  assert.deepEqual(gone, [], "what was out is not deleted");
  const move = "update app.episodes set state = $2 where id = $1";
  await db.as(d.owner, move, [last, "hidden"]);
  await db.as(d.owner, "select app.delete_account('R00000000000000D1')");
  assert.deepEqual(await playable(db, d), []);
  assert.deepEqual(await states(db, receipt), ["open"]);
  await decide(db, last, "remove");
  assert.deepEqual(await states(db, receipt), ["removed"]);
  await signIn(db, d.owner);
  await db.as(d.owner, "select app.undo_deletion()");
  await db.as(d.owner, move, [last, "published"]);
  assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5]);
  await withdraw(db, receipt);
  assert.deepEqual(await playable(db, d), [1, 2, 3, 4, 5, 6]);
});
