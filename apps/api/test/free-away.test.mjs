// VD-302: free plays from start to end while nothing of ours is asked, and while nothing of ours is there. The hundred journeys
// are written in scripts/drama/load/free-journeys.ts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { shutDatabase } from "../../../db/test/cut-lab.ts";
import { HOUR, admin, adminOf, links, rowsOf, wait } from "../../../db/test/drama-lab.ts";
import { folder } from "../../../db/test/edge-lab.ts";
import { agePass, calls, freeSite, grown, manyOnShow, page } from "../../../db/test/free-lab.ts";
import { putStreams, walk } from "../../../db/test/free-streams.ts";
import { startWorker } from "../../../db/test/outbox-kit.ts";

const site = await freeSite("cloudfront");
const groups = {
  dramas: await manyOnShow(8, { released: 7 }),
  grown: await manyOnShow(2, { released: 7, rating: "UA16" }),
};
const [first] = groups.dramas;
for (const drama of [...groups.dramas, ...groups.grown]) await putStreams(drama);
const JOURNEYS = { journeys: 100, ended: 100, plays: 500, plays_ended: 500, error_cards: 0 };
/** Each page once, so that the edge has it; the age pass of a phone that took the step. */
async function open() {
  const pass = await agePass(site.api);
  for (const { id } of [...groups.dramas, ...groups.grown]) await page(site.edge, `dramas/${id}`);
  for (const drama of groups.grown) assert.equal((await grown(pass, drama)).status, 200);
  return pass;
}

/** How often each statement of this database ran so far, but for the ones of this look. */
async function statements() {
  /** @type {{ query: string, n: number }[]} */
  const rows = await rowsOf(
    `select query, sum(calls)::int as n from pg_stat_statements
     where dbid = (select oid from pg_database where datname = current_database()) and query not like '%pg_stat_statements%'
     group by 1`,
  );
  return new Map(rows.map(({ query, n }) => [query, n]));
}
/** The statements that ran between two looks. @param {Map<string, number>} from @param {Map<string, number>} to */
const ran = (from, to) =>
  [...to].filter(([query, n]) => n > (from.get(query) ?? 0)).map(([query]) => query);

test("VD-302.01 with the page open 500 plays of episodes 1 to 5 end with 0 calls at the API and 0 statements in the database", async (t) => {
  await admin.query("create extension pg_stat_statements");
  const pass = await open();
  await wait(500);
  const opened = await statements();
  await wait(4_000); // what an API does by its clock runs at least once: it hears of changes every three seconds
  const [idle, called] = [await statements(), calls(site.api)];
  const { files, ...met } = await walk(site.edge.url, groups, pass);
  await wait(500);
  const byClock = ran(opened, idle);
  const others = ran(idle, await statements()).filter((query) => !byClock.includes(query));
  assert.deepEqual(met, JOURNEYS);
  assert.ok(files > 5_000, `${files} files`);
  assert.equal(calls(site.api) - called, 0, "calls at the API");
  assert.deepEqual(others, [], "statements in the database");
  t.diagnostic(`${files} files; ${byClock.length} statements by the clock of the API all the time`);
});

test("VD-302.02 with the API, the worker and the database stopped 100 of 100 written journeys end with 0 error cards, 20 of them UA16", async (t) => {
  const jobs = startWorker(t, links.app_worker, { ...site.env, MEDIA_STORE_DIR: folder });
  while (!jobs.out().includes('"msg"')) await wait(50);
  const pass = await open();
  await site.api.stop();
  await jobs.stop();
  await shutDatabase();
  await assert.rejects(page(site.api, `dramas/${String(first?.id)}`));
  await assert.rejects(adminOf());
  assert.notEqual(jobs.child.exitCode, null);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + HOUR }); // an hour later: every page at the edge is long out of date
  const { files, ...met } = await walk(site.edge.url, groups, pass);
  assert.deepEqual(met, JOURNEYS);
  assert.ok(files > 5_000, `${files} files`);
  const other = await fetch(`${site.edge.url}/api/v1/viewer/ticket`, { method: "POST" });
  assert.equal(other.status, 504, "nothing stands behind the edge");
});
