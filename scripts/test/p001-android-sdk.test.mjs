// P001-A.I: the Android SDK installer is checkable, idempotent and refuses a bad download.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..", "..");
const SCRIPT = join(ROOT, "scripts", "p001", "android-sdk.sh");
const SDK = process.env.ANDROID_HOME || join(process.env.HOME, "android-sdk");
const run = (args, env = {}) => spawnSync("bash", [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8", timeout: 600000, env: { ...process.env, ...env } });

test("R3 --check passes on the installed SDK and names nothing missing", () => {
  const r = run(["--check"], { ANDROID_HOME: SDK });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /android-sdk: complete/);
});

test("R3 --check fails on an empty SDK folder, names what is missing, and installs nothing", () => {
  const empty = mkdtempSync(join(tmpdir(), "sdk-empty-"));
  try {
    const r = run(["--check"], { ANDROID_HOME: empty });
    assert.notEqual(r.status, 0);
    assert.match(r.stdout + r.stderr, /missing: .*cmdline-tools/);
    assert.equal(spawnSync("ls", ["-A", empty], { encoding: "utf8" }).stdout.trim(), "", "check must not install anything");
  } finally { rmSync(empty, { recursive: true, force: true }); }
});

test("R2 a second install run is a no-op that exits 0", () => {
  const r = run([], { ANDROID_HOME: SDK });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /already installed/);
  assert.doesNotMatch(r.stdout, /downloading/);
});

test("R1 a download whose SHA-1 does not match is refused before anything is unpacked", () => {
  const dir = mkdtempSync(join(tmpdir(), "sdk-bad-"));
  const fake = join(dir, "not-the-real-tools.zip");
  writeFileSync(fake, "this is not Google's archive");
  try {
    const r = run([], { ANDROID_HOME: join(dir, "sdk"), ANDROID_SDK_ZIP_URL: `file://${fake}` });
    assert.equal(r.status, 3, r.stdout + r.stderr);
    assert.match(r.stdout + r.stderr, /checksum mismatch/);
    assert.equal(spawnSync("bash", ["-c", `test -e '${dir}/sdk' && echo yes || echo no`], { encoding: "utf8" }).stdout.trim(), "no");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("R4 output carries no secret-looking value", () => {
  const out = run(["--check"], { ANDROID_HOME: SDK });
  const text = out.stdout + out.stderr;
  assert.match(text, /^android-sdk: /m, "the script must have run and reported");
  assert.doesNotMatch(text, /gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN|proxyHost|trustStore/);
});
