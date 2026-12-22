// VD-917.03: the live description starts every program. Each part that is taken out is refused by name.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const root = join(import.meta.dirname, "../..");
const script = join(root, "scripts/drama/describe-check.ts");
const live = readFileSync(join(root, ".do/app.yaml"), "utf8");

test("the checked-in description names every program", () => {
  assert.ok(existsSync(script), "there is a check");
  const said = execFileSync(process.execPath, [script], { cwd: root, encoding: "utf8" });
  assert.deepEqual(JSON.parse(said), { ok: true, missing: [] });
});

test("one part taken out at a time: six of six are refused by name", (t) => {
  assert.ok(existsSync(script), "there is a check");
  const folder = mkdtempSync(join(tmpdir(), "describe-"));
  t.after(() => {
    rmSync(folder, { recursive: true });
  });
  const cut = (/** @type {string} */ from, /** @type {string} */ to) =>
    live.slice(0, live.indexOf(from)) + live.slice(live.indexOf(to, live.indexOf(from)));
  const without = {
    api: live.replace("instance_count: 2", "instance_count: 1"),
    "quick worker": cut("  - name: quick-worker", "  - name: media-worker"),
    "media worker": cut("  - name: media-worker", "\njobs:"),
    "migration first": live.replace("kind: PRE_DEPLOY", "kind: POST_DEPLOY"),
    "stop time": live.replace("grace_period_seconds: 30", "grace_period_seconds: 10"),
    "proxy hop count": live.replace("key: TRUST_PROXY_HOPS", "key: SOMETHING_ELSE"),
  };
  for (const [part, text] of Object.entries(without)) {
    assert.notEqual(text, live, part);
    const file = join(folder, "app.yaml");
    writeFileSync(file, text);
    const said = spawnSync(process.execPath, [script, file], { cwd: root, encoding: "utf8" });
    assert.equal(said.status, 1, part);
    assert.deepEqual(JSON.parse(said.stdout), { ok: false, missing: [part] });
  }
});
