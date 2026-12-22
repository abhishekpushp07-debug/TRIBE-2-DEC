// VD-103.02, VD-103.03 and VD-919.01: a key is stopped at the commit, at the gate and by the pipeline, and a scan that read
// nothing never says clean. Every planted key is built from pieces, so this file holds none; no run may print one.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { ROOT, read } from "./tree.ts";

const KEY = ["ghp", "MadeUpForThisTestOnly0000000000000000"].join("_");
const CODE = `export const token = "${KEY}";\n`;
const TOOLS = [".githooks/pre-commit", "scripts/secret-scan.sh"];

/** A throwaway repository with the hook, the scan and the gate of this one. @param {import("node:test").TestContext} t */
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "keys-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const env = { ...process.env, PGAPP_ENV: join(dir, "none.env") };
  /** @param {string} command @param {string[]} args */
  const run = (command, ...args) => {
    const r = spawnSync(command, args, { cwd: dir, encoding: "utf8", env });
    const said = `${r.stdout}${r.stderr}`;
    assert.equal(said.includes(KEY), false, "the value was printed");
    return { status: r.status, said };
  };
  /** @param {string} path @param {string} text */
  const put = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  /** @param {string} message */
  const save = (message) => {
    run("git", "add", "-A");
    assert.equal(run("git", "commit", "-qm", message).status, 0);
    return run("git", "rev-parse", "HEAD").said.trim();
  };
  run("git", "init", "-q");
  run("git", "config", "user.name", "t");
  run("git", "config", "user.email", "t@example.invalid");
  for (const file of [...TOOLS, "scripts/gate.mjs", "scripts/hardened-git.mjs"])
    cpSync(join(ROOT, file), join(dir, file));
  put("lint.mk", "lint-staged:\n\t@true\n"); // the hook's second part has its own tests
  const base = save("base");
  put("gate.config.json", JSON.stringify({ phase: "T", base, production: [], ledger: "logs" }));
  save("config");
  return { run, put, save };
}

test("VD-103.02 a key that is staged in any folder stops the commit, also when the working copy is clean again", (t) => {
  const { run, put } = repo(t);
  const commit = () => run("git", "-c", "core.hooksPath=.githooks", "commit", "-qm", "try");
  const head = () => run("git", "rev-parse", "HEAD").said;
  const before = head();
  for (const path of ["apps/api/src/a.ts", "mobile/src/b.ts", "backend/c.py", "docs/d.md"]) {
    put(path, CODE);
    run("git", "add", path);
    put(path, "clean\n");
    const { status, said } = commit();
    assert.notEqual(status, 0, path);
    assert.ok(said.includes(`  in: ${path}\n`), said);
    assert.equal(head(), before);
    run("git", "rm", "-q", "--cached", "-f", path);
  }
  run("git", "add", "docs/d.md");
  assert.equal(commit().status, 0, "the clean text goes through");
});

test("VD-103.03 a scan that read nothing says so with exit 2, and a full one says how many files it read", (t) => {
  const { run } = repo(t);
  const empty = mkdtempSync(join(tmpdir(), "empty-"));
  t.after(() => {
    rmSync(empty, { recursive: true, force: true });
  });
  mkdirSync(join(empty, "inside"));
  /** @type {[string[], string][]} */
  const nothing = [
    [["--fast"], "unknown option --fast"],
    [["gone"], "no such path: gone"],
    [[empty], "no file to read"],
    [["--history", "0000000"], "no such commit: 0000000"],
    [["--history", "HEAD"], "no commit after HEAD"],
  ];
  for (const [args, reason] of nothing) {
    const { status, said } = run("bash", "scripts/secret-scan.sh", ...args);
    assert.deepEqual([status, said.trim().split("\n").at(-1)], [2, `secret-scan: ${reason}`]);
  }
  const full = spawnSync("bash", ["scripts/secret-scan.sh"], { cwd: ROOT, encoding: "utf8" });
  const files = Number(/^files read: (\d+)$/mu.exec(full.stdout)?.[1]);
  console.log(JSON.stringify({ evidence: "files read by a full scan", files }));
  assert.ok(files > 1000, full.stdout);
  assert.equal(full.status, 0);
});

// The lines of the pipeline that look for keys, as the file has them.
const pipeline = read(".github/workflows/check.yml")
  .split("\n")
  .map((line) => line.trim().replace(/^run: /u, ""))
  .filter((line) => /^(?:node|bash) scripts\/(?:gate\.mjs|secret-scan\.sh)/u.test(line));

test("VD-919.01 the pipeline's own commands stop a key in code, in history and in a test file", (t) => {
  assert.equal(pipeline.length, 3, pipeline.join("; "));
  const { run, put, save } = repo(t);
  /** @param {string} before the last commit the pipeline has seen */
  const push = (before) =>
    run("env", `BEFORE=${before}`, "bash", "-eo", "pipefail", "-c", pipeline.join("\n"));
  const start = run("git", "rev-parse", "HEAD").said.trim();
  put("docs/second.md", "two\n");
  const clean = save("clean");
  assert.equal(push(start).status, 0);

  const plants = {
    code: "apps/api/src/key.ts",
    history: "docs/key.md",
    test: "apps/api/test/key.test.mjs",
  };
  for (const [name, path] of Object.entries(plants)) {
    put(path, CODE);
    save(`plant in ${name}`);
    if (name === "history") {
      put(path, "taken out again\n");
      save("clean again");
      assert.equal(run("bash", "scripts/secret-scan.sh").status, 0, "the tree itself is clean");
    }
    const { status, said } = push(clean);
    assert.equal(status, 1, name);
    assert.ok(said.includes(path), said);
    run("git", "reset", "-q", "--hard", clean);
  }
});
