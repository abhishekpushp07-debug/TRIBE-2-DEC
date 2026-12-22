// VD-104, VD-105, VD-109, VD-118 (plan 07): what leaves the public, how fast, and what is still served without a database.
import assert from "node:assert/strict";
import { once } from "node:events";
import { connect, createServer } from "node:net";
import { after, test } from "node:test";
import { startApi } from "../dist/test/harness.js";
import {
  caller,
  creator,
  draft,
  mover,
  openApi,
  released as release,
} from "../../../db/test/drama-api.ts";

const { s, call, close } = await openApi("away", startApi);
after(close);
const { account: as, handle, channel } = await creator(s, call);

const PUBLIC = "/api/v1/public/dramas";
/** @param {number} ms */
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Waits up to 5 s for a change to reach the answer. @param {() => Promise<boolean>} seen */
async function untilChanged(seen) {
  const end = performance.now() + 5000;
  while (!(await seen())) {
    assert.ok(performance.now() < end, "the change did not arrive within 5 s");
    await wait(50);
  }
}
/** @param {number} count */
const released = (count) => release(s, call, [as, count]);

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

/** The one answer of the page and the episodes of each of these dramas. @param {string[]} ids @param {number} status */
async function same(ids, status) {
  const answers = await Promise.all(
    ids
      .flatMap((id) => [`${PUBLIC}/${id}`, `${PUBLIC}/${id}/episodes`])
      .map((r) => call(`GET ${r}`, { as })),
  );
  for (const answer of answers) {
    assert.equal(answer.status, status);
    assert.match(answer.headers.get("cache-control") ?? "", /^public, max-age=5, s-maxage=10,/u);
    assert.equal(answer.text, answers[0]?.text);
  }
  const [first] = answers;
  assert.ok(first);
  return first;
}

test("ruling 20: once public answers 410 with a reason; never released, unknown and malformed one 404", async () => {
  const [hidden, held, removed, legal] = [
    await released(1),
    await released(1),
    await released(1),
    await released(1),
  ];
  const other = await creator(s, call);
  const shut = await release(s, call, [other.account, 1]);
  await hidden.move("hide");
  /** @param {string} change @param {{ id: string }} drama */
  const platform = (change, drama) =>
    s.asWorker(`update app.dramas set ${change} where id = $1`, [drama.id]);
  await platform("held = true", held);
  await platform("state = 'removed'", removed);
  await platform("state = 'removed', by_law = true", legal);
  await s.asWorker("update app.channels set state = 'suspended' where id = $1", [other.channel.id]);
  const [bare, kept] = [await draft(call, as), await draft(call, as)];
  await platform("held = true", kept);
  await mover(call, as, kept.id)("release"); // nobody saw it, so there is nothing to explain
  await same([as.id, "x", bare.id, kept.id], 404);
  const gone = [
    await same([hidden.id, held.id], 410),
    await same([removed.id, shut.id], 410),
    await same([legal.id], 410),
  ];
  assert.deepEqual(
    gone.map((answer) => answer.body.reason),
    ["unavailable", "rules", "legal"],
  );
  for (const { text } of gone)
    for (const word of ["Rang", handle, channel.id]) assert.equal(text.includes(word), false, word);
});

test("VD-118.03 a UA16 drama plays nothing here and asks for the age step; UA13 does not", async () => {
  const { id } = await released(6);
  await s.seed("update app.dramas set rating = 'UA13', descriptors = '{sex}' where id = $1", [id]);
  const plays = async () => {
    const page = await call(`GET ${PUBLIC}/${id}`);
    return { step: page.body.age_step, open: page.body.episodes.filter((e) => "play" in e).length };
  };
  assert.deepEqual(await plays(), { step: false, open: 5 });
  await s.as(as, "update app.dramas set rating = 'UA16' where id = $1", [id]);
  await untilChanged(async () => (await plays()).step);
  const page = await call(`GET ${PUBLIC}/${id}`);
  assert.deepEqual(
    page.body.episodes.slice(0, 5).map((e) => e.play),
    [null, null, null, null, null],
  );
  assert.equal(page.text.includes("master.m3u8"), false);
});

test("VD-104.04 any web page may read a public answer; a private route still refuses its origin", async () => {
  const { id } = await released(1);
  const texts = new Set();
  for (const origin of ["https://a.example", "https://b.example", undefined]) {
    const answer = await call(`GET ${PUBLIC}/${id}`, { origin });
    assert.equal(answer.headers.get("access-control-allow-origin"), "*");
    assert.equal(answer.headers.get("access-control-allow-credentials"), null);
    assert.equal((answer.headers.get("vary") ?? "").toLowerCase().includes("origin"), false);
    texts.add(answer.text);
  }
  assert.equal(texts.size, 1);
  const own = await call("GET /api/v1/me/dramas", { as, origin: "https://a.example" });
  assert.equal(own.headers.get("access-control-allow-origin"), null);
});

test("VD-104.01 a public address in other letters is the same public answer, for everyone", async (t) => {
  const { id } = await released(1);
  const origin = "https://app.example";
  const api = await startApi({ DATABASE_URL: s.url, CORS_ALLOWLIST: origin });
  t.after(api.stop);
  await s.seed("alter function app.session_actor(bytea) rename to session_actor_away");
  const read = (/** @type {string} */ path) => caller(api.url)(`GET ${path}/${id}`, { as, origin });
  const [usual, odd] = [await read(PUBLIC), await read("/api/v1/PUBLIC/Dramas")];
  await s.seed("alter function app.session_actor_away(bytea) rename to session_actor");
  assert.deepEqual([usual.status, odd.status], [200, 200], "no session was looked up");
  for (const { headers } of [usual, odd]) {
    assert.equal(headers.get("access-control-allow-origin"), "*");
    assert.equal(headers.get("access-control-allow-credentials"), null);
    assert.equal(headers.get("vary"), null);
  }
});

test("VD-105 a withdrawn drama is gone from a busy API within seconds of the commit", async (t) => {
  const { id, move } = await released(1);
  assert.equal((await call(`GET ${PUBLIC}/${id}`)).status, 200);
  await move("hide");
  const start = performance.now();
  while ((await call(`GET ${PUBLIC}/${id}`)).status === 200)
    await new Promise((done) => setTimeout(done, 50));
  const took = performance.now() - start;
  t.diagnostic(`hidden for every reader after ${Math.round(took)} ms`);
  assert.ok(took < 5000);
});

test("VD-105 a stopped database still serves the pages it has served", async (t) => {
  const { id } = await released(2);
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

test("VD-105.03 three processes drop a held page within 5 s, also when the database dies right after", async (t) => {
  const { id } = await released(1);
  const line = await cuttable(s.url);
  t.after(line.cut);
  const three = await Promise.all([1, 2, 3].map(() => startApi({ DATABASE_URL: line.url })));
  t.after(() => Promise.all(three.map((api) => api.stop())));
  const readers = three.map((api) => caller(api.url));
  const read = () => Promise.all(readers.map((get) => get(`GET ${PUBLIC}/${id}`)));
  assert.deepEqual(
    (await read()).map((a) => a.status),
    [200, 200, 200],
  );
  await s.asWorker("update app.dramas set held = true where id = $1", [id]);
  await wait(5000);
  line.cut();
  for (let i = 0; i < 100; i += 1)
    for (const { status } of await read()) assert.ok([410, 503].includes(status), String(status));
});
