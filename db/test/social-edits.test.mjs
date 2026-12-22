// VD-514, VD-516, VD-518: an edit is judged like a new comment, whatever state the comment is in, and it is no way to reach
// more people than one comment may.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { at, items, stage, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {Named} */
let creator;
let ep = "";
before(async () => {
  ({ w, creator, ep } = await stage("socedits", "app.comments"));
});
after(async () => {
  await w.close();
});

/** What the creator just read, so an edited text may be let through. */
const read = async () =>
  word((await w.call("GET /api/v1/creator/comments", creator)).body, "read_at");
/** @param {string} id @param {"PUT" | "DELETE"} verb */
const hide = async (id, verb) =>
  w.call(
    `${verb} /api/v1/creator/comments/${id}/hide?read_at=${encodeURIComponent(await read())}`,
    creator,
  );
/** @param {string} id */
const show = async (id) => {
  const body = { ids: [id], show: true, read_at: await read() };
  return w.call("PUT /api/v1/creator/comments", creator, body);
};
/** The comment's line in one of the creator's lists. @param {string} state @param {string} id */
const listed = async (state, id) =>
  items((await w.call(`GET /api/v1/creator/comments?state=${state}`, creator)).body).find(
    (line) => at(line, "id") === id,
  );

test("a hidden comment edited into a line that sexualises a child is in no list and cannot be shown", async () => {
  const me = await w.named();
  const id = await w.said(me, ep, "a nice line");
  await hide(id, "PUT");
  assert.equal((await w.edit(me, id, "school girl ka porn hai kya")).status, 200);
  for (const state of ["held", "hidden", "shown"]) assert.equal(await listed(state, id), undefined);
  assert.deepEqual((await show(id)).body, { changed: 0 });
  assert.equal((await hide(id, "DELETE")).status, 404);
  assert.doesNotMatch(await w.newest(ep), /school girl/u);
  const kept = "select count(*) n from app.comments where id = $1 and reason = 'CHILD'";
  assert.equal(await w.count(kept, [id]), 1, "the safety lane finds it");
});

test("a hidden comment edited into a link stays hidden, and showing it only puts it among the held ones", async () => {
  const me = await w.named();
  const id = await w.said(me, ep, "another nice line");
  await hide(id, "PUT");
  await w.edit(me, id, "more at zzsite.com");
  assert.partialDeepStrictEqual(await listed("hidden", id), { reason: "LINK" });
  assert.equal((await hide(id, "PUT")).status, 200, "hiding it again changes nothing");
  await hide(id, "DELETE");
  assert.partialDeepStrictEqual(await listed("held", id), { reason: "LINK" });
  assert.doesNotMatch(await w.newest(ep), /zzsite/u);
  await show(id);
  assert.match(await w.newest(ep), /zzsite/u, "the second time the creator has read why");

  await hide(id, "PUT");
  await w.edit(me, id, "zzsite.com once more");
  await w.edit(me, id, "only clean words now");
  assert.equal(at((await listed("hidden", id)) ?? null, "reason"), null);
  assert.doesNotMatch(await w.newest(ep), /only clean/u, "no edit brings a hidden comment back");
  await show(id);
  assert.match(await w.newest(ep), /only clean/u);
});

test("one comment tells five people, however often it is edited, and is edited at most twenty times", async () => {
  const me = await w.named();
  const crowd = [];
  for (let n = 0; n < 23; n += 1) crowd.push(await w.named());
  const names = crowd.map(({ handle }) => `@${handle}`);
  const id = await w.said(me, ep, `hello ${names.slice(0, 3).join(" ")}`);
  const told = () => w.count("select count(*) n from app.inbox where comment_id = $1", [id]);
  assert.equal(await told(), 3);
  await w.edit(me, id, `hello all ${names.slice(0, 4).join(" ")}`);
  assert.equal(await told(), 4, "a name added later is still told");
  for (let n = 3; n < 23; n += 5) await w.edit(me, id, `see ${names.slice(n, n + 5).join(" ")}`);
  assert.equal(await told(), 5);
  let edits = 5;
  while ((await w.edit(me, id, `edit ${edits}`)).status === 200) edits += 1;
  assert.equal(edits, 20);
  assert.equal(at((await w.edit(me, id, "one more")).body, "code"), "MOVE_REFUSED");
});
