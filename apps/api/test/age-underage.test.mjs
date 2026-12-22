// VD-716.02: somebody says that an account holder is under 18. Nothing new comes from that account until a person has decided;
// then it leaves by the way of a deletion, or everything is back. Nobody is told who said it.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { caseOf, cleared, dataFile, decide } from "../../../db/test/child-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const { db, call, close } = await served("underage");
after(close);
/** A creator whom somebody else reported as a child. */
async function reported() {
  const [{ d, owner }, reporter] = [await owned(db), await db.person()];
  await db.admin("insert into app.handles (handle, channel_id) values ($1, $2)", [
    `h${randomUUID().slice(0, 8)}`,
    d.channel,
  ]);
  const page = await call(`GET /public/dramas/${d.id}`);
  const about = { kind: "channel", id: d.channel, category: "underage", text: "looks like 15" };
  const told = await call("POST /public/reports", about, reporter);
  assert.deepEqual([page.status, told.status], [200, 201]);
  const [c] = await db.admin("select id from app.cases where target_id = $1", [d.channel]);
  return { d, owner, reporter, page, id: String(c?.id) };
}
/** @typedef {Awaited<ReturnType<typeof reported>>} Reported */
const ADD =
  "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'N', 'hi') returning id";
const FILE = `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key)
  values ($1, $2, 'cover', 1, '{x}', gen_random_uuid()::text) returning id`;
/** What the account may do now: a new drama, an upload, a comment, a look at somebody's drama. @param {Reported} who */
async function acts({ d, owner }) {
  const [other] = [await db.drama()];
  /** @param {string} sql @param {string} of */
  const write = (sql, of) =>
    db.as(owner.id, sql, sql === ADD ? [of, owner.id] : [owner.id, of]).then(
      () => "taken",
      (/** @type {unknown} */ e) => (String(e).includes("paused") ? "paused" : String(e)),
    );
  const comment = { id: randomUUID(), text: "a comment" };
  const said = await call(`POST /episodes/${String(other.episodes[0])}/comments`, comment, owner);
  return {
    drama: await write(ADD, d.channel),
    upload: await write(FILE, d.id),
    comment: said.status,
    watches: (await call(`GET /public/dramas/${other.id}/next?after=0`, null, owner)).status,
  };
}
const FROZEN = { drama: "paused", upload: "paused", comment: 403, watches: 200 };
const FREE = { drama: "taken", upload: "taken", comment: 200, watches: 200 };
const people = await Promise.all(Array.from({ length: 10 }, reported));

test("ten accounts that somebody takes for a child: none posts or uploads until a person decides, all watch on, what is public stays", async () => {
  for (const p of people) {
    assert.deepEqual(await acts(p), FROZEN);
    assert.equal((await call(`GET /public/dramas/${p.d.id}`)).text, p.page.text);
  }
});

test("five are cleared: everything is back at once and the public page is the same to the byte", async () => {
  for (const p of people.slice(0, 5)) {
    await decide(db, await db.staff("reviewer"), { id: p.id, decision: "no_breach" });
    assert.deepEqual(await acts(p), FREE);
    assert.equal((await call(`GET /public/dramas/${p.d.id}`)).text, p.page.text);
  }
});

test("five are confirmed: signed out and hidden at once, nothing they send stops it, gone on day 30, and the case with its proof stays", async () => {
  const gone = people.slice(5);
  for (const p of gone) {
    await decide(db, await db.staff("reviewer"), { id: p.id, decision: "remove" });
    assert.equal((await call("GET /me/standing", null, p.owner)).status, 401, "signed out");
    assert.deepEqual(await db.as(null, "select id from app.dramas where id = $1", [p.d.id]), []);
    await assert.rejects(db.as(p.owner.id, "select app.undo_deletion()"), { code: "TS004" });
  }
  const { round } = shift(db, 31);
  await round({ remove: () => Promise.resolve() });
  await round({ remove: () => Promise.resolve() });
  for (const p of gone) {
    const left = await db.admin(
      "select d.state, c.name from app.deletions d join app.channels c on c.owner_id = d.account_id where d.account_id = $1",
      [p.owner.id],
    );
    assert.deepEqual(left, [{ state: "done", name: "Deleted" }]);
    const kept = await caseOf(db, p.id);
    assert.deepEqual([kept.decision, kept.category], ["remove", "underage"]);
    const [reports] = await db.admin(
      "select count(*)::int as n from app.reports where case_id = $1 and text <> ''",
      [p.id],
    );
    assert.deepEqual(reports, { n: 1 }, "what was said about it is still with the case");
  }
});

test("a won appeal takes the leaving back, and a request of the holder's own stays his", async () => {
  const [a, b] = [await reported(), await reported()];
  assert.equal((await call("POST /me/deletion", { confirm: true }, b.owner)).status, 201);
  for (const p of [a, b]) {
    await decide(db, await db.staff("reviewer"), { id: p.id, decision: "remove" });
    // Leaving signed him out everywhere. He signs in again to say no.
    await db.admin("update app.session_epochs set epoch = 1 where actor_id = $1", [p.owner.id]);
    await cleared(db, p.owner.id, "senior");
  }
  const states = await Promise.all(
    [a, b].map((p) =>
      db.admin("select state from app.deletions where account_id = $1", [p.owner.id]),
    ),
  );
  assert.deepEqual(states, [[{ state: "undone" }], [{ state: "waiting" }]]);
  assert.equal((await call(`GET /public/dramas/${a.d.id}`)).text, a.page.text);
});

test("no page, notice, answer or data file of the holder names who reported, or that somebody did", async () => {
  const p = await reported();
  const told = [
    (await call("GET /me/notices", null, p.owner)).body,
    (await call("GET /me/standing", null, p.owner)).body,
    (await call(`GET /public/dramas/${p.d.id}`, null, p.owner)).body,
    await dataFile(db, p.owner.id, shift(db).round),
  ];
  for (const text of told.map((t) => JSON.stringify(t)))
    for (const word of [p.reporter.id, "looks like 15", "underage"])
      assert.equal(text.includes(word), false, word);
});
