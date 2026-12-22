// VD-717, VD-718: rules in numbered editions that never change, one acceptance per edition, and consents that start at no.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
/** @type {string} */
let admin;
before(async () => {
  db = await lab("rules");
  assert.equal(await db.has("app.rule_editions"), true, "the editions table exists");
  admin = (await db.staff("admin")).id;
});
after(() => db.close());

/** @param {string} scope @param {string} [who] */
const publish = async (scope, who = admin) => {
  const sql = "select app.rules_publish($1, $2, $3) as n";
  return Number((await db.as(who, sql, [scope, `${scope} ${randomUUID()}`, "नियम"]))[0]?.n);
};
/** @param {string} scope @param {number} edition */
const digestOf = async (scope, edition) => {
  const sql =
    "select digest from app.rule_editions where scope = $1 and edition = $2 and locale = 'en'";
  return (await db.as(null, sql, [scope, edition]))[0]?.digest;
};
/** @param {string} who @param {string} scope @param {number} edition */
const accept = async (who, scope, edition) =>
  db.as(who, "select app.accept_rules($1, $2, $3)", [
    scope,
    edition,
    await digestOf(scope, edition),
  ]);

test("a published text never changes, its digest equals its bytes, and only an admin publishes", async () => {
  const n = await publish("privacy");
  await Promise.all([publish("community"), publish("creator")]);
  const rows = await db.as(
    null,
    "select scope, locale, digest = encode(sha256(convert_to(body, 'UTF8')), 'hex') as own from unnest(array['community', 'creator', 'privacy']) s, app.rules_now(s) order by 1, 2",
  );
  assert.deepEqual(
    rows,
    ["community", "creator", "privacy"].flatMap((scope) =>
      ["en", "hi"].map((locale) => ({ scope, locale, own: true })),
    ),
  );
  for (const sql of [
    "update app.rule_editions set body = 'other'",
    "delete from app.rule_editions",
  ]) {
    await assert.rejects(db.admin(sql), { code: "TS004" });
    await assert.rejects(db.as(admin, sql), { code: "42501" });
    await assert.rejects(db.worker(sql), { code: "42501" });
  }
  await assert.rejects(publish("privacy", (await db.staff("senior")).id), { code: "TS003" });
  await assert.rejects(publish("privacy", (await db.person()).id), { code: "TS003" });
  const both = await Promise.all([publish("privacy"), publish("privacy")]);
  assert.deepEqual(both.sort(), [n + 1, n + 2]);
  assert.deepEqual(
    await db.as(null, "select edition from app.rules_now('privacy') r where r.locale = 'hi'"),
    [{ edition: n + 2 }],
  );
});

test("one acceptance per edition, the first time kept, and never for an edition that is not the current one", async () => {
  const [old, { id }] = [await publish("community"), await db.person()];
  await accept(id, "community", old);
  const mine = "select edition, accepted_at from app.rule_acceptances";
  const first = await db.as(id, mine);
  await accept(id, "community", old);
  assert.deepEqual(await db.as(id, mine), first);
  assert.deepEqual(await db.as((await db.person()).id, mine), []);
  const now = await publish("community");
  await assert.rejects(accept(id, "community", old), { code: "TS002" });
  await assert.rejects(
    db.as(id, "select app.accept_rules('community', $1, repeat('0', 64))", [now]),
    { code: "TS011" },
  );
  await assert.rejects(accept((await db.person()).id, "community", now + 1), { code: "TS002" });
});

test("upload and release wait for the current terms; what is out stays out and the worker goes on", async () => {
  const d = await db.drama(4);
  const [next, last] = [String(d.episodes[4]), String(d.episodes[5])];
  const release =
    "update app.episodes set state = 'published', published_at = now() where id = $1 returning id";
  const upload =
    "insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key) values ($1, $2, $3, 'episode', 1, '{x}', $4)";
  const file = [d.owner, d.id, next, `m/${randomUUID()}`];
  const n = await publish("creator");
  await assert.rejects(db.as(d.owner, release, [next]), { code: "TS006" });
  await assert.rejects(db.as(d.owner, upload, file), { code: "TS006" });
  assert.equal(
    (await db.as(null, "select id from app.episodes where drama_id = $1", [d.id])).length,
    4,
  );
  await accept(d.owner, "creator", n);
  assert.equal((await db.as(d.owner, release, [next])).length, 1);
  await db.as(d.owner, upload, file);
  await publish("creator");
  assert.equal((await db.worker(release, [last])).length, 1, "what was planned before goes out");
});

/** @param {string} who @param {[purpose: string, given: boolean]} choice @param {{ edition?: number, minutes?: number }} [more] */
async function choose(who, [purpose, given], { edition, minutes = 0 } = {}) {
  const [now] = await db.as(null, "select edition from app.rules_now('privacy') limit 1");
  const at = new Date(Date.now() + minutes * 60_000);
  await db.as(who, "select app.consent($1, $2, $3, 'hi', $4)", [
    purpose,
    given,
    edition ?? now?.edition,
    at,
  ]);
}
/** @param {string} who */
const says = async (who) => {
  const sql =
    "select p from unnest(array['messages', 'suggestions', 'research', 'offers']) p where app.may_use($1, p)";
  return (await db.worker(sql, [who])).map((r) => r.p);
};

test("four choices of their own start at no and are kept as dated rows", async () => {
  await publish("privacy");
  const { id } = await db.person();
  assert.deepEqual(await says(id), []);
  await choose(id, ["research", true]);
  assert.deepEqual(await says(id), ["research"]);
  await choose(id, ["messages", true]);
  await choose(id, ["research", false]);
  assert.deepEqual(await says(id), ["messages"]);
  for (let i = 0; i < 17; i++) await choose(id, ["suggestions", i % 2 === 0]);
  assert.deepEqual(await says(id), ["messages", "suggestions"]);
  const [now] = await db.as(null, "select edition from app.rules_now('privacy') limit 1");
  assert.deepEqual(
    await db.as(id, "select edition, locale from app.consents"),
    Array.from({ length: 20 }, () => ({ edition: now?.edition, locale: "hi" })),
    "twenty changes, twenty rows, each with the text it saw",
  );
  assert.deepEqual(await db.as((await db.person()).id, "select id from app.consents"), []);
  for (const sql of ["update app.consents set given = true", "delete from app.consents"]) {
    await assert.rejects(db.as(id, sql), { code: "42501" });
    await assert.rejects(db.admin(sql), { code: "TS004" });
  }
  await assert.rejects(db.as(id, "select app.may_use($1, 'messages')", [id]), { code: "42501" });
});

test("a late yes never beats a newer no; a yes to an older text asks again; a clock that runs ahead gains nothing", async () => {
  const { id } = await db.person();
  await choose(id, ["offers", false], { minutes: -5 });
  await assert.rejects(choose(id, ["offers", true], { minutes: -10 }), { code: "TS002" });
  assert.deepEqual(await says(id), []);
  const [now] = await db.as(null, "select edition from app.rules_now('privacy') limit 1");
  await assert.rejects(choose(id, ["offers", true], { edition: Number(now?.edition) - 1 }), {
    code: "TS002",
  });
  await choose(id, ["offers", true], { minutes: 600 });
  assert.deepEqual(await says(id), ["offers"]);
  await choose(id, ["offers", false], { edition: 1, minutes: -60 });
  assert.deepEqual(await says(id), [], "a no counts whenever it arrives, whatever text it saw");
});
