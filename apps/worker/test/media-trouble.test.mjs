// VD-206 and VD-209: trouble that comes from the machine. It costs an attempt or some waiting, and is never told to a creator
// as a fault of the file.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { clip, ffmpeg, openShop } from "../dist/test/media/shop.js";
import { killNext, onSmallDisk } from "./media/trouble.mjs";

const { root, admin, put, next, row } = await openShop("trouble", dbs);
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
