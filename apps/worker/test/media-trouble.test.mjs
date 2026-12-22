// VD-206 and VD-209: trouble that comes from the machine. It costs an attempt or some waiting, and is never told to a creator
// as a fault of the file.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import * as dbs from "../../../db/testdb.mjs";
import { clip, ffmpeg, one, openShop } from "../dist/test/media/shop.js";
import { killNext, onSmallDisk } from "./media/trouble.mjs";

const { root, admin, put, next, row, store } = await openShop("trouble", dbs);
const film = await clip(`${root}/film.mp4`, {
  size: "540x960",
  seconds: 5,
  out: "-vf noise=alls=60:allf=t -c:v libx264 -preset ultrafast -c:a aac",
});

test("VD-209 a disk that fills up during a conversion makes the file wait", async () => {
  assert.equal(await onSmallDisk(film, "first", { kb: 200 }), "NoRoom");
  assert.equal(await onSmallDisk(film, "rest", { kb: 400 }), "NoRoom");
  assert.equal(await onSmallDisk(film, "rest", { kb: 200_000 }), "made");
});

test("VD-210 with room on the disk only a short first run tells of a damaged file", async () => {
  assert.equal(await onSmallDisk(film, "first", { kb: 200_001, promised: 9 }), "Refused");
  assert.equal(await onSmallDisk(film, "rest", { kb: 200_001, promised: 9 }), "Error");
});

test("VD-208 a tool that the machine kills costs one attempt, and the next one ends well", async () => {
  const s = await put(film);
  const [end] = await Promise.all([next(), killNext("ffprobe")]);
  assert.equal(end, "again");
  await admin.query("update app.media_jobs set run_after = now()");
  assert.equal(await next(), "ready", JSON.stringify(await row(s)));
});

test("VD-223 the same for a cover: a killed tool is no damaged picture", async () => {
  await ffmpeg(`-f lavfi -i testsrc2=size=1080x1920 -frames:v 1 ${root}/cover.png`);
  await put(`${root}/cover.png`, { kind: "cover" });
  const [end] = await Promise.all([next("quick"), killNext("ffmpeg")]);
  assert.equal(end, "again");
});

test("VD-206 a stop ends the one long transfer at once instead of waiting for its last byte", async () => {
  await admin.query("delete from app.media_jobs");
  await put(film);
  const stop = new AbortController();
  const slow = {
    ...store,
    /** @type {typeof store.get} */
    get: async (_key, _file, signal) => {
      stop.abort();
      await pause(4000, undefined, { signal });
    },
  };
  const started = performance.now();
  assert.equal(await next("long", { store: slow }, stop.signal), "given back");
  assert.ok(performance.now() - started < 2000, "the worker was free at once");
});

test("VD-209 a disk that fills up during a download makes the file wait too", async () => {
  await admin.query("delete from app.media_jobs");
  const s = await put(film);
  const full = Object.assign(new Error("no space left on device"), { code: "ENOSPC" });
  const end = await next("long", { store: { ...store, get: () => Promise.reject(full) } });
  assert.equal(end, "waits for disk");
  const { attempt } = await one(admin, "select attempt from app.media_jobs where id = $1", [s.job]);
  assert.equal(attempt, 0, "it cost no attempt");
});
