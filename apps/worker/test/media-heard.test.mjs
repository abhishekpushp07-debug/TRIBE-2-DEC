// VD-208.09: what is missing from a sound is found and named, with the second where it ends.
import assert from "node:assert/strict";
import { test } from "node:test";
import { inspect } from "../dist/src/media/inspect.js";
import { scratch } from "../dist/test/media/files.js";
import { filmOf, SOUNDS } from "../dist/test/media/sounds.js";

const dir = await scratch("heard");

test("VD-208 twelve planted sounds are found and named with the second where they end, five whole ones are left alone", async () => {
  /** @type {Record<string, unknown>} */
  const got = {};
  /** @type {Record<string, unknown>} */
  const want = {};
  for (const [name, sound] of Object.entries(SOUNDS)) {
    const { ends, only } = (await inspect(await filmOf(dir, sound), dir)).heard;
    const near = ends !== null && Math.abs(ends - (sound.ends ?? -9)) <= 0.5;
    got[name] = [near ? sound.ends : ends, only];
    want[name] = [sound.ends, sound.only];
  }
  const planted = Object.values(SOUNDS).filter((s) => s.ends !== null || s.only !== null);
  assert.equal(planted.length, 12);
  assert.deepEqual(got, want);
});
