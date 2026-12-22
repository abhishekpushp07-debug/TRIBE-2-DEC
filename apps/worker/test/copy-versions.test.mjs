// VD-711.12: a new way of printing runs beside the old one until every live file is printed the new way.
import assert from "node:assert/strict";
import { test } from "node:test";
import { stills } from "../../../db/test/clips.ts";
import * as dbs from "../../../db/testdb.mjs";
import { reprint } from "../dist/src/media/reprint.js";
import { match } from "../dist/src/safety/match.js";
import { printOf } from "../dist/src/safety/print.js";
import { asWorker, clip, openShop } from "../dist/test/media/shop.js";

const { root, admin, pool, put } = await openShop("versions", dbs);
const outbox = {
  tx: (/** @type {unknown} */ _, /** @type {never} */ work) => asWorker(pool, "w")(work),
};
/** The print of a later day: other bits for the same picture. @param {Buffer} raw */
const later = (raw) => ({ ...printOf(raw.map((v) => 255 - v)), version: 2 });
/** @param {{ asset: string }} s */
const shaOf = ({ asset }) => asset.replaceAll("-", "").repeat(2);

/** Uploads the film of this seed for a new account and compares it. @param {number} seed @param {boolean} newer */
async function compare(seed, newer) {
  const s = await put(await clip(`${root}/s.mp4`, { seconds: 1 }));
  const raw = stills(seed, 20);
  const { matches } = await match(outbox, {
    mediaId: s.asset,
    sha256: shaOf(s),
    prints: newer ? [later(raw), printOf(raw)] : [printOf(raw)],
  });
  return { ...s, matches: matches.length };
}
/** Puts two files live. @param {string[]} files */
async function release(files) {
  const pass = { verdict: "pass", judge: "test", policy: "p", worst: 0, frames: [] };
  await admin.query(
    "select app.judge_media(id, repeat(replace(id::text, '-', ''), 2), $2) from app.media_assets where id = any ($1)",
    [files, pass],
  );
  await admin.query(
    "update app.media_assets set state = 'ready', package = replace(id::text, '-', ''), digest = repeat('b', 64), manifest = '{}', sha256 = repeat(replace(id::text, '-', ''), 2) where id = any ($1)",
    [files],
  );
  await admin.query(
    "update app.episodes e set media_id = m.id from app.media_assets m where m.episode_id = e.id and m.id = any ($1)",
    [files],
  );
}

test("VD-711.12 after a change of the print old and new ones both match, until every old one is printed the new way", async () => {
  const [old, other] = [await compare(1, false), await compare(2, false)];
  assert.equal((await compare(1, true)).matches, 1, "an old print is still found");
  assert.equal((await compare(3, true)).matches, 0);
  assert.equal((await compare(3, true)).matches, 1, "and a new one is found");
  const files = [old.asset, other.asset];
  await release(files);
  const print = (/** @type {{ media_id: string }} */ { media_id: id }) =>
    Promise.resolve(later(stills(id === old.asset ? 1 : 2, 20)));
  const run = { tx: asWorker(pool, "w"), version: 2, print };
  const state = async () => {
    const sql =
      "select version, seq from app.fingerprints where media_id = any ($1) order by media_id";
    const { rows } = await admin.query(sql, [files]);
    return { versions: rows.map((r) => Number(r.version)), order: rows.map((r) => String(r.seq)) };
  };
  const { order } = await state();
  assert.equal(await reprint(run), true);
  assert.deepEqual((await state()).versions, [2, 1], "in the middle of the run");
  for (const seed of [1, 2]) assert.ok((await compare(seed, true)).matches > 0, "both ways");
  assert.equal(await reprint(run), true);
  assert.equal(await reprint(run), false, "the run is over");
  assert.deepEqual(await state(), { versions: [2, 2], order }, "and who came first stays");
  for (const seed of [1, 2]) assert.ok((await compare(seed, true)).matches > 0);
});
