// VD-501.03: the database stands still, calls keep coming. They are told at once to come back, nothing piles up, and whatever was
// acknowledged is there afterwards. benchmarks/drama/watch-pause.ts does the same for a whole minute.
import assert from "node:assert/strict";
import { test } from "node:test";
import { phones } from "../../../benchmarks/drama/watch-phones.ts";
import { standstill, TELL_HEAP } from "../../../benchmarks/drama/watch-pause.ts";
import { ep } from "../../../db/test/beacon-lab.ts";
import { boot, KEY, links, rowOf, uuid } from "../../../db/test/drama-lab.ts";
import { gate } from "../../../db/test/outbox-kit.ts";
import { calm } from "../dist/test/harness.js";

test("VD-501.03 the database stands still at 3,000 records a second: 503 in under 200 ms, nothing piles up, nothing acknowledged is lost", async (t) => {
  const door = await gate(t, links.app_user);
  const settings = { DATABASE_URL: door.url, NODE_OPTIONS: TELL_HEAP, LOG_SAMPLE: "100" };
  const api = await boot(settings);
  const make = phones(KEY, { viewer: uuid, episode: () => ep(1) });
  const isCalm = calm(t);
  const load = { seconds: 10, records_a_second: 3000, records_a_call: 20 };
  const { seen, acknowledged } = await standstill({ api, gate: door, make, ...load });
  console.log(JSON.stringify({ evidence: "VD-501.03", ...load, ...seen }));
  assert.ok(seen.later > 1000, "calls went on coming");
  assert.equal(seen.later_not_503, 0);
  if (isCalm) assert.ok(seen.later_slowest_ms < 200, `${seen.later_slowest_ms} ms`);
  assert.ok(seen.later_p99_ms < 1000, "nobody waits in a line for a database that is away");
  assert.ok(seen.shortest_wait_s >= 5 && seen.longest_wait_s <= 30 && seen.longest_wait_s > 20);
  assert.ok(seen.most_rows_held <= 20_000);
  assert.ok(seen.heap_growth_mb < 50);
  assert.ok(seen.back_after_ms < 5000, "it notices by itself that the database goes on");
  const { n } = await rowOf(
    "select count(distinct id)::int as n from app.watch_events where id = any($1)",
    [acknowledged],
  );
  assert.equal(n, acknowledged.length);
});
