// VD-501.04: a normal stop writes and answers every record that waits before the process ends.
import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { beacon, send, ticket } from "../../../db/test/beacon-lab.ts";
import { admin, adminOf, boot, refusal, rowOf, wait } from "../../../db/test/drama-lab.ts";

const HTTP = pathToFileURL(new URL("../dist/src/http.js", import.meta.url).pathname).href;
/** Inside the API: says once how many calls are in its hands, when there are 45. */
const TELL = `import { createRequire } from "node:module";
  const { state } = createRequire(${JSON.stringify(HTTP)})(${JSON.stringify(new URL(HTTP).pathname)});
  const look = setInterval(() => { if (state.inflight < 45) return; console.log("all 45 are in"); clearInterval(look); }, 5);
  look.unref();`;

test("VD-501.04 SIGTERM with 900 records waiting: 900 rows, 45 answers of 200, exit within 10 s; a call after the signal is 503 SHUTTING_DOWN", async (t) => {
  const { name } = await rowOf("select current_database() as name");
  await admin.query(
    `alter role app_user in database ${String(name)} set statement_timeout = '20s'`,
  );
  const api = await boot({
    DB_QUERY_TIMEOUT_MS: "20000",
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(TELL)}`,
  });
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("lock table app.watch_events in share mode"); // every write waits for this
  const twenty = () => Array.from({ length: 20 }, () => beacon({ share: "stop" }));
  const all = Array.from({ length: 45 }, () => send(ticket(), twenty(), { at: api }));
  const inside = () => api.logs.some((line) => line.includes("all 45 are in"));
  for (let i = 0; i < 400 && !inside(); i++) await wait(25);
  assert.ok(inside(), "45 calls of 20 records wait in the process");
  api.proc.kill("SIGTERM");
  const from = performance.now();
  while (!api.logs.some((line) => line.includes('"msg":"draining"'))) await wait(5);
  const late = await send(ticket(), twenty(), { at: api });
  assert.equal(late.headers.get("retry-after"), "5");
  assert.deepEqual(await refusal(late), [503, "SHUTTING_DOWN"]);
  await lock.query("commit");
  assert.deepEqual(
    (await Promise.all(all)).map((r) => r.status),
    Array(45).fill(200),
  );
  assert.equal(await api.exited, 0);
  const took = performance.now() - from;
  assert.ok(took < 10_000, `${String(Math.round(took))} ms`);
  const { n } = await rowOf(
    "select count(distinct id)::int as n from app.watch_events where share = 'stop'",
  );
  assert.equal(n, 900, "the 900 and nothing of the late call");
});
