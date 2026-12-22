// VD-221: which pictures the judge is shown. No half second passes unseen, nobody can know the places, the pictures of the
// seek preview are seen too, and a camera that moves is not a scene change.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { test } from "node:test";
import { inspect } from "../dist/src/media/inspect.js";
import { ffmpeg, run, scratch } from "../dist/test/media/files.js";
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

/** What a judged picture shows: a bright patch, a dark one, or the bright one mirrored to the other side. @param {Uint8Array} rgb */
function patch(rgb) {
  /** @param {number} x */
  const dot = (x) => [0, 1, 2].map((c) => Number(rgb[(192 * 384 + x) * 3 + c]));
  /** @param {number[]} colour */
  const magenta = ([r = 0, g = 0, b = 0]) => r > 45 && b > 45 && g < Math.min(r, b) / 2;
  const [left, right] = [dot(60), dot(324)];
  if (magenta(right)) return "mirrored";
  if (!magenta(left)) return "";
  return Number(left[0]) > 130 ? "bright" : "dark";
}
test(
  "VD-221 a patch for half a second at 200 random times, bright, dark, mirrored and in the last second: seen 200 of 200",
  { timeout: 300_000 },
  async () => {
    const kinds = ["bright", "dark", "mirrored"];
    const hidden = Array.from({ length: 200 }, (_, i) => {
      const from = i === 199 ? 200 * 72 - 15 : i * 72 + 12 + Math.floor(Math.random() * 40);
      return { from, kind: kinds[i % 3] ?? "", seen: false };
    });
    /** One box for up to forty of the places. @param {string} kind @param {number} half */
    const box = (kind, half) => {
      const own = hidden.filter((h) => h.kind === kind).slice(half * 40, half * 40 + 40);
      const when = own.map(({ from }) => `between(n,${from},${from + 11})`).join("+");
      const colour = kind === "dark" ? "0x500050" : "magenta";
      return `drawbox=${kind === "mirrored" ? 240 : 0}:0:120:640:${colour}:fill:enable='${when}'`;
    };
    const boxes = kinds.flatMap((kind) => [box(kind, 0), box(kind, 1)]);
    const film = `${root}/hidden.mp4`;
    await run("ffmpeg", [
      ...`-v error -y -f lavfi -i color=0x305030:size=360x640:rate=24 -t 600 -vf`.split(" "),
      boxes.join(","),
      ..."-c:v libx264 -preset ultrafast".split(" "),
      film,
    ]);
    /** @type {string[]} */
    const shown = [];
    const see = (/** @type {Uint8Array} */ rgb) => Promise.resolve(void shown.push(patch(rgb)));
    const video = await inspect(film, root);
    const from = performance.now();
    const { times, complete } = await sampleFrames(film, video, { dir: root, see });
    const cost = (performance.now() - from) / 1000 / 10;
    console.log(
      `${times.length} pictures of ten minutes: ${cost.toFixed(1)} s for a minute of video`,
    );
    assert.ok(complete);
    for (const [i, ms] of times.entries())
      for (const h of hidden)
        if (shown[i] === h.kind && ms * 24 >= h.from * 1000 - 24 && ms * 24 < (h.from + 12) * 1000)
          h.seen = true;
    const missed = hidden.filter((h) => !h.seen);
    assert.deepEqual([hidden.length, missed], [200, []]);
  },
);
