// P003-A.V. The two substitutes stay in a private directory and never contact a server.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const launcher = `#!/bin/bash
set -eu
tool=$(basename "$4")
shift 10
echo "$tool $*" >> "$LOG"
case "$tool" in
  psql)
    case "$*" in
      *"CREATE DATABASE t_restore_"*) [[ $FAIL != create ]] || exit 2 ;;
      *"DROP DATABASE t_backup_"*) [[ $FAIL != cleanup ]] || exit 1 ;;
      *"SELECT count"*)
        if [[ $FAIL == empty ]]; then echo "0|0|0"
        elif [[ $FAIL == mismatch && $* == *t_restore_* ]]; then echo "2|3|10"
        else echo "2|4|10"; fi ;;
    esac ;;
  pg_dump) printf 'archive'; [[ $FAIL != dump ]] ;;
  pg_restore) [[ $(cat) == archive && $FAIL != restore ]] ;;
  *) exit 1 ;;
esac
`;
const driver = `#!/bin/bash
echo "node $ISOLATION_DB $*" >> "$LOG"
[[ "$*" != *lint.mjs* || "$FAIL" != lint ]] || exit 1
[[ "$ISOLATION_DB" != t_backup_* || "$FAIL" != seed ]] || exit 1
[[ "$ISOLATION_DB" != t_restore_* || "$FAIL" != isolation ]] || exit 1
`;

/** @param {string} failure @param {string[]} args */
function smoke(failure = "", args = []) {
  const dir = mkdtempSync(join(tmpdir(), "smoke "));
  try {
    mkdirSync(join(dir, "scripts"));
    for (const name of ["pg-local.sh", "restore-smoke.sh"]) {
      copyFileSync(join(import.meta.dirname, "../../scripts", name), join(dir, "scripts", name));
    }
    writeFileSync(join(dir, "node"), driver, { mode: 0o700 });
    writeFileSync(join(dir, "runuser"), launcher, { mode: 0o700 });
    const log = join(dir, "calls");
    writeFileSync(log, "");
    const result = spawnSync("bash", ["scripts/restore-smoke.sh", ...args], {
      cwd: dir,
      encoding: "utf8",
      env: { PATH: dir + ":/usr/bin:/bin", PGDATA: dir, LOG: log, FAIL: failure },
    });
    return { ...result, calls: readFileSync(log, "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("V smoke streams a private clone to a spare database and checks the restored data", () => {
  const r = smoke();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "restore-smoke: OK (accounts|notes|migrations: 2|4|10)\n");
  const source = /CREATE DATABASE (t_backup_[a-f0-9]+) TEMPLATE tribe_template/.exec(r.calls)?.[1];
  const spare = /CREATE DATABASE (t_restore_[a-f0-9]+) TEMPLATE template0/.exec(r.calls)?.[1];
  assert.ok(source !== undefined && spare !== undefined);
  for (const db of [source, spare]) {
    assert.ok(r.calls.includes(`node ${db} --test`));
    assert.ok(r.calls.includes(`DROP DATABASE ${db}`));
  }
  assert.ok(r.calls.includes(`pg_dump -Fc ${source}`));
  assert.ok(r.calls.includes(`pg_restore --exit-on-error -d ${spare}`));
  assert.ok(r.calls.includes(`db/lint.mjs db ${spare}`));
});

test("V smoke refuses caller-selected databases and leaves failed creates alone", () => {
  const r = smoke("", ["arbitrary"]);
  assert.equal(r.status, 2);
  assert.equal(r.stderr, "usage: bash scripts/restore-smoke.sh\n");
  assert.equal(r.calls, "");
  const failed = smoke("create");
  assert.notEqual(failed.status, 0);
  assert.match(failed.calls, /DROP DATABASE t_backup_/);
  assert.doesNotMatch(failed.calls, /DROP DATABASE t_restore_/);
});

test("V smoke fails closed on archive, data, lint and isolation errors and cleans both databases", () => {
  for (const failure of [
    "dump",
    "restore",
    "empty",
    "mismatch",
    "lint",
    "seed",
    "isolation",
    "cleanup",
  ]) {
    const r = smoke(failure);
    assert.notEqual(r.status, 0, failure);
    assert.equal(r.stdout, "", failure);
    if (failure === "empty" || failure === "mismatch") {
      assert.equal(
        r.stderr,
        "restore-smoke: empty or mismatched account, note or migration counts\n",
      );
    }
    assert.match(r.calls, /DROP DATABASE t_backup_/);
    assert.match(r.calls, /DROP DATABASE t_restore_/);
  }
});
