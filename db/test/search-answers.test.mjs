// VD-413 (plan 07): what a search answer is: shared, live, in pages, and calm whatever is typed.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { force, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { word } from "./search-titles.ts";
import { release } from "./search-world.ts";
import { RULES } from "../../apps/api/dist/src/drama/edge.js";

const app = await openSearch("search_answers");
after(() => app.close());
before(async () => {
  assert.equal((await app.ask("kuch bhi")).status, 200, "the search answers");
});
/** Asks until the test holds, or fails after 10 s. @param {() => Promise<boolean>} holds */
async function soon(holds) {
  const start = performance.now();
  while (!(await holds())) {
    assert.ok(performance.now() - start < 10_000, "not within 10 s");
    await new Promise((done) => setTimeout(done, 200));
  }
  return performance.now() - start;
}

test("VD-413.03 one word in five letter cases and spacings is one query and one answer, the same for everyone", async () => {
  await release(app.s, [{ title: "Neela Aasman" }]);
  const [member, ended] = [await app.s.account(), await app.s.account()];
  await app.s.seed("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    ended.id,
  ]);
  await app.ask("warm up");
  const before = app.line.sent();
  const forms = [
    "neela aasman",
    "NEELA AASMAN",
    "  Neela   Aasman ",
    "neela-aasman!",
    "Neela\u200b Aasman",
  ];
  const answers = await Promise.all(
    forms.flatMap((q) => [undefined, member, ended].map((as) => app.ask(q, { as }))),
  );
  assert.ok(app.line.sent() - before <= 3, `${app.line.sent() - before} statements`);
  const seen = answers.map(({ status, text, headers }) =>
    [status, text, headers.get("cache-control"), headers.get("etag")].join(),
  );
  assert.equal(new Set(seen).size, 1);
  assert.equal(answers[0]?.body.dramas.length, 1);
  assert.equal(answers[0].text.includes(member.id), false);
  const { phone, edge, refill } = RULES.search;
  assert.ok(phone + edge + refill + 5 <= 60);
});

test("VD-413.02 a stale row never shows a withdrawn drama, and one search is one statement", async () => {
  const ids = await release(
    app.s,
    times(110, (n) => ({ title: `Baasi Roti ${n}` })),
  );
  await force(app.s, "update app.dramas set held = true where id = any ($1)", [ids.slice(0, 50)]);
  await force(app.s, "update app.dramas set state = 'hidden' where id = any ($1)", [
    ids.slice(50, 80),
  ]);
  await force(app.s, "update app.dramas set listed = false where id = any ($1)", [
    ids.slice(80, 100),
  ]);
  const before = app.line.sent();
  const seen = await pages({ q: "baasi roti" });
  assert.deepEqual(seen.toSorted(), ids.slice(100).toSorted());
  assert.ok(app.line.sent() - before <= 6, "one statement for each of six pages");
});

/** Every page of one search. @param {Record<string, string>} query @param {(page: number) => Promise<unknown>} [between] */
async function pages(query, between) {
  const seen = [];
  let [after, page] = ["", 0];
  do {
    const { status, body, text } = await app.ask(after === "" ? query : { ...query, after });
    assert.equal(status, 200, text);
    seen.push(...body.dramas.map((card) => card.id));
    after = body.next ?? "";
    await between?.((page += 1));
  } while (after !== "");
  return seen;
}
test("VD-413.20 300 results stand in pages without a repeat while 50 more are released; another search's mark is refused", async () => {
  const start = await release(
    app.s,
    times(300, (n) => ({ title: n % 3 === 0 ? `Kaala Dhaaga ${n}` : `Purana Kaala Dhaaga ${n}` })),
  );
  const seen = await pages({ q: "kaala dhaaga" }, async (page) => {
    if (page <= 5)
      await release(
        app.s,
        times(10, (n) => ({ title: `Kaala Dhaaga naya ${page} ${n}` })),
      );
  });
  assert.equal(new Set(seen).size, seen.length);
  assert.deepEqual(
    start.filter((id) => !seen.includes(id)),
    [],
  );
  const { next } = (await app.ask("kaala dhaaga")).body;
  const other = await app.ask({ q: "kaala", after: String(next) });
  assert.deepEqual([other.status, other.body.code], [400, "VALIDATION_FAILED"]);
  assert.equal(other.body.issues[0]?.path, "after");
  assert.equal((await app.ask({ q: "kaala dhaaga", after: "1.2.3" })).status, 400);
});

test("VD-413.09 200 releases are found and 200 takedowns leave within 10 s behind the edge, whose copies live 50 s", async (t) => {
  const words = times(200, (n) => word(500 + n).roman + word(900 + n).roman);
  /** @param {number} wanted */
  const all = (wanted) => async () => {
    for (const twenty of times(10, (n) => words.slice(n * 20, n * 20 + 20))) {
      const found = await Promise.all(twenty.map((typed) => app.ids({ q: typed, exact: 1 })));
      if (found.some((ids) => ids.length !== wanted)) return false;
    }
    return true;
  };
  assert.equal(await all(0)(), true);
  const ids = await release(
    app.s,
    words.map((title) => ({ title })),
  );
  const found = await soon(all(1));
  await app.s.asWorker("update app.dramas set held = true where id = any ($1)", [ids]);
  const gone = await soon(all(0));
  t.diagnostic(`all found after ${Math.round(found)} ms, all gone after ${Math.round(gone)} ms`);
});

test("VD-413.16 a title and an episode number bring the drama with that episode: free, locked or not out", async () => {
  const [id = ""] = await release(app.s, [{ title: "Teesri Kasam" }]);
  await app.s.seed(
    `insert into app.episodes (drama_id, owner_id, number) select id, owner_id, n from app.dramas, generate_series(2, 12) n where id = $1`,
    [id],
  );
  await app.s.ready(id);
  await force(
    app.s,
    "update app.episodes set state = 'published', published_at = now() where drama_id = $1 and number <= 10",
    [id],
  );
  const open = await app.s.seed(
    "select id, number || case when number <= 5 then ' free' else ' locked' end as word from app.episodes where drama_id = $1",
    [id],
  );
  const slots = new Map(open.map((row) => [row.word, row.id]));
  const words = ["ep", "episode", "Ep.", "bhag", "part", "एपिसोड", "भाग"];
  const states = { 3: "free", 5: "free", 6: "locked", 10: "locked", 12: "later", 40: "later" };
  for (const [number, state] of Object.entries(states))
    for (const typed of words.map((word) => `teesri kasam ${word} ${number}`)) {
      const { body } = await app.ask(typed);
      const wanted = { number: Number(number), state, id: slots.get(`${number} ${state}`) ?? null };
      assert.deepEqual([body.dramas[0]?.id, body.episode], [id, wanted], typed);
    }
  const twelve = (await app.ask("तीसरी कसम भाग १२")).body;
  assert.deepEqual(twelve.episode, { number: 12, state: "later", id: null });
  const [named = ""] = await release(app.s, [{ title: "Teesri Kasam Part 2" }]);
  assert.equal(
    (await app.ids("teesri kasam part 2"))[0],
    named,
    "a title that ends so is still a title",
  );
});

test("VD-423 a UA16 drama is found only by who asks for it", async () => {
  const [calm, grown] = await release(app.s, [
    { title: "Gehri Raat" },
    { title: "Gehri Raat Do", rating: "UA16" },
  ]);
  assert.deepEqual(await app.ids("gehri raat"), [calm]);
  assert.deepEqual(await app.ids({ q: "gehri raat", ua16: "1" }), [calm, grown]);
  assert.equal((await app.ask({ q: "gehri raat", ua16: "1" })).text.includes('"file"'), false);
});

const HOSTILE = [
  "'",
  '"',
  "\\",
  "%",
  "_",
  "&",
  "|",
  "!",
  ":*",
  "<->",
  "(",
  ")",
  "--",
  ";",
  "$1",
  "\0",
  "😡",
  "\ud800",
  "🏳️‍🌈",
  "\u202e",
  "{}",
  "[",
  "~",
  "@",
  "#",
  "*",
  "=",
  "+",
  "' or 1=1 --",
  "'); drop table app.dramas; --",
  "a",
  "ka",
  "क्",
  "्",
  "ا",
  "\u0300",
];
test("VD-413.17 nothing that can be typed gives an error or a slow answer", async (t) => {
  const [alive] = await release(app.s, [{ title: "Abhi Zinda" }]);
  let slowest = 0;
  const typed = times(1000, (n) => {
    const pieces = times(
      1 + (n % 40),
      (i) => HOSTILE[(n * 7 + i * (1 + (n % 5))) % HOSTILE.length],
    );
    return n % 100 === 0 ? `${"अ".repeat(200)}${n}` : pieces.join(n % 3 === 0 ? " " : "");
  });
  for (const [n, q] of typed.entries()) {
    const start = performance.now();
    const answer = await app.ask({ q, exact: n % 2 });
    slowest = Math.max(slowest, performance.now() - start);
    assert.equal(answer.status, 200, `${JSON.stringify(q)} ${answer.text}`);
  }
  t.diagnostic(`slowest of 1,000: ${Math.round(slowest)} ms`);
  assert.ok(slowest < 300);
  assert.equal((await app.ask("x".repeat(5000))).status, 200);
  for (const path of [
    "q[]=a",
    "q[a]=b",
    "q=a&q=b",
    "q=%ff%fe",
    "q=a&size=1",
    "q=a&sort=best",
    "q=a&length=huge",
    "",
  ]) {
    const { status, text } = await app.call(`GET /api/v1/public/search?${path}`);
    assert.ok([200, 400].includes(status), `${path} ${text}`);
  }
  assert.deepEqual(await app.ids("abhi zinda"), [alive]);
});
