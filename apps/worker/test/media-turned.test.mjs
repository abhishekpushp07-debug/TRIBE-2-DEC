// VD-208.02 and VD-208.03: however a camera was held and whatever shape its pixels have, every quality shows the true picture.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { test } from "node:test";
import { TURNS, unlike, sides } from "../dist/test/media/card.js";
import { converted } from "../dist/test/media/converted.js";
import { ffmpeg, scratch } from "../dist/test/media/files.js";
import { filmed, MAKERS } from "../dist/test/media/makers.js";

const dir = await scratch("turned");

for (const maker of Object.keys(MAKERS))
  test(`VD-208 the arrow card as ${maker} writes it, turned four ways and mirrored: true in five qualities`, async () => {
    const at = `${dir}/${maker.replaceAll(" ", "-")}`;
    await mkdir(at);
    for (const [name, turn] of Object.entries(TURNS)) {
      const film = await filmed(at, maker, turn);
      const out = `${at}/${name.replace(" ", "-")}`;
      const { renditions } = await converted(out, null, (file) => writeFile(file, film));
      assert.equal(renditions.length, 5, name);
      for (const { w } of renditions) {
        const off = await unlike(`${out}/${w}/index.m3u8`);
        assert.ok(off < 45, `${name} at ${w}: ${off}`);
      }
      const raw = name === "0" ? 0 : await unlike(`${at}/whole.mp4`);
      assert.equal(raw > 90, name !== "0", `without its mark ${name} is another picture: ${raw}`);
    }
  });

test("VD-208 a circle stays a circle in every quality, with pixels from 3:4 to 4:3", async () => {
  const VP = "-c:v libvpx-vp9 -deadline realtime -cpu-used 8";
  const FAST = "-c:v libx264 -preset ultrafast";
  /** @type {[number, number, string][]} */
  const files = [
    [3, 4, `${FAST} -f mp4`],
    [8, 9, "-c:v mpeg4 -q:v 3 -f mov"],
    [10, 11, `${VP} -f webm`],
    [12, 11, `${FAST} -f matroska`],
    [4, 3, `${FAST} -movflags +frag_keyframe+empty_moov -f mp4`],
  ];
  for (const [n, d, how] of files) {
    const name = `${n}-${d}`;
    const wide = 2 * Math.round((540 * d) / n);
    const round = `geq=lum='255*lt(hypot((X+0.5-W/2)*${n}/${d},Y+0.5-H/2),420)'`;
    const picture = `-f lavfi -i color=black:size=${wide}x1920:rate=24,format=gray,${round},setsar=${n}/${d}`;
    const { renditions } = await converted(`${dir}/${name}`, null, (file) =>
      ffmpeg(`${picture} -t 1 -pix_fmt yuv420p ${how} ${file}`),
    );
    assert.equal(renditions.length, 5, name);
    for (const { w, h } of renditions) {
      const [across, down] = await sides(`${dir}/${name}/${w}/index.m3u8`, { w, h });
      const off = Math.abs(across / down - 1);
      assert.ok(off < 0.01, `${name} at ${w}: ${across} across, ${down} down`);
    }
  }
});
