// VD-712, VD-713, VD-716: what a creator must state before a release, and what only staff can take back.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("rights");
  assert.equal(await db.has("app.drama_rights"), true, "the rights table exists");
});
after(() => db.close());

const DECLARE = `insert into app.drama_rights (drama_id, owner_id, picture, story, music, proof, real_person, person_consent)
  values ($1, $2, $3, $4, $5, $6, $7, $8) on conflict (drama_id) do update set picture = excluded.picture, story = excluded.story,
    music = excluded.music, proof = excluded.proof, real_person = excluded.real_person, person_consent = excluded.person_consent`;
const RELEASE =
  "update app.episodes set state = 'published', published_at = now() where id = $1 returning id";

test("an episode goes out only when picture, story and music are answered; licensed needs its proof", async () => {
  const d = await db.drama(5);
  const next = String(d.episodes[5]);
  await db.admin("delete from app.drama_rights where drama_id = $1", [d.id]);
  const refused = { code: "TS007" };
  await assert.rejects(db.as(d.owner, RELEASE, [next]), refused);
  assert.deepEqual(await db.worker(RELEASE, [next]), [], "the worker's round passes over it");
  /** @param {unknown[]} answers */
  const declare = (...answers) => db.as(d.owner, DECLARE, [d.id, d.owner, ...answers]);
  for (const answers of [
    ["unsure", "own", "none", null, false, false],
    ["own", "unsure", "none", null, false, false],
    ["own", "own", "unsure", null, false, false],
    ["own", "licensed", "library", null, false, false],
  ]) {
    await declare(...answers);
    await assert.rejects(db.as(d.owner, RELEASE, [next]), refused, answers.join());
  }
  await declare("own", "own", "none", null, true, false); // a real person who has not agreed (0218)
  await assert.rejects(db.as(d.owner, RELEASE, [next]), { code: "TS13B" });
  await declare("own", "licensed", "library", "https://example.invalid/licence", true, true);
  assert.equal((await db.as(d.owner, RELEASE, [next])).length, 1);
});

test("only the owner writes and reads a declaration", async () => {
  const [d, other] = [await db.drama(), await db.drama()];
  const answers = ["own", "own", "none", "marker-proof", false, false];
  await db.as(d.owner, DECLARE, [d.id, d.owner, ...answers]);
  await assert.rejects(db.as(other.owner, DECLARE, [d.id, other.owner, ...answers]), {
    code: "42501",
  });
  const read = "select proof from app.drama_rights where drama_id = $1";
  assert.equal((await db.as(d.owner, read, [d.id])).length, 1);
  assert.deepEqual(await db.as(other.owner, read, [d.id]), []);
  assert.deepEqual(await db.as(null, read, [d.id]), []);
});

test("the AI label goes on at any time and comes off after release by staff alone", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const set = "update app.dramas set ai_made = $2 where id = $1";
  await db.as(d.owner, set, [d.id, true]);
  await assert.rejects(db.as(d.owner, set, [d.id, false]), { code: "TR006" });
  const label = "select app.staff_label($1, $2, $3)";
  await assert.rejects(db.as(d.owner, label, [d.id, false, "wrong_label"]), { code: "TS003" });
  await db.as(staff.id, label, [d.id, false, "wrong_label"]);
  assert.equal(
    (await db.admin("select ai_made from app.dramas where id = $1", [d.id]))[0]?.ai_made,
    false,
  );
  // A label that staff set stays, before the release too.
  const make = `insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'Draft', 'hi') returning id`;
  const draft = String((await db.as(d.owner, make, [d.channel, d.owner]))[0]?.id);
  await db.as(d.owner, set, [draft, true]);
  await db.as(d.owner, set, [draft, false]);
  await db.as(staff.id, label, [draft, true, "own_look"]);
  await assert.rejects(db.as(d.owner, set, [draft, false]), { code: "TR006" });
  const kinds = (await db.as(d.owner, "select kind from app.notices order by created_at, id")).map(
    (r) => r.kind,
  );
  assert.deepEqual(kinds, ["label_removed", "labelled"]);
  const log = await db.admin(
    "select reason from app.staff_log where act = 'drama.label' order by at",
  );
  assert.deepEqual(
    log.map((r) => r.reason),
    ["wrong_label", "own_look"],
  );
});

test("a report that content is AI ends with the label", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  const c = await db.report(d.id, "unlabelled_ai");
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  await db.as(staff.id, "select app.case_decide($1, 2, 'label_ai', false)", [c.id]);
  assert.equal(
    (await db.admin("select ai_made from app.dramas where id = $1", [d.id]))[0]?.ai_made,
    true,
  );
});

test("a rating raised by staff cannot be lowered by the creator", async () => {
  const [d, staff] = [await db.drama(), await db.staff("reviewer")];
  await db.as(staff.id, "select app.staff_rate($1, 'UA16', '{violence}')", [d.id]);
  const set = "update app.dramas set rating = $2, descriptors = '{violence}' where id = $1";
  await assert.rejects(db.as(d.owner, set, [d.id, "UA13"]), { code: "TR006" });
  await assert.rejects(
    db.as(staff.id, "select app.staff_rate($1, 'UA7', '{}')", [d.id]),
    { code: "TS003" },
    "a senior lowers",
  );
  await db.as((await db.staff("senior")).id, "select app.staff_rate($1, 'UA13', '{violence}')", [
    d.id,
  ]);
  await db.as(d.owner, set, [d.id, "UA13"]);
  const kinds = await db.as(
    d.owner,
    "select kind, detail from app.notices order by created_at, id",
  );
  assert.deepEqual(kinds, [
    { kind: "rated", detail: "UA16" },
    { kind: "rated", detail: "UA13" },
  ]);
});
