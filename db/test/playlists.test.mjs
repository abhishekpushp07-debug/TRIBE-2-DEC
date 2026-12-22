// VD-513.01, .06, .07 and .11: a person makes, names, describes, fills, reorders and deletes his playlists. A list that others
// can read has clean words and his public name on it, and nothing else of him.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import words from "../../packages/contracts/words/problems.json" with { type: "json" };
import { EDGE, LIST, closed, files, ids, playlist, save, shelf, whole } from "./lists-kit.ts";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
/** @type {Person} */
let creator;
const MINE = "/api/v1/me/playlists";

before(async () => {
  w = await World.open("playlists", "app.playlists", EDGE);
  creator = await w.person();
});
after(() => w.close());

/** @param {Person} who */
const library = async (who) => items((await w.call(`GET ${MINE}`, who)).body);
/** @param {Person} who @param {string} path */
const entries = async (who, path) =>
  (await whole(w, who, `${path}/items`)).cards.map((card) => at(card, "item_id"));

test("VD-513.01 a playlist of dramas and episodes is made, named, described and reordered", async () => {
  const me = await w.person();
  const shows = await shelf(w, creator, [3, 8]);
  await files(w, ids(shows));
  const [a = "", b = "", c = ""] = ids(shows);
  const seventh = shows[1]?.episodes[6] ?? "";
  const list = await playlist(w, me, { title: "Family nights", visibility: "private" });
  const words = { title: "Sundays", description: "For the whole house", visibility: "private" };
  const named = await w.call(`PUT ${list.path}`, me, words);
  assert.partialDeepStrictEqual(named.body, { id: list.id, ...words });
  for (const item of [a, seventh, c])
    assert.equal((await w.call(`PUT ${list.path}/items/${item}`, me)).status, 200);
  assert.partialDeepStrictEqual(await library(me), [{ id: list.id, ...words, size: 3 }]);
  const { head, cards } = await whole(w, me, `${list.path}/items`);
  assert.partialDeepStrictEqual(head, { ...words, size: 3, away: 0, duration_ms: 17 * 90_000 });
  assert.partialDeepStrictEqual(cards, [
    { item_id: a, drama_id: a, episode: null, title: "Secret title 1", gone: null },
    {
      item_id: seventh,
      drama_id: b,
      episode: { id: seventh, number: 7, title: "Secret part 7", free: false },
      title: "Secret title 2",
      gone: null,
    },
    { item_id: c, episode: null },
  ]);
  assert.ok(!JSON.stringify(cards).includes(".m3u8"), "no address of a video");

  const place = `PUT ${list.path}/items/${c}/place ${Number(at(head, "revision"))}`;
  assert.equal((await w.call(place, me, { after: null })).status, 200);
  assert.deepEqual(await entries(me, list.path), [c, a, seventh]);
  await w.call(`PUT ${list.path}/items/${a}`, me);
  assert.deepEqual(await entries(me, list.path), [c, a, seventh], "a repeat adds nothing");
});

test("VD-513.01 taking an item out and deleting a list leaves the dramas, the likes and My List as they were", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const [a = "", b = ""] = ids(await shelf(w, creator, [2, 1]));
  await save(w, me, [a, b]);
  await w.call(`PUT /api/v1/me/dramas/${a}/like`, me);
  const marks = async () =>
    (
      await w.admin.query(
        "select * from app.marks where account_id = $1 order by kind, target_id",
        [me.id],
      )
    ).rows;
  const dramas = async () =>
    (await w.admin.query("select * from app.dramas where id = any ($1) order by id", [[a, b]]))
      .rows;
  const before = [await marks(), await dramas(), await whole(w, me, LIST)];
  const list = await playlist(w, me, { title: "Family nights", visibility: "private" });
  for (const item of [a, b]) await w.call(`PUT ${list.path}/items/${item}`, me);
  assert.equal((await w.call(`DELETE ${list.path}/items/${a}`, me)).status, 200);
  assert.deepEqual(await entries(me, list.path), [b]);
  assert.equal((await w.call(`DELETE ${list.path}`, me)).status, 200);
  assert.deepEqual([await library(me), await library(other)], [[], []]);
  const left = "select count(*) n from app.playlist_items where playlist_id = $1";
  assert.equal(await w.count(left, [list.id]), 0);
  assert.equal((await w.call(`PUT ${list.path}/items/${a}`, me)).status, 404);
  assert.deepEqual([await marks(), await dramas(), await whole(w, me, LIST)], before);
});

test("VD-513.01 nobody else reads, fills, moves, renames or deletes my list, and it takes only what everyone can see", async () => {
  const [me, other] = [await w.person(), await w.named()];
  const [show = assert.fail(), hidden = assert.fail()] = await shelf(w, creator, [2, 2]);
  const [episode = ""] = hidden.episodes;
  await w.admin.query("update app.episodes set state = 'hidden' where id = $1", [episode]);
  const list = await playlist(w, me, { title: "Mine", visibility: "private" });
  const item = `${list.path}/items/${show.drama}`;
  for (const unknown of [episode, randomUUID(), list.id])
    assert.equal((await w.call(`PUT ${list.path}/items/${unknown}`, me)).status, 404);
  assert.equal((await w.call(`PUT ${item}`, me)).status, 200);
  /** @type {[string, unknown?][]} */
  const calls = [
    [`GET ${list.path}/items`],
    [`PUT ${list.path}/items/${hidden.drama}`],
    [`PUT ${item}/place 3`, { after: null }],
    [`DELETE ${item}`],
    [`PUT ${list.path}`, { title: "Theirs", visibility: "public" }],
    [`DELETE ${list.path}`],
  ];
  for (const [route, body] of calls)
    assert.equal((await w.call(route, other, body)).status, 404, route);
  assert.deepEqual(await entries(me, list.path), [show.drama]);
  assert.partialDeepStrictEqual(await library(me), [{ title: "Mine", visibility: "private" }]);
  for (const body of [
    { title: "", visibility: "private" },
    { title: "x".repeat(101), visibility: "private" },
    { title: "x", description: "x".repeat(1001), visibility: "private" },
    { title: "x", visibility: "secret" },
  ])
    assert.equal((await w.call(`PUT ${list.path}`, me, body)).status, 400);
  assert.equal((await w.call(`GET ${list.path}/items?after=3`, me)).status, 400);
  for (const call of calls) await closed(w, me, call);
});

test("VD-513.01 VD-513.07 item 501 and list 201 are refused with a sentence, also when two requests race", async () => {
  const me = await w.person();
  const [a = "", b = ""] = ids(await shelf(w, creator, [2, 1]));
  const list = await playlist(w, me, { title: "Big", visibility: "private" });
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    "insert into app.playlist_items (playlist_id, drama_id, position) select $1, gen_random_uuid(), n from generate_series(1, 499) n",
    [list.id],
  );
  await w.admin.query(
    "insert into app.playlists (id, owner_id, title) select gen_random_uuid(), $1, 'x' from generate_series(1, 198)",
    [me.id],
  );
  await w.admin.query("set session_replication_role = origin");
  const body = { title: "One more", visibility: "private" };
  for (const routes of [
    [a, b].map((id) => `PUT ${list.path}/items/${id}`),
    [randomUUID(), randomUUID()].map((id) => `PUT ${MINE}/${id}`),
  ]) {
    const sent = routes[0]?.includes("items") === true ? undefined : body;
    const raced = await Promise.all(routes.map((route) => w.call(route, me, sent)));
    const [good, full] = raced.toSorted((x, y) => x.status - y.status);
    assert.equal(good?.status, 200);
    assert.partialDeepStrictEqual(full?.body, {
      status: 409,
      code: "LIST_LIMIT",
      title: "This list is full",
    });
  }
  const size = "select count(*) n from app.playlist_items where playlist_id = $1";
  assert.equal(await w.count(size, [list.id]), 500);
  assert.equal((await library(me)).length, 200);
});

test("VD-513.06 only a clean name and a clean description become public; a caught one keeps the list private", async () => {
  const me = await w.named();
  const list = await playlist(w, me, { title: "Family nights", visibility: "private" });
  const open = `GET /api/v1/public/playlists/${list.code}`;
  const bad = {
    abusive: "All about the kutta next door",
    disguised: "Tu k a m i n a",
    link: "best at movies-hub.xyz",
  };
  for (const [kind, text] of Object.entries(bad))
    for (const field of ["title", "description"])
      for (const visibility of ["public", "unlisted"]) {
        const clean = { title: "Family nights", description: "", [field]: text };
        const refused = await w.call(`PUT ${list.path}`, me, { ...clean, visibility });
        assert.partialDeepStrictEqual(
          refused.body,
          { status: 409, code: "TEXT_REFUSED", title: "Please choose other words" },
          `${kind} ${field}`,
        );
        assert.doesNotMatch(refused.text, /kut|kamina|k a m|movies|hub/iu, "the word is not named");
        assert.equal((await w.call(open)).status, 404);
        const kept = await w.call(`PUT ${list.path}`, me, { ...clean, visibility: "private" });
        assert.equal(kept.status, 200, "for himself he may call it what he likes");
      }
  assert.partialDeepStrictEqual(await library(me), [{ visibility: "private" }]);
  const clean = { title: "Family nights", description: "Good for Sundays", visibility: "public" };
  assert.equal((await w.call(`PUT ${list.path}`, me, clean)).status, 200);
  assert.equal((await library(me)).length, 1);
});

test("VD-513.07 a guest is told to sign in; public list 21 of one day is refused with a sentence, and the next day works", async () => {
  const [me, other] = [await w.named(), await w.named()];
  const body = { title: "Good ones", visibility: "public" };
  const made = (/** @type {Person | null} */ who, visibility = "public") =>
    w.call(`PUT ${MINE}/${randomUUID()}`, who, { ...body, visibility });
  assert.partialDeepStrictEqual((await made(null)).body, {
    status: 401,
    code: "NOT_AUTHENTICATED",
  });
  const first = await playlist(w, me, body);
  for (let n = 1; n < 20; n += 1) assert.equal((await made(me)).status, 200);
  const refused = await made(me);
  assert.partialDeepStrictEqual(refused.body, {
    status: 429,
    code: "LIST_DAY_LIMIT",
    title: "You made 20 public lists today; you can make more tomorrow",
  });
  assert.equal((await library(me)).length, 20, "the refused one is not there");
  assert.equal((await w.call(`PUT ${first.path}`, me, { ...body, title: "New" })).status, 200);
  assert.equal((await w.call(`DELETE ${first.path}`, me)).status, 200);
  assert.equal((await made(me)).status, 429, "a deleted list still counts");
  for (const visibility of ["private", "unlisted"])
    assert.equal((await made(me, visibility)).status, 200, visibility);
  assert.equal((await made(other)).status, 200, "each person has his own day");
  await w.admin.query("update app.list_days set day = day - 1 where account_id = $1", [me.id]);
  assert.equal((await made(me)).status, 200, "the next day");
});

test("VD-513.11 the public name is asked for once, before the first list that others can read", async () => {
  const me = await w.person();
  const list = await playlist(w, me, { title: "Good ones", visibility: "private" });
  const open = (/** @type {string} */ visibility, path = list.path) =>
    w.call(`PUT ${path}`, me, { title: "Good ones", visibility });
  for (const visibility of ["public", "unlisted"])
    assert.partialDeepStrictEqual((await open(visibility)).body, {
      status: 409,
      code: "NAME_NEEDED",
    });
  assert.partialDeepStrictEqual(await library(me), [{ visibility: "private" }]);
  const channel = word(
    (
      await w.as(me, "insert into app.channels (owner_id, name) values ($1, 'Asha') returning id", [
        me.id,
      ])
    )[0] ?? null,
    "id",
  );
  await w.as(me, "insert into app.handles (handle, channel_id) values ('asha_reads', $1)", [
    channel,
  ]);
  assert.equal((await open("public")).status, 200);
  assert.equal((await open("unlisted", `${MINE}/${randomUUID()}`)).status, 200, "never again");
  await w.work((c) =>
    c.query("update app.channels set state = 'suspended' where id = $1", [channel]),
  );
  assert.equal(
    at((await open("public", `${MINE}/${randomUUID()}`)).body, "code"),
    "CHANNEL_SUSPENDED",
  );
});

test("VD-513.01 VD-513.06 VD-513.07 the app has one plain sentence in English and in Hindi for each refusal of a list", () => {
  const { LIST_LIMIT, LIST_DAY_LIMIT, TEXT_REFUSED, NAME_NEEDED } = words.codes;
  assert.deepEqual(LIST_LIMIT, {
    en: "This list is full. Remove something from it, then try again.",
    hi: "यह सूची भर गई है। इसमें से कुछ हटाएँ, फिर कोशिश करें।",
  });
  assert.deepEqual(LIST_DAY_LIMIT, {
    en: "You made 20 lists for everyone today. Keep this one private, or try again tomorrow.",
    hi: "आज आप सबको दिखने वाली 20 सूचियाँ बना चुके हैं। इसे अभी निजी रखें, या कल फिर कोशिश करें।",
  });
  assert.deepEqual(TEXT_REFUSED, {
    en: "Some of these words can’t be used here. Write it in other words.",
    hi: "इनमें से कुछ शब्द यहाँ नहीं लिखे जा सकते। इसे दूसरे शब्दों में लिखें।",
  });
  assert.match(NAME_NEEDED.en, /public name/u);
  assert.match(NAME_NEEDED.hi, /नाम/u);
});
