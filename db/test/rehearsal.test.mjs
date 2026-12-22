// P003 A.D. Append a disposable migration without altering the real chain.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

/** @param {string} rollback @param {string[]} changed */
function rehearse(rollback, changed) {
  const dir = mkdtempSync(join(tmpdir(), "seed-probe-"));
  const db = join(import.meta.dirname, "..");
  try {
    writeFileSync(join(dir, "9999_seed_probe.sql"), "select 1;");
    writeFileSync(join(dir, "9999_seed_probe.down.sql"), rollback);
    const dirs = [join(db, "migrations"), join(db, "test-migrations"), dir];
    const r = spawnSync(process.execPath, [join(db, "rehearse.mjs")], {
      env: { ...process.env, MIGRATE_DIRS: dirs.join(delimiter) },
      encoding: "utf8",
    });
    assert.equal(r.status, changed.length === 0 ? 0 : 1);
    assert.doesNotMatch(
      r.stdout + r.stderr,
      /changed_fixture|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i,
    );
    assert.partialDeepStrictEqual(JSON.parse(r.stdout), {
      ok: changed.length === 0,
      non_empty_diffs: 0,
      steps: [
        {
          seeded_notes_before: [2, 2],
          seeded_notes_after: [2, 2],
          seeded_intact: changed.length === 0,
          changed_seed_tables: changed,
        },
      ],
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("D seed data: an unchanged rollback preserves every seeded table", () => {
  rehearse("update platform.jobs set kind = kind;", []);
});

test("D seed data: a rollback that alters values without changing counts fails", () => {
  rehearse(
    `
    alter table _spine_probe.accounts alter column created_at type timestamptz using created_at + interval '1 second';
    alter table _spine_probe.notes alter column body type text using 'changed_fixture'::text;
    update platform.jobs set kind = 'changed_fixture';
  `,
    ["_spine_probe.accounts", "_spine_probe.notes", "platform.jobs"],
  );
});
