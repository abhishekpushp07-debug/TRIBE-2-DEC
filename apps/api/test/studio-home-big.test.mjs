// VD-601.08: the home of a channel of 100 dramas and 6,000 episodes, one statement and in time.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { openBig, p95 } from "../../../db/test/studio-big.ts";
import { wire } from "../../../db/test/wire.ts";
import { HOME } from "../dist/src/drama/studio/home-sql.js";
import { calm, startApi } from "../dist/test/harness.js";
import { explainAnalyze } from "../dist/test/explain/api.js";

/** @type {import("../../../db/test/wire.ts").Wire} */
let line;
const { s, call, account, channel, close } = await openBig("studiohome", async (env) => {
  line = await wire(env.DATABASE_URL ?? "", "app.dramas");
  return startApi({ ...env, DATABASE_URL: line.url });
});
after(async () => {
  await close();
  line.close();
});

/** @typedef {{ "Relation Name"?: string, "Actual Loops": number, "Actual Rows": number, Plans?: Node[] }} Node */
/** Every read of one table in a plan. @param {Node} node @param {string} table @returns {Node[]} */
const reads = (node, table) => [
  ...(node["Relation Name"] === table && node["Actual Loops"] > 0 ? [node] : []),
  ...(node.Plans ?? []).flatMap((one) => reads(one, table)),
];

test("VD-601.08 the home of 100 dramas and 6,000 episodes reads the episodes once, never drama by drama", async () => {
  const client = await s.api.connect();
  try {
    await client.query("begin");
    await client.query(
      "select set_config('try.actor_id', $1, true), set_config('try.session_epoch', '1', true)",
      [account.id],
    );
    const { Plan } = await explainAnalyze(client, HOME, [channel.id, "2026-12-21"]);
    assert.deepEqual(
      reads(Plan, "episodes").map((read) => [read["Actual Loops"], read["Actual Rows"]]),
      [[1, 500]],
    );
  } finally {
    await client.query("rollback");
    client.release();
  }
});

test("VD-601.08 2,000 calls of the home: one statement each, p95 under 300 ms", async (t) => {
  const tables = ["app.dramas", "app.episodes", "app.media_assets", "app.may_studio"];
  const before = tables.map((table) => line.sent(table));
  const took = await p95(2000, async () => {
    const read = await call("GET /api/v1/me/studio/home", { as: account });
    assert.equal(read.status, 200, read.text);
  });
  t.diagnostic(`p95 ${String(took)} ms, load ${loadavg()[0]?.toFixed(1) ?? "?"}`);
  assert.deepEqual(
    tables.map((table, i) => line.sent(table) - (before[i] ?? 0)),
    [2000, 2000, 2000, 2000],
  );
  if (calm(t)) assert.ok(took < 300, `${String(took)} ms`);
});
