// VD-717.02, VD-717.03, VD-718.04 through the API: only the current edition counts, nothing already made is lost, a no stands.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { owned, removal, rowsOf } from "../../../db/test/safety-kit.ts";

// A store that is set and never asked: an upload opens there with its first part.
const { db, call, close } = await served("texts", {
  STORE_ENDPOINT: "http://127.0.0.1:9",
  STORE_REGION: "auto",
  STORE_BUCKET: "none",
  STORE_KEY_ID: "none",
  STORE_SECRET: "none",
});
after(close);
const admin = (await db.staff("admin")).id;

/** @param {string} scope */
const publish = async (scope) => {
  const texts = [scope, `${scope} ${randomUUID()}`, `नियम ${randomUUID()}`];
  return Number((await db.as(admin, "select app.rules_publish($1, $2, $3) as n", texts))[0]?.n);
};
/** @param {string} scope @param {number} edition */
const digestOf = async (scope, edition) => {
  const sql =
    "select digest from app.rule_editions where scope = $1 and edition = $2 and locale = 'hi'";
  return String((await db.as(null, sql, [scope, edition]))[0]?.digest);
};
/** The current edition of a text. @param {string} scope */
async function current(scope) {
  const edition = await publish(scope);
  return { scope, edition, digest: await digestOf(scope, edition) };
}
/** Somebody whose session has ended. */
async function gone() {
  const who = await db.person();
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [who.id]);
  return who;
}

test("an acceptance is one row of edition 7; while 8 comes out each is saved as 7 or refused with 412, none as 8", async () => {
  while ((await publish("community")) < 7);
  const input = { scope: "community", edition: 7, digest: await digestOf("community", 7) };
  /** @param {import("../../../db/test/safety-kit.ts").Person} [who] @param {object} [other] */
  const send = (who, other = {}) => call("POST /me/rules", { ...input, ...other }, who);
  const rows = "select edition, locale, digest, accepted_at from app.rule_acceptances";
  const [me, ...crowd] = await Promise.all(Array.from({ length: 21 }, () => db.person()));
  assert.ok(me);
  assert.equal((await send(me)).status, 200);
  const first = await db.as(me.id, rows);
  assert.partialDeepStrictEqual(first, [{ edition: 7, locale: "hi", digest: input.digest }]);
  assert.equal((await send(me)).status, 200);
  assert.deepEqual(await db.as(me.id, rows), first, "sent twice: one row, the first time kept");

  const wrong = await send(crowd[0], { digest: "0".repeat(64) });
  assert.deepEqual([wrong.status, wrong.body.code], [400, "VALIDATION_FAILED"]);
  assert.deepEqual([(await send()).status, (await send(await gone())).status], [401, 401]);
  assert.deepEqual(await db.admin("select count(*)::int as n from app.rule_acceptances"), [
    { n: 1 },
  ]);

  const [early, late] = [crowd.slice(0, 10), crowd.slice(10)];
  const answers = early.map((who) => send(who));
  const next = publish("community");
  answers.push(...late.map((who) => send(who)));
  assert.equal(await next, 8);
  for (const [i, { status }] of (await Promise.all(answers)).entries()) {
    assert.ok(status === 200 || status === 412, `status ${status}`);
    const kept = await db.as(crowd[i]?.id ?? "", rows);
    assert.deepEqual(
      kept.map((row) => row.edition),
      status === 200 ? [7] : [],
    );
  }
  assert.equal((await send(await db.person())).status, 412);
  const eighth = "select account_id from app.rule_acceptances where edition = 8";
  assert.deepEqual(await db.admin(eighth), []);
});

/** A live drama whose creator has accepted both texts, and the three doors that ask for them. */
async function studio() {
  const texts = [await current("community"), await current("creator")];
  const { d, owner } = await owned(db, 5);
  const handle = "insert into app.handles (handle, channel_id) values ('test_five', $1)";
  await db.admin(handle, [d.channel]);
  /** @param {{ scope: string, edition: number, digest: string }[]} those */
  const accept = async (those) => {
    for (const input of those)
      assert.equal((await call("POST /me/rules", input, owner)).status, 200);
  };
  await accept(texts);
  const typed = { id: randomUUID(), text: "This is what I typed" };
  const film = { kind: "trailer", type: "video/mp4", bytes: 1000 };
  /** @type {[string, object][]} */
  const doors = [
    [`POST /dramas/${d.id}/uploads`, { files: [film] }],
    [`POST /dramas/${d.id}/episodes/release`, { from: 6 }],
    [`POST /episodes/${String(d.episodes[0])}/comments`, typed],
  ];
  const all = `select to_jsonb(e) as row from app.episodes e where drama_id = $1
    union all select to_jsonb(a) from app.media_assets a where drama_id = $1 and kind = 'trailer' order by 1`;
  return { d, owner, typed, doors, accept, drafts: () => db.admin(all, [d.id]) };
}

test("with a new edition out, upload, release and comment answer 409 with the link; drafts, live dramas and watching stay", async () => {
  const { d, owner, typed, doors, accept, drafts } = await studio();
  const newer = [await current("community"), await current("creator")];
  const before = await drafts();
  for (const [route, body] of doors) {
    const { status, body: said } = await call(route, body, owner);
    assert.deepEqual([status, said.code], [409, "RULES_NOT_ACCEPTED"], route);
    assert.equal(said.link, "/legal/rules.html", route);
  }
  assert.deepEqual(await drafts(), before, "nothing of the draft has changed");

  const viewer = await db.person();
  const page = await call(`GET /public/dramas/${d.id}`);
  assert.equal(page.status, 200, "live dramas stay");
  assert.equal(JSON.stringify(page.body).match(/"free":true/gu)?.length, 5);
  for (const who of [undefined, viewer, owner])
    assert.equal((await call(`GET /public/dramas/${d.id}/episodes`, null, who)).status, 200);
  const history = await call("GET /viewer/history", null, owner);
  assert.equal(history.status, 200, "watching asks nothing");

  await accept(newer);
  for (const [route, body] of doors)
    assert.ok((await call(route, body, owner)).status < 300, `${route} goes on where it stood`);
  const mine = await db.as(owner.id, "select body from app.comments where id = $1", [typed.id]);
  assert.deepEqual(mine, [{ body: typed.text }]);
  const stranger = await call(doors[2]?.[0] ?? "", { id: randomUUID(), text: "x" }, viewer);
  assert.equal(stranger.status, 409, "each person accepts alone");
});

test("a yes given offline at 10:00 arrives after the no of 10:05: 412, still no; an older text gives 412 and asks nothing", async () => {
  const [old, now] = [await publish("privacy"), await publish("privacy")];
  const me = await db.person();
  const [phoneA, phoneB] = [me, { id: me.id, token: await db.phone(me.id) }];
  const ten = Date.now() - 600_000;
  /** @param {import("../../../db/test/safety-kit.ts").Person} phone @param {{ given: boolean, minute: number, edition?: number }} said */
  const say = (phone, { given, minute, edition = now }) => {
    const at = new Date(ten + minute * 60_000).toISOString();
    return call(
      "POST /me/consents",
      { purpose: "messages", given, edition, locale: "hi", at },
      phone,
    );
  };
  /** @param {import("../../../db/test/safety-kit.ts").Person} phone */
  const stands = async (phone) => (await call("GET /me/consents", null, phone)).body.messages;
  assert.equal((await say(phoneB, { given: false, minute: 5 })).status, 200);
  const late = await say(phoneA, { given: true, minute: 0 });
  assert.deepEqual([late.status, late.body.code], [412, "REVISION_CHANGED"]);
  assert.deepEqual([await stands(phoneA), await stands(phoneB)], [false, false]);

  const rows = "select id from app.consents";
  const before = await db.as(me.id, rows);
  const older = await say(phoneA, { given: true, minute: 9, edition: old });
  assert.deepEqual([older.status, older.body.code], [412, "REVISION_CHANGED"]);
  assert.deepEqual(await db.as(me.id, rows), before, "no row, so nothing was said");
  assert.deepEqual(rowsOf((await call("GET /me/notices", null, me)).body.items), []);
  const { open } = (await call("GET /me/rules", null, me)).body;
  assert.ok(Array.isArray(open) && !open.includes("privacy"), "no door asks for it by itself");
  assert.equal((await say(phoneA, { given: true, minute: 9 })).status, 200);
  assert.equal(await stands(phoneB), true, "the current text and a newer word: a yes");
});

test("VD-718.03 the notices of a removal and a strike reach a creator who said no to all messages", async () => {
  const { d, owner } = await owned(db);
  const edition = await publish("privacy");
  for (const purpose of ["messages", "suggestions", "research", "offers"]) {
    const no = { purpose, given: false, edition, locale: "en", at: new Date().toISOString() };
    assert.equal((await call("POST /me/consents", no, owner)).status, 200);
  }
  await removal(db, { strike: true, drama: d });
  const kinds = rowsOf((await call("GET /me/notices", null, owner)).body.items).map((n) => n.kind);
  assert.ok(kinds.includes("removed"), kinds.join());
  assert.ok(kinds.includes("warning") || kinds.includes("strike"), kinds.join());
});
