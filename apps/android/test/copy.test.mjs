import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const tool = "tools/screen_copy.py";

/** @param {string} dir @param {number} status */
function inspect(dir, status) {
  const result = spawnSync("python3", [join(dir, tool)], { encoding: "utf8" });
  assert.equal(result.status, status, result.stderr + result.stdout);
  return result.stdout + result.stderr;
}

/** An app with one folder and its two files of words. @param {import("node:test").TestContext} t */
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "tribe-copy-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, "tools"));
  await cp(join(root, tool), join(dir, tool));
  /** @param {string} lang @param {string} inside */
  const words = async (lang, inside, file = "club.xml") => {
    const path = join(dir, "app/src/main/res", lang, file);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, inside);
  };
  await words("values", `<resources>${text("club_title", "Club")}</resources>`);
  await words("values-hi", `<resources>${text("club_title", "क्लब")}</resources>`);
  return { dir, words };
}

/** @param {string} name @param {string} value */
const text = (name, value) => `<string name="${name}">${value}</string>`;

test("P006-A.1E lint checks the words of every folder in both languages", async () => {
  const make = await readFile(join(root, "../../Makefile"), "utf8");
  assert.match(make, /^lint: android-copy$/mu);
  assert.match(make, /^android-copy:\n\s+@python3 apps\/android\/tools\/screen_copy\.py$/mu);
  assert.match(inspect(root, 0), /"problems": \[\]/u);
});

test("P006-A.1E a missing Hindi text, a blank one and an English one fail by name and never by content", async (t) => {
  const { dir, words } = await fixture(t);
  assert.match(inspect(dir, 0), /"texts": 1, "problems": \[\]/u);
  const both = text("club_title", "Club") + text("club_empty", "Nothing here");
  await words("values", `<resources>${both}</resources>`);
  assert.match(inspect(dir, 1), /"hi:club_empty"/u);
  for (const bad of ["   ", "PRIVATE", "%1$s", "@string/other"]) {
    const hindi = text("club_title", "क्लब") + text("club_empty", bad);
    await words("values-hi", `<resources>${hindi}</resources>`);
    const said = inspect(dir, 1);
    assert.match(said, /"hi:club_empty"/u);
    assert.doesNotMatch(said, /PRIVATE/u);
  }
  const some = '<plurals name="club_people"><item quantity="other">%d people</item></plurals>';
  await words("values", `<resources>${text("club_title", "Club")}${some}</resources>`);
  await words("values-hi", `<resources>${text("club_title", "क्लब")}</resources>`);
  assert.match(inspect(dir, 1), /"hi:club_people"/u);
});

test("P006-A.1E a name begins with its folder, stands once, and the file is plain XML", async (t) => {
  const { dir, words } = await fixture(t);
  await words("values", `<resources>${text("title", "Club")}</resources>`);
  assert.match(inspect(dir, 1), /en:title does not begin with club_/u);
  await words("values", `<resources>${text("club_title", "Club").repeat(2)}</resources>`);
  assert.match(inspect(dir, 1), /duplicate en:club_title/u);
  await words("values", "<!DOCTYPE resources><resources/>");
  assert.match(inspect(dir, 1), /unexpected XML declaration/u);
  await words("values", "<resources>");
  assert.match(inspect(dir, 1), /invalid XML/u);
});
