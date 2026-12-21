import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { chmod, mkdir, mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const tool = resolve("scripts/p001/archive.ts");
const base = "legacy/emergent-v1/";
const groups = ["backend", "frontend", "mobile", "test_reports"];
/** @type {readonly [string, string, ...string[]]} */
const scripts = [
  "scripts/legacy-probe.sh",
  "scripts/legacy-counts.py",
  "scripts/mobile-lint.mjs",
  "scripts/mobile-switch.sh",
  "scripts/test/mobile-lint.test.mjs",
  "scripts/test/mobile-switch.test.mjs",
];
const rejected = {
  code: 2,
  stdout: "",
  stderr: "Archive mismatch. Check the move and its direct parent.\n",
};

/** @param {string} cwd @param {string[]} args */
function check(cwd, args) {
  return new Promise((finish) => {
    execFile(process.execPath, [tool, ...args], { cwd }, (err, stdout, stderr) => {
      finish({ code: err?.code ?? 0, stdout, stderr });
    });
  });
}

/** @param {string} cwd */
function fixtureGit(cwd) {
  /** @param {string[]} args */
  const git = (...args) =>
    promisify(execFile)(
      "git",
      [
        "-c",
        "user.name=Local",
        "-c",
        "user.email=test@localhost",
        "-c",
        "core.fileMode=true",
        ...args,
      ],
      { cwd },
    );
  return git;
}

/** @param {import("node:test").TestContext} t */
async function setup(t) {
  const cwd = await mkdtemp(join(tmpdir(), "s4-tree-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  /** @param {string} path */
  const at = (path) => join(cwd, path);
  /** @param {string} path */
  async function add(path) {
    await mkdir(dirname(at(path)), { recursive: true });
    await writeFile(at(path), path);
  }
  const git = fixtureGit(cwd);
  async function commit() {
    await git("add", ".");
    await git("commit", "-qm", "fixture");
    return (await git("rev-parse", "HEAD")).stdout.trim();
  }
  await git("init", "-q");
  const odd = "backend/sub/name with\ttab\nऔर.txt";
  await Promise.all(
    [
      ...scripts,
      ...groups.map((g) => g + "/src/file"),
      ".gitconfig",
      odd,
      "legacy/mobile/keep",
    ].map(add),
  );
  async function move() {
    await mkdir(at(base + "scripts/test"), { recursive: true });
    await Promise.all([...groups, ...scripts].map((p) => rename(at(p), at(base + p))));
    await rm(at(".gitconfig"));
  }
  return { cwd, at, add, commit, move, odd };
}

test("R1 R4 R7 accept the exact rename and ignore unrelated worktree edits", async (t) => {
  const f = await setup(t);
  const before = await f.commit();
  await f.move();
  const after = await f.commit();
  await f.add("mobile/worktree-only");
  assert.deepEqual(await check(f.cwd, [before, after]), {
    code: 0,
    stdout: '{"folders":4,"files":5,"scripts":6,"configRemoved":true}\n',
    stderr: "",
  });
  await rm(f.at("mobile/worktree-only"));
  await f.add("later");
  assert.deepEqual(await check(f.cwd, [before, await f.commit()]), rejected);
});

test("R1 refuses altered bytes, file mode changes and extra archive entries", async (t) => {
  const runs = ["bytes", "mode", "extra"];
  await Promise.all(
    runs.map(async (change) => {
      const f = await setup(t);
      const before = await f.commit();
      await f.move();
      if (change === "bytes") await f.add(base + f.odd);
      if (change === "mode") await chmod(f.at(base + f.odd), 0o755);
      if (change === "extra") await f.add(base + "extra");
      assert.deepEqual(await check(f.cwd, [before, await f.commit()]), rejected);
    }),
  );
});

test("R1 R4 R7 refuse missing or retained paths and an occupied destination", async (t) => {
  const changes = ["folder", "script", "retained", "config", "occupied", "missing"];
  await Promise.all(
    changes.map(async (change) => {
      const f = await setup(t);
      if (change === "occupied") await f.add(base + "extra");
      const before = await f.commit();
      await f.move();
      if (change === "occupied") await rm(f.at(base + "extra"));
      if (change === "folder") await rm(f.at(base + "mobile/src/file"));
      if (change === "script") await rm(f.at(base + scripts[0]));
      if (change === "retained") await f.add("frontend/other");
      if (change === "config") await f.add(".gitconfig");
      if (change === "missing") await f.add(scripts[1]);
      assert.deepEqual(await check(f.cwd, [before, await f.commit()]), rejected);
    }),
  );
});
