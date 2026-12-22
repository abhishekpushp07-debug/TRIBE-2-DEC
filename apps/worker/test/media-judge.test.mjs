// VD-221: two pictures a second, every cut and the last picture go to the judge. Doubt, silence, a crash or a missing model is never a pass.
import assert from "node:assert/strict";
import { test } from "node:test";
import { sampleFrames } from "../dist/src/media/frames.js";
import { inspect } from "../dist/src/media/inspect.js";
import { judging, POLICY, verdictOf } from "../dist/src/media/judge.js";
import { onnxJudge } from "../dist/src/media/onnx.js";
import { clip, ffmpeg, run, save, scratch } from "../dist/test/media/files.js";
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

test("VD-221 sixty lists of scores: each mark falls on the safe side, and no score or no number asks for a person", async () => {
  /** The scores at four places among quiet ones. @param {string} want @param {number[]} scores @returns {[string, number[]][]} */
  const among = (want, ...scores) =>
    [0, 1, 3, 5].map((place) => [want, [0, 0.19, 0, 0.1, 0].toSpliced(place, 0, ...scores)]);
  /** @type {[string, number[]][]} */
  const lists = [
    ...among("pass", 0.19),
    ...among("pass", 0.199, 0.199),
    ...among("review", 0.2),
    ...among("review", 0.2, 0.69, 0.2),
    ...among("review", 0.7),
    ...among("review", 0.7, 0.69),
    ...among("review", 0.7, 0.19, 0.7),
    ...among("review", 0.899),
    ...among("block", 0.7, 0.7),
    ...among("block", 0.7, 0.899),
    ...among("block", 0.9),
    ...among("block", 0.2, 0.95, 0.2),
    ...among("block", 1),
    ...among("review", Number.NaN),
    ["pass", [0]],
    ["block", [0.9]],
    ["review", [0.2]],
    ["review", []],
  ];
  assert.equal(lists.length, 60);
  for (const [want, list] of lists) {
    const got = await verdict(scripted(list), { pictures: list.length });
    assert.equal(got.verdict, want, String(list));
  }
  assert.match(POLICY, /^\d{4}-\d\d-\d\d$/, "the marks carry a version");
});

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

/** All pictures the judge is shown, as copies. @param {string} file */
async function shown(file) {
  /** @type {Uint8Array[]} */
  const pictures = [];
  const see = (/** @type {Uint8Array} */ rgb) => {
    pictures.push(Uint8Array.from(rgb));
    return Promise.resolve();
  };
  const taken = await sampleFrames(file, await inspect(file, dir), { dir, see });
  return { ...taken, pictures };
}
const BLACK = "-f lavfi -i color=black:size=360x640:rate=30";
const PATCH = "color=magenta:size=60x60:rate=30";
/** @param {Uint8Array} rgb */
const magenta = (rgb) => {
  for (let i = 0; i < rgb.length; i += 3) {
    const [red = 0, green = 0, blue = 0] = rgb.subarray(i, i + 3);
    if (Math.min(red, blue) > 150 && green < 90) return true;
  }
  return false;
};

test("VD-221 two pictures a second, every scene change and the last picture of all", async () => {
  const part = (/** @type {string} */ color, /** @type {number} */ d) =>
    `-f lavfi -i color=${color}:size=360x640:rate=30:duration=${d}`;
  const parts = `${part("gray", 2.2)} ${part("white", 0.1)} ${part("gray", 1.3)} ${part("magenta", 0.1)}`;
  await ffmpeg(`${parts} -filter_complex concat=n=4 -c:v libx264 -preset ultrafast ${at("f.mp4")}`);
  const { times, pictures, complete } = await shown(at("f.mp4"));
  assert.ok(complete);
  assert.ok(
    times.every((ms, i) => i === 0 || ms - Number(times[i - 1]) <= 501),
    String(times),
  );
  const flash = times.findIndex((ms) => ms >= 2200);
  assert.ok(Number(times[flash]) < 2300 && Number(pictures[flash]?.[0]) > 240, "the flash");
  assert.ok(magenta(pictures.at(-1) ?? new Uint8Array()), "the last tenth of a second");
  assert.ok(Number(times.at(-1)) <= 3700);
});

test("VD-221 the whole upright picture is judged: a patch in any corner, for half a second at any time", async () => {
  const places = [0, 150, 300].flatMap((x) => [0, 290, 580].map((y) => [x, y]));
  let middle = 0;
  for (const [i, [x, y]] of places.entries()) {
    const from = 0.13 + i * 0.27;
    const over = `[0][1]overlay=${String(x)}:${String(y)}:enable='between(t,${from},${from + 0.5})'`;
    const how = `-t 4 -c:v libx264 -preset ultrafast ${at("p.mp4")}`;
    await ffmpeg(`${BLACK} -f lavfi -i ${PATCH} -filter_complex ${over} ${how}`);
    const { pictures } = await shown(at("p.mp4"));
    assert.ok(pictures.some(magenta), `patch at ${String(x)},${String(y)} from ${from} s`);
    const square = `-v error -ss ${from + 0.2} -i ${at("p.mp4")} -frames:v 1 -vf crop=iw:iw -pix_fmt rgb24 -f rawvideo -`;
    const { stdout } = await run("ffmpeg", square.split(" "), { encoding: "buffer" });
    if (magenta(stdout)) middle++;
  }
  assert.equal(middle, 3, "a square cut from the middle shows only three of the nine");
});

test("VD-221 a picture shown twice counts once, with its worse score; the order of showing does not matter", async () => {
  const told = async (/** @type {number[]} */ scores, /** @type {number[]} */ times) => {
    const bench = judging(scripted(scores));
    let shownSoFar = 0;
    while (scores.length > shownSoFar) await bench.see(new Uint8Array([shownSoFar++, 0, 0]));
    return bench.verdict({ times, complete: true });
  };
  const once = await told([0, 0.7, 0, 0.75], [0, 2000, 2500, 2000]);
  assert.deepEqual([once.verdict, once.worst, once.marked], ["review", 0.75, [2000]]);
  assert.equal((await told([0, 0.7, 0, 0.75], [0, 2000, 2500, 2033])).verdict, "block");
});

/** The verdict on pictures shown one by one. @param {import("../dist/src/media/judge.js").Judge} judge */
async function verdict(judge, { pictures = 2, complete = true, ms = 5000 } = {}) {
  const bench = judging(judge, ms);
  for (let i = 0; i < pictures; i++) await bench.see(new Uint8Array(3));
  return bench.verdict({ times: Array.from({ length: pictures }, (_, i) => i * 500), complete });
}
test("VD-221 every way a judge can fail holds the file", async () => {
  /** @type {PromiseWithResolvers<number>} */
  const never = Promise.withResolvers();
  const ask = async (/** @type {(number | Error)[]} */ ...answers) =>
    (await verdict(scripted(answers))).verdict;
  assert.equal(await ask(0.01), "pass");
  assert.equal(await ask(0.5, 0), "review");
  assert.equal(await ask(0.95), "block");
  assert.equal(await ask(0.01, new Error("crash")), "review");
  assert.equal(await ask(0.95, new Error("crash")), "block");
  for (const nonsense of [Number.NaN, -1, 2]) assert.equal(await ask(nonsense), "review");
  const hung = await verdict({ name: "hung", score: () => never.promise }, { ms: 100 });
  assert.deepEqual([hung.verdict, hung.away], ["review", true]);
  assert.equal((await verdict(scripted([0]), { pictures: 0 })).verdict, "review");
  assert.equal((await verdict(scripted([0]), { complete: false })).verdict, "review");
  const { worst, frames, marked, away } = await verdict(scripted([0.1, 0.6]));
  assert.deepEqual([worst, frames[0], marked, away], [0.6, { ms: 500, score: 0.6 }, [500], false]);
});

test("VD-221 a strobe with more cuts than anyone judges is not complete", async () => {
  const file = await clip(at("strobe.mp4"), {
    picture: "nullsrc",
    out: "-vf geq=lum='255*mod(N,2)':cb=128:cr=128 -c:v libx264 -preset ultrafast -c:a aac",
  });
  const { complete, times } = await shown(file);
  assert.deepEqual([complete, times.length], [false, 24]);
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
  const changed = Buffer.from(TINY);
  changed[90] = Number(changed[90]) ^ 1;
  const bent = onnxJudge(await save(at("bent.onnx"), changed), TINY_SHA);
  await assert.rejects(bent.score(all([0, 0, 0])), /pinned/, "one byte changed");
  await assert.rejects(onnxJudge("").score(all([0, 0, 0])), /model/);
  await assert.rejects(onnxJudge(at("none")).score(all([0, 0, 0])), /ENOENT/);
});
