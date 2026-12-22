// VD-510.06: the episodes I like, the newest like on top, for me alone; what went away is a card that says why.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { story, whole } from "./numbers-lab.ts";
import { at, items, word, World } from "./social-world.ts";

const LIKES = "/api/v1/me/likes";
/** @type {World} */
let w;
before(async () => {
  w = await World.open("likeslist", "app.marks");
});
after(async () => {
  await w.close();
});
/** The ids of the whole list of somebody. @param {import("./social-world.ts").Person} who */
const listed = async (who) => (await whole(w, LIKES, who)).map((card) => at(card, "id"));

test("VD-510.06 my liked list: 300 likes, newest first, page after page, only mine, and a gone card for what went", async () => {
  const [me, other, writer] = [await w.person(), await w.person(), await w.named()];
  const creator = await w.person();
  const [first, second] = [await w.drama(creator, 200), await story(w, 100)];
  const all = [...first.episodes, ...second.episodes].toSorted(() => Math.random() - 0.5);
  // A second between one like and the next. A drama and a comment are liked too and are no episodes.
  await w.admin.query(
    `insert into app.marks (account_id, target_id, kind, created_at)
       select $1, id, 'like', now() - make_interval(secs => 400 - n) from unnest($2::uuid[]) with ordinality x(id, n)`,
    [me.id, all],
  );
  await w.call(`PUT /api/v1/me/dramas/${first.id}/like`, me);
  const said = await w.said(writer, second.episode, "well played");
  await w.call(`PUT /api/v1/me/comments/${said}/like`, me);
  assert.deepEqual(await listed(me), all.toReversed());
  for (const reader of [other, creator]) assert.deepEqual(await listed(reader), []);

  // Taken back and given again it stands on top.
  const [oldest = ""] = all;
  for (const verb of ["DELETE", "PUT"])
    await w.call(`${verb} /api/v1/me/episodes/${oldest}/like`, me);
  assert.equal((await listed(me))[0], oldest);
  // Likes of the same moment stand on both sides of a page's end: none is lost, none comes twice.
  await w.admin.query("update app.marks set created_at = now() where account_id = $1", [me.id]);
  assert.deepEqual((await listed(me)).toSorted(), all.toSorted());

  assert.equal((await w.call(`GET ${LIKES}`)).status, 401);
  assert.equal((await w.call(`GET ${LIKES}?after=made-up`, me)).status, 400);
});

test("VD-510.06 a liked episode that went away says why, once more, and never what it was", async () => {
  const me = await w.person();
  const names = ["removed", "held", "one episode held", "stays"];
  /** @type {Map<string, { name: string, id: string }>} */
  const dramas = new Map();
  for (const name of names) {
    const drama = await story(w);
    await w.call(`PUT /api/v1/me/episodes/${drama.episode}/like`, me);
    dramas.set(drama.episode, { name, id: drama.id });
  }
  const [removed, held, partly] = [...dramas.values()].map(({ id }) => id);
  await w.admin.query("update app.dramas set state = 'removed' where id = $1", [removed]);
  await w.admin.query("update app.dramas set held = true where id = $1", [held]);
  await w.admin.query("update app.episodes set held = true where drama_id = $1", [partly]);
  const read = async () => {
    const list = await w.call(`GET ${LIKES}`, me);
    const cards = items(list.body).map((card) => [
      dramas.get(word(card, "id"))?.name,
      at(card, "gone"),
      at(card, "title"),
      at(card, "number"),
    ]);
    return cards.toReversed();
  };
  const away = [
    ["removed", "rules", null, null],
    ["held", "unavailable", null, null],
    ["one episode held", "unavailable", null, null],
    ["stays", null, "Secret title", 1],
  ];
  assert.deepEqual(await read(), away, "no title and no number of what went");
  await w.admin.query("update app.dramas set held = false where id = $1", [held]);
  assert.deepEqual(
    await read(),
    away.with(1, ["held", null, "Secret title", 1]),
    "it comes back whole",
  );
  const [gone = ""] = dramas.keys();
  await w.call(`DELETE /api/v1/me/episodes/${gone}/like`, me);
  assert.deepEqual(await read(), away.with(1, ["held", null, "Secret title", 1]).slice(1));
});
