import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const tool = "tools/screen_copy.py";
const english = "app/src/main/res/values/strings.xml";
const hindi = "app/src/main/res/values-hi/strings.xml";

/** @param {import("node:test").TestContext} t */
async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), "tribe-copy-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const f of [tool, english, hindi, "app/src/main/kotlin/dev/tribe/app/shell/Home.kt"]) {
    await cp(join(root, f), join(dir, f));
  }
  return dir;
}

/** @param {string} dir @param {number} status */
function inspect(dir, status) {
  const result = spawnSync("python3", [join(dir, tool)], { encoding: "utf8" });
  assert.equal(result.status, status, result.stderr + result.stdout);
  return result.stdout + result.stderr;
}

test("P006-A.1E lint checks production screen words and translations", async () => {
  const make = await readFile(join(root, "../../Makefile"), "utf8");
  assert.match(make, /^lint: android-copy$/mu);
  assert.match(make, /^android-copy:\n\s+@python3 apps\/android\/tools\/screen_copy\.py$/mu);
  assert.match(inspect(root, 0), /"missing_copy": 0, "missing_hi": 0/u);
});

test("P006-A.1E a new screen needs all five English and Hindi labels", async (t) => {
  const dir = await fixture(t);
  const kotlin = "app/src/main/kotlin/club";
  await mkdir(join(dir, kotlin), { recursive: true });
  await writeFile(join(dir, kotlin, "MyClubScreen.kt"), "package club\n");
  const bad = inspect(dir, 1);
  assert.match(bad, /"missing_copy": 1/u);
  for (const state of ["loading", "empty", "ready", "failed", "access_changed"]) {
    for (const lang of ["en", "hi"]) assert.ok(bad.includes(lang + ":my_club_" + state));
  }
  for (const [folder, label] of Object.entries({ values: "Club", "values-hi": "क्लब" })) {
    const labels = ["loading", "empty", "ready", "failed", "access_changed"]
      .map((key) => '<string name="my_club_' + key + '">' + label + "</string>")
      .join("");
    await writeFile(
      join(dir, "app/src/main/res", folder, "club.xml"),
      "<resources>" + labels + "</resources>",
    );
  }
  assert.match(inspect(dir, 0), /"screens": 2/u);
});

test("P006-A.1E missing Hindi, blank states and duplicate resources fail by key", async (t) => {
  const dir = await fixture(t);
  const base = join(dir, english);
  const en = await readFile(base, "utf8");
  for (const empty of ["%1$s", "@string/failed", "\\n"]) {
    await writeFile(base, en.replace(/(<string name="empty">).*?</u, "$1" + empty + "<"));
    assert.match(inspect(dir, 1), /en:empty/u);
  }
  await writeFile(base, en);
  const path = join(dir, hindi);
  const original = await readFile(path, "utf8");
  const bad = original
    .replace(/<string name="retry">.*?<\/string>/u, "<!-- missing -->")
    .replace(/<string name="ready">.*?<\/string>/u, '<string name="ready">   </string>')
    .replace(/<string name="failed">.*?<\/string>/u, '<string name="failed">PRIVATE</string>');
  await writeFile(path, bad);
  const result = inspect(dir, 1);
  assert.match(result, /"missing_copy": 1, "missing_hi": 3/u);
  for (const name of ["retry", "ready", "failed"]) assert.ok(result.includes("hi:" + name));
  assert.doesNotMatch(result, /PRIVATE/u);
  await writeFile(
    path,
    original.replace("</resources>", '<string name="retry">कोशिश</string></resources>'),
  );
  assert.match(inspect(dir, 1), /duplicate hi:retry/u);
  await writeFile(path, "<!DOCTYPE resources><resources/>");
  assert.match(inspect(dir, 1), /unexpected XML declaration/u);
  await writeFile(path, "<resources>");
  assert.match(inspect(dir, 1), /invalid XML/u);
});
