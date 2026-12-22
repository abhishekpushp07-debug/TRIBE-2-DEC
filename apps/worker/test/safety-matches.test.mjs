// VD-710, VD-711, VD-715.07: what the comparison does: the later copy is held, a removed video stays out, a known file is sealed.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { systemClock } from "@tribe/policy";
import { dice, folder } from "../../../db/test/clips.ts";
import { lab, ops, removal } from "../../../db/test/safety-kit.ts";
import { Outbox } from "../dist/src/outbox.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {typeof import("../dist/src/safety/match.js")} */
let matching;
/** @type {Outbox} */
let outbox;
before(async () => {
  db = await lab("matches");
  assert.equal(await db.has("app.print_matches"), true, "the matches table exists");
  matching = await import("../dist/src/safety/match.js");
  const options = { leaseMs: 30_000, batch: 5, maxAttempts: 1, backoffMs: 1 };
  outbox = new Outbox(db.workers, systemClock, "w-match", {}, options);
});
after(() => db.close());

let files = 0;
/** A print of 40 different pictures; the same seed is the same video. @param {number} seed */
function printOf(seed) {
  const roll = dice(seed);
  const hashes = Buffer.from(Array.from({ length: 3 * 40 * 8 }, () => Math.floor(roll() * 256)));
  return { seconds: 40, hashes, mirrored: Buffer.from(hashes).reverse() };
}
/** Compares the first episode's file of a drama. @param {import("../../../db/test/safety-kit.ts").Drama} d @param {number} seed @param {string} [sha256] */
async function compare(d, seed, sha256 = String(++files).padStart(64, "0")) {
  const [m] = await db.admin("select media_id from app.episodes where id = $1", [d.episodes[0]]);
  return matching.match(outbox, { mediaId: String(m?.media_id), sha256, print: printOf(seed) });
}
/** @param {import("../../../db/test/safety-kit.ts").Drama} d */
const open = async (d) =>
  (await db.as(null, "select id from app.episodes where id = $1", [d.episodes[0]])).length === 1;

test("the later upload of another account is held with both places; the first and the owner's own copy are not", async () => {
  const [first, thief] = [await db.drama(), await db.drama()];
  assert.deepEqual(await compare(first, 1), []);
  assert.equal((await compare(thief, 1)).length, 1);
  assert.equal((await compare(thief, 1)).length, 1, "asked twice, held once");
  assert.deepEqual([await open(first), await open(thief)], [true, false]);
  const rows =
    "select at_second, other_second, seconds, change from app.print_matches m join app.restrictions r on r.id = m.restriction_id where r.owner_id = $1";
  assert.deepEqual(await db.admin(rows, [thief.owner]), [
    { at_second: 0, other_second: 0, seconds: 40, change: "same" },
  ]);
  const again = await db.drama();
  await db.admin("update app.media_assets set owner_id = $2 where drama_id = $1", [
    again.id,
    first.owner,
  ]);
  assert.deepEqual(await compare(again, 1), []);
});

test("one byte-for-byte copy is enough, even without a picture print", async () => {
  const [a, b, sha] = [await db.drama(), await db.drama(), "c".repeat(64)];
  await compare(a, 20, sha);
  assert.equal((await compare(b, 21, sha)).length, 1);
});

test("two accounts, the same file, the same moment: exactly one is held, fifty times", async () => {
  for (let i = 0; i < 50; i++) {
    const [a, b] = [await db.drama(1), await db.drama(1)];
    await Promise.all([compare(a, 100 + i), compare(b, 100 + i)]);
    assert.equal([await open(a), await open(b)].filter(Boolean).length, 1, `round ${String(i)}`);
  }
});

test("a removed video stays out for everyone, also for its uploader, until the removal falls", async () => {
  const d = await db.drama();
  await compare(d, 200);
  const { caseId } = await removal(db, { drama: d, strike: false });
  const [other, own] = [await db.drama(), await db.drama()];
  assert.equal((await compare(other, 200)).length, 1);
  const blocked = "select reason, case_id from app.fingerprints where case_id = $1";
  assert.equal((await db.admin(blocked, [caseId])).length, 1);
  const [r] = await db.admin(
    "select id from app.restrictions where case_id = $1 and effect = 'removal'",
    [caseId],
  );
  await db.as((await db.staff("senior")).id, "select app.restriction_lift($1, 'TEST')", [r?.id]);
  assert.deepEqual(await db.admin(blocked, [caseId]), []);
  await db.admin("update app.media_assets set owner_id = $2 where drama_id = $1", [
    own.id,
    d.owner,
  ]);
  assert.deepEqual(await compare(own, 200), []);
});

test("three blocked files in seven days stop the account's uploads; one does not", async () => {
  const [bad, honest] = [await db.drama(), await db.drama()];
  for (const seed of [301, 302, 303]) {
    const d = await db.drama();
    await compare(d, seed);
    await removal(db, { drama: d, strike: false });
    const copy = await db.drama();
    await db.admin("update app.media_assets set owner_id = $2 where drama_id = $1", [
      copy.id,
      bad.owner,
    ]);
    await compare(copy, seed);
  }
  await compare(honest, 301);
  const frozen = "select app.frozen($1) as yes";
  assert.deepEqual(await db.admin(frozen, [bad.owner]), [{ yes: true }]);
  assert.deepEqual(await db.admin(frozen, [honest.owner]), [{ yes: false }]);
});

test("the true owner answers a match: his file goes out, the earlier copy goes down as a claim", async () => {
  const [thief, owner] = [await db.drama(), await db.drama()];
  await compare(thief, 400);
  await compare(owner, 400);
  assert.deepEqual([await open(thief), await open(owner)], [true, false]);
  const [notice] = await db.as(owner.owner, "select id from app.notices where kind = 'held'");
  const answer =
    "select app.claim_counter($1, 'I made it, here is the raw file', '\\x01', '\\x02', 'R000000000000M400')";
  await db.as(owner.owner, answer, [notice?.id]);
  const staff = await db.staff("reviewer");
  const [c] = await db.admin("select id from app.cases where target_id = $1 and state = 'open'", [
    thief.episodes[0],
  ]);
  await db.as(staff.id, "select app.case_claim($1, 1)", [c?.id]);
  await db.as(staff.id, "select app.case_decide($1, 2, 'remove', false)", [c?.id]);
  assert.deepEqual([await open(thief), await open(owner)], [false, true]);
  assert.deepEqual(await compare(owner, 400), [], "his own block does not hit him");
});

test("a known abuse file is sealed and its account frozen; a damaged list is refused whole", async () => {
  const [d, clean, sha] = [await db.drama(), await db.drama(), "e".repeat(64)];
  /** The operator's command on a list of these lines. @param {string[]} lines */
  const load = async (...lines) => {
    const file = `${await folder()}/list.txt`;
    await writeFile(file, lines.join("\n"));
    return ops(db, "load-known", "test", "--file", file);
  };
  assert.equal(await load(sha.toUpperCase(), "f".repeat(64)), '{"loaded":2}');
  await assert.rejects(load("a".repeat(64), "damaged"));
  const kept = "select count(*)::int as n from app.known_files";
  assert.deepEqual(await db.admin(kept), [{ n: 2 }]);
  await assert.rejects(db.as(d.owner, "select app.load_known('test', $1)", [[sha]]), {
    code: "42501",
  });
  assert.equal(await matching.known(outbox, { mediaId: await mediaOf(d), sha256: sha }), true);
  assert.equal(
    await matching.known(outbox, { mediaId: await mediaOf(clean), sha256: "1".repeat(64) }),
    false,
  );
  assert.deepEqual([await open(d), await open(clean)], [false, true]);
  assert.deepEqual(await db.admin("select app.frozen($1) as yes", [d.owner]), [{ yes: true }]);
  const cases = await db.admin("select sealed from app.cases where target_id = $1", [
    d.episodes[0],
  ]);
  assert.deepEqual(cases, [{ sealed: true }]);
});
/** @param {import("../../../db/test/safety-kit.ts").Drama} d */
async function mediaOf(d) {
  const [m] = await db.admin("select media_id from app.episodes where id = $1", [d.episodes[0]]);
  return String(m?.media_id);
}
