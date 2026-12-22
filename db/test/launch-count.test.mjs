// VD-110.18 (plan 07): the launch list stays red until 20 dramas in Hindi and 5 in each of 5 other languages are live.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { after, test } from "node:test";
import { Stage } from "./drama.ts";
import { channels, force, plant, times } from "./feed-world.ts";

const SCRIPT = join(import.meta.dirname, "../../scripts/drama/launch-count.ts");
const s = await Stage.open("launch");
after(() => s.close());
const many = await channels(s, 10);
/** @param {string} language @param {number} count */
const add = (language, count) =>
  plant(
    s,
    times(count, (i) => ({ channel: many[i % 10] ?? "", language })),
  );
/** @param {string} url */
function list(url = s.url) {
  const env = { ...process.env, DATABASE_URL: url };
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT], {
    env,
    encoding: "utf8",
  });
  return { status, lines: stdout.trim().split("\n"), stderr };
}

test("VD-110.18 19 in Hindi: red, one more and 5 by 5: green, and a held one makes it red again", async () => {
  const none = list();
  assert.equal(none.status, 1, none.stderr);
  assert.equal(none.lines[0], "Hindi 0 of 20");

  const hindi = await add("hi", 20);
  await force(s, "update app.dramas set held = true where id = $1", [hindi[0]]);
  const short = list();
  assert.deepEqual([short.status, short.lines[0]], [1, "Hindi 19 of 20"]);
  assert.equal(short.lines.at(-1), "red: 0 of 5 other languages have 5");

  await add("hi", 1);
  for (const language of ["bn", "te", "or", "bho"]) await add(language, 5);
  await add("ta", 4);
  const four = list();
  assert.deepEqual([four.status, four.lines[0]], [1, "Hindi 20 of 20"]);
  for (const line of ["Bengali 5 of 5", "Bhojpuri 5 of 5", "Tamil 4 of 5", "English 0 of 5"])
    assert.ok(four.lines.includes(line), line);
  assert.equal(four.lines.length, 15, "14 languages and the answer");
  assert.equal(four.lines.at(-1), "red: 4 of 5 other languages have 5");

  await add("ta", 1);
  const enough = list();
  assert.deepEqual([enough.status, enough.lines.at(-1)], [0, "green"], enough.stderr);

  await force(s, "update app.dramas set held = true where id = $1", [hindi[1]]);
  const again = list();
  assert.deepEqual([again.status, again.lines[0]], [1, "Hindi 19 of 20"]);
});

test("VD-110.18 without a database it says so and is never green", () => {
  for (const url of ["", "postgresql://app_user:x@127.0.0.1:1/none"]) {
    const { status, lines, stderr } = list(url);
    assert.notEqual(status, 0);
    assert.deepEqual(lines, [""]);
    assert.notEqual(stderr, "");
  }
});
