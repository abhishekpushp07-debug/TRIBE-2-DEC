// VD-413 (plan 07): what a search answer is: shared, live, in pages, and calm whatever is typed.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { force, times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { release } from "./search-world.ts";
import { RULES } from "../../apps/api/dist/src/drama/edge.js";

const app = await openSearch("search_answers");
after(() => app.close());
before(async () => {
  assert.equal((await app.ask("kuch bhi")).status, 200, "the search answers");
});
/** What the API asked the database since `from`: searches, and all else but for its two clocks. */
function asked(from = { searches: 0, others: 0 }) {
  const { sent } = app.line;
  const searches = sent("search_find");
  const others = sent() - searches - sent("outbox_events") - sent("key_steps");
  return { searches: searches - from.searches, others: others - from.others };
}

test("VD-413.03 one word in five letter cases and spacings is one query and one answer, the same for everyone", async () => {
  await release(app.s, [{ title: "Neela Aasman" }]);
  const [member, ended] = [await app.s.account(), await app.s.account()];
  await app.s.seed("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    ended.id,
  ]);
  await app.ask("warm up");
  const before = asked();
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
  assert.deepEqual(asked(before), { searches: 1, others: 0 });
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
  const before = asked();
  let count = 0;
  const seen = await pages({ q: "baasi roti" }, (page) => {
    count = page;
  });
  assert.deepEqual(seen.toSorted(), ids.slice(100).toSorted());
  assert.equal(count, 6, "the stale rows still take their places in the pages");
  assert.deepEqual(asked(before), { searches: 6, others: 0 });
});

/** Every page of one search. @param {Record<string, string>} query @param {(page: number) => unknown} [between] */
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
test("VD-413.20 300 results stand in 15 pages without a repeat while 50 dramas are released; another search's mark is refused", async () => {
  const start = await release(
    app.s,
    times(300, (n) => ({ title: n % 3 === 0 ? `Kaala Dhaaga ${n}` : `Purana Kaala Dhaaga ${n}` })),
  );
  /** @type {string[]} */
  const released = [];
  let count = 0;
  const seen = await pages({ q: "kaala dhaaga" }, async (page) => {
    count = page;
    // The very title that is searched for: each of them stands before every place that was read.
    const ten = page <= 5 ? times(10, () => ({ title: "Kaala Dhaaga" })) : [];
    released.push(...(await release(app.s, ten)));
  });
  assert.equal(count, 15);
  assert.deepEqual(seen.toSorted(), start.toSorted(), "each of the 300 once, and nothing else");
  assert.equal(released.length, 50);
  const again = await pages({ q: "kaala dhaaga!", exact: "1" });
  assert.deepEqual(again.slice(0, 50).toSorted(), released.toSorted(), "all 50 were found by then");
  const { next } = (await app.ask("kaala dhaaga")).body;
  const other = await app.ask({ q: "kaala", after: String(next) });
  assert.deepEqual([other.status, other.body.code], [400, "VALIDATION_FAILED"]);
  assert.equal(other.body.issues[0]?.path, "after");
  assert.equal((await app.ask({ q: "kaala dhaaga", after: "1.2.3" })).status, 400);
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
