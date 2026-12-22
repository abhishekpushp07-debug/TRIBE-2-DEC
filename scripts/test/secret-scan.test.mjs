// VD-103: the secret scan in throwaway repositories. Every planted key is built from pieces, so this file holds none.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";

const SCAN = join(import.meta.dirname, "..", "secret-scan.sh");
const KEY = ["AKIA", "QWERTYUIOPASDFGH"].join("");

/** @param {import("node:test").TestContext} t */
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), "secret-scan-"));
  t.after(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  /** @param {string} path @param {string | Buffer} text */
  const put = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  /** @param {string[]} args */
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
  git("init", "-q");
  git("config", "user.name", "t");
  git("config", "user.email", "t@example.invalid");
  mkdirSync(join(dir, "scripts"));
  copyFileSync(SCAN, join(dir, "scripts/secret-scan.sh"));
  git("add", ".");
  git("commit", "-qm", "base");
  /** @param {string[]} args */
  const scan = (...args) => {
    const env = { ...process.env, PGAPP_ENV: join(dir, "none.env") };
    const r = spawnSync("bash", ["scripts/secret-scan.sh", ...args], {
      cwd: dir,
      encoding: "utf8",
      env,
    });
    assert.equal(`${r.stdout}${r.stderr}`.includes(KEY), false, "the scan printed a key");
    return { status: r.status, out: r.stdout, err: r.stderr };
  };
  return { dir, put, git, scan };
}

test("secret-scan refuses an unknown option, a missing path and a path beside --staged", (t) => {
  const { scan } = repo(t);
  const cases = {
    "--stagde": "unknown option --stagde",
    "scripts gone.txt": "no such path: gone.txt",
    "--staged scripts": "--staged takes no path",
  };
  for (const [args, message] of Object.entries(cases)) {
    const r = scan(...args.split(" "));
    assert.equal(r.status, 2, r.out);
    assert.equal(r.err, `secret-scan: ${message}\n`);
  }
});

test("secret-scan --staged reads the staged content, not the working copy", (t) => {
  const { put, git, scan } = repo(t);
  put("a file.txt", `key=${KEY}\n`);
  git("add", ".");
  put("a file.txt", "clean again\n");
  const found = scan("--staged");
  assert.equal(found.status, 1, found.out);
  assert.match(found.out, /^AWS-style access key: 1 file\(s\)$/m);
  assert.match(found.err, /^ {2}in: a file\.txt$/m);
  git("add", ".");
  put("a file.txt", `key=${KEY}\n`);
  const clean = scan("--staged");
  assert.equal(clean.status, 0, clean.err);
  assert.match(clean.out, /^total hits: 0$/m);
});

test("secret-scan --staged reads only what the commit changes, a renamed file included, and passes an empty index", (t) => {
  const { put, git, scan } = repo(t);
  put("old.txt", `key=${KEY}\n`);
  git("add", ".");
  git("commit", "-qm", "an old key");
  assert.equal(scan("--staged").status, 0);
  put("new.txt", "clean\n");
  git("add", ".");
  assert.equal(scan("--staged").status, 0);
  git("mv", "old.txt", "moved.txt");
  assert.match(scan("--staged").err, /^ {2}in: moved\.txt$/m);
  git("reset", "-q", "--hard");
  git("rm", "-q", "old.txt");
  assert.equal(scan("--staged").status, 0);
});

test("secret-scan has no blind folder and no blind file name", (t) => {
  const paths = ["mobile/a.ts", "backend/b.py", "frontend/c.js", ".emergent/d.yml"];
  paths.push("docs/secret-scan.sh", "scripts/secret-scan.sh");
  for (const path of paths) {
    const { dir, put, scan } = repo(t);
    const own = path === "scripts/secret-scan.sh" ? readFileSync(join(dir, path), "utf8") : "";
    put(path, `${own}# ${KEY}\n`);
    const r = scan();
    assert.equal(r.status, 1, path);
    assert.match(r.out, /^total hits: 1$/m);
    assert.ok(r.err.includes(`  in: ${path}\n`), r.err);
  }
});

test("secret-scan reads what a commit can hold: no ignored, deleted or linked file, and text that is not UTF-8", (t) => {
  const { dir, put, git, scan } = repo(t);
  put(".gitignore", "local.env\n");
  put("local.env", `key=${KEY}\n`);
  put("gone.txt", "was here\n");
  git("add", ".");
  rmSync(join(dir, "gone.txt"));
  symlinkSync("local.env", join(dir, "link"));
  const clean = scan();
  assert.equal(clean.status, 0, clean.err);
  put("latin1.txt", Buffer.from(`caf\xe9 ${KEY}\n`, "latin1"));
  assert.match(scan().err, /^ {2}in: latin1\.txt$/m);
});
