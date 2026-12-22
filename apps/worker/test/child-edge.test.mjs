// VD-715.01 and VD-715.09 at the edge: a report about a child, signed out, shuts the address that a guest already holds, before
// anybody has looked.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { test } from "node:test";
import { boot, newDrama, rowsOf, worker } from "../../../db/test/drama-lab.ts";
import { edgeEnv, openDouble, putFiles, store } from "../../../db/test/edge-lab.ts";
import { edgeHandlers, engine, hour, openPurge } from "../../../db/test/purge-lab.ts";
import { creator, openEdge, status } from "../../../db/test/purge-lab.ts";
import { TEST_KEY } from "../../../db/test/safety-api.ts";
import { storm } from "../../../scripts/drama/child-reports.ts";

test("a hundred reports about children in twenty seconds, signed out: a hundred receipts, a hundred rows, each target refused within 60 s of its own report", async () => {
  const env = await edgeEnv("cloudfront");
  await openDouble(env);
  const api = await boot({ ...env, SAFETY_KEY: TEST_KEY, TRUST_PROXY_HOPS: "1" });
  const free = async () => {
    const x = await newDrama(creator.id, { released: 1 });
    await putFiles(x);
    const id = String(x.id);
    const folder = ["p", id, x.episodes[0].package, ""].join("/");
    return { id, ...openEdge(env)(folder, hour()) };
  };
  const targets = [];
  for (let i = 0; i < 100; i++) targets.push(await free());
  const beside = await free();
  engine(edgeHandlers({ purge: openPurge(env), store, pool: worker }));

  const { receipts, waits } = await storm(api.url, targets, 20);
  assert.equal(new Set(receipts).size, 100);
  const ids = targets.map((t) => t.id);
  const kept = await rowsOf(
    `select count(*)::int as cases, count(distinct target_id)::int as targets, sum((select count(*) from app.reports r where r.case_id = c.id))::int as reports
     from app.cases c where c.target_id = any($1) and c.sealed and c.state = 'open' and c.owner_id is null`,
    [ids],
  );
  assert.deepEqual(kept, [{ cases: 100, targets: 100, reports: 100 }]);
  assert.equal(waits.length, 100);
  assert.ok(waits.every((ms) => ms < 60_000));
  assert.equal(await status(beside, "master.m3u8"), 200, "nobody reported this one");
  const sorted = waits.toSorted((a, b) => a - b).map(Math.round);
  const measured = {
    evidence: "VD-715.09",
    reports: 100,
    middle_ms: sorted[50],
    last_ms: sorted[99],
  };
  console.log(JSON.stringify({ ...measured, load: loadavg()[0] }));
});
