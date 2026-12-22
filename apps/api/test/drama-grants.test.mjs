// VD-303.03, 303.08, 305.01 and 305.08 with the plan's numbers: what a grant opens, what is left when it ends or one of two ends, and
// that no answer with a pass is kept anywhere.
import assert from "node:assert/strict";
import { mock, test } from "node:test";
import { creator, dramaA, grant, number, pass, sites } from "../../../db/test/play-lab.ts";
import { get, putFiles } from "../../../db/test/edge-lab.ts";
import {
  admin,
  ask,
  asWorker,
  HOUR,
  inLines,
  ms,
  newAccount,
  newDrama,
  read,
  refusal,
  rowsOf,
  uuid,
} from "../../../db/test/drama-lab.ts";

const both = Object.values(sites);

test("a grant for episodes 6 and 8 opens those two and does not grow when episode 9 is released", async () => {
  const x = await newDrama(creator.id, { released: 8, drafts: 1 });
  await putFiles(x);
  const who = await newAccount();
  for (const i of [5, 7]) await grant(who, x.id, x.episodes[i].id);
  const packages = x.episodes.map((/** @type {any} */ e) => String(e.package));
  /** What each pass of an answer opens of the episodes 6 to 9. @param {any} body */
  const opened = async (body) => {
    const seen = [];
    for (const { base, query } of body.passes) {
      const own = packages.find((/** @type {string} */ one) => base.includes(one));
      const on = (/** @type {number} */ n) => base.replaceAll(own, packages[n - 1]);
      const four = [6, 7, 8, 9].map((n) => get({ base: on(n), query }, "master.m3u8"));
      seen.push((await Promise.all(four)).map(({ status }) => status));
    }
    return seen;
  };
  const want = [
    [200, 403, 403, 403],
    [403, 403, 200, 403],
  ];
  const all = async () => {
    for (const { api } of both) {
      const body = await read(await pass(api, x.id, who));
      assert.deepEqual(
        body.episodes.map((/** @type {any} */ e) => e.number),
        [6, 8],
      );
      assert.deepEqual(await opened(body), want);
    }
  };
  await all();
  await admin.query(
    "update app.episodes set state = 'published', published_at = now() where id = $1",
    [x.episodes[8].id],
  );
  await all();
});

test("200 grants that end during play: from that moment no new pass, and every last pass is dead within 2 hours", async () => {
  const people = await Promise.all(
    Array.from({ length: 200 }, async (_, i) => {
      const who = await newAccount();
      const site = both[i % 2] ?? sites.bunny;
      const id = await grant(who, dramaA.id);
      return {
        who,
        id,
        api: site.api,
        last: (await read(await pass(site.api, dramaA.id, who))).passes[0],
      };
    }),
  );
  // One half is taken back, the other half runs out.
  const half = (/** @type {number} */ side) =>
    people.filter((_, i) => i % 4 < 2 === (side === 0)).map(({ id }) => id);
  await asWorker("update app.grants set revoked_at = now() where id = any ($1)", [half(0)]);
  await asWorker("update app.grants set valid_until = now() where id = any ($1)", [half(1)]);
  const end = Date.now();
  const answers = new Set();
  await inLines(people, async ({ who, api }) => {
    answers.add((await refusal(await pass(api, dramaA.id, who))).join(" "));
  });
  assert.deepEqual([...answers], ["403 EPISODE_LOCKED"]);
  const segment = `${String(dramaA.episodes[6].package)}/360/000.m4s`;
  /** @type {number[]} */
  const lasted = [];
  mock.timers.enable({ apis: ["Date"], now: end });
  for (const { last } of people) {
    const ends = ms(last.expires_at);
    /** @type {number[]} */
    const seen = [];
    for (const at of [ends - 1000, ends + 1000]) {
      mock.timers.setTime(at);
      seen.push((await get(last, segment)).status);
    }
    assert.deepEqual(seen, [200, 403]);
    lasted.push((ends - end) / HOUR);
  }
  mock.timers.reset();
  assert.ok(Math.max(...lasted) < 2, `${Math.max(...lasted)} hours`);
});

test("two grants on one drama: taking back one changes nothing, taking back the other closes it, and both rows stay with their dates", async () => {
  const who = await newAccount();
  const promo = await grant(who, dramaA.id);
  const staff = uuid();
  await admin.query(
    "insert into app.grants (id, account_id, drama_id, source, source_key) values ($1, $2, $3, 'staff', 'CASE-12')",
    [staff, who.id, dramaA.id],
  );
  const back = (/** @type {string} */ id) =>
    asWorker("update app.grants set revoked_at = now() where id = $1", [id]);
  await back(promo);
  assert.equal((await pass(sites.bunny.api, dramaA.id, who)).status, 200);
  await back(staff);
  assert.deepEqual(await refusal(await pass(sites.bunny.api, dramaA.id, who)), [
    403,
    "EPISODE_LOCKED",
  ]);
  const rows = await rowsOf(
    "select source, created_at, revoked_at from app.grants where account_id = $1 order by source",
    [who.id],
  );
  assert.deepEqual(
    rows.map((/** @type {any} */ r) => [r.source, r.created_at <= r.revoked_at]),
    [
      ["promo", true],
      ["staff", true],
    ],
  );
});

test("two pass calls with one Idempotency-Key give two fresh passes, and nothing keeps their answers", async () => {
  const who = await newAccount();
  await grant(who, dramaA.id);
  const headers = { "idempotency-key": uuid() };
  const receipts = async () => (await rowsOf("select 1 from app.idempotency_keys")).length;
  const numbers = new Set();
  for (const { api } of [sites.bunny, sites.bunny, sites.cloudfront, sites.cloudfront]) {
    const r = await ask(api, `POST /api/v1/dramas/${String(dramaA.id)}/pass`, { who, headers });
    assert.equal(r.headers.get("cache-control"), "private, no-store");
    numbers.add(number((await read(r)).passes[0]));
  }
  assert.equal(numbers.size, 4);
  assert.equal(await receipts(), 0);
});
