// VD-424 (plan 07): the feed when its clever part, or the whole database, is away.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { p95, timing } from "./feed-scale.ts";
import { Member } from "./feed-member.ts";
import { plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const READS = Number(process.env.FALLBACK_READS ?? 1000);
const app = await FeedApp.open("feed_fallback", startApi, buildFeed);
after(() => app.close());
await plant(
  app.s,
  times(200, (i) => ({ channel: app.channel(i) })),
);
await app.build(0);

const [{ allowed = "" } = {}] = await app.s.seed(
  "select pg_get_functiondef('app.history_allowed()'::regprocedure) as allowed",
);
const FAULTS = {
  dead: [
    "alter table app.choices rename to choices_away",
    "alter table app.choices_away rename to choices",
  ],
  slow: [
    `create or replace function app.history_allowed() returns boolean language plpgsql volatile set search_path = '' as $$
       begin perform pg_catalog.pg_sleep(5); return false; end $$`,
    String(allowed),
  ],
  frozen: ["begin; lock table app.hides in access exclusive mode", "commit"],
};
for (const [name, [fault = "", cure = ""]] of Object.entries(FAULTS))
  test(`VD-424.01 with the ranking ${name} every viewer still gets trending in his language, at once`, async (t) => {
    const who = await Member.join(app);
    await who.mine();
    await app.s.seed(fault);
    /** @type {number[]} */
    const took = [];
    const read = async () => {
      const from = performance.now();
      const { status, body } = await who.ask("GET /api/v1/me/feed?language=hi");
      took.push(performance.now() - from);
      assert.equal(status, 200);
      assert.deepEqual([body.fallback, body.places.length], [true, 100]);
      const [{ list, language, version } = {}, ...more] = body.lists;
      assert.deepEqual([list, language, version, more], ["trending", "hi", null, []]);
    };
    try {
      for (let done = 0; done < READS; done += 10) await Promise.all(times(10, read));
    } finally {
      await app.s.seed(cure);
    }
    const back = performance.now();
    await who.mine();
    const away = performance.now() - back;
    assert.ok(away < 60_000);
    assert.ok(p95(took) < 100, timing(took));
    t.diagnostic(`${name}: ${READS} reads, ${timing(took)}, back after ${Math.round(away)} ms`);
  });

test("VD-424.03 the edge may serve the last good feed for a day while everything behind it is away", async () => {
  const { headers } = await app.page("language=hi");
  assert.match(headers.get("cache-control") ?? "", /stale-if-error=86400$/u);
});

test("VD-424.09 a new process without a database says it is busy and never that a list is empty", async () => {
  const lost = await startApi({ DATABASE_URL: "postgresql://app_user:x@127.0.0.1:1/none" });
  try {
    const answer = await fetch(`${lost.url}/api/v1/public/feed?language=hi`);
    assert.equal(answer.status, 503);
    assert.equal(answer.headers.get("cache-control"), "no-store");
    assert.ok(Number(answer.headers.get("retry-after")) > 0);
  } finally {
    await lost.stop();
  }
});
