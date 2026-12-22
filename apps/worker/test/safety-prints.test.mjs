// VD-710, VD-711: a copy is known by its pictures, whatever was done to it; the later upload waits for a person.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { CHANGES, copies, film, folder, pictures } from "../../../db/test/clips.ts";
import { lab } from "../../../db/test/safety-kit.ts";

/** Few works in the ordinary run; PRINT_WORKS=30 PRINT_CLIPS=200 for the measured one. */
const WORKS = Number(process.env.PRINT_WORKS ?? 3);
const CLIPS = Number(process.env.PRINT_CLIPS ?? 12);
/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {typeof import("../dist/src/safety/print.js")} */
let print;
/** @type {typeof import("../dist/src/safety/overlap.js")} */
let pair;
before(async () => {
  db = await lab("prints");
  assert.equal(await db.has("app.fingerprints"), true, "the prints table exists");
  print = await import("../dist/src/safety/print.js");
  pair = await import("../dist/src/safety/overlap.js");
});
after(() => db.close());

/** The prints of one film under each change. @param {number} seed @param {string[]} names @param {Iterable<Buffer>} [frames] */
async function printsOf(seed, names, frames = film(seed, 45)) {
  const own = await folder();
  const files = await copies(own, frames, names);
  const dirs = await pictures(files, print.PRINT_FILTER);
  const made = await Promise.all(dirs.map((d) => print.fingerprint(d)));
  await rm(own, { recursive: true });
  return made;
}

test("ten kinds of changed copies are known again", async () => {
  const names = Object.keys(CHANGES);
  /** @type {string[]} */
  const missed = [];
  for (let w = 1; w <= WORKS; w++) {
    const [original, ...changed] = await printsOf(w, ["original", ...names]);
    assert.ok(original);
    const { hashes } = original;
    missed.push(...names.filter((_, i) => !changed[i] || !pair.overlap(changed[i], hashes).where));
  }
  console.log("altered copies", { of: WORKS * names.length, missed });
  assert.ok(missed.length <= 0.05 * WORKS * names.length);
});

test("different works are not taken for each other", async () => {
  /** @type {import("../dist/src/safety/print.js").Print[]} */
  const works = [];
  for (let i = 0; i < CLIPS; i++) works.push(...(await printsOf(1000 + i, ["original"])));
  const from = performance.now();
  const pairs = works.flatMap((a, i) => works.slice(i + 1).map((b) => pair.overlap(a, b.hashes)));
  const each = Math.round(((performance.now() - from) / pairs.length) * 100) / 100;
  const wrong = pairs.filter((p) => p.where !== null).length;
  const load = loadavg()[0];
  console.log("different works", {
    clips: CLIPS,
    pairs: pairs.length,
    wrong,
    msPerPair: each,
    load,
  });
  assert.equal(wrong, 0);
});

test("a stretch of twelve seconds is found at its place to the second, one of five seconds is not", async () => {
  const [source] = await printsOf(501, ["original"]);
  assert.ok(source);
  for (const [seconds, known] of /** @type {const} */ ([
    [12, true],
    [20, true],
    [5, false],
  ])) {
    const mine = [...film(502, 45)];
    mine.splice(15 * 4, seconds * 4, ...[...film(501, 45)].slice(20 * 4, (20 + seconds) * 4));
    const [mixed] = await printsOf(503, ["original"], mine);
    assert.ok(mixed);
    const { where: found } = pair.overlap(mixed, source.hashes);
    assert.equal(found !== null, known, `${String(seconds)} s`);
    if (found === null) continue;
    assert.ok(
      Math.abs(found.at - 15) <= 1 && Math.abs(found.otherAt - 20) <= 1,
      JSON.stringify(found),
    );
  }
});

test("a black or empty picture matches nothing", async () => {
  const black = Array.from({ length: 160 }, () => Buffer.alloc(90 * 160, 16));
  const [a, b] = [
    await printsOf(601, ["original"], black),
    await printsOf(602, ["original"], black),
  ];
  assert.ok(a[0] && b[0]);
  assert.equal(pair.overlap(a[0], b[0].hashes).where, null);
});
