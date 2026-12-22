// VD-117 (plan 07): one access answer. The caller's word for each range of released episodes: free, granted or locked.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, draft, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
const { s, call, close } = await openApi("access", startApi);
after(close);

/** A released drama whose first `count` episodes are out. @param {number} count */
async function released(count) {
  const { account: owner } = await creator(s, call);
  const { id } = await draft(call, owner, count);
  await s.ready(id);
  /** @param {string} route @param {object} [body] */
  const move = async (route, body) => {
    const send = { as: owner, key: key(), ...(body && { body }) };
    const moved = await call(`POST /api/v1/dramas/${id}/${route}`, send);
    assert.equal(moved.status, 200, moved.text);
  };
  await move("episodes/release", { from: 1, to: count });
  await move("release");
  return { id, owner, move };
}
/** @param {string} id @param {Account} as */
const words = async (id, as) => {
  const answer = await call(`GET /api/v1/dramas/${id}/access`, { as });
  assert.equal(answer.status, 200, answer.text);
  return answer.body.ranges.map((range) => `${range.from}-${range.to} ${range.access}`);
};
/** A grant as the platform's worker writes one. @param {Account} who @param {string} drama @param {{ until?: string, episode?: string }} [limits] */
const grant = async (who, drama, { until = "infinity", episode } = {}) =>
  only(
    await s.asWorker(
      `insert into app.grants (account_id, drama_id, episode_id, source, source_key, valid_until)
       values ($1, $2, $3, 'promo', gen_random_uuid()::text, $4::timestamptz) returning id`,
      [who.id, drama, episode, until],
    ),
  ).id;
/** @param {string} id */
const revoke = (id) => s.asWorker("update app.grants set revoked_at = now() where id = $1", [id]);

test("free, owner, promo, expired, revoked and another account each get the right word", async () => {
  const { id, owner } = await released(8);
  const [none, promo, expired, other] = [
    await s.account(),
    await s.account(),
    await s.account(),
    await s.account(),
  ];
  await grant(promo, id);
  await grant(expired, id, { until: "yesterday" });
  const locked = ["1-5 free", "6-8 locked"];
  const granted = ["1-5 free", "6-8 granted"];
  assert.deepEqual(await words(id, none), locked);
  assert.deepEqual(await words(id, owner), granted);
  assert.deepEqual(await words(id, promo), granted);
  assert.deepEqual(await words(id, expired), locked);
  assert.deepEqual(await words(id, other), locked, "no grant is inherited");
  const [first, second] = [await grant(other, id), await grant(other, id)];
  await revoke(first);
  assert.deepEqual(await words(id, other), granted, "one source never takes away another");
  await revoke(second);
  assert.deepEqual(await words(id, other), locked);
});

test("a grant for one episode opens that one, and a drama may give more than five", async () => {
  const { id, owner } = await released(9);
  const reader = await s.account();
  const seven = only(
    await s.seed("select id from app.episodes where drama_id = $1 and number = 7", [id]),
  ).id;
  await grant(reader, id, { until: "tomorrow", episode: seven });
  assert.deepEqual(await words(id, reader), [
    "1-5 free",
    "6-6 locked",
    "7-7 granted",
    "8-9 locked",
  ]);
  const { revision } = (await call(`GET /api/v1/dramas/${id}`, { as: owner })).body;
  const more = { as: owner, match: revision, body: { free_episodes: 8 } };
  assert.equal((await call(`PATCH /api/v1/dramas/${id}`, more)).status, 200);
  assert.deepEqual(await words(id, reader), ["1-8 free", "9-9 locked"]);
});

test("only released episodes are named; a hidden, held, draft or unknown drama is the same 404 even with a grant", async () => {
  const { id, move } = await released(7);
  const reader = await s.account();
  await grant(reader, id);
  await move("episodes/hide", { from: 7 });
  assert.deepEqual(await words(id, reader), ["1-5 free", "6-6 granted"]);
  const { account } = await creator(s, call);
  const secret = await draft(call, account, 1);
  await grant(reader, secret.id);
  const route = (/** @type {string} */ drama) => `GET /api/v1/dramas/${drama}/access`;
  for (const drama of [secret.id, reader.id, "x"])
    assert.equal((await call(route(drama), { as: reader })).body.code, "NOT_FOUND", drama);
  await s.asWorker("update app.dramas set held = true where id = $1", [id]);
  assert.equal((await call(route(id), { as: reader })).status, 404);
  await s.asWorker("update app.dramas set held = false where id = $1", [id]);
  await move("hide");
  assert.equal((await call(route(id), { as: reader })).status, 404);
});

test("no session and an ended one are refused, and no account can write a grant", async () => {
  const { id, owner } = await released(5);
  const route = `GET /api/v1/dramas/${id}/access`;
  assert.equal((await call(route)).body.code, "NOT_AUTHENTICATED");
  const ended = await s.account();
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  assert.equal((await call(route, { as: ended })).body.code, "SESSION_EXPIRED");
  const insert =
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', 'self')";
  await assert.rejects(s.as(owner, insert, [owner.id, id]), { code: "42501" });
});

test("the answer for 500 episodes, measured", async (t) => {
  const { id, move } = await released(5);
  const { account } = await creator(s, call);
  await s.seed(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at)
     select $1, owner_id, n, 'published', now() from app.dramas, generate_series(6, 500) n where id = $1`,
    [id],
  );
  await move("episodes/hide", { from: 1 });
  const times = [];
  for (let i = 0; i < 20; i += 1) {
    const start = performance.now();
    assert.deepEqual(await words(id, account), ["2-5 free", "6-500 locked"]);
    times.push(performance.now() - start);
  }
  const median = times.toSorted((a, b) => a - b)[10] ?? 0;
  t.diagnostic(
    `access over 500 episodes: median ${median.toFixed(1)} ms, load ${loadavg().join(" ")}`,
  );
  assert.ok(median < 100);
});
