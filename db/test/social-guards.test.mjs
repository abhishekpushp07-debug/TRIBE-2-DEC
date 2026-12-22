// VD-513 to VD-523: small doors. What was read is what is let through, an edit is held to the rules of a new comment, and no
// malformed page mark or code reaches the database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, stage, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {Named} */
let creator;
let ep = "";
/** @type {Awaited<ReturnType<typeof stage>>["drama"]} */
let drama;
before(async () => {
  ({ w, creator, ep, drama } = await stage("socguards", "app.shares"));
});
after(async () => {
  await w.close();
});
/** The time the creator read what waits. */
const now = async () =>
  word((await w.call("GET /api/v1/creator/comments", creator)).body, "read_at");
/** @param {string} id @param {string} tool */
const use = (id, tool) => w.call(`PUT /api/v1/creator/comments/${id}/${tool}`, creator);
/** @param {string} id */
const row = async (id) =>
  (await w.admin.query("select state, pinned, hearted, body from app.comments where id = $1", [id]))
    .rows[0];

test("what the creator lets through is what he read: a text swapped since then waits", async () => {
  const me = await w.named();
  const [swapped, same] = [
    await w.said(me, ep, "my page is example.com"),
    await w.said(me, ep, "his page is example.com"),
  ];
  await w.edit(me, same, "her page is example.com");
  const read_at = await now();
  await w.edit(me, swapped, "zzswapped tu harami hai");
  const put = (/** @type {object} */ more) =>
    w.call("PUT /api/v1/creator/comments", creator, { ids: [swapped, same], show: true, ...more });
  assert.deepEqual((await put({})).body, { changed: 0 }, "without the time no edited text shows");
  assert.deepEqual((await put({ read_at })).body, { changed: 1 });
  assert.equal((await row(same))?.state, "shown");
  const one = `DELETE /api/v1/creator/comments/${swapped}/hide`;
  assert.equal(at((await w.call(one, creator)).body, "code"), "MOVE_REFUSED");
  const late = `${one}?read_at=${encodeURIComponent(read_at)}`;
  assert.equal(at((await w.call(late, creator)).body, "code"), "MOVE_REFUSED");
  assert.equal((await w.call(`${one}?read_at=soon`, creator)).status, 400);
  assert.doesNotMatch(await w.newest(ep), /zzswapped/u);
  const later = await now();
  assert.equal((await w.call(`${one}?read_at=${encodeURIComponent(later)}`, creator)).status, 200);
  assert.equal((await use(swapped, "hide")).status, 200, "hiding needs no time");
});

test("only a shown comment without a parent is pinned, and a refused pin leaves the old one", async () => {
  const me = await w.named();
  const [old, hidden] = [await w.said(me, ep, "pin me"), await w.said(me, ep, "hide me")];
  const reply = { id: randomUUID(), text: "an answer", parent_id: old };
  await w.call(`POST /api/v1/episodes/${ep}/comments`, me, reply);
  await use(hidden, "hide");
  assert.equal((await use(old, "pin")).status, 200);
  for (const id of [reply.id, hidden]) {
    const answer = await use(id, "pin");
    assert.deepEqual([answer.status, at(answer.body, "code")], [409, "MOVE_REFUSED"]);
  }
  assert.equal((await use(randomUUID(), "pin")).status, 404);
  assert.equal((await row(old))?.pinned, true);
});

test("closed comments and a suspended channel stop an edit as they stop a new comment; deleting stays", async () => {
  const [me, other] = [await w.named(), await w.drama(creator, 1)];
  const [there = ""] = other.episodes;
  const [one, two] = [
    await w.said(me, there, "first text"),
    await w.said(me, there, "second text"),
  ];
  const rule = `PUT /api/v1/creator/dramas/${other.id}/comments`;
  await w.call(rule, creator, { open: false });
  assert.equal(at((await w.edit(me, one, "new text")).body, "code"), "MOVE_REFUSED");
  assert.equal((await w.call(`DELETE /api/v1/me/comments/${one}`, me)).status, 200);
  await w.call(rule, creator, { open: true });
  await w.admin.query("update app.channels set state = 'suspended' where id = $1", [me.channel]);
  assert.equal((await w.edit(me, two, "new text")).status, 403);
  assert.equal((await row(two))?.body, "second text");
  assert.equal((await w.call(`DELETE /api/v1/me/comments/${two}`, me)).status, 200);
});

test("a writer gives his own comment no pin and no heart, not even by SQL", async () => {
  const me = await w.named();
  const id = await w.said(me, ep, "look at me");
  const set = "update app.comments set body = 'look', pinned = true, hearted = true where id = $1";
  await w.as(me, set, [id]);
  assert.partialDeepStrictEqual(await row(id), { body: "look", pinned: false, hearted: false });
});

test("a link belongs to who sent it first, and another target under it is a conflict", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const theirs = await w.drama(creator, 1);
  const share = (
    /** @type {import("./social-world.ts").Person} */ who,
    /** @type {object} */ body,
  ) => w.call("POST /api/v1/viewer/share", who, body);
  const link = "0123456789";
  assert.equal((await share(other, { link, target: theirs.id })).status, 200);
  assert.equal(at((await share(me, { link, target: drama.id })).body, "code"), "MOVE_REFUSED");
  assert.equal((await share(me, { link, target: theirs.id })).status, 200, "a resend");
  const both = await Promise.all([
    share(me, { link: "abcdefghjk", target: drama.id }),
    share(other, { link: "abcdefghjk", target: theirs.id }),
  ]);
  assert.deepEqual(both.map((answer) => answer.status).toSorted(), [200, 409]);
});

test("no page mark and no code breaks a page: it answers the first page or 404", async () => {
  const me = await w.named();
  await w.said(me, ep, "somebody is here");
  const list = randomUUID();
  await w.call(`PUT /api/v1/me/playlists/${list}`, me, { title: "Mine", visibility: "private" });
  const pages = [
    `public/episodes/${ep}/comments?order=top&`,
    `public/episodes/${ep}/comments?order=newest&`,
    `public/channels/${drama.channel}/posts?`,
    "me/inbox?",
    "me/list?",
    `me/playlists/${list}/items?`,
    "creator/comments?state=shown&",
    "creator/posts?",
  ];
  for (const page of pages)
    for (const place of ["99999999999999999999", "-99999999999999999999", "3000000000000"]) {
      const answer = await w.call(`GET /api/v1/${page}after=${place}_${randomUUID()}`, me);
      assert.equal(answer.status, 200, `${page} ${place} ${answer.text}`);
    }
  const far = `after=99999999999999999999_${ep}`;
  const first = await w.call(`GET /api/v1/public/episodes/${ep}/comments?${far}`);
  assert.ok(items(first.body).length > 0, "the first page");
  for (const path of ["links/%00", "links/UPPERCASE0", "playlists/%00", "playlists/x"])
    assert.equal((await w.call(`GET /api/v1/public/${path}`)).status, 404, path);
});
