// VD-619.01 to VD-619.04: a creator writes, reads and switches the sell plan of a drama over the API.
import assert from "node:assert/strict";
import { test } from "node:test";
import { newAccount, newDrama, rowOf, rowsOf } from "../../../db/test/drama-lab.ts";
import {
  api,
  call,
  change,
  creator,
  plan,
  save,
  stored,
  TERMS,
  told,
  turn,
} from "../../../db/test/sell-lab.ts";

/** A drama that is not out, with `slots` episodes. @param {number} slots */
const draft = async (slots) =>
  String((await newDrama(creator.id, { released: 0, drafts: slots, state: "draft" })).id);
/** 20 forms that differ in every member. */
const FORMS = Array.from({ length: 20 }, (_, i) => ({
  from_episode: 6 + i * 26,
  block_size: i % 3 === 0 ? null : i * 5,
  price_rupees: [1, 2000, 49, 199 + i][i % 4] ?? 1,
  access_days: i % 2 === 0 ? null : i * 19,
}));

test("VD-619.01 20 plans made, read and edited: every stored row is its form, in paise with INR", async () => {
  for (const [i, form] of FORMS.entries()) {
    const id = await draft(1);
    const forms = [form, { ...form, ...FORMS[(i + 7) % 20] }];
    for (const [n, wanted] of forms.entries()) {
      const saved = await save(id, wanted);
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      const { version, created_at, currency, state, ...terms } = saved.body.versions[0];
      assert.deepEqual([version, currency, state, terms], [n + 1, "INR", "planned", wanted]);
      assert.ok(Math.abs(Date.parse(created_at) - Date.now()) < 60_000);
      assert.deepEqual((await plan(id)).body, saved.body);
    }
    const rows = (await stored(id)).map((/** @type {Record<string, unknown>} */ row) => [
      row.from_episode,
      row.block_size,
      Number(row.price_paise),
      row.currency,
      row.access_days,
    ]);
    const wanted = forms.map((f) => [
      f.from_episode,
      f.block_size,
      f.price_rupees * 100,
      "INR",
      f.access_days,
    ]);
    assert.deepEqual(rows, wanted);
  }
});

const WRONG = [
  ...[0, 2001, 49.5, -1, "49", null].map((price_rupees) => ({ price_rupees })),
  ...[5, 1, 0, -6, 5.9, 501, "6", null].map((from_episode) => ({ from_episode })),
  ...[0, -10, 501, 1.5].map((block_size) => ({ block_size })),
  ...[0, 366, 1.5].map((access_days) => ({ access_days })),
  { blocks: [{ from: 5, to: 14 }] },
  { free_episodes: 4 },
  { currency: "USD" },
  { price_paise: 4900 },
  { version: 9 },
  { state: "sold" },
];

test("VD-619.01, VD-619.02 a wrong form is 400 and names its member, and nothing is stored", async () => {
  const id = await draft(8);
  for (const wrong of WRONG) {
    const refused = await change(id, { state: "planned", ...TERMS, ...wrong });
    assert.deepEqual(told(refused), [400, "VALIDATION_FAILED"], JSON.stringify(wrong));
    if (!("from_episode" in wrong) && !("price_rupees" in wrong)) continue;
    assert.equal(refused.body.issues[0].path, Object.keys(wrong)[0]);
  }
  for (const state of ["on", "off"]) {
    const smuggled = await change(id, { ...TERMS, state, from_episode: 5 });
    assert.deepEqual(told(smuggled), [400, "VALIDATION_FAILED"]);
  }
  for (const body of [{}, [], { state: "planned" }, { state: "planned", from_episode: 6 }])
    assert.equal((await change(id, body)).status, 400);
  for (const free_episodes of [4, 0, null, 5.5]) {
    const { revision } = (await call(`GET /api/v1/dramas/${id}`)).body;
    const edit = { match: revision, body: { free_episodes } };
    assert.equal((await call(`PATCH /api/v1/dramas/${id}`, edit)).status, 400);
  }
  assert.deepEqual(await stored(id), []);
  assert.equal((await call(`GET /api/v1/dramas/${id}`)).body.free_episodes, 5);
});

test("VD-619.03 blocks of 10 from episode 6 cover 47 episodes once: 5 blocks, the last holds 2, and 7 after 5 more", async () => {
  const id = await draft(47);
  await save(id, { block_size: 10 });
  const blocks = async () => (await plan(id)).body.blocks;
  const four = [6, 16, 26, 36].map((from) => ({ from, to: from + 9, episodes: 10 }));
  assert.deepEqual(await blocks(), [...four, { from: 46, to: 47, episodes: 2 }]);
  const more = { key: /** @type {const} */ (true), body: { episodes: [{}, {}, {}, {}, {}] } };
  assert.equal((await call(`POST /api/v1/dramas/${id}/episodes`, more)).status, 201);
  assert.deepEqual(await blocks(), [...four, { from: 46, to: 52, episodes: 7 }]);
  for (const size of [1, 7, 10, 46, 47, 500, null]) {
    await save(id, { block_size: size });
    const all = (await blocks()).flatMap((/** @type {{ from: number, to: number }} */ b) =>
      Array.from({ length: b.to - b.from + 1 }, (_, i) => b.from + i),
    );
    assert.deepEqual(
      all,
      Array.from({ length: 47 }, (_, i) => 6 + i),
      `blocks of ${String(size)}`,
    );
  }
  await save(id, { from_episode: 53, block_size: 10 });
  assert.deepEqual(await blocks(), [], "nothing lies behind the lock yet");
});

test("VD-619.04 20 changes of a plan on 20 days: the plan of each past day is the one that counted then", async () => {
  const id = await draft(6);
  for (let n = 1; n <= 20; n += 1) await save(id, { price_rupees: n });
  // The database's clock cannot be moved, so the versions are: one day apart, the last one saved today.
  await rowsOf(
    "update app.sell_plans set created_at = created_at - (20 - version) * interval '1 day' where drama_id = $1",
    [id],
  );
  const noon = (/** @type {number} */ n) =>
    new Date(Date.now() - (20 - n) * 86_400_000 + 3_600_000).toISOString();
  for (let n = 1; n <= 20; n += 1) {
    const { versions } = (await plan(id, {}, noon(n))).body;
    assert.deepEqual([versions.length, versions[0].version, versions[0].price_rupees], [n, n, n]);
  }
  assert.deepEqual((await plan(id, {}, noon(0))).body.versions, []);
  assert.deepEqual(told(await plan(id, {}, "yesterday")), [400, "VALIDATION_FAILED"]);
});

test("VD-619.01 a plan is its creator's: 401 without a session, 404 for another, 412 for a stale form", async () => {
  const id = await draft(6);
  await save(id);
  const body = { state: "planned", ...TERMS, price_rupees: 99 };
  const [other, left] = [await newAccount(), await newAccount()];
  await rowOf("update app.sessions set revoked_at = now() where account_id = $1", [left.id]);
  const asked = [
    { who: null, status: 401, code: "NOT_AUTHENTICATED" },
    { who: left, status: 401, code: "SESSION_EXPIRED" },
    { who: other, status: 404, code: "NOT_FOUND" },
  ];
  for (const { who, status, code } of asked) {
    assert.deepEqual(told(await plan(id, { who })), [status, code]);
    assert.deepEqual(told(await change(id, body, { who, match: 1 })), [status, code]);
  }
  for (const match of [0, 2]) {
    assert.deepEqual(told(await change(id, body, { match })), [412, "REVISION_CHANGED"]);
  }
  const bare = await call(`PATCH /api/v1/dramas/${id}/plan`, { body });
  assert.deepEqual(told(bare), [428, "PRECONDITION_REQUIRED"]);
  const nowhere = await plan("0198c8f2-0000-7000-8000-000000000000");
  assert.deepEqual(told(nowhere), [404, "NOT_FOUND"]);
  assert.equal((await stored(id)).length, 1);
});

test("VD-619.04 switching on moves the wall, closes the form, and the public page says it", async () => {
  const id = String((await newDrama(creator.id, { released: 6, drafts: 6 })).id);
  await rowsOf("update app.dramas set free_episodes = 500 where id = $1", [id]);
  await save(id);
  const early = await turn(id, "on");
  assert.deepEqual(told(early), [409, "EPISODES_STAY_FREE"]);
  assert.equal(early.body.issues[0].minimum, 6);
  await save(id, { from_episode: 7 });
  const on = await turn(id, "on");
  assert.deepEqual([on.status, on.body.versions[0].state], [200, "on"]);
  assert.equal((await call(`GET /api/v1/dramas/${id}`)).body.free_episodes, 6);
  assert.deepEqual(told(await save(id, { from_episode: 9 })), [409, "MOVE_REFUSED"]);
  const release = { key: /** @type {const} */ (true), body: { from: 7, to: 12 } };
  assert.equal((await call(`POST /api/v1/dramas/${id}/episodes/release`, release)).status, 200);
  const page = await fetch(`${api.url}/api/v1/public/dramas/${id}`);
  /** @type {{ episodes: { number: number, free: boolean }[] }} */
  const { episodes } = JSON.parse(await page.text());
  assert.deepEqual(
    episodes.map((e) => e.free),
    [...Array(6).fill(true), ...Array(6).fill(false)],
  );
  const off = await turn(id, "off");
  assert.deepEqual([off.status, off.body.versions[0].state], [200, "off"]);
  assert.equal((await call(`GET /api/v1/dramas/${id}`)).body.free_episodes, 6, "the wall stays");
});
