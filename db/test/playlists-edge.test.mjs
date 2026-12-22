// VD-513.03, VD-513.08, VD-513.09: how soon a change of a playlist holds for everyone behind the edge, what a crowd costs, and
// what the list says of itself.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { urls } from "../testdb.mjs";
import {
  EDGE,
  PUBLIC,
  dramas,
  files,
  forgotten,
  ids,
  playlist,
  shelf,
  turn,
  whole,
} from "./lists-kit.ts";
import { PageEdge } from "./page-edge.ts";
import { at, items, word, World } from "./social-world.ts";
import { wire } from "./wire.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @typedef {import("./lists-kit.ts").Playlist} Playlist */
/** @type {World} */
let w;
/** @type {import("./social-world.ts").Person} */
let creator;

before(async () => {
  w = await World.open("playlistedge", "app.playlists", EDGE);
  creator = await w.named();
});
after(() => w.close());

/** Reads through the edge, second by second of its clock, until this holds for every page. Answers the seconds since the change.
 * @param {PageEdge} edge @param {{ add: (ms: number) => void, paths: string[] }} clock @param {(page: { status: number, text: string }) => boolean} holds */
async function secondsUntil(edge, { add, paths }, holds) {
  await forgotten();
  add(-100); // the wait counts as five seconds
  for (let second = 5; ; second += 1) {
    const pages = await Promise.all(paths.map((path) => edge.get(path)));
    if (pages.every(holds)) return second;
    assert.ok(second < 60, "not within 60 s");
    add(1_000);
    await edge.settled();
  }
}
/** An edge with a clock of its own. */
function edgeWith() {
  let moved = 0;
  const now = () => Date.now() + moved;
  const add = (/** @type {number} */ ms) => {
    moved += ms;
  };
  return { edge: new PageEdge(w.api.url, now), now, add };
}
const PHONE = 10; // seconds a phone keeps a page, on top of what the edge does

test("VD-513.03 50 public lists turn private: all 50 are 404 behind the edge within 60 s, and only a new link opens one again", async (t) => {
  /** @type {{ me: Named, list: Playlist }[]} */
  const lists = [];
  for (let person = 0; person < 5; person += 1) {
    const me = await w.named();
    while (lists.length < (person + 1) * 10)
      lists.push({
        me,
        list: await playlist(w, me, { title: "Rainy days", visibility: "public" }),
      });
  }
  const { edge, add } = edgeWith();
  const paths = lists.map(({ list }) => `${PUBLIC}/${list.code}`);
  const warm = await Promise.all(paths.map((path) => edge.get(path)));
  assert.deepEqual(new Set(warm.map((page) => page.status)), new Set([200]));
  const life = (await w.call(`GET ${paths[0] ?? ""}`)).headers.get("cache-control") ?? "";
  assert.equal(/max-age=(\d+)/u.exec(life)?.[1], String(PHONE));

  await Promise.all(lists.map(({ me, list }) => turn(w, me, [list, "private"])));
  const took = await secondsUntil(edge, { add, paths }, (page) => page.status === 404);
  t.diagnostic(`50 of 50 are gone at the edge after ${took} s, on every phone ${PHONE} s later`);
  assert.ok(took + PHONE <= 60);

  const [{ me, list } = assert.fail()] = lists;
  const link = await turn(w, me, [list, "unlisted"]);
  assert.notEqual(link, list.code);
  assert.equal((await edge.get(`${PUBLIC}/${link}`)).status, 200);
  await turn(w, me, [list, "private"]);
  const again = await turn(w, me, [list, "unlisted"]);
  await forgotten();
  assert.equal(new Set([list.code, link, again]).size, 3);
  for (const old of [list.code, link])
    assert.equal((await w.call(`GET ${PUBLIC}/${old}`)).status, 404, "an old link stays dead");
  assert.equal((await w.call(`GET ${PUBLIC}/${again}`)).status, 200);
});

test("VD-513.08 100,000 people open a list of 500 items in 10 s: under 50 calls to the API, and a cold page costs at most 2 queries", async (t) => {
  const me = await w.named();
  const all = ids(await shelf(w, creator, [500, 2]));
  await files(w, all);
  const list = await playlist(w, me, { title: "Rainy days", visibility: "public" });
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    "insert into app.playlist_items (playlist_id, drama_id, position) select $1, drama, n * 4294967296 from unnest($2::uuid[]) with ordinality x(drama, n)",
    [list.id, all],
  );
  await w.admin.query("set session_replication_role = origin");
  const path = `${PUBLIC}/${list.code}`;
  const line = await wire(urls(w.name).app_user, "app.playlist");
  t.after(line.close);
  const api = await w.twin({ ...EDGE, DATABASE_URL: line.url });
  t.after(() => api.stop());
  const queries = () => line.sent() + line.sent("try.list_code");
  const [start, sent] = [performance.now(), queries()];
  const cold = await w.call(`GET ${api.url}${path}`);
  t.diagnostic(`the cold page of 500 items: ${(performance.now() - start).toFixed(0)} ms`);
  assert.partialDeepStrictEqual(cold.body, { size: 500, away: 0, duration_ms: 90_000_000 });
  assert.equal(queries() - sent, 2, "the code, and the page");
  const every = await whole(w, null, path);
  assert.deepEqual(dramas(every.cards), all, "ten pages in the order of the list");

  const { readers, calls } = await rush(path);
  t.diagnostic(`${readers} readers in 20 houses: ${calls} calls to the API`);
  assert.equal(readers, 100_000);
  assert.ok(calls < 50);
});

/** Ten seconds of 10,000 readers each at twenty houses of the edge, every one with a copy of its own that runs out on the way. @param {string} path */
async function rush(path) {
  const { now, add } = edgeWith();
  const houses = Array.from({ length: 20 }, () => new PageEdge(w.api.url, now));
  await Promise.all(houses.map((house) => house.get(path)));
  add(25_000);
  let readers = 0;
  for (let second = 0; second < 10; second += 1) {
    const seen = await Promise.all(
      Array.from({ length: 10_000 }, (_, n) => (houses[n % 20] ?? assert.fail()).get(path)),
    );
    readers += seen.filter((page) => page.status === 200).length;
    add(1_000);
    await Promise.all(houses.map((house) => house.settled()));
  }
  return { readers, calls: houses.reduce((sum, house) => sum + house.calls, 0) };
}

/** The dramas whose pictures make the cover. @param {import("./social-world.ts").Json} body */
const covers = (body) => {
  const found = at(body, "covers");
  assert.ok(Array.isArray(found));
  return found.map((cover) => word(cover, "play", "base").split("/")[4]);
};

test("VD-513.09 the cover is made of the first four live dramas; a removed one leaves it within 60 s, is counted as not available and adds no length", async (t) => {
  const me = await w.named();
  const shows = await shelf(w, creator, [6, 3]);
  const all = ids(shows);
  await files(w, all);
  const list = await playlist(w, me, { title: "Rainy days", visibility: "public" });
  const last = shows[5]?.episodes[1] ?? "";
  for (const item of [...all.slice(0, 5), last])
    assert.equal((await w.call(`PUT ${list.path}/items/${item}`, me)).status, 200);
  const path = `${PUBLIC}/${list.code}`;
  const { edge, add } = edgeWith();
  const before = JSON.parse((await edge.get(path)).text);
  assert.deepEqual(covers(before), all.slice(0, 4));
  assert.partialDeepStrictEqual(before, { size: 6, away: 0, duration_ms: 16 * 90_000 });

  const [gone = ""] = all;
  await w.work((c) => c.query("update app.dramas set state = 'removed' where id = $1", [gone]));
  const took = await secondsUntil(
    edge,
    { add, paths: [path] },
    (page) => !page.text.includes(gone),
  );
  t.diagnostic(`the removed drama left the edge's page after ${took} s`);
  assert.ok(took + PHONE <= 60);
  const body = JSON.parse((await edge.get(path)).text);
  const own = (await whole(w, me, `${list.path}/items`)).head;
  for (const page of [body, own]) {
    assert.deepEqual(covers(page), all.slice(1, 5));
    assert.partialDeepStrictEqual(page, { size: 6, away: 1, duration_ms: 13 * 90_000 });
  }
  assert.equal(items(body).length, 5);
  for (const place of ["/api/v1/me/playlists", `/api/v1/public/channels/${me.channel}/playlists`]) {
    const [shown = null] = items((await w.call(`GET ${place}`, me)).body);
    assert.deepEqual([covers(shown), at(shown, "size")], [all.slice(1, 5), 6]);
  }
});
