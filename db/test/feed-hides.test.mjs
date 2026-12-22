// VD-407 (plan 07): "not interested" in a drama or a channel, kept once and read by nobody else.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { outcome } from "./drama.ts";
import { FeedApp } from "./feed-app.ts";
import { Member, ask } from "./feed-member.ts";
import { plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_hides", startApi, buildFeed);
after(() => app.close());
const dramas = await plant(
  app.s,
  times(120, (i) => ({ channel: app.channel(i) })),
);
const drama = (/** @type {number} */ i) => dramas[i] ?? "";
const NOBODY = "00000000-0000-4000-8000-000000000000";
const rows = (/** @type {Member} */ who) =>
  app.s.seed("select target_id as id, kind, reason from app.hides where account_id = $1", [
    who.account.id,
  ]);

test("VD-407.01 a hide is one row however often it is sent, and taking it back twice is no fault", async () => {
  const a = await Member.join(app);
  const route = `/api/v1/me/hides/dramas/${drama(0)}`;
  for (const body of [{}, { reason: "seen" }, undefined]) {
    const put = await a.ask(`PUT ${route}`, body);
    assert.deepEqual([put.status, put.body.hidden], [200, true], put.text);
  }
  assert.deepEqual(await rows(a), [{ id: drama(0), kind: "drama", reason: "seen" }]);
  const channel = `/api/v1/me/hides/channels/${app.channel(3)}`;
  assert.equal((await a.ask(`PUT ${channel}`, { reason: "kind" })).status, 200);
  for (const path of [route, route, channel, channel]) {
    const gone = await a.ask(`DELETE ${path}`);
    assert.deepEqual([gone.status, gone.body.hidden], [200, false]);
  }
  assert.deepEqual(await rows(a), []);
});

test("VD-407.01 what does not exist, is held, or is no known reason is refused", async () => {
  const a = await Member.join(app);
  await app.s.seed("update app.dramas set held = true where id = $1", [drama(119)]);
  for (const path of [
    `dramas/${drama(119)}`,
    `dramas/${NOBODY}`,
    `channels/${NOBODY}`,
    `dramas/${app.channel(0)}`,
    "dramas/x",
  ])
    assert.equal((await a.ask(`PUT /api/v1/me/hides/${path}`)).status, 404, path);
  const wrong = await a.ask(`PUT /api/v1/me/hides/dramas/${drama(1)}`, { reason: "ugly" });
  assert.deepEqual([wrong.status, wrong.body.code], [400, "VALIDATION_FAILED"]);
  assert.deepEqual(await rows(a), []);
});

test("VD-407.01 nobody else reads or changes them: another account, no session, an ended session", async () => {
  const [a, b, ended] = [await Member.join(app), await Member.join(app), await Member.join(app)];
  await a.ask(`PUT /api/v1/me/hides/dramas/${drama(2)}`);
  assert.deepEqual((await b.ask("GET /api/v1/me/hides")).body.items, []);
  await b.ask(`DELETE /api/v1/me/hides/dramas/${drama(2)}`);
  await b.ask("DELETE /api/v1/me/hides");
  assert.equal((await rows(a)).length, 1);
  assert.equal((await app.s.as(b.account, "select * from app.hides")).length, 0);
  assert.equal((await app.s.as(null, "select * from app.hides")).length, 0);
  const forged = "insert into app.hides (account_id, target_id, kind) values ($1, $2, 'drama')";
  assert.equal(await outcome(app.s.as(b.account, forged, [a.account.id, drama(3)])), "42501");
  await app.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    ended.account.id,
  ]);
  for (const route of [
    "GET /api/v1/me/hides",
    `PUT /api/v1/me/hides/dramas/${drama(2)}`,
    `DELETE /api/v1/me/hides/channels/${app.channel(0)}`,
    "DELETE /api/v1/me/hides",
  ]) {
    assert.equal((await ask(app, route)).status, 401, route);
    const late = await ended.ask(route);
    assert.deepEqual([late.status, late.body.code], [401, "SESSION_EXPIRED"], route);
  }
});

test("VD-407.08 the list names each one, in pages, and one call clears it", async () => {
  const a = await Member.join(app);
  for (const id of dramas.slice(0, 105)) await a.ask(`PUT /api/v1/me/hides/dramas/${id}`);
  await a.ask(`PUT /api/v1/me/hides/channels/${app.channel(7)}`, { reason: "kind" });
  await app.s.seed("update app.dramas set held = true where id = $1", [drama(5)]);
  const first = await a.ask("GET /api/v1/me/hides");
  assert.equal(first.body.items.length, 100);
  const second = await a.ask(`GET /api/v1/me/hides?after=${first.body.next ?? ""}`);
  assert.deepEqual([second.body.items.length, second.body.next], [6, null]);
  const all = [...first.body.items, ...second.body.items];
  assert.equal(new Set(all.map((item) => item.id)).size, 106);
  assert.equal(all.find((item) => item.id === drama(5))?.name, null, "a held drama is not named");
  assert.deepEqual(
    all.filter((item) => item.kind === "channel").map(({ name, reason }) => [name, reason]),
    [["Rang", "kind"]],
  );
  assert.equal((await a.ask("DELETE /api/v1/me/hides")).status, 200);
  assert.deepEqual((await a.ask("GET /api/v1/me/hides")).body.items, []);
});

test("VD-407.10 the hides of a guest join the account once; the next account on the phone starts empty", async () => {
  const [a, b] = [await Member.join(app), await Member.join(app)];
  const guest = dramas.slice(10, 15);
  for (let turn = 0; turn < 2; turn += 1)
    for (const id of guest) await a.ask(`PUT /api/v1/me/hides/dramas/${id}`);
  assert.deepEqual([(await rows(a)).length, (await rows(b)).length], [5, 0]);
});

test("VD-420.06 the ranking hears of a hidden drama, but not when it was only seen before", async () => {
  const [a, b] = [await Member.join(app), await Member.join(app)];
  await a.ask(`PUT /api/v1/me/hides/dramas/${drama(20)}`);
  await b.ask(`PUT /api/v1/me/hides/dramas/${drama(20)}`, { reason: "seen" });
  const marks = await app.s.asWorker(
    "select viewer_id as id, kind from app.viewer_marks where drama_id = $1",
    [drama(20)],
  );
  assert.deepEqual(marks, [{ id: a.account.id, kind: "hide" }]);
});
