// VD-512, VD-513: my list keeps its order and hides what is gone; a playlist obeys public, unlisted and private.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("soclists", "app.playlists");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

/** @param {number} n */
async function dramas(n) {
  /** @type {string[]} */
  const ids = [];
  while (ids.length < n) ids.push((await w.drama(creator, 1)).id);
  return ids;
}
/** @param {Person} me @param {string} [path] */
async function order(me, path = "/api/v1/me/list") {
  return items((await w.call(`GET ${path}`, me)).body).map((x) => at(x, "drama_id"));
}
/** @param {Person} me @param {{ title: string, visibility: string }} body */
async function playlist(me, body) {
  const id = randomUUID();
  const made = await w.call(`PUT /api/v1/me/playlists/${id}`, me, body);
  assert.equal(made.status, 200);
  return { id, code: word(made.body, "code"), path: `/api/v1/me/playlists/${id}` };
}

test("my list: the newest save is on top, a move holds, and a stranger moves nothing", async () => {
  const me = await w.person();
  const [a = "", b = "", c = ""] = await dramas(3);
  for (const id of [a, b, c]) await w.call(`PUT /api/v1/me/dramas/${id}/save`, me);
  assert.deepEqual(await order(me), [c, b, a]);
  assert.equal((await w.call(`PUT /api/v1/me/list/${a}/place`, me, { after: c })).status, 200);
  assert.deepEqual(await order(me), [c, a, b]);
  await w.call(`PUT /api/v1/me/list/${b}/place`, me, { after: null });
  assert.deepEqual(await order(me), [b, c, a]);
  const stranger = await w.person();
  assert.equal(
    (await w.call(`PUT /api/v1/me/list/${a}/place`, stranger, { after: null })).status,
    404,
  );
  assert.equal(
    (await w.call(`PUT /api/v1/me/list/${a}/place`, me, { after: randomUUID() })).status,
    404,
  );
  assert.deepEqual(await order(stranger), []);
});

test("1,000 moves into the same gap: every place stays different and the order right", async () => {
  const me = await w.person();
  const ids = await dramas(40);
  for (const id of ids) await w.call(`PUT /api/v1/me/dramas/${id}/save`, me);
  const model = ids.toReversed();
  const [top = ""] = model;
  for (let n = 0; n < 1000; n += 1) {
    const [moved = ""] = model.splice(1 + (n % (model.length - 1)), 1);
    model.splice(1, 0, moved);
    const done = await w.call(`PUT /api/v1/me/list/${moved}/place`, me, { after: top });
    assert.equal(done.status, 200);
  }
  assert.deepEqual(await order(me), model);
  const places = "select count(distinct position) n from app.marks where account_id = $1";
  assert.equal(await w.count(places, [me.id]), 40);
  const [late = ""] = await dramas(1);
  await w.call(`PUT /api/v1/me/list/${top}/place`, me, { after: null });
  await w.call(`PUT /api/v1/me/dramas/${late}/save`, me);
  assert.deepEqual(await order(me), [late, ...model], "a new save still goes on top");
});

test("a removed drama stays in my list with one of the fixed reasons and nothing else, and can be taken out", async () => {
  const me = await w.person();
  const [kept = "", removed = "", hidden = "", held = ""] = await dramas(4);
  for (const id of [kept, hidden, held, removed])
    await w.call(`PUT /api/v1/me/dramas/${id}/save`, me);
  await w.admin.query("update app.dramas set state = 'removed' where id = $1", [removed]);
  await w.admin.query("update app.dramas set state = 'hidden' where id = $1", [hidden]);
  await w.admin.query("update app.dramas set held = true where id = $1", [held]);
  const list = await w.call("GET /api/v1/me/list", me);
  const nothing = { title: null, language: null, channel: null, channel_id: null };
  assert.partialDeepStrictEqual(items(list.body), [
    { drama_id: removed, gone: "rules", ...nothing },
    { drama_id: held, gone: "unavailable", ...nothing },
    { drama_id: hidden, gone: "withdrawn", ...nothing },
    { drama_id: kept, gone: null, title: "Secret title" },
  ]);
  assert.deepEqual(await w.as(me, "select app.gone_reason($1) as reason", [randomUUID()]), [
    { reason: null },
  ]);
  assert.equal(
    list.text.match(/Secret title/gu)?.length,
    1,
    "only the drama that is still there is named",
  );
  const owners = await w.call("GET /api/v1/me/list", creator);
  assert.equal(items(owners.body).length, 0);
  for (const id of [removed, held, hidden]) await w.call(`DELETE /api/v1/me/dramas/${id}/save`, me);
  assert.deepEqual(await order(me), [kept]);
});

test("a long list pages without a gap or a repeat", async () => {
  const me = await w.person();
  const ids = await dramas(60);
  for (const id of ids) await w.call(`PUT /api/v1/me/dramas/${id}/save`, me);
  const first = await w.call("GET /api/v1/me/list", me);
  const second = await w.call(`GET /api/v1/me/list?after=${word(first.body, "next")}`, me);
  assert.equal(at(second.body, "next"), null);
  const seen = [...items(first.body), ...items(second.body)].map((x) => at(x, "drama_id"));
  assert.deepEqual(seen, ids.reverse());
});

test("a playlist is private, then opens by its code, then is listed, and its old code dies when it closes", async () => {
  const me = await w.person();
  await w.drama(me, 0);
  const [a = "", b = ""] = await dramas(2);
  const mine = await playlist(me, { title: "Family nights", visibility: "private" });
  /** @param {string} visibility */
  const save = (visibility) =>
    w.call(`PUT ${mine.path}`, me, { title: "Family nights", visibility });
  for (const id of [a, b]) await w.call(`PUT ${mine.path}/items/${id}`, me);
  assert.deepEqual(await order(me, `${mine.path}/items`), [a, b], "added at the end");
  await w.call(`PUT ${mine.path}/items/${b}`, me, { after: null });
  const open = `GET /api/v1/public/playlists/${mine.code}`;
  const channel = word(
    (await w.as(me, "select id from app.channels where owner_id = $1", [me.id]))[0] ?? null,
    "id",
  );
  const listed = `GET /api/v1/public/channels/${channel}/playlists`;
  assert.equal((await w.call(open, me)).status, 404, "the public answer never looks at who asks");

  await save("unlisted");
  const [guest, owner] = [await w.call(open), await w.call(open, me)];
  assert.equal(guest.text, owner.text);
  assert.deepEqual(
    items(guest.body).map((x) => at(x, "drama_id")),
    [b, a],
  );
  assert.ok(!guest.text.includes(me.id), "no account id");
  assert.deepEqual(items((await w.call(listed)).body), []);

  await save("public");
  assert.partialDeepStrictEqual(items((await w.call(listed)).body), [
    { title: "Family nights", code: mine.code },
  ]);
  await w.admin.query("update app.dramas set held = true where id = $1", [b]);
  assert.deepEqual(
    items((await w.call(open)).body).map((x) => at(x, "drama_id")),
    [a],
    "a held drama is left out",
  );

  await closes(mine, me);
});

/** Closing a list ends its link, for everyone within a minute, and opening it again gives another one. @param {{ code: string, path: string }} mine @param {Person} me */
async function closes(mine, me) {
  const open = `GET /api/v1/public/playlists/${mine.code}`;
  /** @param {string} visibility */
  const save = (visibility) =>
    w.call(`PUT ${mine.path}`, me, { title: "Family nights", visibility });
  const life = (await w.call(open)).headers.get("cache-control") ?? "";
  const seconds = [...life.matchAll(/=(\d+)/gu)].map(([, n]) => Number(n));
  assert.ok(seconds.reduce((sum, n) => sum + n, 0) <= 50, life);
  const closed = await save("private");
  assert.notEqual(at(closed.body, "code"), mine.code);
  assert.equal((await w.call(open)).status, 404);
  const reopened = await save("unlisted");
  assert.equal((await w.call(open)).status, 404, "the old link stays dead");
  const code = word(reopened.body, "code");
  assert.equal((await w.call(`GET /api/v1/public/playlists/${code}`)).status, 200);
}

test("a name on the word list keeps a playlist private", async () => {
  const me = await w.person();
  const id = randomUUID();
  const save = (/** @type {string} */ title, /** @type {string} */ visibility) =>
    w.call(`PUT /api/v1/me/playlists/${id}`, me, { title, visibility });
  for (const title of ["Tu k a m i n a", "best at movies-hub.xyz"]) {
    const refused = await save(title, "public");
    assert.equal(at(refused.body, "code"), "TEXT_REFUSED");
    assert.doesNotMatch(refused.text, /kamina|WORD|LINK/u);
    assert.equal((await save(title, "private")).status, 200);
  }
  assert.equal((await save("Family nights", "public")).status, 200);
});

test("another account cannot read, fill, change or delete my playlist, and a repeat makes one list", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const [a = ""] = await dramas(1);
  const mine = await playlist(me, { title: "Mine", visibility: "unlisted" });
  await w.call(`PUT ${mine.path}`, me, { title: "Mine", visibility: "unlisted" });
  assert.equal(items((await w.call("GET /api/v1/me/playlists", me)).body).length, 1);
  assert.equal((await w.call(`PUT ${mine.path}/items/${a}`, other)).status, 404);
  assert.equal(
    (await w.call(`PUT ${mine.path}`, other, { title: "Theirs", visibility: "public" })).status,
    404,
  );
  assert.equal((await w.call(`GET ${mine.path}/items`, other)).status, 404);
  assert.equal((await w.call(`DELETE ${mine.path}`, other)).status, 404);
  assert.deepEqual(await w.as(other, "select 1 from app.playlists where id = $1", [mine.id]), []);
  assert.equal((await w.call(`GET ${mine.path}/items`)).status, 401);
  assert.equal(
    (await w.call(`PUT ${mine.path}`, me, { title: "", visibility: "public" })).status,
    400,
  );
  assert.equal((await w.call(`DELETE ${mine.path}`, me)).status, 200);
  assert.equal(await w.count("select count(*) n from app.dramas where id = $1", [a]), 1);
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  assert.equal(at((await w.call("GET /api/v1/me/playlists", me)).body, "code"), "SESSION_EXPIRED");
});

test("an account stops at 200 lists and a playlist at 500 dramas, also when two requests race", async () => {
  const me = await w.person();
  const [a = "", b = ""] = await dramas(2);
  const mine = await playlist(me, { title: "Big", visibility: "private" });
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    "insert into app.playlist_items (playlist_id, drama_id, position) select $1, gen_random_uuid(), n from generate_series(1, 499) n",
    [mine.id],
  );
  await w.admin.query(
    "insert into app.playlists (id, owner_id, title) select gen_random_uuid(), $1, 'x' from generate_series(1, 198)",
    [me.id],
  );
  await w.admin.query("set session_replication_role = origin");
  const raced = await Promise.all([a, b].map((id) => w.call(`PUT ${mine.path}/items/${id}`, me)));
  assert.deepEqual(raced.map((r) => r.status).sort(), [200, 409]);
  const body = { title: "One more", visibility: "private" };
  const lists = await Promise.all(
    [randomUUID(), randomUUID()].map((id) => w.call(`PUT /api/v1/me/playlists/${id}`, me, body)),
  );
  assert.deepEqual(lists.map((r) => r.status).sort(), [200, 409]);
  assert.equal(at(lists.find((r) => r.status === 409)?.body ?? null, "code"), "LIST_LIMIT");
});
