// VD-513.02, VD-513.11: who sees a playlist where, and that others read its owner's public name and nothing else of him.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { EDGE, PUBLIC, forgotten, ids, playlist, shelf, turn } from "./lists-kit.ts";
import { PageEdge } from "./page-edge.ts";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @typedef {import("./lists-kit.ts").Playlist} Playlist */
/** @type {World} */
let w;
/** @type {import("./social-world.ts").Person} */
let creator;

before(async () => {
  w = await World.open("playlistwho", "app.playlists", EDGE);
  creator = await w.named();
});
after(() => w.close());

/** What each reader finds in each state: under the address he has, on the channel, in his own playlists, among the list's items,
 * in search and on home. Whoever has no link finds it on the channel, or has only a guess. In search and on home a public list
 * stands when their units show it. @type {[string, string, (string | number)[]][]} */
const TABLE = [
  ["private", "owner", [404, "no", "yes", 200, "no", "no"]],
  ["private", "second", [404, "no", "no", 404, "no", "no"]],
  ["private", "guest", [404, "no", 401, 401, "no", "no"]],
  ["private", "holder", [404, "no", 401, 401, "no", "no"]],
  ["unlisted", "owner", [200, "no", "yes", 200, "no", "no"]],
  ["unlisted", "second", [404, "no", "no", 404, "no", "no"]],
  ["unlisted", "guest", [404, "no", 401, 401, "no", "no"]],
  ["unlisted", "holder", [200, "no", 401, 401, "no", "no"]],
  ["public", "owner", [200, "yes", "yes", 200]],
  ["public", "second", [200, "yes", "no", 404]],
  ["public", "guest", [200, "yes", 401, 401]],
  ["public", "holder", [200, "yes", 401, 401]],
];
/** @typedef {{ who: import("./social-world.ts").Person | null, link: boolean }} Reader */
/** The six answers of one reader, and the bytes under his address. @param {Reader} reader @param {{ me: Named, list: Playlist, code: string }} mine */
async function answers({ who, link }, { me, list, code }) {
  const shows = async (/** @type {string} */ path) => {
    const answer = await w.call(`GET /api/v1/${path}`, who);
    if (answer.status !== 200) return answer.status;
    return answer.text.includes(code) ? "yes" : "no";
  };
  const channel = await shows(`public/channels/${me.channel}/playlists`);
  const address = link || channel === "yes" ? code : list.id.replaceAll("-", "");
  const page = await w.call(`GET ${PUBLIC}/${address}`, who);
  const own = [await shows("me/playlists"), (await w.call(`GET ${list.path}/items`, who)).status];
  const search = await shows("public/search?q=Rainy%20days&language=hi");
  const home = await shows("public/home?language=hi");
  return { bytes: page.text, found: [page.status, channel, ...own, search, home] };
}

test("VD-513.02 three states, four readers, six places: every answer is the table's, and private and unknown are the same 404", async () => {
  const [me, second] = [await w.named(), await w.named()];
  const [show = ""] = ids(await shelf(w, creator, [1, 1]));
  const list = await playlist(w, me, { title: "Rainy days", visibility: "private" });
  await w.call(`PUT ${list.path}/items/${show}`, me);
  /** @type {Map<string, Reader>} */
  const readers = new Map([
    ["owner", { who: me, link: true }],
    ["second", { who: second, link: false }],
    ["guest", { who: null, link: false }],
    ["holder", { who: null, link: true }],
  ]);
  const unknown = (await w.call(`GET ${PUBLIC}/${"0".repeat(32)}`)).text;
  for (const visibility of ["private", "unlisted", "public"]) {
    const code = await turn(w, me, [list, visibility]);
    await forgotten();
    const pages = new Set([unknown]);
    for (const [, name, expected] of TABLE.filter(([state]) => state === visibility)) {
      const { bytes, found } = await answers(readers.get(name) ?? assert.fail(), {
        me,
        list,
        code,
      });
      assert.deepEqual(found.slice(0, expected.length), expected, `${visibility}: ${name}`);
      pages.add(bytes);
    }
    // One page for everybody who may read it, and the bytes of an unknown list for everybody else.
    assert.equal(pages.size, visibility === "private" ? 1 : 2);
  }
});

test("VD-513.11 a public list shows the name of its owner's comments and nothing else of him, and is 404 once his account is closed", async () => {
  const me = await w.named();
  const number = "+910000098765";
  await w.admin.query("update app.accounts set phone_sealed = $2 where id = $1", [
    me.id,
    `sealed for tests ${number}`,
  ]);
  const [show = assert.fail()] = await shelf(w, creator, [1, 1]);
  const list = await playlist(w, me, { title: "Rainy days", visibility: "public" });
  await w.call(`PUT ${list.path}/items/${show.drama}`, me);
  const episode = show.episodes[0] ?? "";
  await w.comment(me, episode, "Loved this one");
  const said = items((await w.call(`GET /api/v1/public/episodes/${episode}/comments`)).body)[0];
  const edge = new PageEdge(w.api.url, Date.now);
  const path = `${PUBLIC}/${list.code}`;
  const listed = `/api/v1/public/channels/${me.channel}/playlists`;
  const page = JSON.parse((await edge.get(path)).text);
  assert.deepEqual(at(page, "by"), {
    id: me.channel,
    handle: me.handle,
    name: word(said ?? null, "by", "name"),
  });
  const texts = [
    (await w.call(`GET ${path}`)).text,
    (await edge.get(path)).text,
    (await edge.get(listed)).text,
  ];
  for (const text of texts)
    for (const secret of [me.id, me.session, number.slice(3), "sealed"])
      assert.ok(!text.includes(secret), secret);

  await w.as(me, "select app.delete_account($1)", [randomUUID()]);
  await forgotten();
  assert.equal((await w.call(`GET ${path}`)).status, 404);
  assert.deepEqual(items((await w.call(`GET ${listed}`)).body), []);
});
