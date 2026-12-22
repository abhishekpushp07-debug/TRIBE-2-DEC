// VD-112.07 (plan 07): the one sentence about free and locked episodes, in both languages.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { glob } from "node:fs/promises";
import { join } from "node:path";
import { before, test } from "node:test";

const ROOT = join(import.meta.dirname, "../../..");
/** @type {typeof import("../dist/wall.js")} */
let wall;
before(async () => {
  assert.equal(existsSync(join(import.meta.dirname, "../dist/wall.js")), true, "it has a function");
  wall = await import("../dist/wall.js");
});

test("VD-112.07 the sentence in both languages: a wall, a wall before one episode, no wall, and an episode that is away", () => {
  const { awayOf, wallOf } = wall;
  assert.deepEqual(wallOf(5, 40), {
    free: 5,
    of: 40,
    words: {
      en: "First 5 of 40 free, 6 to 40 locked",
      hi: "40 में से पहले 5 मुफ़्त, 6 से 40 लॉक",
    },
  });
  assert.deepEqual(wallOf(5, 6).words, {
    en: "First 5 of 6 free, episode 6 locked",
    hi: "6 में से पहले 5 मुफ़्त, एपिसोड 6 लॉक",
  });
  const words = { en: "All free", hi: "सभी एपिसोड मुफ़्त" };
  assert.deepEqual(wallOf(5, 5), { free: 5, of: 5, words });
  assert.deepEqual(wallOf(12, 3), { free: 3, of: 3, words });
  assert.deepEqual(awayOf(3), {
    number: 3,
    words: { en: "Episode 3 is not available", hi: "एपिसोड 3 उपलब्ध नहीं है" },
  });
});

test("VD-112.07 no other file of the server or of the packages writes that sentence", async () => {
  const sources = glob("{apps/api,apps/worker,packages/*}/src/**/*.ts", { cwd: ROOT });
  const files = await Array.fromAsync(sources);
  assert.ok(files.length > 200);
  const writes = (/** @type {string} */ file) =>
    /मुफ़्त|First \$\{/u.test(readFileSync(join(ROOT, file), "utf8"));
  assert.deepEqual(files.filter(writes), ["packages/validators/src/wall.ts"]);
});
