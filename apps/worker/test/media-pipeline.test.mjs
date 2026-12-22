// VD-206 to VD-223 as one line: a file goes in, and either a proven package goes live or nothing does.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { readMarks } from "../dist/src/media/marks.js";
import { clip, ffmpeg, one, openShop, seed, standIn } from "../dist/test/media/shop.js";
import { decide, live } from "../dist/test/media/verdicts.js";

const bench = await openShop("pipe", dbs);
const { root, admin, pool, put, next, row, stored, store, shop, at, logs } = bench;
const film = await clip(`${root}/film.mp4`, { seconds: 3, picture: "smptebars" });
const queue = (/** @type {string} */ asset) =>
  admin.query("update app.media_jobs set run_after = now() where asset_id = $1", [asset]);
const empty = async () => {
  assert.deepEqual(await readdir(shop.root), [], "no work folder is left");
};

test("an episode goes in and a proven package goes live", async () => {
  const s = await put(film);
  assert.equal(await next(), "ready");
  const { state, package: id, files, manifest, stray, sha256 } = await row(s);
  assert.deepEqual([state, stray], ["ready", null]);
  assert.match(String(id), /^[0-9a-f]{32}$/);
  assert.match(String(sha256), /^[0-9a-f]{64}$/);
  const folder = `p/${s.drama}/${String(id)}`;
  const names = (await stored(folder)).map((key) => key.slice(folder.length + 1));
  assert.deepEqual(names, Object.keys(files ?? {}).sort());
  const open = JSON.stringify(manifest);
  for (const secret of [String(id), s.owner, s.key, String(sha256)])
    assert.ok(!open.includes(secret));
  assert.equal(await live(admin, s), true);
  await empty();
});

test("VD-206 its creator can look at 360 before the judge begins; an AI drama says so in every quality", async () => {
  const s = await put(film);
  await admin.query("update app.dramas set ai_made = true where id = $1", [s.drama]);
  /** @type {string[]} */
  let early = [];
  const score = async () => {
    if (early.length > 0) return 0;
    const sql = "select preview, package from app.media_jobs where id = $1";
    const job = await one(admin, sql, [s.job]);
    assert.equal(job.preview, true);
    early = await stored(`p/${s.drama}/${String(job.package)}`);
    return 0;
  };
  assert.equal(await next("long", { judge: { name: "early", score } }), "ready");
  assert.ok(early.some((key) => key.endsWith("/360/index.m3u8")));
  assert.ok(!early.some((key) => key.includes("/270/")), "the others come later");
  const { package: id } = await row(s);
  for (const w of [270, 360]) {
    const init = `${at}/p/${s.drama}/${String(id)}/${w}/init.mp4`;
    assert.equal((await readMarks(init)).ai, "yes");
    assert.ok((await readFile(init)).includes(`tribe:episode:${String(s.episode)}`));
  }
});

test("VD-223 a doubtful cover waits unseen; a person's pass sends it to its own public address in four widths", async () => {
  await ffmpeg(`-f lavfi -i testsrc2=size=1080x1920 -frames:v 1 ${root}/cover.png`);
  const s = await put(`${root}/cover.png`, { kind: "cover" });
  assert.equal(await next("quick", { judge: standIn(() => 0.5) }), "review");
  assert.deepEqual(await stored(`c/${s.drama}`), [], "nothing of it is public");
  const person = (await seed(admin)).owner;
  await admin.query("delete from app.media_jobs where asset_id <> $1", [s.asset]);
  assert.equal(await decide(pool, s, ["pass", person, String((await row(s)).sha256)]), "queued");
  assert.equal(await next("quick", { judge: standIn(() => 0.5) }), "ready");
  const { package: id, manifest } = await row(s);
  assert.deepEqual(
    await stored(`c/${s.drama}`),
    ["1080", "270", "360", "720"].map((w) => `c/${s.drama}/${String(id)}/${w}.jpg`),
  );
  assert.deepEqual(manifest, { v: 1, width: 1080, height: 1920, sizes: [270, 360, 720, 1080] });
  assert.equal(await live(admin, s), true);
});

test("VD-215 a cover we offered is chosen by its name and is checked like any other", async () => {
  const s = await put(film);
  await next();
  const { package: id, files } = await row(s);
  const poster = `p/${s.drama}/${String(id)}/poster-1.jpg`;
  const [bytes, sha] = files?.["poster-1.jpg"] ?? [0, ""];
  const cover = await seed(admin, { kind: "cover", beside: s });
  await admin.query(
    "update app.media_assets set object_key = $2, bytes = $3, checksums = array[$4] where id = $1",
    [cover.asset, poster, bytes, Buffer.from(sha, "hex").toString("base64")],
  );
  assert.equal(await next("quick"), "ready");
  assert.equal(await live(admin, cover), true);
});

test("VD-221 refused by the judge: nothing is converted further, nothing is live, and the reason is there", async () => {
  const s = await put(film);
  assert.equal(await next("long", { judge: standIn(() => 0.95) }), "review");
  const { state, reason, package: id, stray } = await row(s);
  assert.deepEqual([state, reason, id], ["review", "SAFETY_BLOCKED", null]);
  assert.ok(!(await stored(`p/${s.drama}/${String(stray)}`)).some((key) => key.includes("/270/")));
  assert.equal(await live(admin, s), false);
  const away = await put(film);
  assert.equal(await next("long", { judge: standIn(() => Number.NaN) }), "review");
  const held = await row(away);
  assert.equal(held.reason, "JUDGE_AWAY");
  assert.ok(
    held.package !== null &&
      !Object.keys(held.files ?? {}).some((name) => name.startsWith("poster")),
  );
});

test("VD-213 a store that fails or lies never makes a file live; the attempt comes back and its rest is removed", async () => {
  const s = await put(film);
  let writes = 0;
  const cut = {
    ...store,
    put: (/** @type {string[]} */ ...[key = "", file = "", type = ""]) =>
      ++writes === 9 ? Promise.reject(new Error("503")) : store.put(key, file, type),
  };
  assert.equal(await next("long", { store: cut }), "again");
  assert.deepEqual(await stored(`p/${s.drama}`), []);
  assert.deepEqual([(await row(s)).state, (await row(s)).job], ["processing", "queued"]);
  await queue(s.asset);
  const lies = {
    ...store,
    put: (/** @type {string[]} */ ...[key = "", file = "", type = ""]) =>
      key.endsWith("270/000.m4s") ? store.put(key, film, type) : store.put(key, file, type),
  };
  assert.equal(await next("long", { store: lies }), "again");
  assert.equal(await live(admin, s), false);
  await queue(s.asset);
  assert.equal(await next(), "ready");
  assert.equal(
    (await stored(`p/${s.drama}`)).length,
    Object.keys((await row(s)).files ?? {}).length,
  );
  assert.ok(
    !logs.join("\n").includes(s.key) && !logs.join("\n").includes(root),
    "the log names no address and no folder",
  );
  await empty();
});

test("VD-206 taken back while it is worked on: the tools stop and nothing is left", async () => {
  const s = await put(film);
  const judge = {
    name: "slow",
    score: async () => {
      await admin.query("update app.media_assets set state = 'expired' where id = $1", [s.asset]);
      return 0;
    },
  };
  assert.equal(await next("long", { judge }), "lost");
  assert.equal((await row(s)).state, "expired");
  assert.deepEqual(await stored(`p/${s.drama}`), []);
  await empty();
});

test("VD-208 a file that cannot be used ends with its one reason; a very quiet one is named and goes on", async () => {
  const wide = await put(await clip(`${root}/wide.mp4`, { size: "640x360", seconds: 1 }));
  assert.equal(await next(), "refused");
  assert.deepEqual(
    [(await row(wide)).state, (await row(wide)).reason],
    ["rejected", "NOT_VERTICAL"],
  );
  const quiet = await put(
    await clip(`${root}/quiet.mp4`, {
      picture: "smptebars",
      sound: "sine=frequency=440,volume=-20dB",
    }),
  );
  assert.equal(await next(), "ready");
  assert.deepEqual((await row(quiet)).notes, ["TOO_QUIET"]);
});
