// VD-105, VD-118, VD-119 (plan 07): the public drama page and its episode pages, through the real API.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer, connect } from "node:net";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import {
  caller,
  creator,
  draft,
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
    "ai_made channel completed cover descriptors episodes free_episodes genres id language next published_at rating released share synopsis title total trailer";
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
    const expected = open ? [...names, "play"].toSorted() : names;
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
    /^public, max-age=30, s-maxage=60, stale-while-revalidate=30,/u,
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
  await move(id, "episodes/hide", { from: 3 });
  await s.asWorker("update app.episodes set held = true where drama_id = $1 and number = 7", [id]);
  const page = await call(`GET ${PUBLIC}/${id}`);
  assert.equal(page.status, 200, page.text);
  assert.deepEqual(
    page.body.episodes.map((e) => e.number),
    [1, 2, 4, 5, 6, 8, 9],
  );
  assert.deepEqual([page.body.released, page.body.total, page.body.next], [7, 9, null]);
  assert.equal(page.text.includes("Secret"), false);
});

test("VD-118 cover and trailer show once they are finished", async () => {
  const id = await released(1);
  const [cover, trailer] = await s.seed(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
     select $1, $2, kind, 1, '{x}', 'k/' || gen_random_uuid(), state, repeat('a', 64),
       replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"v":1}'
     from (values ('cover', 'ready'), ('trailer', 'processing')) f (kind, state) returning id`,
    [as.id, id],
  );
  await s.seed("update app.dramas set cover_id = $2, trailer_id = $3 where id = $1", [
    id,
    cover?.id,
    trailer?.id,
  ]);
  const page = await call(`GET ${PUBLIC}/${id}`);
  assert.equal(page.status, 200, page.text);
  assert.deepEqual(page.body.cover, { manifest: { v: 1 }, play: null });
  assert.equal(page.body.trailer, null);
});

test("VD-118 unknown, malformed, draft, hidden, held, removed and suspended are the same 404 bytes", async () => {
  const [hidden, held, removed] = [await released(1), await released(1), await released(1)];
  await move(hidden, "hide");
  await s.asWorker("update app.dramas set held = true where id = $1", [held]);
  await s.asWorker("update app.dramas set state = 'removed' where id = $1", [removed]);
  const other = await creator(s, call);
  const suspended = (await draft(call, other.account)).id;
  await call(`POST /api/v1/dramas/${suspended}/release`, { as: other.account, key: key() });
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [other.channel.id]);
  const bare = (await draft(call, as)).id;
  const texts = new Set();
  for (const id of [as.id, "x", bare, hidden, held, removed, suspended])
    for (const route of [`${PUBLIC}/${id}`, `${PUBLIC}/${id}/episodes`]) {
      const answer = await call(`GET ${route}`, { as });
      assert.equal(answer.status, 404, route);
      assert.match(answer.headers.get("cache-control") ?? "", /^public, max-age=5, s-maxage=10,/u);
      texts.add(answer.text);
    }
  assert.equal(texts.size, 1);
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

/** How often the API's login read a drama page in this database. */
const pageReads = async () =>
  only(
    await s.seed(
      `select coalesce(sum(calls), 0)::int as n from pg_stat_statements
       where dbid = (select oid from pg_database where datname = current_database())
         and userid = 'app_user'::regrole and toplevel and query like '%free_episodes%as trailer%'`,
    ),
  ).n;

test("VD-105 500 callers on a cold page cause one query", async () => {
  await s.seed("create extension if not exists pg_stat_statements"); // in this disposable copy only
  const id = await released(100);
  const before = await pageReads();
  const answers = await Promise.all(Array.from({ length: 500 }, () => call(`GET ${PUBLIC}/${id}`)));
  assert.deepEqual(new Set(answers.map((a) => a.status)), new Set([200]));
  assert.equal(new Set(answers.map((a) => a.text)).size, 1);
  assert.equal((await pageReads()) - before, 1);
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

test("VD-105 a withdrawn drama is gone from a busy API within seconds of the commit", async (t) => {
  const id = await released(1);
  assert.equal((await call(`GET ${PUBLIC}/${id}`)).status, 200);
  await move(id, "hide");
  const start = performance.now();
  while ((await call(`GET ${PUBLIC}/${id}`)).status === 200)
    await new Promise((done) => setTimeout(done, 50));
  const took = performance.now() - start;
  t.diagnostic(`hidden for every reader after ${Math.round(took)} ms`);
  assert.ok(took < 5000);
});

/** The database behind a line that can be cut, as when it stops. @param {string} url */
async function cuttable(url) {
  const real = new URL(url);
  const [port, host] = [Number(real.port), real.hostname];
  /** @type {Set<import("node:net").Socket>} */
  const open = new Set();
  const server = createServer((inward) => {
    const outward = connect(port, host);
    open.add(inward).add(outward);
    inward.on("error", () => outward.destroy()).pipe(outward);
    outward.on("error", () => inward.destroy()).pipe(inward);
  }).listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  real.host = `127.0.0.1:${address.port}`;
  const cut = () => {
    server.close();
    for (const socket of open) socket.destroy();
  };
  return { url: real.toString(), cut };
}
/** @param {number} ms */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

test("VD-105 a stopped database still serves the pages it has served", async (t) => {
  const id = await released(2);
  const line = await cuttable(s.url);
  t.after(line.cut);
  const own = await startApi({ DATABASE_URL: line.url });
  t.after(() => own.stop());
  const read = caller(own.url);
  const live = await read(`GET ${PUBLIC}/${id}`);
  assert.equal(live.status, 200);
  line.cut();
  await wait(3200); // past the copy's fresh time
  const old = await read(`GET ${PUBLIC}/${id}`);
  assert.deepEqual([old.status, old.text], [200, live.text]);
  await wait(8000); // past the refill window too
  assert.equal((await read(`GET ${PUBLIC}/${id}`)).text, live.text);
  const never = await read(`GET ${PUBLIC}/${as.id}`);
  assert.deepEqual([never.status, never.headers.get("cache-control")], [503, "no-store"]);
});
