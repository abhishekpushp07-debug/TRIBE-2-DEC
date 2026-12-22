// VD-403, VD-404 (plan 07): trending and the trial pool as shared answers, and how a phone weaves the pool into the feed.
import assert from "node:assert/strict";
import { hash } from "node:crypto";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { runTrials } from "../../apps/worker/dist/src/feed/trial.js";

const app = await FeedApp.open("feed_ranked", startApi, buildFeed);
after(() => app.close());

/** The phone's side: where a viewer stands with a drama, from 0 to 1. He takes the pool in this order. @param {string} viewer @param {string} drama */
const draw = (viewer, drama) => parseInt(hash("md5", viewer + drama).slice(0, 8), 16) / 2 ** 32;

test("VD-403, VD-404 trending and the pool are lists like any other", async () => {
  const ids = await plant(
    app.s,
    times(130, (i) => ({ channel: app.channel(i), language: "ta", minutes: i })),
  );
  await app.build(0);
  await app.s.seed("update app.watch_rolls set done_to = now()");
  await runTrials({ pool: app.s.worker, worker: "w-1" }, new Date());
  const trending = await app.page("language=ta&list=trending");
  assert.deepEqual([trending.status, trending.body.total, trending.body.next], [200, 100, 2]);
  assert.equal((await app.page("language=ta&list=trending&genre=family")).body.total, 100);
  const pool = await app.page("language=ta&list=trial");
  assert.deepEqual([pool.status, pool.body.total], [200, 130]);
  assert.ok(ids.includes(pool.body.dramas[0]?.id ?? ""));
  for (const query of [
    "language=ta&list=trial&genre=family",
    "language=ta&list=fresh&genre=family",
  ])
    assert.equal((await app.page(query)).status, 400, query);
});

test("VD-404.03 the feed names its trial places: 15 of 100, never two in a row, the start not left out", async () => {
  const { trial } = (await app.page("language=ta")).body;
  assert.ok(trial);
  assert.equal((await app.page("language=ta&list=trending")).body.trial, null);
  /** @param {number} place */
  const open = (place) => trial.places.includes(((place - 1) % trial.of) + 1);
  const places = times(1_000_000, (i) => open(i + 1));
  const share = places.filter(Boolean).length / 1_000_000;
  assert.ok(share >= 0.145 && share <= 0.155, `${share}`);
  assert.ok(places.slice(0, 10).filter(Boolean).length >= 1.4);
  assert.equal(
    places.some((one, i) => one && places[i + 1] === true),
    false,
  );
});

test("VD-404.04 one page never shows one drama to all: each viewer takes the pool in his own order", async (t) => {
  const pool = times(150, (i) => `00000000-0000-7000-8000-${String(i).padStart(12, "0")}`);
  const seen = new Map(pool.map((id) => [id, 0]));
  for (let v = 0; v < 25_000; v += 1) {
    const mine = pool
      .map((id) => ({ id, at: draw(`viewer-${v}`, id) }))
      .toSorted((a, b) => a.at - b.at);
    for (const { id } of mine.slice(0, 3)) seen.set(id, (seen.get(id) ?? 0) + 1);
  }
  const counts = [...seen.values()];
  const near = counts.filter((n) => n >= 450 && n <= 550).length;
  t.diagnostic(
    `75,000 shows over 150 dramas: ${Math.min(...counts)} to ${Math.max(...counts)} each, ${near} of 150 within 450 to 550`,
  );
  assert.ok(near >= 135 && Math.min(...counts) > 400);
  const viewer = "0b0f4a52-6a7e-4d0e-9d0a-5b8f2f0f3c11";
  const drama = pool[7] ?? "";
  const told = await app.s.seed("select app.trial_draw($1, $2)::float as n", [viewer, drama]);
  assert.deepEqual(told, [{ n: draw(viewer, drama) }], "the server knows the same order");
});
