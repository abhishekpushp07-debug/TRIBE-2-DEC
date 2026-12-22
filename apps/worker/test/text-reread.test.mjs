// VD-223.12: a changed word list is read into everything that is public; what it finds makes a case and stays where it is.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { creator } from "../../../db/test/drama-api.ts";
import { pause, startWorker, until } from "../../../db/test/outbox-kit.ts";
import { openSearch } from "../../../db/test/search-app.ts";
import { Outbox } from "../dist/src/outbox.js";
import { rereader } from "../dist/src/safety/reread.js";

const { s, call, close } = await openSearch("reread");
after(close);
const options = { leaseMs: 30_000, batch: 5, maxAttempts: 1, backoffMs: 1 };
const outbox = new Outbox(s.worker, { now: () => new Date() }, "w-words", {}, options);
/** @type {object[]} */
const said = [];
const step = rereader(outbox, (_, { edition, cases }) => said.push({ edition, cases }));

/** Ten thousand live titles, two of them with the word nobody forbids yet. The rows of the search are no part of this. */
async function crowd() {
  const { account, channel } = await creator(s, call);
  await s.seed("set session_replication_role = replica");
  const rows = await s.seed(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     select $1, $2, case n when 17 then 'Zorvanik ka raaz' when 9000 then 'Raat aur z o r v a n i k' else 'Kahani ' || n end,
       'hi', '{family}', 'U', false, 'published', now() from generate_series(1, 10000) n returning id, title, channel_id`,
    [channel.id, account.id],
  );
  await s.seed("set session_replication_role = origin");
  return rows;
}
/** The time that 95 of 100 page reads keep, each of a page no copy is kept of. @param {{ id: string }[]} dramas */
async function pages(dramas) {
  const times = [];
  for (const { id } of dramas) {
    const began = performance.now();
    assert.equal((await call(`GET /api/v1/public/dramas/${id}`)).status, 200);
    times.push(performance.now() - began);
  }
  return times.toSorted((a, b) => a - b)[Math.floor(times.length * 0.95)] ?? 0;
}
/** The round as the worker runs it: a breath after each batch. */
async function read() {
  while (await step()) await pause(100);
}

test("VD-223.12 one new word finds the two among 10,000 live titles; both make a case, nothing is hidden, pages stay as fast", async () => {
  const live = await crowd();
  await read();
  assert.deepEqual(await s.seed("select from app.cases"), []);
  await s.asWorker("insert into app.language_words values ('hi', 'word', 'abuse', 'zorvanik')");
  const before = await pages(live.slice(100, 700));
  const began = performance.now();
  const [during] = await Promise.all([pages(live.slice(1000, 1600)), read()]);
  const seconds = Math.round((performance.now() - began) / 1000);
  const planted = live.filter(({ title }) => /z ?o ?r ?v/iu.test(title)).map(({ id }) => id);
  const cases = await s.seed("select target_id, category from app.cases order by target_id");
  assert.deepEqual(
    cases.map((c) => [c.target_id, c.category]),
    planted.toSorted().map((id) => [id, "harassment"]),
  );
  const hidden = "select from app.dramas where channel_id = $1 and (held or state <> 'published')";
  assert.deepEqual(await s.seed(hidden, [live[0]?.channel_id]), []);
  assert.ok(seconds < 600);
  await read();
  assert.equal(
    (await s.seed("select from app.cases")).length,
    2,
    "known words make no second case",
  );
  const load = Number((loadavg()[0] ?? 0).toFixed(2));
  console.log(JSON.stringify({ evidence: "VD-223.12", seconds, before, during, load }));
  if (load < 4) assert.ok(during < before * 1.5 + 5, `${during} ms, ${before} ms before`);
  else console.log("not timed");
});

test("VD-223.12 the running worker does it by itself", async (t) => {
  await s.asWorker("insert into app.language_words values ('hi', 'word', 'abuse', 'zorvanika')");
  const running = startWorker(t, String(s.worker.options.connectionString));
  const behind = "select from app.word_state where read < edition";
  assert.ok(await until(async () => (await s.seed(behind)).length === 0, 60_000));
  assert.equal(await running.stop(), 0);
});
