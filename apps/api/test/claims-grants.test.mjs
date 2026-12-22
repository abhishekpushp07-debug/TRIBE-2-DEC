// VD-709.14: people who hold access to a claimed drama keep it, read an honest line meanwhile, and play again on its return.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { GONE_REASONS } from "@tribe/policy";
import { claim, decide, giveBack } from "../../../db/test/claims-kit.ts";
import { edgeEnv, FILES, openDouble, store } from "../../../db/test/edge-lab.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";
import { edgeWorker } from "../../../db/test/safety-worker.ts";

const env = await edgeEnv("bunny");
await openDouble(env);
const { db, call, close } = await served("claimsgrants", env);
after(close);
const work = edgeWorker(db, { env, store });

/** @typedef {{ who: import("../../../db/test/safety-kit.ts").Person, at: number }} Holder */
const PACKAGES = `select e.id, m.package from app.episodes e join app.media_assets m on m.id = e.media_id
  where e.drama_id = $1`;
/** Ten people: five hold the whole drama, five the seventh episode alone; two of each until next month. */
async function holders() {
  const d = await db.drama(8, 8);
  for (const e of await db.admin(PACKAGES, [d.id]))
    for (const file of FILES)
      await store.putJson(["p", d.id, e.package, file].join("/"), String(e.id));
  /** @type {Holder[]} */
  const people = [];
  const give = `insert into app.grants (account_id, drama_id, episode_id, source, source_key, valid_until)
    values ($1, $2, $3, 'promo', gen_random_uuid()::text, case when $4 then now() + interval '30 days' end)`;
  for (let n = 0; n < 10; n++) {
    const who = await db.person();
    const single = n >= 5;
    await db.admin(give, [who.id, d.id, single ? d.episodes[6] : null, n % 5 < 2]);
    people.push({ who, at: single ? 6 : 7 });
  }
  return { d, people };
}
/** @param {string} drama @param {Holder} holder */
const pass = (drama, { who }) => call(`POST /dramas/${drama}/pass`, {}, who);
const GRANTS = "select * from app.grants where drama_id = $1 order by id";

/** Every holder's pass opens the file it is for. @param {Awaited<ReturnType<typeof holders>>} x */
async function allPlay({ d, people }) {
  for (const holder of people) {
    const { status, body } = await pass(d.id, holder);
    assert.equal(status, 200);
    const id = String(d.episodes[holder.at]);
    const episode = { ...rowsOf(body.episodes).find((e) => e.id === id) };
    const signed = { ...rowsOf(body.passes)[Number(episode.pass)] };
    const file = [signed.base, episode.path, body.file, "?", signed.query].join("");
    const r = await fetch(file);
    assert.deepEqual([r.status, await r.text()], [200, id], file.split("?")[0]);
  }
}
/** What a holder reads while it is away: the reason, and no address. @param {string} drama @param {Holder} holder */
async function honest(drama, holder) {
  const { status, body } = await pass(drama, holder);
  assert.deepEqual([status, body.code, body.reason], [410, "GONE", "legal"]);
  assert.match(GONE_REASONS.legal.hi, /कानूनी/u, "the line every screen shows for this reason");
  assert.doesNotMatch(JSON.stringify(body), /127\.0\.0\.1|passes|base|token/u);
}

test("VD-709.14 ten grants on a claimed drama: no row changes, the pass call says why and gives no address, and on its return all ten play", async () => {
  const x = await holders();
  await allPlay(x);
  const before = await db.admin(GRANTS, [x.d.id]);
  assert.equal(before.length, 10);
  await claim(db, [x.d.id], { kind: "drama" });
  await decide(db, x.d.id, "remove");
  await work();
  for (const holder of x.people) await honest(x.d.id, holder);
  assert.deepEqual(await db.admin(GRANTS, [x.d.id]), before);
  assert.equal(await giveBack(db, 21.01), 1);
  await work();
  assert.deepEqual(await db.admin(GRANTS, [x.d.id]), before);
  await allPlay(x);
});

test("VD-709.14 a claim on one episode: who holds that one reads why, who holds the drama plays the others", async () => {
  const x = await holders();
  await claim(db, [String(x.d.episodes[6])]);
  await decide(db, String(x.d.episodes[6]), "remove");
  await work();
  for (const holder of x.people.slice(5)) await honest(x.d.id, holder);
  await allPlay({ d: x.d, people: x.people.slice(0, 5) });
  const stranger = { who: await db.person(), at: 0 };
  const refused = await pass(x.d.id, stranger);
  assert.deepEqual([refused.status, refused.body.code], [403, "EPISODE_LOCKED"]);
  await giveBack(db, 21.01);
  await work();
  await allPlay(x);
});
