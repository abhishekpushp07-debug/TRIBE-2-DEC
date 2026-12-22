// VD-401 (plan 07): the feed as its readers get it: one shared answer per page, from lists the real builder made.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "./drama.ts";
import { FeedApp } from "./feed-app.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { RULES } from "../../apps/api/dist/src/drama/edge.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_pages", startApi, buildFeed);
after(() => app.close());

test("VD-401.03 guest, member, stranger and an ended session get one answer, without a look at who asks", async () => {
  await plant(
    app.s,
    times(45, (i) => ({ channel: app.channel(i), language: "en" })),
  );
  await app.build(0);
  const [one, two, ended] = [await app.s.account(), await app.s.account(), await app.s.account()];
  await app.s.seed("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    ended.id,
  ]);
  await app.page("language=en");
  const [before, lookups] = [app.line.sent(), app.line.sent("session_actor")];
  const callers = [undefined, one, two, ended];
  const tags = new Set();
  for (let done = 0; done < 1000; done += 100) {
    const answers = await Promise.all(
      times(100, (i) => app.page("language=en", { as: callers[i % callers.length] })),
    );
    for (const { status, headers, text } of answers) {
      assert.equal(status, 200);
      // How long the edge keeps it is drawn for each copy that the process makes (VD-310.01).
      const control = String(headers.get("cache-control")).replace(/s-maxage=\d+/u, "s-maxage");
      tags.add([headers.get("etag"), control, text].join(" "));
    }
  }
  assert.equal(tags.size, 1);
  const { phone, refill } = RULES.feed;
  const row = `public, max-age=${phone}, s-maxage, stale-while-revalidate=${refill},`;
  assert.ok([...tags].every((tag) => String(tag).includes(row)));
  const spent = app.line.sent() - before;
  assert.ok(spent <= 10, `${spent} statements for 1,000 reads`);
  assert.equal(app.line.sent("session_actor"), lookups, "nobody looked who asks");
  await app.call("GET /api/v1/me", { as: one });
  assert.equal(app.line.sent("session_actor"), lookups + 1, "a look would have been seen");
});

test("VD-401.03 a card holds what a list shows, and nobody's account", async () => {
  const card = only((await app.page("language=en&version=1&page=3")).body.dramas.slice(0, 1));
  assert.deepEqual(
    Object.keys(card).toSorted().join(" "),
    "ai_made channel completed cover episode genres id language published_at rating title wall",
  );
  assert.deepEqual([card.episode.number, card.episode.poster], [1, "card.jpg"]);
  const owner = only(
    await app.s.seed("select owner_id as id from app.dramas where id = $1", [card.id]),
  );
  assert.equal(JSON.stringify(card).includes(owner.id), false);
});

test("VD-401.05 25 pages stay in one version while 1,000 dramas come and 100 go", async () => {
  const start = await plant(
    app.s,
    times(500, (i) => ({ channel: app.channel(i), minutes: 5000 + i })),
  );
  await app.build(0);
  const first = await app.page("language=hi");
  assert.deepEqual([first.body.version, first.body.total, first.body.next], [1, 500, 2]);
  const read = first.body.dramas.map((card) => card.id);
  const gone = new Set();
  /** @type {string[]} */
  const wrong = [];
  for (let next = 2; next <= 25; next += 1) {
    await plant(
      app.s,
      times(42, (i) => ({ channel: app.channel(i), minutes: i / 42 })),
    );
    const now = start.filter((_, i) => i % 120 === next);
    for (const id of now) gone.add(id);
    if (next % 2 === 0)
      await app.s.asWorker("update app.dramas set held = true where id = any ($1)", [now]);
    else await force(app.s, "update app.dramas set state = 'removed' where id = any ($1)", [now]);
    await app.build(next * 4);
    const { status, body } = await app.page(`language=hi&version=1&page=${next}`);
    assert.deepEqual([status, body.version, body.next], [200, 1, next === 25 ? null : next + 1]);
    wrong.push(...body.dramas.map((card) => card.id).filter((id) => gone.has(id)));
    read.push(...body.dramas.map((card) => card.id));
  }
  assert.ok(gone.size >= 100);
  assert.deepEqual(wrong, [], "no removed drama");
  assert.equal(new Set(read).size, read.length, "no repeat");
  const seen = new Set(read);
  assert.deepEqual(
    start.filter((id) => !gone.has(id) && !seen.has(id)),
    [],
    "no good drama skipped",
  );
});

test("VD-401.07 a page of a version that is gone is answered from the newest one", async () => {
  await plant(
    app.s,
    times(30, (i) => ({ channel: app.channel(i), language: "kn", minutes: 50 + i })),
  );
  await app.build(0);
  await plant(
    app.s,
    times(5, (i) => ({ channel: app.channel(i), language: "kn", minutes: i })),
  );
  await app.build(121);
  const { status, body } = await app.page("language=kn&version=1&page=2");
  assert.deepEqual([status, body.version, body.total, body.dramas.length], [200, 2, 35, 15]);
});

test("VD-401.08 a held drama leaves every open version in seconds here, and within 60 everywhere", async (t) => {
  const all = await plant(
    app.s,
    times(150, (i) => ({ channel: app.channel(i), language: "bn", minutes: 90 + i })),
  );
  for (const turn of [0, 1, 2]) {
    await plant(app.s, [{ channel: app.channel(turn), language: "bn", minutes: turn }]);
    await app.build(turn * 10);
  }
  const pages = [1, 2, 3].flatMap((version) =>
    times(8, (i) => `language=bn&version=${version}&page=${i + 1}`),
  );
  const gone = new Set(all.filter((_, i) => i % 3 !== 0));
  assert.equal(
    (await Promise.all(pages.map((query) => app.ids(query)))).flat().filter((id) => gone.has(id))
      .length,
    300,
  );
  await app.s.asWorker("update app.dramas set held = true where id = any ($1)", [[...gone]]);
  const { took, shown } = await app.untilGone(pages, gone);
  assert.equal(shown.length, 150 + 1 + 2 + 3, "every other drama is still there");
  const { phone, edge, refill } = RULES.feed;
  t.diagnostic(
    `100 held dramas gone from 3 versions in ${Math.round(took)} ms; an edge and a phone add at most ${phone + edge + refill} s`,
  );
  assert.ok(phone + edge + refill + 10 <= 60);
});

test("VD-401.10 a small language says how many it has and where it ends; one with none is an empty end", async () => {
  await plant(
    app.s,
    times(6, (i) => ({ channel: app.channel(i), language: "as" })),
  );
  await app.build(0);
  const small = (await app.page("language=as")).body;
  assert.deepEqual([small.total, small.next, small.dramas.length], [6, null, 6]);
  assert.deepEqual(new Set(small.dramas.map((card) => card.language)), new Set(["as"]));
  for (const query of ["language=or", "language=as&genre=horror"]) {
    const none = await app.page(query);
    assert.deepEqual(
      [none.status, none.body.total, none.body.next, none.body.dramas],
      [200, 0, null, []],
    );
  }
});

test("VD-401.11 an unknown word, language or genre is refused before the store and the database", async () => {
  await app.page("language=te");
  const before = app.line.sent("app.");
  const wrong = [
    "",
    "language=xx",
    "language=HI",
    "language=te&language=ta",
    "language[a]=te",
    "language=te&genre=love",
    "language=te&genre=",
    "language=te&list=all",
    "language=te&list=fresh&genre=crime",
    "language=te&version=0",
    "language=te&version=1.5",
    "language=te&version=01",
    "language=te&version=9999999999",
    "language=te&version=1&page=0",
    "language=te&version=1&page=51",
    "language=te&page=2",
  ];
  for (const query of wrong) assert.equal((await app.page(query)).status, 400, query);
  // Each of them 500 times, and 2,000 words of which no two are the same.
  const all = times(10_000, (i) => wrong[i % 20] ?? `language=te&x${i}=${i}`);
  while (all.length > 0) {
    const answers = await Promise.all(all.splice(0, 250).map((query) => app.page(query)));
    assert.deepEqual(new Set(answers.map((a) => a.status)), new Set([400]));
  }
  // The process itself reads every few seconds what has changed, was stopped or has ended; that is nobody's request.
  const spent = app.line.sent("app.") - before;
  assert.ok(spent < 100, `${spent} statements for 10,000 wrong questions`);
  const { body } = await app.page("language=te&utm=1");
  assert.equal(body.code, "VALIDATION_FAILED");
});
