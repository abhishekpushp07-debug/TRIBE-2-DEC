// VD-711.02: a sound is known again at a lower bitrate and quieter, and two different ones are never taken for each other.
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { loadavg } from "node:os";
import { test } from "node:test";
import { folder } from "../../../db/test/clips.ts";
import { heardIn, song, tool, wav } from "../../../db/test/songs.ts";
import { soundOf } from "../dist/src/safety/sound.js";
import { heard } from "../dist/src/safety/sounds.js";

test("VD-711.02 twenty sounds at 96 and 64 kbit/s and 6 dB quieter are known over 15 s: 40 of 40; 190 pairs of different songs: none", async () => {
  const dir = await folder();
  const originals = [];
  let [known, cpuAll] = [0, 0];
  for (let seed = 1; seed <= 20; seed++) {
    const file = await wav(`${dir}/${String(seed)}.wav`, song(seed, 60));
    const pcm = await heardIn(file);
    const from = process.cpuUsage();
    const mine = soundOf(pcm);
    const { user, system } = process.cpuUsage(from);
    cpuAll += (user + system) / 1e6;
    originals.push(mine);
    for (const rate of ["96k", "64k"]) {
      const copy = `${dir}/${String(seed)}-${rate}.m4a`;
      const cut = ["-ss", "20.37", "-t", "15", "-i", file, "-af", "volume=-6dB"];
      await tool(...cut, "-c:a", "aac", "-b:a", rate, copy);
      const found = heard(soundOf(await heardIn(copy)), mine.stored);
      if (found && Math.abs(found.otherAt - found.at - 20.37) <= 1) known++;
    }
  }
  const pairs = originals.flatMap((a, i) => originals.slice(i + 1).map((b) => heard(a, b.stored)));
  const wrong = pairs.filter((p) => p !== null).length;
  console.log("sounds", { known, of: 40, pairs: pairs.length, wrong });
  console.log("sound print", { cpuSecondsPerMinute: cpuAll / 20, load: loadavg()[0] });
  await rm(dir, { recursive: true });
  assert.deepEqual([known, pairs.length, wrong], [40, 190, 0]);
});
