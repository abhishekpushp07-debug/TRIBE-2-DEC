// P001-A.E R6 (ruling E7): scripts/secret-scan.sh reads the role passwords from the env file where scripts/pg-bootstrap.sh
// writes it (.pgdata-app.env beside the main checkout's .pgdata), and says so when that file is absent. The script runs from a
// copy in a new git repository in the OS temp folder, with a planted password, never a real one.
//   node --test scripts/test/pg/p001-secret-scan.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const pw = `PlantedRolePw${"0123456789"}`;

function scan(withEnv) {
  const d = mkdtempSync(join(tmpdir(), "p001-e-scan-"));
  try {
    mkdirSync(join(d, "scripts"));
    copyFileSync(join(root, "scripts/secret-scan.sh"), join(d, "scripts/secret-scan.sh"));
    assert.equal(spawnSync("git", ["init", "-q", d]).status, 0);
    writeFileSync(join(d, ".gitignore"), "/.pgdata-app.env\n");
    if (withEnv) writeFileSync(join(d, ".pgdata-app.env"), `PG_MIGRATOR_URL=postgresql://owner_migrator:${pw}@127.0.0.1:5432/tribe_dev\n`, { mode: 0o600 });
    writeFileSync(join(d, "leak.txt"), `copied by mistake: ${pw}\n`);
    const r = spawnSync("bash", [join(d, "scripts/secret-scan.sh")], { cwd: d, encoding: "utf8", env: { PATH: "/usr/bin:/bin" } });
    return { status: r.status, out: r.stdout, leaked: `${r.stdout}${r.stderr}`.includes(pw) };
  } finally { rmSync(d, { recursive: true, force: true }); }
}

test("E11 secret scan: it reads the role passwords from the env file beside the main checkout's data dir and finds a planted one", () => {
  const r = scan(true);
  assert.equal(r.leaked, false, "the scan printed the planted password");
  assert.match(r.out, /^the PG_MIGRATOR_URL password: 1 file\(s\)$/m);
  assert.match(r.out, /^role passwords: 1 of 4 checked$/m);
  assert.notEqual(r.status, 0);
});

test("E12 secret scan: with no env file it says so instead of passing over the role passwords", () => {
  const r = scan(false);
  assert.equal(r.leaked, false, "the scan printed the planted password");
  assert.match(r.out, /^role passwords: no env file at \S*\.pgdata-app\.env; not checked$/m);
});
