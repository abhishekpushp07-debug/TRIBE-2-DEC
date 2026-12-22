// VD-418 (plan 07): a member's own searches: kept once per word, for him alone, gone for good when he clears them.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { times } from "./feed-world.ts";
import { openWords } from "./search-jobs.ts";
import { Own, member, secondPhone } from "./search-marks.ts";
import { mixed, word } from "./search-titles.ts";

const { app, jobs } = await openWords("search_own");
after(() => app.close());
const hundred = times(100, (n) => word(n * 3).roman);
/** What stands in the database about an account, whatever its state. @param {string} table @param {string} id */
const count = async (table, id) =>
  (await app.s.seed(`select count(*)::int as n from app.${table} where account_id = $1`, [id]))[0]
    ?.n;
const marks = async () =>
  (await app.s.seed("select count(*)::int as n from app.search_marks"))[0]?.n;
before(async () => {
  const own = new Own(app, await member(app.s));
  await own.send([{ word: "pehli khoj" }]);
  assert.deepEqual(await own.words(), ["pehli khoj"]);
});

test("VD-418.01 100 searches are 100 rows for their member, and nobody else reads or writes one", async () => {
  const [a, b] = [await member(app.s), await member(app.s)];
  const own = new Own(app, a);
  await own.send(hundred.map((typed) => ({ word: typed })));
  await own.send([{ word: hundred[0] ?? "" }, { word: ` ${String(hundred[1]).toUpperCase()}  ` }]);
  assert.equal((await own.rows()).length, 100);
  assert.deepEqual((await own.words()).slice(0, 2).toSorted(), hundred.slice(0, 2).toSorted());
  const direct = "select word from app.searches";
  assert.deepEqual([await app.s.as(b, direct), await app.s.as(null, direct)], [[], []]);
  assert.deepEqual(await new Own(app, b).words(), []);
  for (const who of [a, b, null])
    for (const change of [
      `insert into app.searches (account_id, sign, word, at) values ('${a.id}', '\\x00', 'x', now())`,
      "update app.searches set word = 'x'",
      "delete from app.searches",
      "select person from app.search_marks",
      "select secret from app.search_secret",
    ])
      await assert.rejects(app.s.as(who, change), { code: "42501" }, change);
});

test("VD-418.01 without a session, or with one that ended, nothing is read or kept", async () => {
  const ended = await member(app.s);
  await app.s.seed("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [
    ended.id,
  ]);
  const body = { language: "hi", searches: [{ word: "chori", ago: 0, empty: false }] };
  for (const [as, code] of /** @type {const} */ ([
    [undefined, "NOT_AUTHENTICATED"],
    [ended, "SESSION_EXPIRED"],
  ]))
    for (const [route, sent] of /** @type {const} */ ([
      ["GET /api/v1/me/searches", undefined],
      ["POST /api/v1/me/searches", body],
      ["POST /api/v1/me/searches/clear", { range: "all" }],
      ["PUT /api/v1/me/searches/settings", { paused: true }],
    ])) {
      const answer = await app.call(route, sent === undefined ? { as } : { as, body: sent });
      assert.deepEqual([answer.status, answer.body.code], [401, code], route);
    }
  assert.equal(await count("searches", ended.id), 0);
});

test("VD-418.02 the list is the last 20 words, newest first, each once", async () => {
  const own = new Own(app, await member(app.s));
  /** @type {string[]} */
  let model = [];
  for (const n of times(100, (i) => i)) {
    const text = word(mixed(n) % 40).roman;
    await own.send([{ word: n % 3 === 0 ? text.toUpperCase() : text }]);
    model = [text, ...model.filter((one) => one !== text)];
    if (n % 5 === 4) assert.deepEqual(await own.words(), model.slice(0, 20));
  }
  assert.equal((await own.rows()).length, model.length);
});

test("VD-418.04 cleared searches never come back, also not from a phone that was offline", async () => {
  const account = await member(app.s);
  const own = new Own(app, account);
  const other = new Own(app, await secondPhone(app.s, account));
  await own.send(hundred.map((typed) => ({ word: typed, ago: 60 })));
  await own.clear({ range: "all" });
  assert.deepEqual(await other.words(), []);
  assert.equal(await count("searches", account.id), 0);
  await other.send(hundred.slice(0, 20).map((typed) => ({ word: typed, ago: 30 })));
  await other.send(hundred.slice(20, 40).map((typed) => ({ word: typed, ago: 86_400 * 9 })));
  const again = new Own(app, await secondPhone(app.s, account));
  assert.deepEqual(await again.words(), []);
  await own.send([{ word: "raaz" }, { word: "chhota ghar" }]);
  await own.clear({ word: "Raaz" });
  await other.send([{ word: "raaz", ago: 5 }]);
  assert.deepEqual(await again.words(), ["chhota ghar"], "one removed word stays away too");
  await own.send([{ word: "raaz" }]);
  assert.deepEqual(await again.words(), ["raaz", "chhota ghar"], "until it is typed again");
});

const ages = [60, 3000, 4000, 80_000, 90_000, 500_000];
const WATCHED =
  "select extract(epoch from now() - seen_at)::int as n from app.watch_state where viewer_id = $1";
/** How long ago he watched what is left, as one of `ages`. @param {string} id */
const watched = async (id) =>
  (await app.s.seed(WATCHED, [id]))
    .map((row) => ages.find((age) => Math.abs(age - row.n) < 30))
    .toSorted();
const CLEARED =
  "select ((until_ms - from_ms) / 60000)::float as n from app.watch_spans where viewer_id = $1 and kind = 'clear'";
/** The spans whose records app.beacons() refuses from now on. @param {string} id */
const cleared = async (id) =>
  (await app.s.seed(CLEARED, [id])).map(
    ({ n }) =>
      new Map([
        [60, "hour"],
        [1440, "day"],
      ]).get(n) ?? "all",
  );
/** Six searches, and six episodes watched at the same times. */
async function mixedHistory() {
  const account = await member(app.s);
  await app.s.seed(
    `insert into app.watch_state (viewer_id, episode_id, position_ms, seq, seen_at) select $1, gen_random_uuid(), 1, extract(epoch from at) * 1000, at
     from unnest($2::int[]) x, lateral (select now() - x * interval '1 second' as at) t`,
    [account.id, ages],
  );
  const own = new Own(app, account);
  await own.send(ages.map((ago) => ({ word: `w${ago}`, ago })));
  return { id: account.id, own };
}
test("VD-418.05 one search, the last hour, the last day or all goes, and the watch history only when chosen", async () => {
  for (const [what, left] of /** @type {const} */ ([
    [{ word: "w4000" }, [60, 3000, 80_000, 90_000, 500_000]],
    [{ range: "hour" }, [4000, 80_000, 90_000, 500_000]],
    [{ range: "day" }, [90_000, 500_000]],
    [{ range: "all" }, []],
  ])) {
    const [{ id, own }, bystander] = [await mixedHistory(), await mixedHistory()];
    await own.clear(what);
    assert.deepEqual(
      await own.words(),
      left.map((age) => `w${age}`),
    );
    assert.deepEqual(await watched(id), ages.toSorted(), "the watch history stays");
    if ("word" in what) continue;
    await own.clear({ ...what, watched: true });
    assert.deepEqual(await watched(id), left.toSorted());
    assert.deepEqual(await cleared(id), [what.range], "a record that comes late stays out as well");
    const others = [await bystander.own.words(), await watched(bystander.id)];
    assert.deepEqual([others.map((one) => one.length), await cleared(bystander.id)], [[6, 6], []]);
  }
});

test("VD-418.06 while paused nothing is kept or counted, on any phone and after a new sign-in", async () => {
  const account = await member(app.s);
  const own = new Own(app, account);
  await own.send([{ word: "pehle" }]);
  const before = await marks();
  await own.set({ paused: true });
  const other = new Own(app, await secondPhone(app.s, account));
  await own.send(hundred.slice(0, 50).map((typed) => ({ word: typed })));
  await other.send(hundred.slice(50).map((typed) => ({ word: typed, ago: 600 })));
  assert.equal((await other.read()).paused, true);
  assert.deepEqual([await other.words(), await marks()], [["pehle"], before]);
  await new Promise((done) => setTimeout(done, 2100));
  await other.set({ paused: false });
  await own.send([{ word: "chupke", ago: 1 }]);
  assert.deepEqual(await own.words(), ["pehle"], "typed in the pause, sent after it");
  await own.send([{ word: "baad" }]);
  assert.deepEqual([await own.words(), (await own.read()).paused], [["baad", "pehle"], false]);
});

test("VD-418.07 searches older than the chosen months are erased, newer ones and those of others stay", async () => {
  for (const months of [3, 18, 36]) {
    const [a, b] = [await member(app.s), await member(app.s)];
    for (const who of [a, b]) {
      const own = new Own(app, who);
      if (who === a) await own.set({ months });
      await own.send(times(40, (n) => ({ word: `din ${n}` })));
      await app.s.seed(
        "update app.searches set at = now() - $2::int * interval '1 month' + (split_part(word, ' ', 2)::int - 20) * interval '1 day' + interval '1 hour' where account_id = $1",
        [who.id, months],
      );
    }
    assert.equal(await jobs.endSearches(), 20);
    assert.deepEqual([await count("searches", a.id), await count("searches", b.id)], [20, 40]);
    assert.equal((await new Own(app, a).read()).months, months);
  }
  const { status } = await app.call("PUT /api/v1/me/searches/settings", {
    as: await member(app.s),
    body: { months: 5 },
  });
  assert.equal(status, 400);
});

test("VD-418.09 the export holds all searches of one account, and its erasure leaves no row and no mark", async () => {
  const [a, b] = [await member(app.s), await member(app.s)];
  const ours = hundred.map((typed) => ({ word: typed }));
  await new Own(app, a).send(ours);
  await new Own(app, b).send(hundred.map((typed) => ({ word: `${typed} b` })));
  const held = await jobs.export(a.id);
  assert.deepEqual(held.searches.map((one) => one.word).toSorted(), hundred.toSorted());
  const before = await marks();
  await jobs.forget(a.id);
  assert.deepEqual([await count("searches", a.id), await count("search_settings", a.id)], [0, 0]);
  assert.equal(await marks(), (before ?? 0) - 100);
  assert.equal(await count("searches", b.id), 100);
  await jobs.forget(b.id);
  assert.equal(await marks(), (before ?? 0) - 200);
});

test("VD-418.01 what a member typed stands in no log line", async () => {
  await new Own(app, await member(app.s)).send([{ word: "gupt shabd" }]);
  await app.call("POST /api/v1/me/searches", {
    as: await member(app.s),
    body: { searches: [{ word: "gupt shabd" }] },
  });
  assert.equal(
    app.logs().some((line) => /gupt/iu.test(line)),
    false,
  );
  assert.ok(app.logs().length > 0);
});

test("VD-418.01 100 searches of a guest leave no row, no mark and no word in the log", async () => {
  const held = async () => [
    (await app.s.seed("select count(*)::int as n from app.searches"))[0]?.n,
    await marks(),
  ];
  const before = await held();
  for (const typed of hundred)
    assert.equal((await app.ask(`mehmaan ${typed}`)).body.q, `mehmaan ${typed}`);
  assert.deepEqual(await held(), before);
  assert.equal(
    app.logs().some((line) => /mehmaan/iu.test(line)),
    false,
  );
});

test("VD-418.08 what saving, clearing and pausing read does not grow with the number of accounts", async () => {
  const who = await member(app.s);
  const calls = [
    "app.keep_searches('hi', '{ek,do}', '{ek,do}', '{0,1}', '{false,false}')",
    "app.clear_searches(null, 'ek')",
    "app.clear_searches('1 hour', null)",
    "app.pause_searches(false)",
  ];
  /** The blocks each of them reads. */
  const read = async () => {
    const all = [];
    for (const call of calls) {
      const plan = await app.s.as(who, `explain (analyze, buffers, format json) select ${call}`);
      all.push(Number(/"Shared Hit Blocks": (\d+)/u.exec(JSON.stringify(plan, null, 1))?.[1]));
    }
    return all;
  };
  await read();
  const few = await read();
  await app.s.seed(
    "insert into app.session_epochs (actor_id, epoch) select gen_random_uuid(), 1 from generate_series(1, 50000)",
  );
  const many = await read();
  assert.ok(few.every((blocks) => blocks > 0));
  assert.ok(
    many.every((blocks, n) => blocks < (few[n] ?? 0) + 50),
    `${few.join(", ")} blocks, with 50,000 accounts more ${many.join(", ")}`,
  );
});
