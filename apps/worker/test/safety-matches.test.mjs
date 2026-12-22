// VD-710, VD-711, VD-715.07: what the comparison does: the later copy is held, a removed video stays out, a known file is sealed.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { dice, folder } from "../../../db/test/clips.ts";
import { lab, ops, removal } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";
import { eraseSealed } from "../dist/src/safety/sealed.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {typeof import("../dist/src/safety/match.js")} */
let matching;
/** @type {import("../dist/src/outbox.js").Outbox} */
let outbox;
before(async () => {
  db = await lab("matches");
  assert.equal(await db.has("app.print_matches"), true, "the matches table exists");
  matching = await import("../dist/src/safety/match.js");
  ({ outbox } = shift(db));
});
after(() => db.close());

let files = 0;
/** @param {number} n */
const shaOf = (n) => n.toString(16).padStart(64, "0");
/** A print of 40 different pictures; the same seed is the same video. @param {number} seed */
function printOf(seed) {
  const roll = dice(seed);
  const hashes = Buffer.from(Array.from({ length: 3 * 40 * 8 }, () => Math.floor(roll() * 256)));
  return { seconds: 40, hashes, mirrored: Buffer.from(hashes).reverse() };
}
/** Compares the first episode's file of a drama. @param {import("../../../db/test/safety-kit.ts").Drama} d @param {number} seed @param {{ sha256?: string, worker?: import("../dist/src/outbox.js").Outbox }} [more] */
async function compare(d, seed, { sha256 = shaOf(++files), worker = outbox } = {}) {
  return matching.match(worker, { mediaId: await mediaOf(d), sha256, print: printOf(seed) });
}
/** Gives a drama's files to another account. @param {import("../../../db/test/safety-kit.ts").Drama} d @param {string} owner */
const give = (d, owner) =>
  db.admin("update app.media_assets set owner_id = $2 where drama_id = $1", [d.id, owner]);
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
  const told = "select kind, episode_id, at_second from app.notices";
  const place = { episode_id: thief.episodes[0], at_second: 0 };
  assert.deepEqual(await db.as(thief.owner, told), [{ kind: "held", ...place }]);
  const again = await db.drama();
  await give(again, first.owner);
  assert.deepEqual(await compare(again, 1), []);
});

test("one byte-for-byte copy is enough, whatever the picture print says", async () => {
  const [a, b, sha] = [await db.drama(), await db.drama(), "c".repeat(64)];
  await compare(a, 20, { sha256: sha });
  assert.equal((await compare(b, 21, { sha256: sha })).length, 1);
});

test("two accounts, the same file, the same moment, two workers: exactly one is held, fifty times", async () => {
  const [one, two] = [shift(db).outbox, shift(db).outbox];
  for (let i = 0; i < 50; i++) {
    const [a, b, sha256] = [await db.drama(1), await db.drama(1), shaOf(5000 + i)];
    await Promise.all([
      compare(a, 100 + i, { sha256, worker: one }),
      compare(b, 100 + i, { sha256, worker: two }),
    ]);
    assert.equal([await open(a), await open(b)].filter(Boolean).length, 1, `round ${String(i)}`);
  }
});

test("a removed video stays out for everyone, also for its uploader, until the removal falls", async () => {
  const d = await db.drama();
  await compare(d, 200);
  const { caseId } = await removal(db, { drama: d, strike: false });
  const [other, own, later] = [await db.drama(), await db.drama(), await db.drama()];
  await Promise.all([own, later].map((x) => give(x, d.owner)));
  assert.equal((await compare(other, 200)).length, 1);
  assert.equal((await compare(own, 200)).length, 1, "the uploader's own second try");
  const blocked = "select reason, case_id from app.fingerprints where case_id = $1";
  assert.equal((await db.admin(blocked, [caseId])).length, 1);
  const [n] = await db.as(d.owner, "select id from app.notices where kind = 'removed'");
  const [a] = await db.as(d.owner, "select app.appeal($1, 'it is mine') as id", [n?.id]);
  const second = (await db.staff("reviewer")).id;
  await db.as(second, "select app.appeal_decide($1, 'overturned')", [a?.id]);
  assert.deepEqual(await db.admin(blocked, [caseId]), []);
  assert.deepEqual(await compare(later, 200), [], "the appeal is won: the next upload passes");
});

test("on day 181 the files go, and the block stays with nothing in it about a person", async () => {
  const d = await db.drama();
  const sha256 = shaOf(9000);
  await compare(d, 210, { sha256 });
  const { caseId } = await removal(db, { drama: d, strike: false });
  /** @type {string[]} */
  const gone = [];
  const { outbox: late, clock } = shift(db, 181);
  await eraseSealed(late, clock, (prefix) => Promise.resolve(void gone.push(prefix)));
  assert.equal(gone.filter((p) => p.startsWith(`p/${d.id}/`)).length, 6);
  const [row] = await db.admin("select * from app.fingerprints where case_id = $1", [caseId]);
  assert.ok(row?.hashes instanceof Buffer && row.hashes.length > 0);
  assert.deepEqual([row.sha256, row.reason], [sha256, "violence"]);
  const fields = "case_id created_at hashes media_id reason seconds seq sha256 sound";
  assert.equal(Object.keys(row).sort().join(" "), fields, "no account, phone or title");
  assert.equal((await compare(await db.drama(), 210, { sha256 })).length, 1, "still refused");
});

test("three blocked files in seven days stop the account's uploads; one does not", async () => {
  const [bad, honest] = [await db.drama(), await db.drama()];
  for (const seed of [301, 302, 303]) {
    const d = await db.drama();
    await compare(d, seed);
    await removal(db, { drama: d, strike: false });
    const copy = await db.drama();
    await give(copy, bad.owner);
    await compare(copy, seed);
  }
  await compare(honest, 301);
  const frozen = "select app.frozen($1) as yes";
  assert.deepEqual(await db.admin(frozen, [bad.owner]), [{ yes: true }]);
  assert.deepEqual(await db.admin(frozen, [honest.owner]), [{ yes: false }]);
});

/** The copy is live, the original comes later and is held; its owner answers, a person decides. @param {number} seed @param {string} decision */
async function answered(seed, decision) {
  const [first, later] = [await db.drama(), await db.drama()];
  await compare(first, seed);
  await compare(later, seed);
  assert.deepEqual([await open(first), await open(later)], [true, false]);
  const [notice] = await db.as(later.owner, "select id from app.notices where kind = 'held'");
  const answer =
    "select app.claim_counter($1, 'I made it, here is the raw file', '\\x01', '\\x02', $2)";
  await db.as(later.owner, answer, [notice?.id, `R000000000000M${String(seed)}`]);
  const staff = await db.staff("reviewer");
  const [c] = await db.admin(
    "select id, extract(epoch from due_at - opened_at)::int / 3600 as h from app.cases where target_id = $1 and state = 'open'",
    [first.episodes[0]],
  );
  assert.equal(c?.h, 36);
  assert.equal(await open(first), true, "nothing falls before a person has decided");
  await db.as(staff.id, "select app.case_claim($1, 1)", [c.id]);
  await db.as(staff.id, "select app.case_decide($1, 2, $2, false)", [c.id, decision]);
  return { first, later };
}
test("the true owner answers a match: his file goes out, the earlier copy goes down as a claim; five times", async () => {
  for (const seed of [400, 401, 402, 403, 404]) {
    const { first, later } = await answered(seed, "remove");
    assert.deepEqual([await open(first), await open(later)], [false, true]);
    const next = await db.drama();
    await give(next, later.owner);
    assert.deepEqual(await compare(next, seed), [], "his next upload of the same work passes");
    const third = await db.drama();
    await compare(third, seed);
    const hits = "select count(*)::int as n from app.print_matches where media_id = $1 and blocked";
    assert.deepEqual(await db.admin(hits, [await mediaOf(third)]), [{ n: 1 }], "the block itself");
    assert.equal(await open(third), false, "a third account's copy stays in");
    const [n] = await db.as(first.owner, "select id from app.notices where kind = 'removed'");
    const [a] = await db.as(first.owner, "select app.appeal($1, 'please look') as id", [n?.id]);
    assert.equal(typeof a?.id, "string", "with its own notice and appeal");
  }
});

test("a claim that is taken back takes the block with it", async () => {
  await answered(420, "remove");
  const blocks =
    "select count(*)::int as n from app.fingerprints f join app.claim_targets t on t.case_id = f.case_id join app.claims c on c.id = t.claim_id where c.receipt = 'R000000000000M420'";
  assert.deepEqual(await db.admin(blocks), [{ n: 1 }]);
  await db.as(null, "select app.claim_withdraw('R000000000000M420')");
  assert.deepEqual(await db.admin(blocks), [{ n: 0 }]);
});

test("a false proof changes nothing", async () => {
  const { first, later } = await answered(410, "no_breach");
  assert.deepEqual([await open(first), await open(later)], [true, false]);
});

test("a known abuse file is sealed and its account frozen; a damaged list is refused whole", async () => {
  const [clean, sha] = [await db.drama(), "e".repeat(64)];
  /** The operator's command on a list of these lines. @param {string[]} lines */
  const load = async (...lines) => {
    const file = `${await folder()}/list.txt`;
    await writeFile(file, lines.join("\n"));
    return ops(db, "load-known", "test", "--file", file);
  };
  const list = Array.from({ length: 9999 }, (_, i) => shaOf(1_000_000 + i));
  assert.equal(await load(sha.toUpperCase(), ...list), '{"loaded":10000}');
  await assert.rejects(load("a".repeat(64), "damaged"));
  const kept = "select count(*)::int as n from app.known_files";
  assert.deepEqual(await db.admin(kept), [{ n: 10_000 }]);
  await assert.rejects(db.as(clean.owner, "select app.load_known('test', $1)", [[sha]]), {
    code: "42501",
  });
  for (const known of [sha, ...list.slice(0, 4)]) {
    const d = await db.drama();
    assert.equal(await matching.known(outbox, { mediaId: await mediaOf(d), sha256: known }), true);
    assert.equal(await open(d), false);
    assert.deepEqual(await db.admin("select app.frozen($1) as yes", [d.owner]), [{ yes: true }]);
    const cases = "select sealed from app.cases where target_id = $1";
    assert.deepEqual(await db.admin(cases, [d.episodes[0]]), [{ sealed: true }]);
  }
  const mediaId = await mediaOf(clean);
  for (let i = 0; i < 500; i++)
    assert.equal(await matching.known(outbox, { mediaId, sha256: shaOf(2_000_000 + i) }), false);
  assert.equal(await open(clean), true);
});
/** @param {import("../../../db/test/safety-kit.ts").Drama} d */
async function mediaOf(d) {
  const [m] = await db.admin("select media_id from app.episodes where id = $1", [d.episodes[0]]);
  return String(m?.media_id);
}
