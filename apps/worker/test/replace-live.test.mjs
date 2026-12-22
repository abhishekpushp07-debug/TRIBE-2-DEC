// VD-220.02 with real files: twenty released episodes, a hundred viewers who play them all the time through the edge, ten new
// videos that pass every check and ten that fail one. Nobody's play stops, and a file that fails changes nothing.
import assert from "node:assert/strict";
import { cp, readFile } from "node:fs/promises";
import { loadavg } from "node:os";
import { test } from "node:test";
import { house } from "../../../db/test/audience.ts";
import * as dbs from "../../../db/testdb.mjs";
import { clip, ffmpeg, one, openShop, save, seed, standIn } from "../dist/test/media/shop.js";

const { root, admin, at, put, next, row } = await openShop("live", dbs);
const { name } = await one(admin, "select current_database() as name");
const { told, open } = await house(at, String(name));

/** Twenty released episodes, each of a creator of its own, that all show one converted video. */
async function released() {
  const first = await put(await clip(`${root}/old.mp4`, { seconds: 3 }));
  assert.equal(await next(), "ready");
  const from = `${at}/p/${first.drama}/${String((await row(first)).package)}`;
  const episodes = [first];
  while (episodes.length < 20) {
    const s = await seed(admin);
    const own = s.asset.replaceAll("-", "");
    await cp(from, `${at}/p/${s.drama}/${own}`, { recursive: true });
    await admin.query(
      `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
       select $1, sha256, verdict, judge, policy, worst from app.safety_verdicts where asset_id = $2`,
      [s.asset, first.asset],
    );
    const columns = "state, sha256, digest, manifest, files, duration_ms, width, height";
    await admin.query(
      `update app.media_assets m set (${columns}, package) = (select ${columns}, $3::text from app.media_assets where id = $2) where id = $1`,
      [s.asset, first.asset, own],
    );
    await admin.query("delete from app.media_jobs where id = $1", [s.job]);
    await admin.query("update app.episodes set media_id = $2 where id = $1", [s.episode, s.asset]);
    episodes.push(s);
  }
  await admin.query("update app.dramas set state = 'published', published_at = now()");
  await admin.query("update app.episodes set state = 'published', published_at = now()");
  return episodes;
}

const film = (/** @type {string} */ file) => `${root}/${file}`;
async function made(/** @type {string} */ file, /** @type {string} */ args) {
  await ffmpeg(`${args} ${film(file)}`);
  return film(file);
}
/** The first two thirds of a file. @param {string} file */
async function cut(file) {
  const bytes = await readFile(file);
  return save(film("cut.mp4"), bytes.subarray(0, Math.floor((bytes.length * 2) / 3)));
}
/** Ten files that cannot take the place, each with what its creator is told. @returns {Promise<[string, string][]>} */
const failing = async () => [
  [await save(film("text.mp4"), "this is not a film, whatever its name says"), "NOT_VIDEO"],
  [await cut(film("old.mp4")), "DAMAGED"],
  [await clip(film("wide.mp4"), { size: "640x360" }), "NOT_VERTICAL"],
  [await clip(film("small.mp4"), { size: "180x320" }), "TOO_SMALL"],
  [await clip(film("short.mp4"), { seconds: 0.5 }), "TOO_SHORT"],
  [await made("sound.m4a", "-f lavfi -i sine=duration=3 -c:a aac"), "NOT_VIDEO"],
  [await made("two.mp4", `-i ${film("old.mp4")} -map 0:v -map 0:v -c copy`), "TWO_VIDEOS"],
  [await made("codec.mov", `-i ${film("old.mp4")} -an -c:v mjpeg`), "CODEC"],
  [await clip(film("other.mp4"), { seconds: 2, picture: "mandelbrot" }), "DIFFERENT_FILM"],
  [await clip(film("harm.mp4"), { seconds: 2 }), "SAFETY"],
];
/** @typedef {Awaited<ReturnType<typeof put>>} Seeded */
/** @param {Seeded[]} episodes */
async function fail(episodes) {
  for (const [i, [file, reason]] of (await failing()).entries()) {
    const s = await put(file, { beside: episodes[i] });
    await next("long", { judge: standIn(() => (reason === "SAFETY" ? 0.95 : 0)) });
    const stand = await row(s);
    assert.match(String(stand.reason), new RegExp(`^${reason}`, "u"), `${file}: ${stand.state}`);
  }
}
/** @param {Seeded[]} episodes */
async function succeed(episodes) {
  const sent = [];
  for (const [i, beside] of episodes.entries()) {
    const sound = `sine=frequency=${300 + i * 40}`;
    sent.push(await put(await clip(film(`good${i}.mp4`), { seconds: 2, sound }), { beside }));
  }
  const line = async () => {
    for (let i = 0; i < sent.length / 2; i++) assert.equal(await next(), "ready");
  };
  await Promise.all([line(), line()]);
  for (const s of sent) assert.equal(await told(s), (await row(s)).package, "a guest is told it");
}

test("VD-220.02 ten new files that fail change nothing for viewers, and ten good ones take the place, while a hundred clients play without a stop", async () => {
  const episodes = await released();
  const before = await Promise.all(episodes.map(told));
  const end = open(episodes, 100);
  await fail(episodes.slice(0, 10));
  await succeed(episodes.slice(10));
  const { stops, plays } = await end();
  console.log(JSON.stringify({ evidence: "VD-220.02", load: loadavg()[0], plays }));
  assert.deepEqual(stops, []);
  assert.ok(plays > 200, `${plays} plays`);
  assert.deepEqual(await Promise.all(episodes.slice(0, 10).map(told)), before.slice(0, 10));
  const { n } = await one(admin, "select count(*)::int as n from app.replacements");
  assert.equal(n, 10, "ten switches");
});
