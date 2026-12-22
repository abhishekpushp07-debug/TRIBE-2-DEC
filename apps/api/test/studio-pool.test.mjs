// VD-601.11: twenty Studio questions that hang, on purpose, take no connection from anybody else.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import { creator, openApi, released } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";
import { adminClient } from "../../../db/testdb.mjs";
import { startApi } from "../dist/test/harness.js";

// A statement ends itself after a second. Only here it may take longer, as long as the plan's five seconds.
const { s, call, close } = await openApi("studiopool", (env) =>
  startApi({ ...env, DB_QUERY_TIMEOUT_MS: "30000" }),
);
after(close);
await s.seed(`alter role app_user in database ${s.name} set statement_timeout = '30s'`);
const { account } = await creator(s, call);
/** @type {string[]} */
const dramas = [];
for (let i = 0; i < 5; i += 1) dramas.push((await released(s, call, [account, 5])).id);
const viewer = await s.account();

/** Five hundred public lists and five hundred of the viewer's own, ten at once: the milliseconds of the slowest ten. */
async function others() {
  let slowest = 0;
  for (let i = 0; i < 100; i += 1) {
    const since = performance.now();
    const asked = dramas.flatMap((id) => [
      call(`GET /api/v1/public/dramas/${id}/episodes`),
      call("GET /api/v1/me/dramas", { as: viewer }),
    ]);
    for (const one of await Promise.all(asked)) assert.equal(one.status, 200, one.text);
    slowest = Math.max(slowest, performance.now() - since);
  }
  return Math.round(slowest);
}
const LINES =
  "select count(*)::int as n from pg_stat_activity where datname = current_database() and application_name = 'tribe-api'";
const lines = async () => only(await s.seed(LINES)).n;
const waiting = async () => only(await s.seed(`${LINES} and wait_event_type = 'Lock'`)).n;

test("VD-601.11 20 Studio questions of 5 seconds hold the Studio's own 4 connections; 1,000 other calls go on, all answered", async (t) => {
  const alone = await others();
  const lock = await adminClient(s.name);
  t.after(() => lock.end());
  await lock.query("begin; lock table app.media_jobs in access exclusive mode");
  const since = performance.now();
  const home = "GET /api/v1/me/studio/home";
  const hung = Array.from({ length: 20 }, () => call(home, { as: account }));
  while ((await waiting()) < 4) await wait(20);
  const beside = await others();
  await wait(5000 - (performance.now() - since));
  assert.equal(await waiting(), 4, "held for five seconds");
  assert.ok((await lines()) <= 15, "ten, four and one");
  await lock.query("rollback");
  const answers = (await Promise.all(hung)).map(({ status }) => status);
  assert.equal(answers.filter((status) => status === 200).length, 4);
  assert.equal(answers.filter((status) => status === 503).length, 16);
  const load = String(loadavg()[0]?.toFixed(1));
  t.diagnostic(
    `slowest ten of 1,000: ${String(alone)} ms alone, ${String(beside)} ms beside, load ${load}`,
  );
});
