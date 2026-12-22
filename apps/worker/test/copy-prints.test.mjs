// VD-711.01: the print of a file, made from what the converter had in hand anyway.
import assert from "node:assert/strict";
import { mkdir, rm } from "node:fs/promises";
import { loadavg } from "node:os";
import { test } from "node:test";
import { inspect } from "../dist/src/media/inspect.js";
import { qualities } from "../dist/src/media/qualities.js";
import { fingerprint } from "../dist/src/safety/print.js";
import { clip, scratch } from "../dist/test/media/files.js";

test("VD-711.01 a 90 second clip has 90 moments with three prints each, from the converter's own frames, the same twice", async () => {
  const root = await scratch("print");
  const made = [];
  for (const run of ["one", "two"]) {
    const dir = `${root}/${run}`;
    await mkdir(dir);
    const master = await clip(`${dir}/in.mp4`, { seconds: 90, rate: "24" });
    const video = await inspect(master, dir);
    const plan = await qualities([master, video], { dir, signal: undefined, tag: null });
    await plan.make("first", () => 0);
    await rm(master); // nothing below can read the upload a second time
    const from = process.cpuUsage();
    const mine = await fingerprint(dir);
    const { user, system } = process.cpuUsage(from);
    assert.equal(mine.seconds, 90);
    assert.equal(mine.hashes.length, 90 * 3 * 8);
    for (let at = 0; at < mine.hashes.length; at += 8)
      assert.notEqual(mine.hashes.readBigUInt64LE(at), 0n, `print ${String(at / 8)}`);
    assert.equal(mine.sound.stored.length, 90 * 16, "and four of the sound each second");
    console.log("print of 90 s", { cpuSeconds: (user + system) / 1e6, load: loadavg()[0] });
    made.push(mine);
  }
  assert.deepEqual(made[0]?.hashes, made[1]?.hashes);
  assert.deepEqual(made[0]?.sound.stored, made[1]?.sound.stored);
});
