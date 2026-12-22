// VD-303: how far a pass reaches: one episode, a block of them, or the whole drama with what comes out later.
import assert from "node:assert/strict";
import { test } from "node:test";
import { heard, nothingWaits } from "../../../db/test/back-lab.ts";
import { putFiles } from "../../../db/test/edge-lab.ts";
import { played, release } from "../../../db/test/pass-lab.ts";
import { laid, numbersOf, places } from "../../../db/test/pass-phone.ts";
import {
  code,
  creator,
  dramaB,
  grant,
  number,
  pass,
  passAt,
  sites,
} from "../../../db/test/play-lab.ts";
import { ask, asWorker, newAccount, newDrama, read, rowOf } from "../../../db/test/drama-lab.ts";

/** @typedef {import("@tribe/fixtures").SeededAccount} Person */
/** @typedef {import("../../../db/test/pass-phone.ts").Place} Place */
const both = Object.entries(sites);
/** @type {(from: number, to: number) => number[]} */
const run = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
/** @param {any} drama @param {number} n */
const episode = (drama, n) => drama.episodes[n - 1];
/** A drama of the shared creator, with its files at the edge. @param {object} more */
async function drama(more) {
  const made = await newDrama(creator.id, more);
  await putFiles(made);
  return made;
}
/** A grant for a block, as whoever sells one writes it. @param {Person} who @param {any} of @param {[number, number]} numbers */
const block = async (who, of, [first, last]) => {
  const { id } = await rowOf(
    `insert into app.grants (account_id, drama_id, episode_id, numbers, source, source_key)
     values ($1, $2, $3, int4range($4, $5, '[]'), 'promo', gen_random_uuid()::text) returning id`,
    [who.id, of.id, episode(of, first).id, first, last],
  );
  return String(id);
};
/** @param {string} id */
const revoke = (id) => asWorker("update app.grants set revoked_at = now() where id = $1", [id]);
/** What a person's fresh pass opens. @param {import("../dist/test/harness.js").Api} api @param {any} of @param {Person} who */
const opened = async (api, of, who) => {
  const r = await pass(api, of.id, who);
  if (r.status !== 200) return [r.status, await code(r)];
  const answer = await read(r);
  for (const [n, place] of places(answer)) assert.equal(await played(place), 200, `plays ${n}`);
  return numbersOf(answer);
};
/** The same pass turned on another episode's folder. @param {Place | undefined} place @param {any} of @param {[number, number]} numbers */
const turned = (place, of, [from, to]) => {
  assert.ok(place);
  const [own, other] = [episode(of, from).package, episode(of, to).package];
  const { base, query } = place.signed;
  return { signed: { base: base.replaceAll(own, other), query }, path: "" };
};

test("VD-303.03 grants on 6 and 8 open 6 and 8, never 7, and do not grow when 9 comes out", async () => {
  for (const [name, { api }] of both) {
    const show = await drama({ released: 8, drafts: 1 });
    const who = await newAccount();
    for (const n of [6, 8]) await grant(who, show.id, episode(show, n).id);
    const answer = await read(await pass(api, show.id, who));
    const mine = places(answer);
    assert.deepEqual([...mine.keys()], [6, 8], name);
    assert.equal(answer.passes.length, 2, "one for each episode");
    assert.equal(answer.folder_key, null, "nothing here opens a sealed folder");
    for (const n of [6, 8]) {
      assert.equal(await played(mine.get(n)), 200, `${name} ${n}`);
      assert.equal(await played(turned(mine.get(n), show, [n, 7])), 403, `${name} ${n} as 7`);
    }
    await release(show, 9);
    assert.deepEqual(await opened(api, show, who), [6, 8], `${name}, after 9 came out`);
    assert.equal(await played(turned(mine.get(8), show, [8, 9])), 403, `${name} 8 as 9`);
  }
});

test("VD-303.04 episode 41 comes out during play: the next card opens under the pass in hand, without a call", async () => {
  for (const [name, { api }] of both) {
    const show = await drama({ released: 40, drafts: 1 });
    const [holder, single] = [await newAccount(), await newAccount()];
    await grant(holder, show.id);
    await grant(single, show.id, episode(show, 40).id);
    const inHand = await read(await pass(api, show.id, holder));
    const other = await read(await pass(api, show.id, single));
    assert.deepEqual(numbersOf(inHand), run(1, 40), "41 is not out, so nobody hears of it");
    assert.ok(!JSON.stringify(inHand).includes(episode(show, 41).package));
    const given = "select count(*)::int as n from app.passes where drama_id = $1";
    const before = (await rowOf(given, [show.id])).n;
    await release(show, 41);
    const text = await (
      await ask(api, `GET /api/v1/public/dramas/${String(show.id)}/next?after=40`)
    ).text();
    const [card] = JSON.parse(text).episodes;
    assert.deepEqual([card.number, card.free, card.play], [41, false, undefined], name);
    assert.ok(!text.includes(episode(show, 41).package), "the shared bytes name no package");
    const place = laid(inHand, card);
    for (const file of ["master.m3u8", "360/index.m3u8", "360/init.mp4", "360/000.m4s"])
      assert.equal(await played(place, file), 200, `${name} ${file}`);
    assert.equal(laid(other, card), null, "a grant for one episode does not open it");
    assert.equal((await rowOf(given, [show.id])).n, before, "0 new pass calls");
  }
});

test("VD-303.04 the key of one drama opens no card of another, and every process seals alike", async () => {
  const [{ api }, other] = [sites.cloudfront, await drama({ released: 6 })];
  const who = await newAccount();
  await grant(who, dramaB.id);
  const answer = await read(await pass(api, dramaB.id, who));
  /** @param {any} of */
  const six = async (of) => {
    const r = await ask(api, `GET /api/v1/public/dramas/${String(of.id)}/next?after=5`);
    return (await read(r)).episodes[0];
  };
  assert.equal(laid(answer, await six(dramaB))?.path, `${String(episode(dramaB, 6).package)}/`);
  const wrong = laid(answer, await six(other));
  assert.notEqual(wrong?.path, `${String(episode(other, 6).package)}/`);
  assert.equal(await played(wrong), 404, "a folder that is not there, inside the own drama");
});

test("VD-303.12 a block opens its ten episodes and none of the next block, also one that joins later; taken back it closes as one", async () => {
  for (const [name, { api }] of both) {
    const show = await drama({ released: 24, drafts: 1 });
    const [first, last] = [await newAccount(), await newAccount()];
    const bought = await block(first, show, [6, 15]);
    await block(last, show, [16, 25]);
    assert.deepEqual(await opened(api, show, first), run(6, 15), `${name}: 10 of 10`);
    const mine = places(await read(await pass(api, show.id, first)));
    for (const n of run(16, 24))
      assert.equal(await played(turned(mine.get(15), show, [15, n])), 403, `${name}: 15 as ${n}`);
    assert.deepEqual(await opened(api, show, last), run(16, 24), name);
    await release(show, 25);
    assert.deepEqual(await opened(api, show, last), run(16, 25), `${name}: 25 joined the last one`);
    await grant(first, show.id, episode(show, 20).id);
    await grant(first, dramaB.id, episode(dramaB, 6).id);
    await revoke(bought);
    assert.deepEqual(await opened(api, show, first), [20], `${name}: 0 of 10, the other stays`);
    assert.deepEqual(await opened(api, dramaB, first), [6], `${name}: the other drama stays`);
    assert.deepEqual(await opened(api, show, last), run(16, 25), `${name}: another person's stays`);
  }
});

test("VD-303.12 a block taken back ends its seven day pass at both edges, unless another grant covers all of it", async () => {
  await nothingWaits();
  const show = await drama({ released: 25 });
  /** @type {[name: string, kept: (who: Person) => Promise<string>, status: number][]} */
  const cases = [
    ["nothing else", () => Promise.resolve(""), 403],
    ["its first episode alone", (who) => grant(who, show.id, episode(show, 6).id), 403],
    ["the next block", (who) => block(who, show, [16, 25]), 403],
    ["the same block from another source", (who) => block(who, show, [6, 15]), 200],
    ["the whole drama", (who) => grant(who, show.id), 200],
  ];
  /** @type {{ name: string, status: number, place: Place | undefined }[]} */
  const all = [];
  for (const [name, kept, status] of cases)
    for (const [supplier, { api }] of both) {
      const who = await newAccount();
      const id = await block(who, show, [6, 15]);
      await kept(who);
      const answer = await read(await passAt(api, `${String(show.id)}/pass?download=1`, who));
      const place = places(answer).get(7);
      assert.equal(await played(place), 200, name);
      await revoke(id);
      const over = "select over from app.passes where number = $1";
      assert.equal((await rowOf(over, [number(answer.passes[0])])).over, status === 403, name);
      all.push({ name: `${supplier}: ${name}`, status, place });
    }
  await heard();
  for (const { name, status, place } of all) assert.equal(await played(place), status, name);
});
