// VD-110.10 (plan 07): a rating that is raised while a crowd reads is in all four kinds of answer within 60 s, counted at a
// reader's phone: behind the copy on the phone, the one at the edge and the one in the process.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { times } from "./feed-world.ts";
import { DRAMAS, Origin, RAISED, openRaised, store } from "./raised-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

/** Reads of the crowd in a minute. */
const CROWD = Number(process.env.RAISED_CROWD ?? 100_000);
const { app, url, dramas } = await openRaised(startApi, buildFeed);
after(() => app.close());

let warming = true;
const part = () => (warming ? Math.random() : 1);
const origin = new Origin(url);
const edge = store(origin.read, "s-maxage", part);
const phone = store(edge, "max-age", part);
const wait = (/** @type {number} */ ms) => new Promise((done) => setTimeout(done, ms));

/** The four kinds: which addresses hold this drama, and whether what they say is from before the raise. */
const PAGES = times(5, (i) => `/api/v1/public/feed?language=pa&version=1&page=${i + 1}`);
/** @typedef {{ id: string, title: string }} Drama */
/** @type {Record<string, { at: (drama: Drama) => string[], old: (text: string, id: string) => boolean }>} */
const KINDS = {
  page: {
    at: ({ id }) => [`/api/v1/public/dramas/${id}`],
    old: (text) => !text.includes('"rating":"UA16"'),
  },
  episodes: {
    at: ({ id }) => [`/api/v1/public/dramas/${id}/episodes`],
    old: (text, id) => text.includes(`/p/${id}/`),
  },
  feed: { at: () => PAGES, old: (text, id) => text.includes(id) },
  search: {
    at: ({ title }) => [`/api/v1/public/search?q=${encodeURIComponent(title)}`],
    old: (text, id) => text.includes(id),
  },
};
const WAYS = Object.values(KINDS);

/** Work for each of these dramas, a few at a time. @param {Drama[]} some @param {(drama: Drama, i: number) => Promise<unknown>} work */
async function few(some, work) {
  for (let done = 0; done < some.length; done += 10)
    await Promise.all(some.slice(done, done + 10).map((drama, i) => work(drama, done + i)));
}
/** What one phone still shows of before: the kind, and the number of the drama. */
async function probe() {
  /** @type {{ kind: string, i: number }[]} */
  const found = [];
  await few(dramas.slice(0, RAISED), async (drama, i) => {
    for (const [kind, { at, old }] of Object.entries(KINDS)) {
      const reads = await Promise.all(at(drama).map(phone));
      if (reads.some(({ text }) => old(text, drama.id))) found.push({ kind, i });
    }
  });
  return found;
}
/** The crowd reads at the edge, a minute's part at a time, until it is told to stop: then it says how often it read. */
function startCrowd() {
  let [reading, reads] = [true, 0];
  const start = performance.now();
  const next = () => {
    const paths = WAYS[reads % 4]?.at(dramas[(reads * 7919) % DRAMAS] ?? assert.fail()) ?? [];
    return edge(paths[reads % paths.length] ?? assert.fail());
  };
  const run = (async () => {
    while (reading) {
      const due = ((performance.now() - start) / 60_000) * CROWD;
      /** @type {Promise<unknown>[]} */
      const now = [];
      for (; reads < due; reads += 1) now.push(next());
      await Promise.all(now);
      await wait(10);
    }
  })();
  return async () => {
    reading = false;
    await run;
    return reads;
  };
}
/** Seconds from a raise to the last sight of before: the longest of each kind. @param {number[]} raised */
async function watch(raised) {
  const longest = new Map(Object.keys(KINDS).map((kind) => [kind, 0]));
  const start = performance.now();
  for (let left = await probe(); left.length > 0; left = await probe()) {
    for (const { kind, i } of left) {
      const age = (performance.now() - (raised[i] ?? 0)) / 1000;
      longest.set(kind, Math.max(age, longest.get(kind) ?? 0));
    }
    assert.ok(performance.now() - start < 90_000, `still old: ${JSON.stringify(left.slice(0, 5))}`);
    await wait(500);
  }
  return [...longest];
}

test("VD-110.10 100 ratings raised while 100,000 reads a minute run: none of 400 answers is old after 60 s", async (t) => {
  await few(dramas, (drama) => Promise.all(WAYS.flatMap(({ at }) => at(drama)).map(edge)));
  assert.equal((await probe()).length, 4 * RAISED, "all of them show what is there before");
  warming = false;
  const before = origin.reads;
  const stop = startCrowd();
  /** @type {number[]} */
  const raised = [];
  for (const { id } of dramas.slice(0, RAISED)) {
    await app.s.asWorker("update app.dramas set rating = 'UA16' where id = $1", [id]);
    raised.push(performance.now());
  }
  const last = await watch(raised);
  const reads = await stop();
  const ages = last.map(([kind, age]) => `${kind} ${age.toFixed(1)} s`).join(", ");
  t.diagnostic(`last old answer: ${ages}; ${reads} reads, ${origin.reads - before} at the API`);
  for (const [kind, age] of last) assert.ok(age < 60, kind);
});
