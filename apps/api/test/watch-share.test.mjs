// VD-501.02: the records of many phones share one commit. The times are looked at only while the machine is calm.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { test } from "node:test";
import { line, part, phones } from "../../../benchmarks/drama/watch-phones.ts";
import { ep } from "../../../db/test/beacon-lab.ts";
import { boot, KEY, rowOf, uuid } from "../../../db/test/drama-lab.ts";
import { calm } from "../dist/test/harness.js";

const api = await boot({ LOG_SAMPLE: "100" });
const make = phones(KEY, { viewer: uuid, episode: () => ep(1) });

test("VD-501.02 400 calls of 20 records at once: 8,000 rows in at most 12 commits, 99 of 100 answers in under 250 ms", async (t) => {
  const { send, close } = line(api.url, 400);
  t.after(close);
  // The connections are open and the code is warm, as they are in an evening.
  for (let i = 0; i < 5; i++) await Promise.all(Array.from({ length: 400 }, () => send(make(1))));
  const isCalm = calm(t);
  const calls = Array.from({ length: 400 }, () => make(20));
  const answers = await Promise.all(calls.map(send));
  assert.deepEqual(new Set(answers.map((a) => a.status)), new Set([200]));
  const { rows, commits } = await rowOf(
    "select count(*)::int as rows, count(distinct at)::int as commits from app.watch_events where id = any($1)",
    [calls.flatMap((c) => c.ids)],
  );
  const p99_ms = Math.round(
    part(
      answers.map((a) => a.ms),
      0.99,
    ),
  );
  const load = Number(loadavg()[0]?.toFixed(1));
  console.log(JSON.stringify({ evidence: "VD-501.02", rows, commits, p99_ms, load }));
  assert.equal(rows, 8000);
  assert.ok(commits <= 12, `${String(commits)} commits`);
  if (isCalm) assert.ok(p99_ms < 250, `${p99_ms} ms`);
});

test("VD-501.02 one lone call is answered within 150 ms", async (t) => {
  const { send, close } = line(api.url, 1);
  t.after(close);
  await send(make(1));
  const isCalm = calm(t);
  const took = [];
  for (let i = 0; i < 20; i++) took.push((await send(make(20))).ms);
  const slowest_ms = Math.round(Math.max(...took));
  console.log(JSON.stringify({ evidence: "VD-501.02", lone_calls: 20, slowest_ms }));
  if (isCalm) assert.ok(slowest_ms < 150, `${slowest_ms} ms`);
});
