// VD-509.03: a search through the code finds one file that reads the counted numbers and one that writes them, and what is new
// starts at zero.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { publicCounts, story } from "./numbers-lab.ts";
import { World } from "./social-world.ts";

/** @type {World} */
let w;
before(async () => {
  w = await World.open("numberssource", "app.count_deltas");
});
after(async () => {
  await w.close();
});
/** The TypeScript files below a folder that hold this. @param {string} folder @param {RegExp} what */
function holding(folder, what) {
  const root = join(import.meta.dirname, "../..", folder);
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".ts") && what.test(readFileSync(join(root, name), "utf8")))
    .toSorted();
}

test("VD-509.03 one file reads the counted numbers and one writes them, and nothing starts with a bonus", async () => {
  assert.deepEqual(holding("apps/api/src", /target_counts/u), ["drama/social/numbers.ts"]);
  const written = holding("apps/worker/src", /(insert into|update) app\.target_counts/u);
  assert.deepEqual(written, ["social/counts.ts"]);
  assert.deepEqual(holding("apps/worker/src", /insert into app\.episode_days/u), [
    "watch/rollup.ts",
  ]);
  const { id } = await story(w);
  const none = { views: 0, likes: 0, saves: 0, follows: 0, shares: 0, comments: 0 };
  assert.deepEqual(await publicCounts(w, [id]), [{ id, ...none }]);
});
