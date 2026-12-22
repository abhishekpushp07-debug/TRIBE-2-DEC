// VD-321: a locked drama on the phone: how long a download lives, one call for the whole of it, and three phones at most.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  creator,
  dramaA,
  dramaB,
  grant,
  number,
  passAt,
  sites,
  stranger,
} from "../../../db/test/play-lab.ts";
import { FILES, get, putFiles, store } from "../../../db/test/edge-lab.ts";
import {
  built,
  DAY,
  ms,
  newAccount,
  newDrama,
  read,
  refusal,
  rowOf,
  rowsOf,
  wait,
  worker,
} from "../../../db/test/drama-lab.ts";

const { writeBlocks } = await built("apps/worker/dist/src/watch/edge-purge.js");
const { api, edge } = sites.cloudfront;
/** @param {any} drama @param {any} [who] @param {string} [more] */
const take = (drama, who, more = "") =>
  passAt(api, `${String(drama.id)}/pass?download=1${more}`, who);
const calls = () => api.logs.filter((line) => line.includes('"msg":"request"')).length;

/** One more phone of a person. @param {any} who @param {string} name */
async function phone(who, name) {
  const token = randomBytes(32).toString("base64url");
  const { id } = await rowOf(
    `insert into app.sessions (account_id, generation, token_hash, device_hash, device_label, expires_at)
     select account_id, generation, $2, sha256(uuid_send(gen_random_uuid())), $3, expires_at from app.sessions where account_id = $1 limit 1 returning id`,
    [who.id, createHash("sha256").update(token).digest(), name],
  );
  return { id: who.id, token, session: String(id), name };
}
/** A person with access to both dramas, on so many phones. @param {number} n */
async function family(n) {
  const who = await newAccount();
  for (const drama of [dramaA, dramaB]) await grant(who, drama.id);
  const phones = [];
  for (let i = 1; i <= n; i++) phones.push(await phone(who, `Phone ${i}`));
  return { who, phones };
}

test("VD-321.03 a grant with 3 days, 7 days or no end gives a download 3, 7 and 7 days, said before a byte is loaded; an ended one gives 403", async () => {
  const at = Date.now();
  const ends = [new Date(at + 3 * DAY), new Date(at + 7 * DAY), null];
  const reads = edge.stats.reads + edge.stats.hits;
  const lives = [];
  for (const until of ends) {
    const who = await newAccount();
    await grant(who, dramaA.id, null, until);
    const r = await take(dramaA, who);
    assert.equal(r.status, 200);
    const { passes } = await read(r);
    assert.equal(passes.length, 1);
    lives.push(Math.round((ms(passes[0].expires_at) - at) / 60_000) / (24 * 60));
    assert.equal(passes[0].access_until === null, until === null);
  }
  assert.deepEqual(
    lives.map((days) => Math.round(days * 100) / 100),
    [3, 7, 7],
  );
  assert.equal(edge.stats.reads + edge.stats.hits, reads, "nothing was loaded yet");
  const late = await newAccount();
  await grant(late, dramaA.id, null, new Date(at - 1000));
  assert.deepEqual(await refusal(await take(dramaA, late)), [403, "EPISODE_LOCKED"]);
});

test("VD-321.06 a locked drama of 40 episodes with captions: one call, every file from the edge, and 403 for a stranger", async () => {
  const drama = await newDrama(creator.id, { released: 40 });
  await putFiles(drama);
  const who = await newAccount();
  await grant(who, drama.id);
  const before = calls();
  const { passes, episodes, next } = await read(await take(drama, who));
  assert.deepEqual([episodes.length, passes.length, next], [40, 1, null]);
  const [reads, hits] = [edge.stats.reads, edge.stats.hits];
  let files = 0;
  for (const e of episodes)
    for (const name of FILES) {
      const { status, text } = await get(passes[e.pass], `${String(e.path)}${name}`);
      const { package: pack } = drama.episodes[e.number - 1];
      assert.deepEqual([status, text], [200, `${String(pack)}:${name}`]);
      files++;
    }
  assert.equal(files, 240);
  assert.equal(edge.stats.reads + edge.stats.hits - reads - hits, 240, "all of it from the edge");
  await wait(100);
  assert.equal(calls() - before, 1, "one call for 40 episodes, none for a single one");
  assert.deepEqual(await refusal(await take(drama, stranger)), [403, "EPISODE_LOCKED"]);
  assert.deepEqual(await refusal(await take(drama)), [401, "NOT_AUTHENTICATED"]);
});

const names = (/** @type {any} */ said) => said.phones.map((/** @type {any} */ p) => p.device);
/** The main playlist of the seventh or sixth episode. @param {any} drama @param {number} at */
const file = (drama, at) => `${String(drama.episodes[at].package)}/master.m3u8`;

test("VD-321.08 the fourth phone gets 409 with the three names; one tap frees the first, and the fourth loads at once", async () => {
  const [one, two, three, four] = (await family(4)).phones;
  for (const p of [one, two, three]) assert.equal((await take(dramaA, p)).status, 200);
  assert.equal((await take(dramaB, one)).status, 200, "a second drama on the same phone");
  const full = await take(dramaA, four);
  assert.equal(full.status, 409);
  const said = await read(full);
  assert.deepEqual([said.code, "passes" in said], ["DOWNLOAD_PHONES", false]);
  assert.deepEqual(names(said), ["Phone 1", "Phone 2", "Phone 3"]);
  assert.equal((await passAt(api, `${String(dramaA.id)}/pass`, four)).status, 200, "it may watch");

  const freed = await take(dramaA, four, `&instead=${String(said.phones[0].id)}`);
  assert.equal(freed.status, 200);
  const [mine] = (await read(freed)).passes;
  assert.equal((await get(mine, file(dramaA, 6))).status, 200, "it works at once");
  const contact = await take(dramaA, one);
  assert.equal(contact.status, 409, "the first phone hears it at its next contact");
  assert.deepEqual(names(await read(contact)), ["Phone 2", "Phone 3", "Phone 4"]);
});

test("VD-321.08 every download of a freed phone is over at the edge or after 7 days, and what it watches goes on", async () => {
  const [one, two] = (await family(2)).phones;
  /** @param {any} drama */
  const loaded = async (drama) => (await read(await take(drama, one))).passes[0];
  const [first, more] = [await loaded(dramaA), await loaded(dramaB)];
  const [playing] = (await read(await passAt(api, `${String(dramaA.id)}/pass`, one))).passes;
  assert.ok(ms(first.expires_at) - Date.now() <= 7 * DAY);
  const instead = `&instead=${String(one?.session)}`;
  const [mine] = (await read(await take(dramaA, two, instead))).passes;
  await writeBlocks(store, worker);
  await wait(5_100); // the edge reads its list every 5 s
  const seen = [
    await get(first, file(dramaA, 6)),
    await get(more, file(dramaB, 5)),
    await get(playing, file(dramaA, 6)),
    await get(mine, file(dramaA, 6)),
  ];
  assert.deepEqual(
    seen.map((r) => r.status),
    [403, 403, 200, 200],
  );
  const over = "select number from app.passes where viewer_id = $1 and over order by number";
  assert.deepEqual(
    (await rowsOf(over, [one?.id])).map((/** @type {any} */ r) => r.number),
    [number(first), number(more)].sort(),
  );
});

test("VD-321.08 ten phones that ask at the same moment: three get a place", async () => {
  const { phones } = await family(10);
  const got = await Promise.all(phones.map(async (p) => (await take(dramaA, p)).status));
  assert.deepEqual(got.sort(), [200, 200, 200, 409, 409, 409, 409, 409, 409, 409]);
});

test("VD-321.08 a phone that signs out or whose 7 days are over leaves its place; nobody frees the phone of another person", async () => {
  const [one, two, three, four, five] = (await family(5)).phones;
  const [theirs] = (await family(1)).phones;
  const [safe] = (await read(await take(dramaA, theirs))).passes;
  for (const p of [one, two, three]) assert.equal((await take(dramaA, p)).status, 200);
  const junk = await refusal(await take(dramaA, four, "&instead=nobody"));
  assert.deepEqual(junk, [400, "VALIDATION_FAILED"]);
  const foreign = await take(dramaA, four, `&instead=${String(theirs?.session)}`);
  assert.deepEqual(await refusal(foreign), [409, "DOWNLOAD_PHONES"]);
  const kept = await rowOf("select over from app.passes where number = $1", [number(safe)]);
  assert.equal(kept.over, false, "the other person's download lives");

  await rowsOf("update app.sessions set revoked_at = now() where id = $1", [one?.session]);
  assert.equal((await take(dramaA, four)).status, 200, "one signed out");
  assert.equal((await take(dramaA, five)).status, 409);
  await rowsOf("update app.passes set ends_at = now() where session_id = $1", [two?.session]);
  assert.equal((await take(dramaA, five)).status, 200, "the days of two are over");
});
