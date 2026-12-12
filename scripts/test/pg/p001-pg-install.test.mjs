// P001-A.E R1 (D-201): scripts/pg-install.sh against stubs only. Every outside command it may call (apt-get, apt, dpkg, curl,
// wget, the setup script and postgres) is a stub that logs its call, so no test can install, fetch or start anything.
//   node --test scripts/test/pg/p001-pg-install.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const SETUP = "/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh";
const PG18 = "postgres (PostgreSQL) 18.7";

// A folder with the stubs, an empty PGBIN and a call log. opts: version (what PGBIN's postgres prints, or none), dpkg (what
// dpkg -V prints), setupFails, aptFails, aptInstalls (apt-get install puts an 18 postgres into PGBIN).
function world(opts) {
  const d = mkdtempSync(join(tmpdir(), "p001-e-install-"));
  const stubs = join(d, "stubs"), bin = join(d, "bin"), calls = join(d, "calls.log");
  mkdirSync(stubs); mkdirSync(bin); writeFileSync(calls, "");
  const stub = (path, body) => { writeFileSync(path, `#!/bin/sh\necho "$(basename "$0") $*" >> "${calls}"\n${body}\n`); chmodSync(path, 0o755); };
  const postgres = (v) => `#!/bin/sh\necho "${v}"\n`;
  if (opts.version) { writeFileSync(join(bin, "postgres"), postgres(opts.version)); chmodSync(join(bin, "postgres"), 0o755); }
  writeFileSync(join(d, "pg18"), postgres(PG18));
  for (const name of ["apt", "curl", "wget"]) stub(join(stubs, name), "exit 1");
  stub(join(stubs, "dpkg"), `cat <<'EOF'\n${opts.dpkg ?? ""}\nEOF`);
  stub(join(stubs, "apt-get"), `${opts.aptInstalls ? `cp "${join(d, "pg18")}" "${bin}/postgres"; chmod 755 "${bin}/postgres"` : ""}\nexit ${opts.aptFails ? 1 : 0}`);
  stub(join(d, "apt.postgresql.org.sh"), `exit ${opts.setupFails ? 1 : 0}`);
  const r = spawnSync("bash", [join(root, "scripts/pg-install.sh")], {
    cwd: root, encoding: "utf8",
    env: { PATH: `${stubs}:/usr/bin:/bin`, PGBIN: bin, PGDG_SETUP: join(d, "apt.postgresql.org.sh"), LANG: "C" },
  });
  const log = existsSync(calls) ? readFileSync(calls, "utf8").split("\n").filter(Boolean) : [];
  rmSync(d, { recursive: true, force: true });
  return { status: r.status, log, out: r.stdout + r.stderr };
}

const DPKG = "dpkg -V postgresql-common", RUN_SETUP = "apt.postgresql.org.sh -y";
const INSTALL = "apt-get install -y --no-install-recommends postgresql-18";
const DOCS_ONLY = "missing     /usr/share/doc/postgresql-common/changelog.gz\nmissing     /usr/share/man/man1/pg_lsclusters.1.gz";

test("E1 install: with 18 present it exits 0 and calls neither apt nor the setup script", () => {
  const r = world({ version: PG18 });
  assert.deepEqual({ status: r.status, log: r.log }, { status: 0, log: [] }, r.out);
});

test("E1 install: with 18 absent it checks postgresql-common, runs the setup script with -y, then installs postgresql-18 without recommended packages, in that order", () => {
  for (const version of [undefined, "postgres (PostgreSQL) 16.15"]) {
    const r = world({ version, dpkg: DOCS_ONLY, aptInstalls: true });
    assert.deepEqual({ status: r.status, log: r.log }, { status: 0, log: [DPKG, RUN_SETUP, INSTALL] }, `${version}: ${r.out}`);
  }
});

test("E1 install: a changed setup script, a failing step or no 18 binary afterwards stops it non-zero before the next step", () => {
  const cases = [
    ["a changed setup script", { dpkg: `${DOCS_ONLY}\n??5??????   ${SETUP}`, aptInstalls: true }, [DPKG]],
    ["a failing setup script", { dpkg: DOCS_ONLY, setupFails: true, aptInstalls: true }, [DPKG, RUN_SETUP]],
    ["a failing apt-get", { dpkg: DOCS_ONLY, aptFails: true }, [DPKG, RUN_SETUP, INSTALL]],
    ["no 18 binary afterwards", { dpkg: DOCS_ONLY }, [DPKG, RUN_SETUP, INSTALL]],
  ];
  for (const [name, opts, log] of cases) {
    const r = world(opts);
    assert.notEqual(r.status, 0, `${name}: exit 0\n${r.out}`);
    assert.deepEqual(r.log, log, `${name}: ${r.out}`);
  }
});
