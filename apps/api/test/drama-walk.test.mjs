// VD-119 (plan 07): a drama of 500 episodes in pages of 50: what happens between two pages, odd page values, and what a release
// costs the pages that do not hold it. Through the real API, its line to the database counted, and an edge before it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, mover, openApi, prepared } from "../../../db/test/drama-api.ts";
import { PageEdge } from "../../../db/test/page-edge.ts";
import { wire } from "../../../db/test/wire.ts";
import { startApi } from "../dist/test/harness.js";

const PUBLIC = "/api/v1/public/dramas";
/** @type {Awaited<ReturnType<typeof wire>>} */
let line;
let api = "";
const { s, call, close } = await openApi("walk", async (env) => {
  line = await wire(String(env.DATABASE_URL), "");
  const started = await startApi({ ...env, DATABASE_URL: line.url });
  api = started.url;
  return started;
});
after(async () => {
  await close();
  line.close();
});
const { account: as } = await creator(s, call);

/** @param {number} ms */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** The numbers from 1. @param {number} last */
const upTo = (last) => Array.from({ length: last }, (_, i) => i + 1);

/** A public drama of 500 slots; only these are out. @param {[from: number, to: number][]} out */
async function drama(out) {
  const id = await prepared(s, call, [as, 500]);
  const move = mover(call, as, id);
  for (const [from, to] of out) await move("episodes/release", { from, to });
  await move("release");
  return { id, move };
}
/** The ids of a drama's episodes that are out, or of its drafts. @param {string} id @param {string} state */
const inState = async (id, state) => {
  const rows = await s.seed(
    "select id from app.episodes where drama_id = $1 and state = $2 order by number",
    [id, state],
  );
  return rows.map((row) => row.id);
};

/** @typedef {{ episodes: { id: string, number: number }[], next: number | null }} Body */
/**
 * From the first page to the last by `next`. Between two pages `then` may change the drama.
 * @template {{ status: number, body: Body }} T
 * @param {string} id @param {(address: string) => Promise<T>} read @param {(pages: number) => Promise<unknown>} [then]
 */
async function walk(id, read, then) {
  /** @type {(T & { address: string })[]} */
  const pages = [];
  /** @type {string | null} */
  let address = `${PUBLIC}/${id}`;
  while (address !== null) {
    const page = await read(address);
    assert.equal(page.status, 200, address);
    pages.push({ ...page, address });
    await then?.(pages.length);
    const { next } = page.body;
    address = next === null ? null : `${PUBLIC}/${id}/episodes?after=${next}`;
  }
  return pages;
}
/** @param {{ body: Body }[]} pages */
const cards = (pages) => pages.flatMap((page) => page.body.episodes);

test("VD-119.01 30 drafts move, 2 go out and 1 is removed between the pages: what is public all the time is seen once, nothing twice", async () => {
  const { id, move } = await drama([
    [1, 59],
    [76, 400],
    [417, 500],
  ]);
  const before = await inState(id, "published");
  const moved = (await inState(id, "draft")).filter((_, i) => i !== 0 && i !== 16);
  assert.deepEqual([before.length, moved.length], [468, 30]);
  const removal =
    "update app.episodes set state = 'removed' where drama_id = $1 and number = 320 returning id";
  const changes = [
    () => move("episodes/order", { ids: moved.toReversed() }),
    () => move("episodes/release", { from: 60 }),
    () => move("episodes/release", { from: 401 }),
    () => s.asWorker(removal, [id]),
  ];
  const pages = await walk(
    id,
    (address) => call(`GET ${address}`),
    async (n) => changes[n - 1]?.(),
  );
  assert.deepEqual(await inState(id, "draft"), moved.toReversed(), "all 30 have moved");
  const now = new Set(await inState(id, "published"));
  assert.equal(now.size, 469);
  const seen = cards(pages).map((card) => card.id);
  assert.equal(new Set(seen).size, seen.length, "nothing twice");
  const always = before.filter((episode) => now.has(episode));
  assert.equal(always.length, 467);
  assert.deepEqual(new Set(always).difference(new Set(seen)), new Set(), "nothing left out");
  assert.deepEqual(new Set(moved).intersection(new Set(seen)), new Set(), "no draft");
});

test("VD-119.03 an odd page value is a 400 or an empty page, and a malformed one never reaches the database", async () => {
  const { id } = await drama([[1, 120]]);
  /** @param {string} value */
  const ask = async (value) => {
    const asked = line.sent(id);
    const answer = await call(`GET ${PUBLIC}/${id}/episodes?after=${value}`);
    return { ...answer, queries: line.sent(id) - asked };
  };
  const words = ["-1", "abc", "501", "1000000000000", "1.5", "", "0'; drop table app.dramas; --"];
  for (const value of [...words.map((word) => encodeURIComponent(word)), "1&after=2"]) {
    const { status, body, queries } = await ask(value);
    assert.deepEqual([status, queries], [400, 0], value);
    assert.deepEqual(body.issues, [{ path: "after", code: "invalid" }]);
  }
  const [start, end] = [await ask("0"), await ask("500")];
  assert.deepEqual([start.status, start.queries], [200, 1]);
  assert.deepEqual(
    start.body.episodes.map((card) => card.number),
    upTo(50),
  );
  assert.deepEqual([end.status, end.queries], [200, 1]);
  assert.deepEqual(JSON.parse(end.text), { episodes: [], next: null });
  assert.equal((await s.seed("select from app.dramas where id = $1", [id])).length, 1);
});

/** 10,000 readers, each on all of these pages. @param {PageEdge} edge @param {string[]} addresses */
async function crowd(edge, addresses) {
  const readers = Array.from({ length: 10_000 }, () =>
    addresses.map((address) => edge.open(address)),
  );
  const answers = await Promise.all(readers.flat());
  assert.equal(answers.length, 100_000);
  assert.ok(answers.every((answer) => answer.status === 200));
}

test("VD-119.04 10,000 readers of ten pages are ten keys with one query each for a refill, and a release changes the page that holds it and the total", async (t) => {
  const { id, move } = await drama([
    [1, 129],
    [131, 500],
  ]);
  await wait(4500); // the API has heard of the release itself
  const edge = new PageEdge(api);
  /** @param {string} address */
  const read = async (address) => {
    const { status, body } = await edge.open(address);
    /** @type {Body} */
    const page = JSON.parse(body.toString());
    return { status, body: page, text: body.toString() };
  };
  const asked = line.sent(id);
  const first = await walk(id, read);
  const addresses = first.map((page) => page.address);
  assert.equal(addresses.length, 10);
  await crowd(edge, addresses);
  assert.deepEqual([edge.calls.length, line.sent(id) - asked], [10, 10], "one for each page");
  await wait(5100); // no copy in the API may be served on
  edge.later(41_000); // and none at the edge
  await crowd(edge, addresses);
  assert.deepEqual([edge.calls.length, line.sent(id) - asked], [20, 20], "and one for each refill");
  assert.deepEqual(new Set(edge.calls), new Set(addresses));

  await move("episodes/release", { from: 130 });
  await wait(5100);
  edge.later(41_000);
  const second = await walk(id, read);
  const now = second.map((page) => page.address);
  assert.deepEqual(now, addresses, "the same ten keys");
  const changed = second.flatMap((page, i) => (page.text === first[i]?.text ? [] : [i + 1]));
  t.diagnostic(`pages with new bytes after the release of episode 130: ${changed.join(", ")}`);
  assert.deepEqual(changed, [1, 3], "the first page holds the total, the third the episode");
  const numbers = cards(second).map((card) => card.number);
  assert.deepEqual(numbers, upTo(500));
});
