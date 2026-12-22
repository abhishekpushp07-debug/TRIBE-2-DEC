// VD-120.01 (plan 07): the short codes themselves: made by the release, never twice, in no order, and not to be guessed.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, key, mover, openApi, prepared } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("codes", startApi);
after(close);
const { account: as } = await creator(s, call);

/** A drama whose first episode waits for the drama to go out. */
async function waiting() {
  const id = await prepared(s, call, [as, 1]);
  await mover(call, as, id)("episodes/release", { from: 1 });
  return id;
}
/** @param {string} id */
const release = (id) => call(`POST /api/v1/dramas/${id}/release`, { as, key: key() });
/** The codes of these dramas themselves, and whether each came in the step of its release. @param {string[]} ids */
const codesOf = (ids) =>
  s.seed(
    `select s.code, s.created_at = d.published_at as same_step from app.share_codes s join app.dramas d on d.id = s.drama_id
     where s.episode_id is null and d.id = any($1)`,
    [ids],
  );

test("VD-120.01 50 dramas released at the same moment have one code of 10 letters each, made by the release; one released 50 times at once has one", async () => {
  const ids = [];
  for (let i = 0; i < 50; i += 1) ids.push(await waiting());
  const one = await waiting();
  assert.equal((await codesOf([...ids, one])).length, 0, "no code before the release");
  const answers = await Promise.all(ids.map(release));
  assert.deepEqual(new Set(answers.map((answer) => answer.status)), new Set([200]));
  const codes = await codesOf(ids);
  assert.equal(codes.length, 50);
  assert.equal(new Set(codes.map((row) => row.code)).size, 50);
  for (const { code, same_step } of codes) {
    assert.match(code, /^[0-9a-hjkmnp-tv-z]{10}$/u);
    assert.equal(same_step, true);
  }
  const many = await Promise.all(Array.from({ length: 50 }, () => release(one)));
  assert.equal(many.filter((answer) => answer.status === 200).length, 1);
  assert.equal((await codesOf([one])).length, 1);
});

/** Codes as somebody writes them who knows their letters and their length. @param {number} count */
function guesses(count) {
  const letters = "0123456789abcdefghjkmnpqrstvwxyz";
  const bytes = randomBytes(count * 10);
  return Array.from({ length: count }, (_, i) =>
    Array.from(bytes.subarray(i * 10, i * 10 + 10), (byte) => letters.charAt(byte % 32)).join(""),
  );
}

test("VD-120.01 100,000 codes hold no double and no order against time, and 1 million random tries hit none", async (t) => {
  // Without triggers and foreign keys: only the codes count here, not what they lead to.
  await s.seed("set session_replication_role = replica");
  await s.seed("truncate app.share_codes");
  await s.seed(
    `insert into app.share_codes (drama_id, created_at)
     select gen_random_uuid(), now() + n * interval '1 second' from generate_series(1, 100000) n`,
  );
  const made = only(
    await s.seed(
      `select count(distinct code)::int as n, corr(place, time) as drift, count(*) filter (where code > before)::int as rising
       from (select code, rank() over (order by code) as place, extract(epoch from created_at) as time,
         lag(code) over (order by created_at) as before from app.share_codes) placed`,
    ),
  );
  const [drift, rising] = [Number(made.drift), Number(made.rising)];
  t.diagnostic(`order against time: ${drift.toFixed(4)}; ${rising} of 99,999 rise`);
  assert.equal(made.n, 100_000);
  assert.ok(Math.abs(drift) < 0.02, "a later code stands as often before as behind");
  assert.ok(Math.abs(rising - 50_000) < 1000, "also from one code to the next");
  const hits = "select code from app.share_codes where code = any($1)";
  assert.equal((await s.seed(hits, [guesses(1_000_000)])).length, 0);
  const known = await s.seed("select code from app.share_codes limit 3");
  assert.equal((await s.seed(hits, [known.map((row) => row.code)])).length, 3, "the search finds");
});
