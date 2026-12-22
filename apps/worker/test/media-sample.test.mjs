// VD-221: which pictures the judge is shown. No half second passes unseen, nobody can know the places, the pictures of the
// seek preview are seen too, and a camera that moves is not a scene change.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { test } from "node:test";
import { inspect } from "../dist/src/media/inspect.js";
import { ffmpeg, scratch } from "../dist/test/media/files.js";
import { blocked, faint, leaves, moving, MOVES } from "../dist/test/media/leaves.js";
import { sampleFrames } from "../dist/src/media/frames.js";

const root = await scratch("sample");
/** @param {string} file */
async function places(file) {
  const see = () => Promise.resolve();
  return sampleFrames(file, await inspect(file, root), { dir: root, see });
}

test("VD-221 no half second passes without a picture, and two attempts look at different places", async () => {
  await ffmpeg(
    `-f lavfi -i color=gray:size=360x640:rate=30 -t 6 -c:v libx264 -preset ultrafast ${root}/still.mp4`,
  );
  const runs = [await places(`${root}/still.mp4`), await places(`${root}/still.mp4`)];
  for (const { times, complete } of runs) {
    assert.ok(complete);
    const gaps = [...times, 6000].map((ms, i) => ms - (times[i - 1] ?? 0));
    assert.ok(Math.max(...gaps) <= 501, String(times));
    assert.ok(times.length >= 12 && times.length <= 24, String(times));
  }
  assert.notDeepEqual(runs[0]?.times, runs[1]?.times);
});

/** @param {string} name @param {number} tries @param {import("../dist/test/media/leaves.js").Faint} about */
async function found(name, tries, about) {
  await mkdir(`${root}/${name}`);
  await faint(`${root}/${name}/in.mp4`, about);
  return blocked(`${root}/${name}`, tries);
}
test("VD-221 a faint scene behind a grey picture in a fixed rhythm is found each time", async () => {
  assert.equal(await found("rhythm", 10, { when: "mod(n,15)*lt(n,119)" }), 10);
});
test("VD-221 a faint scene of half a second is found each time, wherever it lies", async () => {
  for (const from of [7, 22, 40, 61, 98])
    assert.equal(await found(`half-${from}`, 2, { when: `between(n,${from},${from + 14})` }), 2);
});
test("VD-221 a still picture of the seek preview is judged although it is one of thirty in the video", async () => {
  const strip = { when: "eq(n,60)+eq(n,120)+eq(n,180)", seconds: 8, flash: true };
  assert.equal(await found("strip", 5, strip), 5);
  assert.equal(await found("last", 5, { when: "eq(n,60)", seconds: 2.1, flash: true }), 5);
});

test("VD-221 a clean episode with a moving camera is seen whole and passes", async () => {
  for (const seed of [11, 12]) {
    const photo = await leaves(`${root}/${seed}.ppm`, seed);
    for (const [name, move] of Object.entries(MOVES)) {
      const { complete, times } = await places(await moving(photo, move, `${root}/m.mp4`));
      assert.ok(complete, `${name}: ${times.length} pictures`);
    }
  }
});
