// VD-516: a comment is judged before it shows, and held text shows only to its writer.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, word, World } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
/** @type {typeof import("../../packages/policy/dist/words/api.js")} */
let normal;
/** @type {typeof import("../../apps/worker/dist/src/social/sweep.js")} */
let sweep;
/** @type {Person} */
let creator;
/** @type {import("./social-world.ts").Drama} */
let drama;
let ep = "";

before(async () => {
  w = await World.open("socfilt", "app.comments");
  normal = await import("../../packages/policy/dist/words/api.js").catch(() =>
    assert.fail("the word filter exists"),
  );
  sweep = await import("../../apps/worker/dist/src/social/sweep.js").catch(() =>
    assert.fail("the nightly sweep exists"),
  );
  creator = await w.named();
  drama = await w.drama(creator, 1);
  ep = drama.episodes[0] ?? "";
});
after(async () => {
  await w.close();
});

/** @param {Person} me @param {string} text */
const say = (me, text) => w.comment(me, ep, text);
const page = () => w.newest(ep);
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
    assert.equal(await verdict(text, await w.named()), null, text);
  }
});

test("held text shows only to its writer, unmarked, until the creator lets it through", async () => {
  const [me, other] = [await w.named(), await w.named()];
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

test("links, phone numbers, repeats and an edit into a bad word are held, whoever writes them", async () => {
  const [me, old] = [await w.named(), await w.named()];
  await w.admin.query(
    "update app.accounts set created_at = now() - interval '1 year' where id = $1",
    [old.id],
  );
  assert.equal(await verdict("Watch free on movies-hub.xyz", me), "LINK");
  assert.equal(await verdict("Full story: https://example.com/a", old), "LINK");
  assert.equal(await verdict("Call me 98765 43210", old), "NUMBER");
  assert.equal(await verdict("So sad.Then happy", me), null);
  assert.equal(await verdict("Subscribe to my page now", old), null);
  assert.equal(await verdict("subscribe  to my PAGE nowww", old), "REPEAT");
  assert.equal(await verdict("Nice!", old), null);
  assert.equal(await verdict("Nice!", old), null, "short praise may repeat");
  const sent = await say(me, "A kind word");
  await w.call(`PATCH /api/v1/me/comments/${word(sent.body, "id")}`, me, { text: "kamina" });
  assert.ok(!(await page()).includes(`"text":"kamina"`));
});

test("a line that sexualises a child is hidden at once and never reaches the creator's list", async () => {
  const me = await w.named();
  const lines = ["school girl ka porn hai kya", "bachi ki nude bhejo", "बच्ची की nude भेजो"];
  for (const line of lines) assert.equal(await verdict(line, me), "CHILD", line);
  assert.equal(await verdict("The child actor is so good", me), null);
  for (const state of ["held", "hidden"]) {
    const list = await w.call(`GET /api/v1/creator/comments?state=${state}`, creator);
    for (const line of lines) assert.ok(!list.text.includes(line));
  }
  const table = await w.as(
    creator,
    "select 1 from app.comments where account_id = $1 and state = 'held'",
    [me.id],
  );
  assert.deepEqual(table, []);
});

test("10 a minute and 200 a day, also when they arrive together, and deleting does not reset it", async () => {
  const me = await w.named();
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
  const [twin, busy] = [await w.twin(), await w.named()];
  const both = await Promise.all(
    Array.from({ length: 30 }, (_, n) =>
      w.call(`POST ${n % 2 === 0 ? twin.url : w.api.url}/api/v1/episodes/${ep}/comments`, busy, {
        id: randomUUID(),
        text: `Two processes ${n}`,
      }),
    ),
  );
  await twin.stop();
  assert.equal(both.filter((r) => r.status === 200).length, 10);
});

test("the text of a reported comment is kept closed for 180 days, whatever its writer does", async () => {
  const me = await w.named();
  const id = word((await say(me, "Words worth a report")).body, "id");
  await w.work((c) => c.query("select app.keep_comment($1, 'reported')", [id]));
  await w.call(`DELETE /api/v1/me/comments/${id}`, me);
  const kept =
    "select count(*) n from app.kept_comments where comment_id = $1 and body = 'Words worth a report'";
  assert.equal(await w.count(kept, [id]), 1);
  for (const who of [me, creator])
    await assert.rejects(w.as(who, "select body from app.kept_comments"), { code: "42501" });
  await assert.rejects(w.as(me, "select app.keep_comment($1, 'reported')", [id]), {
    code: "42501",
  });
  assert.equal(await sweep.sweepSocial(w.work), 0);
  await w.admin.query("update app.kept_comments set kept_until = now() - interval '1 minute'");
  assert.equal(await sweep.sweepSocial(w.work), 1);
  assert.equal(await w.count(kept, [id]), 0);
});

test("my own word list works on my dramas only", async () => {
  const [me, rival] = [await w.named(), await w.named()];
  const words = ["Spoiler", "co-op", "अंत"];
  assert.equal((await w.call("PUT /api/v1/creator/words", creator, { words })).status, 200);
  assert.deepEqual(at((await w.call("GET /api/v1/creator/words", creator)).body, "words"), words);
  assert.equal(await verdict("Big SPOILERRR ahead", me), "OWNER_WORD");
  assert.equal(await verdict("such a Co-Op scene", me), "OWNER_WORD");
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
