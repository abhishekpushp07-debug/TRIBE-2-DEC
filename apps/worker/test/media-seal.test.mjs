// VD-320.09: a locked episode whose files show nothing without their content key. The files are sealed where they lie, so there
// is one copy of the video and never two.
import assert from "node:assert/strict";
import { copyFile, cp, readFile, stat, writeFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { shows } from "../dist/src/media/same.js";
import { contentKey, seal } from "../dist/src/media/seal.js";
import { clip, converted, judged, run } from "../dist/test/media/judged.js";
import { openShop } from "../dist/test/media/shop.js";

const bench = await openShop("lock", dbs);
const { root, admin, put, next, row, stored, at, logs } = bench;
const SEED = "a seed for this test and nothing else";
const film = await clip(`${root}/film.mp4`, { seconds: 7, picture: "testsrc2" });

/**
 * One upload as the episode of this number, through the whole line; numbers above 5 lie behind the lock.
 * @param {number} number
 * @param {string} seal
 */
async function made(number, seal) {
  const s = await put(film);
  await admin.query("update app.episodes set number = $2 where id = $1", [s.episode, number]);
  assert.equal(await next("long", { seal }), "ready");
  const { package: id, manifest } = await row(s);
  const folder = `p/${s.drama}/${String(id)}`;
  const names = (await stored(folder)).map((key) => key.slice(folder.length + 1));
  const told = manifest?.seal ?? null;
  const key = told instanceof Object && "key" in told ? String(told.key) : "";
  return { at: `${at}/${folder}`, told, key, names, drama: s.drama };
}
const locked = await made(6, SEED);
const open = await made(6, "");
const free = await made(5, SEED);
const id = locked.key;
const keyOf = (/** @type {string} */ of) => contentKey(SEED, of).toString("hex");

/** One conversion before and after it is sealed: the same pictures in the same files. */
const plain = await judged(await converted(`${root}/plain`, null, (file) => copyFile(film, file)));
const after = { ...plain, dir: `${root}/after` };
await cp(plain.dir, after.dir, { recursive: true });
await run("chmod", ["-R", "a+rX", after.dir]); // the tools run as another user
const lock = await seal(after.dir, after.renditions, [SEED, "ab".repeat(16)]);
/** @param {number} w */
const parts = (w) => [
  "init.mp4",
  ...plain.renditions.flatMap((one) => (one.w === w ? one.segments.map(({ name }) => name) : [])),
];

/**
 * What a person sees who copied one quality: the start file and every segment behind it, as one film. One line a picture.
 * @param {string} folder
 * @param {number} w
 * @param {string[]} args
 */
async function pictures(folder, w, args) {
  const files = parts(w).map((name) => readFile(`${folder}/${w}/${name}`));
  await writeFile(`${root}/copy.mp4`, Buffer.concat(await Promise.all(files)));
  const all = [...args, "-i", `${root}/copy.mp4`, "-map", "0:v", "-f", "framemd5", "-"];
  const { stdout } = await run("ffmpeg", ["-nostdin", "-v", "quiet", ...all]);
  return [...stdout.matchAll(/[0-9a-f]{32}$/gmu)].map(String);
}
/** @param {string[]} seen @param {string[]} real */
const same = (seen, real) => real.filter((picture, i) => picture === seen[i]).length;

test("VD-320.09 a locked episode is sealed under the key of its drama; a free one and a worker without the setting give open files", async () => {
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.deepEqual(locked.told, { scheme: "cbcs", key: id });
  assert.deepEqual([free.told, open.told], [null, null]);
  assert.equal(id, locked.drama.replaceAll("-", ""), "the key's id is the drama's");
  assert.notEqual(keyOf(id), keyOf(lock.id), "another drama has another key");
  const list = await readFile(`${locked.at}/360/index.m3u8`, "utf8");
  const [, box = ""] =
    /^#EXT-X-KEY:METHOD=SAMPLE-AES,URI="data:text\/plain;base64,([^"]+)"/mu.exec(list) ?? [];
  assert.ok(Buffer.from(box, "base64").includes(Buffer.from(id, "hex")), "the list names its key");
  for (const one of [open, free])
    assert.ok(!(await readFile(`${one.at}/360/index.m3u8`, "utf8")).includes("EXT-X-KEY"));
});

test("VD-320.09 a copied file shows no picture without the key, and every picture with it", async () => {
  for (const { w } of plain.renditions) {
    const real = await pictures(plain.dir, w, []);
    assert.equal(real.length, 7 * 30, "the open file plays");
    const seen = (/** @type {string[]} */ ...args) => pictures(after.dir, w, args);
    assert.equal(same(await seen("-decryption_key", keyOf(lock.id)), real), real.length);
    assert.equal(same(await seen(), real), 0, "without a key");
    assert.equal(same(await seen("-decryption_key", "0".repeat(32)), real), 0, "with another key");
  }
  const whole = await pictures(locked.at, 360, ["-decryption_key", keyOf(id)]);
  assert.equal(whole.length, 7 * 30, "the package of the whole line plays with its key");
  assert.equal(same(await pictures(locked.at, 360, []), whole), 0);
});

test("VD-320.09 a package that does not open with its key is not sent out", async () => {
  assert.equal(await shows(plain), true);
  assert.equal(await shows({ ...after, key: keyOf(lock.id) }), true);
  assert.equal(await shows({ ...after, key: "0".repeat(32) }), false);
});

test("VD-320.09 there is one copy, it is within 1% of the open one, and the key stands nowhere", async () => {
  assert.deepEqual(locked.names, open.names);
  const weigh = async (/** @type {string} */ folder) => {
    let bytes = 0;
    for (const { w } of plain.renditions)
      for (const name of parts(w)) bytes += (await stat(`${folder}/${w}/${name}`)).size;
    return bytes;
  };
  const [before, sealed] = [await weigh(plain.dir), await weigh(after.dir)];
  const more = `${((100 * (sealed - before)) / before).toFixed(2)}%`;
  console.log(JSON.stringify({ evidence: "VD-320.09", before, sealed, more }));
  assert.ok(sealed > before && sealed - before <= before / 100);
  const names = locked.names.map(async (name) =>
    (await readFile(`${locked.at}/${name}`)).toString("latin1"),
  );
  const sql = `select m::text || j::text as text from app.media_assets m join app.media_jobs j on j.asset_id = m.id`;
  const { rows } = await admin.query(sql);
  const texts = [...(await Promise.all(names)), ...rows.map(({ text }) => String(text)), ...logs];
  const key = keyOf(id);
  for (const secret of [SEED, key, Buffer.from(key, "hex").toString("latin1")])
    assert.ok(!texts.some((text) => text.includes(secret)));
});
