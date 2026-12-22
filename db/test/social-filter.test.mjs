// VD-516, VD-517: a comment is judged before it shows, held text shows only to its writer, and creators keep order.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
/** @type {typeof import("../../apps/api/src/drama/social/plain.ts")} */
let normal;
/** @type {Person} */
let creator;
/** @type {import("./social-world.ts").Drama} */
let drama;
let ep = "";

before(async () => {
  w = await World.open("socfilt", "app.comments");
  normal = await import("../../apps/api/dist/src/drama/social/plain.js");
  creator = await w.person();
  drama = await w.drama(creator, 1);
  ep = drama.episodes[0] ?? "";
});
after(async () => {
  await w.close();
});

/** @param {Person} me @param {string} text */
const say = (me, text) =>
  w.call(`POST /api/v1/episodes/${ep}/comments`, me, { id: randomUUID(), text });
const page = async () =>
  (await w.call(`GET /api/v1/public/episodes/${ep}/comments?order=newest`)).text;
/** The reason a text is held for, or null. @param {string} text */
async function verdict(text, me = creator) {
  const sent = await say(me, text);
  assert.equal(sent.status, 200, sent.text);
  /** @type {import("pg").QueryResult<{ reason: string | null }>} */
  const row = await w.admin.query("select reason from app.comments where id = $1", [
    at(sent.body, "id"),
  ]);
  return row.rows[0]?.reason ?? null;
}
/** @param {Person} me @param {number} days */
const age = (me, days) =>
  w.admin.query(
    "update app.accounts set created_at = now() - make_interval(days => $2) where id = $1",
    [me.id, days],
  );

test("one word on the list catches its spellings, in Roman and in Devanagari", async () => {
  /** @type {import("pg").QueryResult<{ word: string }>} */
  const seeded = await w.admin.query("select word from app.words where owner_id is null");
  assert.ok(seeded.rows.length >= 10);
  for (const row of seeded.rows)
    assert.equal(normal.plain(row.word), ` ${row.word} `, "stored in normal form");
  const spellings = [
    "Kamina",
    "KAMEENA",
    "kaaaamiiiina",
    "k a m i n a",
    "k.a.m.i.n.a",
    "ka-mina",
    "k@m1na",
    "kаminа",
    "ka\u200bmina",
    "kámina",
    "कमीना",
    "क मी ना",
    "tu kamina hai",
    "ｋａｍｉｎａ",
  ];
  for (const text of spellings) assert.ok(normal.plain(text).includes(" kamina "), text);
  for (const text of ["जान से मार दूंगा", "jaan se maar dunga!"])
    assert.ok(normal.plain(text).includes(" jan se mar dunga "), text);
  for (const text of ["Scunthorpe", "kaminari is a name", "episode 100 was great"]) {
    assert.equal(await verdict(text, await w.person()), null, text);
  }
});

test("held text shows only to its writer, unmarked, until the creator lets it through", async () => {
  const [me, other] = [await w.person(), await w.person()];
  const text = "Tu k a m e e n a hai";
  const sent = await say(me, text);
  const own = await w.call(`GET /api/v1/me/comments?episode=${ep}`, me);
  assert.partialDeepStrictEqual(items(own.body), [{ text }]);
  assert.doesNotMatch(sent.text + own.text, /held|reason|state/iu, "the writer is not told");
  assert.ok(!(await page()).includes(text));
  assert.ok(!(await w.call(`GET /api/v1/me/comments?episode=${ep}`, other)).text.includes(text));
  assert.deepEqual(await w.as(other, "select 1 from app.comments where state = 'held'"), []);
  assert.deepEqual(
    await w.as(other, "select 1 from app.words"),
    [],
    "the word list is not readable",
  );
  assert.equal(
    items((await w.call("GET /api/v1/creator/comments?state=held", other)).body).length,
    0,
  );
  const held = items((await w.call("GET /api/v1/creator/comments?state=held", creator)).body);
  assert.partialDeepStrictEqual(held, [{ text, reason: "WORD" }]);
  const hide = `/api/v1/creator/comments/${word(sent.body, "id")}/hide`;
  assert.equal((await w.call(`DELETE ${hide}`, me)).status, 404, "the writer cannot free it");
  assert.equal((await w.call(`DELETE ${hide}`, creator)).status, 200);
  assert.ok((await page()).includes(text));
});

test("links from young accounts, repeats and an edit into a bad word are held", async () => {
  const [young, old] = [await w.person(), await w.person()];
  await age(old, 8);
  assert.equal(await verdict("Watch free on movies-hub.xyz", young), "LINK");
  assert.equal(await verdict("Full story: https://example.com/a", young), "LINK");
  assert.equal(await verdict("Full story: https://example.com/a", old), null);
  assert.equal(await verdict("So sad.Then happy", young), null);
  assert.equal(await verdict("Subscribe to my page now", old), null);
  assert.equal(await verdict("subscribe  to my PAGE nowww", old), "REPEAT");
  assert.equal(await verdict("Nice!", old), null);
  assert.equal(await verdict("Nice!", old), null, "short praise may repeat");
  const sent = await say(old, "A kind word");
  await w.call(`PATCH /api/v1/me/comments/${word(sent.body, "id")}`, old, { text: "kamina" });
  assert.ok(!(await page()).includes(`"text":"kamina"`));
});

test("10 a minute and 200 a day, also when they arrive together, and deleting does not reset it", async () => {
  const me = await w.person();
  const burst = await Promise.all(Array.from({ length: 12 }, (_, n) => say(me, `Burst ${n}`)));
  assert.equal(burst.filter((r) => r.status === 200).length, 10);
  const refused = burst.find((r) => r.status === 429);
  assert.equal(refused?.headers.get("retry-after"), "60");
  await w.admin.query(
    "update app.comments set created_at = created_at - interval '2 hours', state = 'deleted', body = '', plain = '' where account_id = $1",
    [me.id],
  );
  assert.equal((await say(me, "An hour later")).status, 200);
  await w.admin.query("set session_replication_role = replica");
  await w.admin.query(
    `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, state, created_at)
     select gen_random_uuid(), $1, $2, $3, $4, 'x', 'shown', now() - interval '3 hours' from generate_series(1, 189)`,
    [ep, drama.id, creator.id, me.id],
  );
  await w.admin.query("set session_replication_role = origin");
  assert.equal((await say(me, "Number 201")).status, 429);
});

test("a creator hides, blocks and closes; a blocked viewer still watches and learns nothing", async () => {
  const [pest, fan] = [await w.person(), await w.person()];
  const [first, kind] = [
    await say(pest, "Buy my course today"),
    await say(fan, "Lovely music here"),
  ];
  const block = `PUT /api/v1/me/comments/${word(first.body, "id")}/block`;
  assert.equal((await w.call(block, creator)).status, 200);
  assert.equal((await w.call(block, creator)).status, 200);
  assert.ok(!(await page()).includes("Buy my course"), "what the blocked account wrote is hidden");
  const again = await say(pest, "Buy my course again");
  assert.equal(at(again.body, "code"), "FORBIDDEN");
  assert.deepEqual(await w.as(pest, "select app.episode_access($1) as access", [ep]), [
    { access: "free" },
  ]);
  assert.deepEqual(items((await w.call("GET /api/v1/me/blocks", pest)).body), []);
  assert.deepEqual(await w.as(pest, "select 1 from app.blocks"), []);
  const blocks = await w.call("GET /api/v1/me/blocks", creator);
  assert.ok(!blocks.text.includes(pest.id), "no account id");
  await w.call(`DELETE /api/v1/me/blocks/${word(blocks.body, "items", 0, "id")}`, creator);
  assert.equal((await say(pest, "I am sorry")).status, 200);

  const hide = `/api/v1/creator/comments/${word(kind.body, "id")}/hide`;
  assert.equal((await w.call(`PUT ${hide}`, fan)).status, 404);
  assert.equal((await w.call(`PUT ${hide}`, creator)).status, 200);
  assert.ok(!(await page()).includes("Lovely music"));
  assert.equal(
    (await w.call(`PUT /api/v1/creator/dramas/${drama.id}/comments`, fan, { open: false })).status,
    404,
  );
  assert.equal(
    (await w.call(`PUT /api/v1/creator/dramas/${drama.id}/comments`, creator, { open: false }))
      .status,
    200,
  );
  assert.equal(at((await say(fan, "Hello?")).body, "code"), "MOVE_REFUSED");
  assert.match(await page(), /"open":false/u);
  await w.call(`PUT /api/v1/creator/dramas/${drama.id}/comments`, creator, { open: true });
});

test("my own word list works on my dramas only", async () => {
  const [me, rival] = [await w.person(), await w.person()];
  const words = ["Spoiler", "अंत"];
  assert.equal((await w.call("PUT /api/v1/creator/words", creator, { words })).status, 200);
  assert.deepEqual(at((await w.call("GET /api/v1/creator/words", creator)).body, "words"), words);
  assert.equal(await verdict("Big SPOILERRR ahead", me), "OWNER_WORD");
  const [theirs = ""] = (await w.drama(rival, 1)).episodes;
  const there = await w.call(`POST /api/v1/episodes/${theirs}/comments`, me, {
    id: randomUUID(),
    text: "spoiler",
  });
  assert.equal(
    await w.count("select count(*) n from app.comments where id = $1 and state = 'shown'", [
      at(there.body, "id"),
    ]),
    1,
  );
  assert.deepEqual(at((await w.call("GET /api/v1/creator/words", rival)).body, "words"), []);
  assert.equal((await w.call("GET /api/v1/creator/words")).status, 401);
});
