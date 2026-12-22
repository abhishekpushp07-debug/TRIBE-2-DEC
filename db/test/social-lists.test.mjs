// VD-512.11: my list is mine alone, on whichever phone. Its order at size and playlists have files of their own.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, World } from "./social-world.ts";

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
/** @param {Person} me */
async function order(me) {
  return items((await w.call("GET /api/v1/me/list", me)).body).map((x) => at(x, "drama_id"));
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
