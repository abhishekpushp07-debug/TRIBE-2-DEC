// VD-304.05: the block list cannot be read at the edge. Signatures are still checked, honest plays go on, staff are told once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { number, soon, targetOf } from "../../../db/test/check-lab.ts";
import { links } from "../../../db/test/drama-lab.ts";
import { addLines, listParts, listSite } from "../../../db/test/list-lab.ts";
import { startWorker, until } from "../../../db/test/outbox-kit.ts";
import { refusedAfter } from "../../../db/test/purge-lab.ts";

const FILE = "360/000.m4s";
const ROUND_S = 20; // how often the worker asks the edge
/** How many of these the edge gives. @param {string} url @param {string[]} targets */
const plays = async (url, targets) => {
  const got = await Promise.all(targets.map((target) => fetch(`${url}${target}`)));
  await Promise.all(got.map((r) => r.arrayBuffer()));
  return got.filter((r) => r.status === 200).length;
};

test("VD-304.05 the list is away for 5 minutes under 200 plays a second: no honest play refused, no bad signature accepted, 1 alert within 60 s", async () => {
  const s = await listSite("cloudfront");
  const { listWatch } = await listParts();
  /** @type {[second: number, name: string][]} */
  const said = [];
  let second = 0;
  const look = listWatch(s.list, (/** @type {string} */ name) => said.push([second, name]));
  const passes = Array.from({ length: 200 }, () => targetOf(s.pass(), `${s.locked}/${FILE}`));
  const cut = number();
  const cutPass = targetOf(s.pass(undefined, cut), `${s.locked}/${FILE}`);
  await addLines("pass", [cut]);
  await refusedAfter(async () => (await s.ask(cutPass)).status === 403);
  await look();
  const bad = [
    `/p/${s.drama}/${s.locked}/${FILE}`,
    targetOf(s.pass(soon(-1)), `${s.locked}/${FILE}`),
    ...passes.slice(0, 9).map((target) => target.replace(/(?<=v=)\w{16}/u, number())),
    ...passes.slice(9, 20).map((target) => target.replace(/(?<=Signature=)../u, "AA")),
  ];
  const mend = s.edge.unread();
  let [honest, accepted] = [0, 0];
  for (; second < 300; second++) {
    if (second % ROUND_S === 0) await look();
    honest += await plays(s.edge.url, passes);
    accepted += await plays(s.edge.url, bad);
  }
  assert.deepEqual([honest, accepted], [60_000, 0]);
  assert.deepEqual(said, [[0, "edge_list_unread"]], "one line, in the first round of the worker");
  assert.ok(
    s.edge.log.every((line) => line.startsWith("edge_list_unread")),
    "the edge says it too",
  );
  mend();
  await look();
  assert.deepEqual(said.at(-1), [300, "edge_list_read_again"]);
  assert.equal((await s.ask(cutPass)).status, 403, "the list counts again at once");
  await s.stop();
});

test("VD-304.03 VD-304.05 the worker as it is started keeps the supplier's own list and tells staff within 60 s when the edge cannot read it", async (t) => {
  const s = await listSite("cloudfront");
  await s.stop();
  const real = startWorker(t, links.app_worker, s.env);
  const cut = number();
  const target = targetOf(s.pass(undefined, cut), `${s.locked}/${FILE}`);
  assert.equal((await s.ask(target)).status, 200);
  await addLines("pass", [cut]);
  assert.ok((await refusedAfter(async () => (await s.ask(target)).status === 403)) < 10_000);
  assert.ok(s.edge.list.names.has(`pass:${cut}`));
  s.edge.unread();
  const from = Date.now();
  const alerts = () => real.out().split('"msg":"edge_list_unread"').length - 1;
  assert.ok(await until(() => Promise.resolve(alerts() > 0), 60_000), "staff are told");
  console.log(JSON.stringify({ evidence: "VD-304.05", alert_after_ms: Date.now() - from }));
  assert.equal(alerts(), 1);
  assert.equal(await real.stop(), 0);
});
