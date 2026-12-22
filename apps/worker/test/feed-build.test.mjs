// VD-401, VD-423 (plan 07): the shared lists as the worker builds them, and who may touch them.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { Stage, only, outcome } from "../../../db/test/drama.ts";
import {
  HOUR,
  MINUTE,
  channels,
  force,
  listsOf,
  plant,
  times,
} from "../../../db/test/feed-world.ts";
import { runTrials } from "../dist/src/feed/trial.js";

/** @type {Stage} */
let s;
/** @type {typeof import("../dist/src/feed/build.js")} */
let feed;
/** @type {string[]} */
let many;
before(async () => {
  s = await Stage.open("feed_build");
  const file = join(import.meta.dirname, "../dist/src/feed/build.js");
  assert.equal(existsSync(file), true, "the list builder exists");
  feed = await import("../dist/src/feed/build.js");
  many = await channels(s, 200);
});
after(() => s.close());
beforeEach(async () => {
  if (many.length === 0) return; // the before hook has failed and says why
  await force(s, "delete from app.dramas");
  await force(s, "delete from app.episodes");
  await force(s, "delete from app.media_assets");
  await s.seed("delete from app.feed_lists");
});

const GENRES =
  "romance family revenge thriller crime mystery comedy horror fantasy action youth history devotional social".split(
    " ",
  );
const START = Date.now();
/** Builds at a number of minutes after the start. @param {number} minute @param {string} [worker] */
const build = (minute, worker = "w-1") =>
  feed.buildFeed({ pool: s.worker, worker }, new Date(START + minute * MINUTE));
const lists = () => listsOf(s);
/** @param {number} i */
const channel = (i) => many[i % many.length] ?? "";

test("VD-401.01 one row per language and genre, and nobody but the worker writes one", async () => {
  await plant(
    s,
    ["hi", "ta", "en"].flatMap((language, k) =>
      GENRES.map((genre, i) => ({ channel: channel(k * 14 + i), language, genres: [genre] })),
    ),
  );
  await build(0);
  const made = (await lists()).filter((l) => l.kind === "feed");
  assert.equal(made.length, 45);
  assert.deepEqual(new Set(made.map((l) => l.version)), new Set([1]));
  assert.deepEqual(
    new Set(made.filter((l) => l.genre !== "").map((l) => l.dramas.length)),
    new Set([1]),
  );
  const member = await s.account();
  const read = "select count(*)::int as n from app.feed_lists where kind = 'feed'";
  for (const who of [null, member, await s.account()]) {
    assert.equal(only(await s.as(who, read)).n, 45);
    for (const change of [
      "insert into app.feed_lists (kind, language, version, dramas, built_at) values ('feed', 'hi', 99, '{}', now()) returning 1",
      "update app.feed_lists set version = 99 returning 1",
      "delete from app.feed_lists returning 1",
    ])
      assert.equal(await outcome(s.as(who, change)), "42501", change);
  }
});

/** Where a new drama of two genres stands. */
const THEIRS = /** @type {const} */ ([
  ["feed", ""],
  ["feed", "crime"],
  ["feed", "youth"],
  ["fresh", ""],
  ["trending", ""],
  ["trending", "crime"],
  ["trending", "youth"],
  ["trial", ""],
]);
test("VD-401.02 only what a guest can start now is in a list", async () => {
  const good = await plant(
    s,
    times(20, (i) => ({ channel: channel(i), genres: ["crime", "youth"] })),
  );
  const bad = await plant(
    s,
    times(9, (i) => ({ channel: channel(190 + i), genres: ["crime"] })),
  );
  await s.seed("alter table app.dramas drop constraint dramas_details_check"); // so that an unrated one can stand there
  const faults = [
    "update app.dramas set held = true where id = $1",
    "update app.dramas set state = 'hidden' where id = $1",
    "update app.dramas set state = 'draft' where id = $1",
    "update app.dramas set state = 'removed' where id = $1",
    "update app.dramas set cover_id = null where id = $1",
    "update app.media_assets set state = 'processing' where drama_id = $1 and kind = 'episode'",
    "update app.channels set state = 'suspended' where id = (select channel_id from app.dramas where id = $1)",
    "update app.dramas set rating = null where id = $1",
    "update app.dramas set listed = false where id = $1",
  ];
  for (const [i, fault] of faults.entries()) await force(s, fault, [bad[i]]);
  await build(0);
  await s.seed("update app.watch_rolls set done_to = now()");
  await runTrials({ pool: s.worker, worker: "w-1" }, new Date());
  const made = await lists();
  const seen = new Set(made.flatMap((l) => l.dramas));
  assert.deepEqual(
    bad.filter((id) => seen.has(id)),
    [],
  );
  for (const [kind, genre] of THEIRS) {
    const list = made.find((l) => l.kind === kind && l.genre === genre);
    assert.deepEqual(list?.dramas.toSorted(), good.toSorted(), `${kind} ${genre}`);
  }
});

test("VD-401.06 no change makes no version; changes make at most one in ten minutes, from one worker, all lists together", async () => {
  await plant(
    s,
    times(12, (i) => ({ channel: channel(i), minutes: 100 + i })),
  );
  for (const minute of times(60, (i) => i)) await build(minute);
  assert.deepEqual(new Set((await lists()).map((l) => l.version)), new Set([1]));
  for (const minute of times(60, (i) => 60 + i)) {
    await plant(s, [{ channel: channel(minute), minutes: 90 - minute / 2 }]);
    await Promise.all([build(minute, "w-1"), build(minute, "w-2")]);
  }
  const made = await lists();
  const whole = made.filter((l) => l.kind === "feed" && l.genre === "");
  assert.ok(whole.length <= 7, `${whole.length - 1} new versions`);
  assert.ok(whole.length >= 6, `${whole.length - 1} new versions`);
  for (const { version, built_at, dramas } of whole) {
    const twin = made.find(
      (l) => l.genre === "family" && l.built_at.getTime() === built_at.getTime(),
    );
    assert.deepEqual(twin?.dramas.toSorted(), dramas.toSorted(), `version ${version} is whole`);
  }
});

test("VD-401.07 a replaced version lives two hours, at most 12 stand side by side, the newest stays for good", async () => {
  for (const turn of times(20, (i) => i)) {
    await plant(s, [{ channel: channel(turn), minutes: 100 - turn }]);
    await build(turn * 10);
    const whole = (await lists()).filter((l) => l.kind === "feed" && l.genre === "");
    assert.ok(whole.length < 13, `${whole.length} versions`);
    const oldest = START + (turn * 10 - 120) * MINUTE;
    assert.ok(whole.every((l) => l.built_at.getTime() > oldest));
  }
  await build(190 + 24 * 60);
  const left = (await lists()).filter((l) => l.kind === "feed" && l.genre === "");
  assert.deepEqual(
    left.map((l) => l.version),
    [20],
  );
});

test("VD-401.01 a language that lost its last drama gets an empty list", async () => {
  await plant(s, [{ channel: channel(0), language: "or" }]);
  await build(0);
  await force(s, "update app.dramas set state = 'hidden'");
  await build(HOUR / MINUTE);
  const last = (await lists()).filter((l) => l.language === "or" && l.kind === "fresh").at(-1);
  assert.deepEqual([last?.version, last?.dramas], [2, []]);
});

/** Windows of ten places that hold one channel more than twice. @param {string[]} order @param {Map<string, string>} owner */
function breaches(order, owner) {
  return times(Math.max(0, order.length - 9), (i) => order.slice(i, i + 10)).filter((ten) => {
    const from = ten.map((id) => owner.get(id));
    return from.some((one) => from.filter((other) => other === one).length > 2);
  }).length;
}

test("VD-401.09 the newest come first, one channel holds at most 2 of any 10 places, and nothing is lost", async () => {
  for (const others of [120, 60]) {
    await force(s, "delete from app.dramas");
    const bulk = times(30, (i) => ({ channel: channel(0), minutes: i }));
    const rest = times(others, (i) => ({ channel: channel(1 + i), minutes: (i * 60) / others }));
    const ids = await plant(s, [...bulk, ...rest]);
    await s.seed("delete from app.feed_lists");
    await build(0);
    const order = (await lists()).find((l) => l.kind === "fresh")?.dramas ?? [];
    assert.deepEqual(order.toSorted(), ids.toSorted(), "no drama is lost");
    const owner = new Map(ids.map((id, i) => [id, i < 30 ? channel(0) : channel(i - 29)]));
    const alone = order.findLastIndex((id) => owner.get(id) !== channel(0));
    assert.equal(breaches(order.slice(0, alone + 1), owner), 0);
    // 30 of one channel need 141 places. With 60 others there are 90: only that channel is left at the end.
    if (others === 120) assert.equal(breaches(order, owner), 0);
    const theirs = order.filter((id) => owner.get(id) !== channel(0));
    assert.deepEqual(theirs, ids.slice(30), "the others keep the order of their release");
  }
});

test("VD-423.01 the newest 100 dramas are UA16: none is in a shared default list, all are in their own", async () => {
  const grown = await plant(
    s,
    times(100, (i) => ({ channel: channel(i), rating: "UA16", minutes: i / 100 })),
  );
  const calm = await plant(
    s,
    times(40, (i) => ({
      channel: channel(100 + i),
      rating: i % 2 === 1 ? "UA13" : "U",
      minutes: 60 + i,
    })),
  );
  await force(s, "update app.dramas set completed = true");
  await build(0);
  for (const { kind, genre, dramas } of await lists()) {
    const all = kind === "ua16" ? grown : calm;
    const expected = genre === "" || genre === "family" ? all : [];
    assert.deepEqual(dramas.toSorted(), expected.toSorted(), `${kind} ${genre}`);
  }
});
