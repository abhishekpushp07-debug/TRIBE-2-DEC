// VD-513.04: two phones reorder one list at once. It ends in one order, nothing is lost or doubled, and the slower phone is told.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { ids, phone, playlist, random, shelf, whole } from "./lists-kit.ts";
import { at, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
/** @type {Person} */
let creator;

before(async () => {
  w = await World.open("playlistrace", "app.playlists");
  creator = await w.person();
});
after(() => w.close());

/** A private list with so many dramas in it. @param {number} count */
async function filled(count) {
  const me = await w.person();
  const list = await playlist(w, me, { title: "Ours", visibility: "private" });
  const model = ids(await shelf(w, creator, [count, 1]));
  for (const id of model) await w.call(`PUT ${list.path}/items/${id}`, me);
  return { me, path: `${list.path}/items`, model };
}
/** @param {Person} who @param {string} path */
async function read(who, path) {
  const { head, cards } = await whole(w, who, path);
  return {
    revision: Number(at(head, "revision")),
    order: cards.map((card) => at(card, "item_id")),
  };
}

test("VD-513.04 1,000 moves from two phones on 100 items: 100 different places, none lost, none doubled, and a stale one is a 412", async (t) => {
  const { me, path, model } = await filled(100);
  /** What each accepted move did, by the revision it made. @type {Map<number, { moved: string, after: string | null }>} */
  const accepted = new Map();
  let told = 0;
  /** @param {Person} who */
  const client = async (who) => {
    let { revision } = await read(who, path);
    for (let done = 0; done < 500;) {
      const [moved = "", behind = ""] = [model[random(100)], model[random(100)]];
      if (moved === behind) continue;
      const move = { moved, after: done % 10 === 0 ? null : behind };
      const answer = await w.call(`PUT ${path}/${moved}/place ${revision}`, who, {
        after: move.after,
      });
      if (answer.status === 412) {
        assert.equal(at(answer.body, "code"), "REVISION_CHANGED");
        told += 1;
        revision = Number(at((await w.call(`GET ${path}`, who)).body, "revision"));
        continue;
      }
      assert.equal(answer.status, 200, answer.text);
      revision = Number(at(answer.body, "revision"));
      assert.ok(!accepted.has(revision), "one move for each revision");
      accepted.set(revision, move);
      done += 1;
    }
  };
  const phones = [me, await phone(w, me)];
  await Promise.all(phones.map(client));
  t.diagnostic(`1,000 moves went through, ${told} came too late and were told`);
  assert.equal(accepted.size, 1000);
  assert.ok(told > 0);
  for (const [, { moved, after: behind }] of [...accepted].toSorted(([a], [b]) => a - b)) {
    model.splice(model.indexOf(moved), 1);
    model.splice(behind === null ? 0 : model.indexOf(behind) + 1, 0, moved);
  }
  for (const who of phones) assert.deepEqual((await read(who, path)).order, model);
  const places =
    "select count(distinct i.position) n from app.playlist_items i join app.playlists p on p.id = i.playlist_id where p.owner_id = $1";
  assert.equal(await w.count(places, [me.id]), 100);
});

test("VD-513.04 a move needs the revision that was read; any change of the list makes a new one, and a refused move changes nothing", async () => {
  const { me, path, model } = await filled(4);
  const [a = "", b = "", c = "", d = ""] = model;
  const start = await read(me, path);
  const move = (/** @type {number | string} */ revision, /** @type {string | null} */ behind) =>
    w.call(`PUT ${path}/${d}/place ${revision}`.trim(), me, { after: behind });
  assert.equal(at((await move("", null)).body, "code"), "PRECONDITION_REQUIRED");
  assert.equal((await w.call(`DELETE ${path}/${b}`, me)).status, 200);
  const stale = await move(start.revision, a);
  assert.deepEqual([stale.status, at(stale.body, "code")], [412, "REVISION_CHANGED"]);
  const now = await read(me, path);
  assert.deepEqual(now.order, [a, c, d]);
  assert.equal((await move(now.revision, b)).status, 404, "behind one that is not there");
  assert.deepEqual(await read(me, path), now, "a refused move changes nothing");
  const done = await move(now.revision, a);
  assert.deepEqual([done.status, at(done.body, "revision")], [200, now.revision + 1]);
  assert.deepEqual((await read(me, path)).order, [a, d, c]);
});
