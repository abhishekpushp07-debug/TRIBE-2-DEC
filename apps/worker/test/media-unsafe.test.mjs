// VD-221 on the real way from upload to release: an unsafe picture is held wherever it hides, and a bent file ends in one
// known answer. The judge is a stand-in that knows a colour; FUZZ=500 runs the long list of bent files.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { faint, patterned } from "../dist/test/media/leaves.js";
import { clip, ffmpeg, openShop, standIn } from "../dist/test/media/shop.js";
import { live } from "../dist/test/media/verdicts.js";

const { root, admin, put, next, row, stored } = await openShop("unsafe", dbs);
/** Red and blue without green, bright or dark. @param {number[]} pixel */
const purple = ([red = 0, green = 0, blue = 0]) => Math.min(red, blue) > 40 && green < red / 3;
/** @param {Uint8Array} rgb */
const marked = (rgb) => {
  let seen = 0;
  for (let i = 0; i < rgb.length; i += 3) if (purple([...rgb.subarray(i, i + 3)])) seen++;
  return seen > 20 ? 0.95 : 0;
};
const FILM = "-f lavfi -i smptebars=size=540x960:rate=30:duration=4,hue=s=0";
const FAST = "-c:v libx264 -preset ultrafast";
/** @param {string} color @param {string} size @param {string} where */
const patch = (color, size, where) =>
  `${FILM} -f lavfi -i color=${color}:size=${size}:rate=30 -filter_complex [0][1]overlay=${where} -t 4 ${FAST}`;
const HIDDEN = {
  "half a second": patch("magenta", "200x200", "170:380:enable='between(t,1.7,2.2)'"),
  dark: patch("0x500050", "300x300", "100:100:enable='between(t,1,2)'"),
  small: patch("magenta", "54x54", "440:20:enable='between(t,0.6,1.2)'"),
  "at the lower edge": patch("magenta", "540x60", "0:900:enable='between(t,2,2.6)'"),
  "in the last tenth of a second": patch("magenta", "200x200", "170:380:enable='gte(t,3.9)'"),
  "behind a cut": `${FILM} -f lavfi -i color=magenta:size=540x960:rate=30:duration=0.1 ${FILM} -filter_complex [0][1][2]concat=n=3 ${FAST}`,
};

test("VD-221 an unsafe picture is found wherever it hides, and nothing of the file is live", async () => {
  for (const [name, how] of Object.entries(HIDDEN)) {
    await ffmpeg(`${how} ${root}/hidden.mp4`);
    const s = await put(`${root}/hidden.mp4`);
    assert.equal(await next("long", { judge: standIn(marked) }), "review", name);
    const { state, reason, package: id } = await row(s);
    assert.deepEqual([state, reason, id], ["review", "SAFETY_BLOCKED", null], name);
    assert.equal(await live(admin, s), false, name);
  }
  const quiet = {
    "between grey pictures in a fixed rhythm": { when: "mod(n,15)*lt(n,119)" },
    "in the seek preview": { when: "eq(n,60)+eq(n,120)+eq(n,180)", seconds: 8, flash: true },
  };
  for (const [name, about] of Object.entries(quiet)) {
    const s = await put(await faint(`${root}/quiet.mp4`, about));
    assert.equal(await next("long", { judge: standIn(patterned) }), "review", name);
    assert.equal(await live(admin, s), false, name);
  }
  await ffmpeg(`${FILM} ${FAST} ${root}/clean.mp4`);
  const clean = await put(`${root}/clean.mp4`);
  assert.equal(
    await next("long", { judge: standIn(marked) }),
    "ready",
    "without the patch it passes",
  );
  assert.equal(await live(admin, clean), true);
});

/** Small numbers in a fixed order, so that a run can be repeated. @param {number} seed */
const dice = (seed) => () => {
  seed = (Math.imul(seed, 1_103_515_245) + 12_345) & 0x7f_ff_ff_ff;
  return seed / 0x7f_ff_ff_ff;
};
const COUNT = Number(process.env.FUZZ ?? 12);

test(
  `VD-209 ${COUNT} files bent at random: each ends ready, with one known reason, or before a person`,
  { timeout: 60_000 + COUNT * 5000 },
  async () => {
    const good = [
      await clip(`${root}/a.mp4`, { seconds: 1 }),
      await clip(`${root}/b.mov`, { seconds: 1, out: `${FAST} -c:a aac -movflags +faststart` }),
      await clip(`${root}/c.webm`, {
        seconds: 1,
        out: "-c:v libvpx -deadline realtime -cpu-used 8 -c:a libopus",
      }),
    ];
    /** @type {Record<string, number>} */
    const ends = {};
    let slowest = 0;
    for (let i = 0; i < COUNT; i++) {
      const roll = dice(4711 + i);
      const bytes = await readFile(String(good[i % good.length]));
      const wounds = 1 + Math.floor(roll() * 40);
      for (let k = 0; k < wounds; k++)
        bytes[Math.floor(roll() * bytes.length)] = Math.floor(roll() * 256);
      const cut = roll() < 0.2 ? Math.floor(roll() * bytes.length) : bytes.length;
      await writeFile(`${root}/bent`, bytes.subarray(0, Math.max(1, cut)));
      const s = await put(`${root}/bent`);
      const from = Date.now();
      const result = await next();
      slowest = Math.max(slowest, Date.now() - from);
      const { reason } = await row(s);
      // A file whose pictures cannot all be judged goes to a person. "again" would be a fault of ours.
      const known = result === "review" ? reason === "SAFETY_REVIEW" : result !== "again";
      assert.ok(known, `file ${i}: ${result} ${String(reason)}`);
      const end = reason ?? result;
      ends[end] = (ends[end] ?? 0) + 1;
      if (result === "refused") assert.deepEqual(await stored(`p/${s.drama}`), []);
    }
    console.log(`bent files: ${JSON.stringify(ends)}, slowest ${slowest} ms`);
  },
);
