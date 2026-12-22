// VD-206 to VD-223 as one line: a file goes in, and either a proven package goes live or nothing does.
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { readMarks } from "../dist/src/media/marks.js";
import { lufs } from "../dist/test/media/probe.js";
import { clip, ffmpeg, one, openShop, save, seed, standIn } from "../dist/test/media/shop.js";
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

test("VD-210 a full-size file goes live in five qualities at the first attempt", async () => {
  const full = await clip(`${root}/full.mp4`, { seconds: 4, size: "1080x1920" });
  const s = await put(full);
  assert.equal(await next(), "ready");
  const { files } = await row(s);
  const lists = Object.keys(files ?? {}).filter((name) => name.endsWith("/index.m3u8"));
  assert.equal(lists.length, 5);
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
  assert.equal((await row(s)).preview, "false", "an ended job offers no early look");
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

/** The store with another way to write. @param {(key: string, file: string, type: string) => Promise<void>} put */
const writing = (put) => ({ store: { ...store, put } });

test("VD-213 the upload stops at the first, a middle or the last file: the old package plays on and nothing of the new one stays", async () => {
  const s = await put(film);
  await next();
  const old = await stored(`p/${s.drama}`);
  for (const stop of [1, Math.ceil(old.length / 2), old.length]) {
    const newer = await put(film, { beside: s });
    let writes = 0;
    const failing = writing((...file) =>
      ++writes === stop ? Promise.reject(new Error("503")) : store.put(...file),
    );
    assert.equal(await next("long", failing), "again");
    assert.ok(writes >= stop, "the store failed at this file");
    assert.deepEqual(await stored(`p/${s.drama}`), old, "the old files and no other");
    const { state, job } = await row(newer);
    assert.deepEqual([state, job], ["processing", "queued"]);
    assert.deepEqual([await live(admin, s), await live(admin, newer)], [true, false]);
    await admin.query("delete from app.media_jobs where asset_id = $1", [newer.asset]);
  }
});

test("VD-213 a store that drops one file, cuts one or changes one byte: found each time, nothing ready, and the next attempt ends well", async () => {
  /** @param {(bytes: Buffer) => Buffer} change @returns {typeof store.put} */
  const spoilt = (change) => async (key, file, type) =>
    store.put(key, await save(`${root}/spoilt`, change(await readFile(file))), type);
  /** @type {Record<string, typeof store.put>} */
  const lies = {
    dropped: () => Promise.resolve(),
    cut: spoilt((bytes) => bytes.subarray(0, -1)),
    changed: spoilt((bytes) => bytes.fill(Number(bytes[500]) ^ 1, 500, 501)),
  };
  for (const [what, lie] of Object.entries(lies)) {
    await admin.query("delete from app.media_jobs");
    const s = await put(film);
    const lying = writing((...file) =>
      file[0].endsWith("270/000.m4s") ? lie(...file) : store.put(...file),
    );
    assert.equal(await next("long", lying), "again", what);
    const { state, job } = await row(s);
    assert.deepEqual([state, job, await live(admin, s)], ["processing", "queued", false], what);
    await queue(s.asset);
    assert.equal(await next(), "ready", what);
    const { files } = await row(s);
    assert.equal((await stored(`p/${s.drama}`)).length, Object.keys(files ?? {}).length);
    const told = logs.join("\n");
    assert.ok(!told.includes(s.key) && !told.includes(root), "the log names no address or folder");
  }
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

test("VD-213 a drama removed while its file is converted: the result is sealed and never switched on", async () => {
  const s = await put(film);
  const score = async () => {
    await admin.query("update app.dramas set state = 'removed' where id = $1", [s.drama]);
    return 0;
  };
  const end = await next("long", { judge: { name: "slow", score } });
  assert.equal(await live(admin, s), false, end);
  const { media_id: shown } = await one(admin, "select media_id from app.episodes where id = $1", [
    s.episode,
  ]);
  assert.equal(shown, null);
  await empty();
});

test("VD-208 a file that cannot be used ends with its one reason, and its folder goes before the job is let go", async () => {
  const wide = await put(await clip(`${root}/wide.mp4`, { size: "640x360", seconds: 1 }));
  assert.equal(await next(), "refused");
  assert.deepEqual(
    [(await row(wide)).state, (await row(wide)).reason],
    ["rejected", "NOT_VERTICAL"],
  );
  /** @type {string[]} */
  let left = ["not asked"];
  const refuse = async (/** @type {Parameters<typeof shop.jobs.refuse>} */ ...how) => {
    left = await readdir(shop.root);
    return shop.jobs.refuse(...how);
  };
  await put(`${root}/wide.mp4`);
  const watched = Object.assign(Object.create(shop.jobs), { refuse });
  assert.equal(await next("long", { jobs: watched }), "refused");
  assert.deepEqual(
    left,
    [],
    "the folder goes before the job is let go: the next worker may use its name",
  );
});

test("VD-211 the noise of a room at -50 LUFS comes out 15 dB louder and no more, is named as too quiet, and the episode can be released", async () => {
  const sound = "anoisesrc=color=pink:amplitude=0.017:seed=5";
  const s = await put(await clip(`${root}/room.mp4`, { picture: "smptebars", sound }));
  assert.equal(await next(), "ready");
  const { package: id, notes } = await row(s);
  assert.deepEqual(notes, ["TOO_QUIET"]);
  const before = await lufs(root, "room.mp4");
  assert.ok(Math.abs(before + 50) < 1, `${before} LUFS`);
  for (const w of [270, 360]) {
    const gain = (await lufs(`${at}/p/${s.drama}/${String(id)}/${w}`)) - before;
    assert.ok(gain > 13 && gain <= 15.1, `${gain} dB louder at ${w}`);
  }
  const release = "update app.episodes set state = 'published', published_at = now() where id = $1";
  assert.equal((await admin.query(release, [s.episode])).rowCount, 1);
});
