// VD-506.01 as the person sees it: the row "continue watching", a drama's progress and my list after the sign-in.
import assert from "node:assert/strict";
import { test } from "node:test";
import { creator } from "../../../db/test/beacon-lab.ts";
import { join, watch } from "../../../db/test/join-lab.ts";
import { api } from "../../../db/test/viewer-lab.ts";
import { ask, HOUR, newAccount, newDrama, read, uuid } from "../../../db/test/drama-lab.ts";

/** @typedef {import("@tribe/fixtures").SeededAccount} Account */
/** @typedef {{ id: string, episodes: { id: string }[] }} Drama */
/** @type {Drama[]} */
const shelf = [];
for (let i = 0; i < 50; i++) shelf.push(await newDrama(creator.id, { released: 2 }));

/** Every card of the row: the drama, the episode and the place. @param {Account} who @returns {Promise<unknown[]>} */
async function row(who) {
  const cards = [];
  for (let next = ""; ;) {
    const page = await read(await ask(api, `GET /api/v1/me/continue${next}`, { who }));
    cards.push(...page.items);
    if (page.next === null) break;
    next = `?before=${String(page.next)}`;
  }
  return cards.map(({ drama, episode }) => [drama.id, episode.number, episode.position_ms]);
}

test("VD-506.01 50 dramas begun on both sides: one card for each at the later place, and a second join changes nothing", async () => {
  const [who, guest] = [await newAccount(), uuid()];
  /** In every second drama the guest was the later one. @param {number} i @param {boolean} theirs */
  const place = (i, theirs) => ({
    position: theirs ? 40_000 + i : 50_000 + i,
    finished: false,
    at: Date.now() - HOUR - 2000 * i - ((i % 2 === 0) === theirs ? 0 : 1000),
  });
  let text = "";
  for (let from = 0; from < 50; from += 10) {
    const some = shelf
      .slice(from, from + 10)
      .map((drama, i) => ({ id: drama.episodes[0]?.id, i: from + i }));
    const side = (/** @type {boolean} */ theirs) =>
      Object.fromEntries(some.map(({ id, i }) => [id, place(i, theirs)]));
    text = await watch(guest, side(true));
    await watch(who.id, side(false), true);
  }
  const list = shelf.map(({ id }) => ({ drama: id, at: Date.now() }));
  const later = shelf.map(({ id }, i) => [id, 1, i % 2 === 0 ? 40_000 + i : 50_000 + i]);
  for (const moved of [50, 0]) {
    assert.deepEqual(await join(who, text, list), { moved, listed: 50, state: "joined" });
    assert.deepEqual(await row(who), later);
    const saved = await read(await ask(api, "GET /api/v1/me/list", { who }));
    assert.deepEqual(
      saved.items.map((/** @type {any} */ x) => x.drama_id),
      shelf.map((drama) => drama.id),
    );
  }
});

test("VD-506.01 a guest with 12 dramas joins twice in a row: progress and my list equal what the phone holds", async () => {
  const [who, guest] = [await newAccount(), uuid()];
  const twelve = shelf.slice(0, 12);
  const phone = twelve.flatMap(({ id, episodes }, i) =>
    episodes.slice(0, 1 + (i % 2)).map((episode, n) => ({
      drama: id,
      episode: episode.id,
      place: {
        position: 1000 * i + n,
        finished: n === 0 && i % 2 === 1,
        at: Date.now() - HOUR + i * 1000 + n,
      },
    })),
  );
  const text = await watch(guest, Object.fromEntries(phone.map((x) => [x.episode, x.place])));
  const list = twelve.map(({ id }, i) => ({ drama: id, at: Date.now() - i * HOUR })).toReversed();
  for (const moved of [18, 0]) {
    assert.deepEqual(await join(who, text, list), { moved, listed: 12, state: "joined" });
    for (const { id } of twelve) {
      const { episodes, last } = await read(
        await ask(api, `GET /api/v1/viewer/progress?drama=${id}`, { who }),
      );
      const kept = phone.filter((x) => x.drama === id);
      assert.deepEqual(
        episodes.map((/** @type {any} */ x) => [x.id, x.position_ms, x.finished]),
        kept.map((x) => [x.episode, x.place.position, x.place.finished]),
      );
      assert.equal(last, kept.at(-1)?.episode);
    }
    const saved = await read(await ask(api, "GET /api/v1/me/list", { who }));
    assert.deepEqual(
      saved.items.map((/** @type {any} */ x) => x.drama_id),
      list.map((x) => x.drama),
    );
  }
});
