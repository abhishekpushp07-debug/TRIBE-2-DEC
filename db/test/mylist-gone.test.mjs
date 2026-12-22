// VD-512.07, VD-512.08, VD-512.10: a drama that went away is a line with one fixed reason in every list, and comes back whole;
// who was given access keeps it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as policy from "@tribe/policy";
import { EDGE, LIST, files, ids, order, playlist, save, shelf, whole } from "./lists-kit.ts";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;

before(async () => {
  w = await World.open("mylistgone", "app.playlists", EDGE);
});
after(() => w.close());

/** One released drama of a creator of its own, with files. @param {number} [episodes] */
async function show(episodes = 6) {
  const creator = await w.named();
  const [made = assert.fail()] = await shelf(w, creator, [1, episodes]);
  await files(w, [made.drama]);
  return { ...made, creator };
}
/** The one card of a drama in a list. @param {Person} who @param {string} path @param {string} drama */
async function cardIn(who, path, drama) {
  const { cards } = await whole(w, who, path);
  const [card, more] = cards.filter((one) => at(one, "drama_id") === drama);
  assert.ok(card !== undefined && more === undefined, "one card");
  return card;
}
/** Nothing of the drama but its id. @param {string} drama @param {string} reason */
const bare = (drama, reason) => ({
  item_id: drama,
  drama_id: drama,
  episode: null,
  gone: reason,
  access_kept: false,
  title: null,
  language: null,
  rating: null,
  completed: null,
  channel_id: null,
  channel: null,
  cover: null,
});
/** @param {string} change @param {string} id */
const platform = (change, id) =>
  w.work((c) => c.query(`update app.dramas set ${change} where id = $1`, [id]));

test("VD-512.07 a withdrawn drama is a reason code without title, cover or address, leaves when asked and comes back whole", async () => {
  const me = await w.person();
  const [one, two] = [await show(), await show()];
  await save(w, me, [one.drama, two.drama]);
  const shown = await cardIn(me, LIST, one.drama);
  assert.partialDeepStrictEqual(shown, { gone: null, title: "Secret title 1", rating: "U" });
  const picture = (/** @type {import("./social-world.ts").Json} */ card) =>
    word(card, "cover", "play", "base").split("/").slice(0, -2).join("/");
  assert.equal(picture(shown), `${EDGE.EDGE_BASE_URL}/c/${one.drama}`);
  for (const { drama, creator } of [one, two])
    await w.as(creator, "update app.dramas set state = 'hidden' where id = $1", [drama]);
  const list = await w.call(`GET ${LIST}`, me);
  assert.deepEqual(
    items(list.body),
    [two, one].map(({ drama }) => ({ ...bare(drama, "unavailable"), new: false })),
  );
  for (const secret of ["Secret", "/c/", "http", "Viewer", one.creator.id, one.creator.channel])
    assert.ok(!list.text.includes(secret), secret);

  assert.equal((await w.call(`DELETE /api/v1/me/dramas/${two.drama}/save`, me)).status, 200);
  await w.as(one.creator, "update app.dramas set state = 'published' where id = $1", [one.drama]);
  const { cards } = await whole(w, me, LIST);
  assert.equal(cards.length, 1, "the other is off");
  // The files have a new folder since: whoever kept the old address of the picture has nothing (VD-215).
  assert.equal(picture(cards[0] ?? null), picture(shown));
  const words = (/** @type {object} */ card) => ({ ...card, cover: null });
  assert.deepEqual(
    cards.map((card) => words(Object(card))),
    [words(Object(shown))],
  );
});

test("VD-512.07 all that went away leaves in one call, and Undo brings it back to its places", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const creator = await w.named();
  const all = ids(await shelf(w, creator, [6, 1]));
  for (const who of [me, other]) await save(w, who, all);
  const [a = "", b = "", ...rest] = all;
  for (const id of [a, b]) await platform("state = 'removed'", id);
  const before = await whole(w, me, LIST);
  const clear = () => w.call(`POST ${LIST}/clear`, me, { what: "gone" });
  assert.deepEqual((await clear()).body, { undo: 2 });
  assert.deepEqual(await order(w, me), rest.toReversed());
  assert.deepEqual((await w.call(`POST ${LIST}/undo`, me)).body, { back: 2 });
  assert.deepEqual(await whole(w, me, LIST), before);
  assert.equal((await order(w, other)).length, 6);
});

/** Ruling 20 and 43: the reasons, what gives each, and its sentence in both languages. @type {Record<string, { leave: (id: string, channel: string) => Promise<unknown>, en: string, hi: string }>} */
const REASONS = {
  creator: {
    leave: (_, channel) =>
      w.work((c) => c.query("update app.channels set state = 'closed' where id = $1", [channel])),
    en: "The creator has taken this drama back.",
    hi: "क्रिएटर ने यह ड्रामा वापस ले लिया है।",
  },
  rules: {
    leave: (id) => platform("state = 'removed'", id),
    en: "This drama broke our rules.",
    hi: "यह ड्रामा हमारे नियमों के ख़िलाफ़ था।",
  },
  legal: {
    leave: (id) => platform("state = 'removed', by_law = true", id),
    en: "This drama was removed for a legal reason.",
    hi: "यह ड्रामा कानूनी कारण से हटाया गया है।",
  },
  unavailable: {
    leave: (id) => platform("held = true", id),
    en: "This drama is not available right now.",
    hi: "यह ड्रामा अभी उपलब्ध नहीं है।",
  },
};

test("VD-512.08 my list, a playlist and the old link give the same fixed word, with one sentence in each language", async () => {
  const table = Object.entries(REASONS).map(([reason, { en, hi }]) => [reason, { en, hi }]);
  assert.deepEqual(Object.fromEntries(table), policy.GONE_REASONS);
  const me = await w.person();
  const mine = await playlist(w, me, { title: "Mine", visibility: "private" });
  for (const [reason, { leave }] of Object.entries(REASONS)) {
    const { drama, creator } = await show(1);
    await save(w, me, [drama]);
    assert.equal((await w.call(`PUT ${mine.path}/items/${drama}`, me)).status, 200);
    await leave(drama, creator.channel);
    const cards = [await cardIn(me, LIST, drama), await cardIn(me, `${mine.path}/items`, drama)];
    for (const card of cards) assert.partialDeepStrictEqual(card, bare(drama, reason));
    const link = await w.call(`GET /api/v1/public/dramas/${drama}`);
    assert.deepEqual([link.status, at(link.body, "reason")], [410, reason]);
    for (const text of [JSON.stringify(cards), link.text])
      for (const secret of ["Secret", "/c/", "Viewer", creator.id, creator.channel, creator.handle])
        assert.ok(!text.includes(secret), `${reason}: ${secret}`);
  }
});

/** @param {Person} who @param {string} drama @param {string} until */
const grant = (who, drama, until) =>
  w.admin.query(
    `insert into app.grants (account_id, drama_id, source, source_key, valid_until) values ($1, $2, 'promo', gen_random_uuid()::text, ${until})`,
    [who.id, drama],
  );
/** The reason, and whether access is said to be kept. @param {Person} who @param {string} path @param {string} drama */
const kept = async (who, path, drama) => {
  const card = await cardIn(who, path, drama);
  return [at(card, "gone"), at(card, "access_kept")];
};

test("VD-512.10 who was given access reads that it is kept while the drama is away, and plays the locked episode after the restore without a new grant", async () => {
  const [holder, other] = [await w.person(), await w.person()];
  const { drama } = await show();
  await grant(holder, drama, "null");
  const mine = await playlist(w, holder, { title: "Mine", visibility: "private" });
  await w.call(`PUT ${mine.path}/items/${drama}`, holder);
  for (const who of [holder, other]) await save(w, who, [drama]);
  /** The number of the sixth episode when a fresh pass opens it. */
  const plays = async () => {
    const pass = await w.call(`POST /api/v1/dramas/${drama}/pass`, holder, {});
    return pass.status === 200 ? at(pass.body, "episodes", 5, "number") : pass.status;
  };
  assert.equal(await plays(), 6);
  for (const [away, back, reason] of [
    ["state = 'removed'", "state = 'published'", "rules"],
    ["held = true", "held = false", "unavailable"],
  ]) {
    assert.deepEqual(await kept(holder, LIST, drama), [null, false]);
    await platform(away ?? "", drama);
    for (const path of [LIST, `${mine.path}/items`])
      assert.deepEqual(await kept(holder, path, drama), [reason, true]);
    assert.deepEqual(await kept(other, LIST, drama), [reason, false], "nobody gave him any");
    assert.notEqual(await plays(), 6);
    await platform(back ?? "", drama);
    assert.equal(await plays(), 6);
  }
  const grants = "select count(*) n from app.grants where drama_id = $1";
  assert.equal(await w.count(grants, [drama]), 1);
});

test("VD-512.10 access that ended or was taken back is not called kept, and the sentence says where to ask in both languages", async () => {
  const [ended, taken] = [await w.person(), await w.person()];
  const { drama } = await show();
  await grant(ended, drama, "now() - interval '1 minute'");
  await grant(taken, drama, "null");
  await w.admin.query("update app.grants set revoked_at = now() where account_id = $1", [taken.id]);
  for (const who of [ended, taken]) await save(w, who, [drama]);
  await platform("held = true", drama);
  for (const who of [ended, taken])
    assert.deepEqual(await kept(who, LIST, drama), ["unavailable", false]);
  assert.match(policy.ACCESS_KEPT.en, /^Your access is kept\..+ Ask us under Help\.$/u);
  assert.match(policy.ACCESS_KEPT.hi, /^आपकी पहुँच बनी हुई है।.+ मदद में जाकर हमसे पूछें।$/u);
});
