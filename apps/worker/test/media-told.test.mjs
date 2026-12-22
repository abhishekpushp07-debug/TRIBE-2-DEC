// VD-208.09 and VD-208.14: what a creator is told about a file that goes on. A warning never stops a release.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as dbs from "../../../db/testdb.mjs";
import { ffmpeg, openShop } from "../dist/test/media/shop.js";
import { filmOf, SOUNDS } from "../dist/test/media/sounds.js";
import { live } from "../dist/test/media/verdicts.js";

const { root, admin, put, next, row } = await openShop("told", dbs);
const FAST = "-c:v libx264 -preset ultrafast -pix_fmt yuv420p";
const SIZE = "size=360x640:rate=24";
/** The next episode of the same drama. @param {import("../dist/test/media/shop.js").Bench["put"] extends (...a: any) => Promise<infer S> ? S : never} s */
const after = (s) => ({ beside: { ...s, episode: null } });

/** The notes of one file after its way through the line, each number rounded to a second. @param {string} file @param {object} [about] */
async function told(file, about = {}) {
  const s = await put(file, about);
  assert.equal(await next(), "ready");
  const { notes } = await row(s);
  const near = notes.map((note) =>
    note.replace(/[\d.]+/gu, (at) => String(Math.round(Number(at)))),
  );
  return { s, notes: near };
}

test("VD-208 the same film in episodes 3 and 4, 12 s black and 12 s frozen: three warnings with their times, and it can go out", async () => {
  const film = `${root}/film.mp4`;
  const moving = `testsrc2=${SIZE}`;
  const dark = "drawbox=enable='between(t,5,16.99)':color=black:thickness=fill";
  await ffmpeg(
    `-f lavfi -i ${moving}:duration=21,${dark},tpad=stop_mode=clone:stop_duration=12 -f lavfi -i ${moving}:duration=3 ` +
      `-f lavfi -i sine=duration=36 -filter_complex [0][1]concat ${FAST} -c:a aac ${film}`,
  );
  await ffmpeg(`-f lavfi -i ${moving} -t 1 ${FAST} ${root}/one.mp4`);
  const one = await put(`${root}/one.mp4`);
  await next();
  await put(`${root}/one.mp4`, after(one));
  await next();
  const third = await told(film, after(one));
  assert.deepEqual(third.notes, ["BLACK 5 17", "FROZEN 21 33"]);
  const fourth = await told(film, after(one));
  assert.deepEqual(fourth.notes, ["BLACK 5 17", "FROZEN 21 33", "SAME_FILE 3"]);
  assert.equal(await live(admin, fourth.s), true);
  const out = "update app.episodes set state = 'published', published_at = now() where id = $1";
  assert.equal((await admin.query(out, [fourth.s.episode])).rowCount, 1, "it can be released");
});

test("VD-208 a film heard on one side alone, one with sound for half its length and one without any go on and say so", async () => {
  /** @type {[string, string[]][]} */
  const films = [
    ["left alone", ["ONE_SIDE left"]],
    ["a track that stops at half", ["SOUND_ENDS 4"]],
    ["no track", ["SILENT"]],
    ["a track of nothing", ["SILENT"]],
    ["with pauses and a quiet end", []],
  ];
  for (const [name, want] of films) {
    const sound = SOUNDS[name];
    assert.ok(sound !== undefined, name);
    assert.deepEqual((await told(await filmOf(root, sound))).notes, want, name);
  }
});

test("VD-208 neither a dark street nor a person who only breathes is called black or frozen", async () => {
  const films = {
    street: `-f lavfi -i mandelbrot=${SIZE},format=gray,lutyuv=y='16+val/12',format=yuv420p`,
    seat:
      `-f lavfi -i smptebars=${SIZE} -f lavfi -i color=0x907060:size=140x230:rate=24 ` +
      "-filter_complex [0][1]overlay=x=110:y='270+1.5*sin(1.3*t)'",
  };
  for (const [name, picture] of Object.entries(films)) {
    await ffmpeg(`${picture} -t 14 ${FAST} ${root}/${name}.mp4`);
    assert.deepEqual((await told(`${root}/${name}.mp4`)).notes, ["SILENT"], name);
  }
});
