// VD-105, VD-118, VD-119 (plan 07): the public drama page and its episode pages, through the real API.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import {
  creator,
  key,
  mover,
  openApi,
  released as release,
  slots,
} from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("page", startApi);
after(close);
const { account: as, handle, channel } = await creator(s, call);

const PUBLIC = "/api/v1/public/dramas";
/** @param {string} id @param {string} route @param {object} [body] */
const move = (id, route, body) => mover(call, as, id)(route, body);
/** @param {number} count */
const released = async (count) => (await release(s, call, [as, count])).id;

test("VD-118 the page holds the allowed members only, and a locked card no address of any kind", async () => {
  const id = await released(8);
  const page = await call(`GET ${PUBLIC}/${id}`);
  assert.equal(page.status, 200, page.text);
  const members =
    "age_step ai_made away channel completed cover descriptors episodes free_episodes genres id language next next_drama_id order planned_episodes published_at rating released share synopsis title total trailer wall";
  assert.equal(Object.keys(page.body).toSorted().join(" "), members);
  assert.deepEqual(Object.keys(page.body.channel).toSorted(), ["handle", "id", "name"]);
  assert.deepEqual([page.body.channel.handle, page.body.channel.id], [handle, channel.id]);
  assert.deepEqual(
    page.body.episodes.map((e) => e.number),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  for (const card of page.body.episodes) {
    const open = card.number <= 5;
    const names = "duration_ms free id number poster season share title".split(" ");
    const expected = open ? [...names, "play", "synopsis"].toSorted() : names;
    assert.deepEqual(Object.keys(card).toSorted(), expected);
    assert.deepEqual([card.free, card.poster], [open, open ? "card.jpg" : null]);
  }
  const files = await s.seed(
    "select m.id, m.package as code, m.object_key as handle from app.media_assets m join app.episodes e on e.id = m.episode_id where e.drama_id = $1",
    [id],
  );
  const secrets = [as.id, ...files.flatMap((file) => [file.id, file.code, file.handle])];
  assert.equal(secrets.length, 25);
  assert.deepEqual(
    secrets.filter((secret) => page.text.includes(secret)),
    [],
  );
});

test("VD-118 guest, owner and a stranger get the same bytes under the rule's header, then a 304", async () => {
  const id = await released(1);
  const answers = await Promise.all(
    [undefined, as, await s.account()].map((who) => call(`GET ${PUBLIC}/${id}`, { as: who })),
  );
  assert.equal(new Set(answers.map((a) => a.text)).size, 1);
  const headers = answers.at(0)?.headers;
  assert.match(
    headers?.get("cache-control") ?? "",
    /^public, max-age=10, s-maxage=(?:1[1-9]|2\d|30), stale-while-revalidate=10,/u,
  );
  assert.equal(headers?.get("x-correlation-id"), null);
  const again = await call(`GET ${PUBLIC}/${id}`, { ifNone: headers.get("etag") ?? "" });
  assert.deepEqual([again.status, again.text], [304, ""]);
});

test("VD-118 a draft, hidden or held episode never shows and is not counted", async () => {
  const id = await released(9);
  await slots(call, as, [id, 3]);
  await call(`POST /api/v1/dramas/${id}/episodes`, {
    as,
    key: key(),
    body: { episodes: [{ title: "Secret" }] },
  });
  await move(id, "episodes/hide", { from: 6 });
  await s.asWorker("update app.episodes set held = true where drama_id = $1 and number = 7", [id]);
  const page = await call(`GET ${PUBLIC}/${id}`);
  assert.equal(page.status, 200, page.text);
  assert.deepEqual(
    page.body.episodes.map((e) => e.number),
    [1, 2, 3, 4, 5, 8, 9],
  );
  assert.deepEqual([page.body.released, page.body.total, page.body.next], [7, 9, null]);
  assert.equal(page.text.includes("Secret"), false);
});

test("VD-118 cover and trailer show once they are finished", async () => {
  const id = await released(1);
  const [cover, trailer] = await s.seed(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
     select $1, $2, kind, 1, '{x}', 'k/' || gen_random_uuid(), 'ready', repeat('a', 64),
       replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1}'
     from unnest(array['cover', 'trailer']) kind returning id`,
    [as.id, id],
  );
  await s.seed("update app.dramas set cover_id = $2, trailer_id = $3 where id = $1", [
    id,
    cover?.id,
    trailer?.id,
  ]);
  await s.seed(
    "update app.media_assets set state = 'review', reason = 'SAFETY_REVIEW' where id = $1",
    [trailer?.id],
  );
  const page = await call(`GET ${PUBLIC}/${id}`);
  assert.equal(page.status, 200, page.text);
  assert.deepEqual(page.body.cover, { manifest: { v: 1 }, play: null });
  assert.equal(page.body.trailer, null);
});

test("VD-119 500 episodes page by 50 without a gap or repeat while their creator edits", async () => {
  const id = await released(500);
  const list = (await call(`GET /api/v1/dramas/${id}/episodes`, { as })).body.episodes;
  /** @type {number[]} */
  const numbers = [];
  const sizes = [];
  let page = await call(`GET ${PUBLIC}/${id}`);
  assert.equal(page.status, 200, page.text);
  for (let turn = 0; ; turn += 1) {
    numbers.push(...page.body.episodes.map((e) => e.number));
    sizes.push(page.body.episodes.length);
    const { next } = page.body;
    if (next === null) break;
    const some = list
      .slice(turn * 40, turn * 40 + 100)
      .map((e) => ({ id: e.id, title: `T${turn}` }));
    const body = { episodes: some };
    const edit = call(`POST /api/v1/dramas/${id}/episodes/rename`, { as, key: key(), body });
    [page] = await Promise.all([call(`GET ${PUBLIC}/${id}/episodes?after=${next}`), edit]);
    assert.equal(page.status, 200, page.text);
  }
  assert.deepEqual(
    numbers,
    Array.from({ length: 500 }, (_, i) => i + 1),
  );
  assert.deepEqual(new Set(sizes), new Set([50]));
  for (const after of ["x", "-1", "501", "1.5"])
    assert.equal((await call(`GET ${PUBLIC}/${id}/episodes?after=${after}`)).status, 400, after);
});

/** The page's one statement asks app.next_release once. In this disposable copy that function counts its calls. */
async function countReads() {
  await s.seed("create sequence app.page_reads");
  await s.seed("grant usage on sequence app.page_reads to public");
  await s.seed(`create or replace function app.next_release(p_drama uuid) returns timestamptz language sql volatile
    security definer set search_path = '' as $$ select null::timestamptz from nextval('app.page_reads') $$`);
  return async () => only(await s.seed("select nextval('app.page_reads')::int as n")).n;
}

test("VD-105 500 callers on a cold page cause one query, and one more for each refill", async (t) => {
  const id = await released(100);
  await new Promise((done) => setTimeout(done, 3500)); // its own release has been heard by now
  const count = await countReads();
  const [before, start] = [await count(), performance.now()];
  const answers = await Promise.all(Array.from({ length: 500 }, () => call(`GET ${PUBLIC}/${id}`)));
  const took = performance.now() - start;
  const reads = (await count()) - before - 1;
  t.diagnostic(`500 callers: ${reads} queries in ${Math.round(took)} ms`);
  assert.deepEqual(new Set(answers.map((a) => a.status)), new Set([200]));
  assert.equal(new Set(answers.map((a) => a.text)).size, 1);
  assert.ok(reads >= 1 && reads <= 1 + Math.floor(took / 2000)); // a copy is fresh for 2 s at least
});

test("VD-118 a cold page of 100 episodes over HTTP, measured", async (t) => {
  const ids = [];
  for (let i = 0; i < 9; i += 1) ids.push(await released(100));
  const times = [];
  for (const id of ids) {
    const start = performance.now();
    assert.equal((await call(`GET ${PUBLIC}/${id}`)).status, 200);
    times.push(performance.now() - start);
  }
  const median = times.toSorted((a, b) => a - b)[4] ?? 0;
  t.diagnostic(`cold drama page: median ${median.toFixed(1)} ms, load ${loadavg().join(" ")}`);
  assert.ok(median < 100);
});
