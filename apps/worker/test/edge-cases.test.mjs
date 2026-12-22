// VD-304.11 and .12: what an edge says, asked by one command at our double of both suppliers. The same command asks the real ones as
// soon as the owner's accounts are there; whatever differs then is mended in the double.
import assert from "node:assert/strict";
import { test } from "node:test";
import { edgeEnv, openDouble, store, SUPPLIERS } from "../../../db/test/edge-lab.ts";
import { listParts } from "../../../db/test/list-lab.ts";
import { openPurge } from "../../../db/test/purge-lab.ts";
import { toolSite } from "../../../db/test/tool-lab.ts";
import { runOrder } from "../../../scripts/drama/edge-ask.ts";
import { runCases } from "../../../scripts/drama/edge-cases.ts";

const { openList } = await listParts();
/** An edge of this supplier and what the command needs of it. @param {"cloudfront" | "bunny"} supplier */
const site = async (supplier) => {
  const env = await edgeEnv(supplier);
  await openDouble(env);
  return { env, store, purge: openPurge(env), list: openList(env) };
};

test("VD-304.12 thirty written cases of how an edge answers: our copy answers each of them as written, at both suppliers", async () => {
  for (const supplier of SUPPLIERS) {
    const seen = await runCases(await site(supplier));
    assert.equal(seen.length, 30);
    const other = seen.filter(({ want, saw }) => want !== saw);
    assert.deepEqual(other, [], supplier);
  }
});

test("VD-304.11 a changed signature, a blocked pass and a blocked drama on a warm file: 403 for each with its time, and the pass beside them plays on, at both copies", async () => {
  for (const supplier of SUPPLIERS) {
    const seen = await runOrder(await site(supplier));
    console.log(JSON.stringify({ evidence: "VD-304.11", supplier, seen }));
    assert.deepEqual(
      seen.map(({ status }) => status),
      [403, 403, 403, 403],
    );
    for (const { name, ms } of seen) assert.ok(ms < 10_000, `${name}: ${ms} ms`);
  }
});

test("VD-304.12 the command names each case that an edge answers otherwise, and ends with an error", async () => {
  const { env } = await site("cloudfront");
  // The edge looks into another store than the one that the command fills: no file is ever there.
  const { code, out } = await (await toolSite("scripts/drama/edge-ask.ts", env)).run();
  const lines = out.trim().split("\n");
  const cases = lines.filter((line) => line.includes('"want"')).map((line) => JSON.parse(line));
  const other = cases.filter(({ want, saw }) => want !== saw);
  assert.deepEqual([cases.length, code], [30, 1]);
  assert.ok(other.length >= 10 && lines.includes(`30 cases at cloudfront, ${other.length} differ`));
});
