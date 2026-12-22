// VD-220 with real files: a new cut of the same film goes live by itself, another film waits for a person, and everything
// around the video is made anew.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { film } from "../../../db/test/clips.ts";
import { ffmpeg, one, openShop, seed } from "../dist/test/media/shop.js";
import { decide, live } from "../dist/test/media/verdicts.js";

const { root, admin, pool, put, next, row, stored } = await openShop("replace", dbs);
/** Scenes of two to six seconds that nobody can take for those of another seed, with a tone. @param {number} seed @param {string} [look] */
async function drama(seed, look = "null") {
  const [raw, file] = [`${root}/${seed}.raw`, `${root}/${seed}-${look.length}.mp4`];
  await writeFile(raw, Buffer.concat([...film(seed, 6)]));
  const pictures = `-f rawvideo -pix_fmt gray -s 90x160 -r 4 -i ${raw}`;
  await ffmpeg(
    `${pictures} -f lavfi -i sine=duration=6 -vf scale=360:640,format=yuv420p,${look},fps=30 -c:v libx264 -preset ultrafast -c:a aac -shortest ${file}`,
  );
  return file;
}
const released = (/** @type {string | null} */ episode) =>
  admin.query("update app.episodes set state = 'published', published_at = now() where id = $1", [
    episode,
  ]);

/** A released episode, and the file that took its place: a shorter cut of the same film in new colours. */
const graded = (async () => {
  const first = await put(await drama(1));
  assert.equal(await next(), "ready");
  await released(first.episode);
  const colours = "colorchannelmixer=.6:.3:.1:0:.2:.9:.1:0:.1:.3:1,eq=gamma=1.3:contrast=1.1";
  const cut = await drama(1, `trim=start=2,setpts=PTS-STARTPTS,${colours}`);
  const second = await put(cut, { beside: first });
  assert.equal(await next(), "ready");
  return { first, second };
})();

test("VD-220.09 the seek strip and the start pictures are made again from the new file", async () => {
  const { first, second } = await graded;
  const [old, now] = [await row(first), await row(second)];
  for (const kind of ["strip", "poster"]) {
    const of = (/** @type {typeof old} */ { files }) =>
      Object.entries(files ?? {}).filter(
        ([name]) => name.startsWith(kind) && name.endsWith(".jpg"),
      );
    assert.ok(of(now).length > 0, `the new package has its ${kind}`);
    const before = new Set(of(old).map(([, [, digest]]) => digest));
    assert.ok(
      of(now).every(([, [, digest]]) => !before.has(digest)),
      `no old ${kind} in it`,
    );
  }
  const folder = `p/${second.drama}/${String(now.package)}`;
  assert.ok((await stored(folder)).includes(`${folder}/strip.vtt`));
  assert.ok(Number(now.manifest?.duration_ms) < Number(old.manifest?.duration_ms));
});

test("VD-220.08 the same cut in new colours goes live by itself; another film in its place is held with both side by side", async () => {
  const { first, second } = await graded;
  assert.equal(await live(admin, second), true, "a shorter cut in new colours");

  const other = await put(await drama(2), { beside: first });
  assert.equal(await next(), "review");
  const held = await row(other);
  assert.deepEqual([held.state, held.reason], ["review", "DIFFERENT_FILM"]);
  assert.equal(await live(admin, second), true, "viewers go on with the old one");
  const { beside } = await one(
    admin,
    "select frames ->> 'beside' as beside from app.safety_verdicts where asset_id = $1 and judge = 'film'",
    [other.asset],
  );
  assert.equal(beside, second.asset, "the person sees which file it would replace");
  for (const s of [second, other]) {
    const names = await stored(`p/${s.drama}/${String((await row(s)).package)}`);
    assert.ok(
      names.some((name) => name.endsWith("/360/index.m3u8")),
      "both can be played",
    );
  }
  const { owner: person, job } = await seed(admin);
  await admin.query("delete from app.media_jobs where id = $1", [job]);
  assert.equal(await decide(pool, other, ["pass", person, String(held.sha256)]), "ready");
  assert.equal(await live(admin, other), true);
});

test("VD-220.08 before the first release an episode may become any film", async () => {
  const first = await put(await drama(3));
  assert.equal(await next(), "ready");
  const other = await put(await drama(4), { beside: first });
  assert.equal(await next(), "ready");
  assert.equal(await live(admin, other), true);
});
