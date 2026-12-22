// VD-221: one frame a second plus every cut goes to the judge. Doubt, silence, a crash or a missing model is never a pass.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sampleFrames } from "../dist/src/media/frames.js";
import { inspect } from "../dist/src/media/inspect.js";
import { judgeFrames, verdictOf } from "../dist/src/media/judge.js";
import { onnxJudge } from "../dist/src/media/onnx.js";
import { clip, ffmpeg, save, scratch } from "../dist/test/media/files.js";
import { TINY, TINY_SHA } from "../dist/test/media/tiny-model.js";

const dir = await scratch("judge");
const at = (/** @type {string} */ name) => `${dir}/${name}`;
/** @param {number[]} list */
const scored = (list) => list.map((score, i) => ({ ms: i * 1000, score }));
/** A judge that answers from a list. @param {(number | Error)[]} answers */
const scripted = (answers) => {
  let i = 0;
  return {
    name: "scripted",
    score: () => {
      const next = answers[Math.min(i++, answers.length - 1)] ?? 0;
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
    },
  };
};

test("VD-221 the rule: 0.9 once or 0.7 twice in a row blocks, 0.2 goes to a person", () => {
  /** @type {[string, number[]][]} */
  const cases = [
    ["pass", [0, 0.1, 0.199]],
    ["review", [0, 0.2, 0]],
    ["review", [0.7, 0.1, 0.7]],
    ["review", [0.89, 0.69]],
    ["block", [0.1, 0.7, 0.7]],
    ["block", [0, 0, 0.9]],
    ["review", []],
  ];
  for (const [want, list] of cases) assert.equal(verdictOf(scored(list)), want, String(list));
});

/** Two seconds of one colour, a flash of a tenth of a second, then another colour. */
const flash = async () => {
  const file = at("flash.mp4");
  const part = (/** @type {string} */ color, /** @type {number} */ d) =>
    `-f lavfi -i color=${color}:size=360x640:rate=30:duration=${d}`;
  await ffmpeg(
    `${part("gray", 2.4)} ${part("white", 0.1)} ${part("gray", 1.5)} -filter_complex concat=n=3 -c:v libx264 -preset ultrafast ${file}`,
  );
  return file;
};
/** @param {string} file */
const sample = async (file) => sampleFrames(file, await inspect(file, dir), { dir });

test("VD-221 one frame a second plus scene changes: a flash of a tenth of a second is seen", async () => {
  const frames = await sample(await flash());
  const times = frames.times.map((ms) => Math.round(ms / 100) / 10);
  for (const second of [0, 1, 2])
    assert.ok(times.includes(second), `${second} s in ${String(times)}`);
  assert.ok(times.includes(2.4), `the flash at 2.4 s in ${String(times)}`);
  const seen = await frames.pixels(times.indexOf(2.4));
  assert.equal(seen.length, 384 * 384 * 3);
  assert.ok(Number(seen[0]) > 240, "it is the white one");
});

test("VD-221 every way a judge can fail holds the file", async () => {
  const frames = await sample(await clip(at("plain.mp4"), { picture: "smptebars" }));
  assert.deepEqual(frames.times, [0, 1000]);
  /** @type {PromiseWithResolvers<number>} */
  const never = Promise.withResolvers();
  const ask = async (/** @type {import("../dist/src/media/judge.js").Judge} */ judge, ms = 5000) =>
    (await judgeFrames(judge, frames, ms)).verdict;
  assert.equal(await ask(scripted([0.01])), "pass");
  assert.equal(await ask(scripted([0.5, 0])), "review");
  assert.equal(await ask(scripted([0.95])), "block");
  assert.equal(await ask(scripted([0.01, new Error("crash")])), "review");
  assert.equal(await ask(scripted([0.95, new Error("crash")])), "block");
  assert.equal(await ask(scripted([Number.NaN])), "review");
  assert.equal(await ask({ name: "hung", score: () => never.promise }, 200), "review");
  assert.equal(
    (await judgeFrames(scripted([0]), { ...frames, times: [] }, 5000)).verdict,
    "review",
  );
  const { worst, frames: kept } = await judgeFrames(scripted([0.1, 0.6]), frames, 5000);
  assert.deepEqual([worst, kept[0]?.score], [0.6, 0.6]);
});

test("VD-221 a strobe with more cuts than anyone judges goes to a person", async () => {
  const file = await clip(at("strobe.mp4"), {
    picture: "nullsrc",
    out: "-vf geq=lum='255*mod(N,2)':cb=128:cr=128 -c:v libx264 -preset ultrafast -c:a aac",
  });
  const frames = await sample(file);
  assert.equal(frames.complete, false);
  assert.equal((await judgeFrames(scripted([0]), frames, 5000)).verdict, "review");
});

test("VD-221 the model adapter: planes, scale, output order, and the exact file or nothing", async () => {
  const path = await save(at("tiny.onnx"), TINY);
  const judge = onnxJudge(path, TINY_SHA);
  /** @param {number[]} rgb */
  const all = (rgb) => Uint8Array.from({ length: 384 * 384 * 3 }, (_, i) => rgb[i % 3] ?? 0);
  assert.ok((await judge.score(all([255, 0, 0]))) > 0.999, "red raises the first output");
  assert.ok((await judge.score(all([0, 0, 255]))) < 0.001, "blue raises the second");
  assert.ok(Math.abs((await judge.score(all([255, 9, 255]))) - 0.5) < 0.001);
  assert.ok(Math.abs((await judge.score(all([160, 0, 96]))) - 0.8816) < 0.002, "scaled to -1..1");
  await assert.rejects(onnxJudge(path).score(all([0, 0, 0])), /model/, "not the pinned file");
  await assert.rejects(onnxJudge("").score(all([0, 0, 0])), /model/);
  await assert.rejects(onnxJudge(at("none")).score(all([0, 0, 0])), /ENOENT/);
});
