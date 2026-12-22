// VD-502.03 after a step back: the rollup's migration is taken down and put up again while records wait to be counted.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { urls } from "../testdb.mjs";
import { HOUR, indiaDay, makeDay, rowOf, rowsOf } from "./drama-lab.ts";
import { event } from "./roll-lab.ts";

test("a rollup that is taken down and put up again begins before the oldest record that waits, and in no empty past", async () => {
  for (const back of [1, 0]) await makeDay(await indiaDay(back));
  for (const ago of [20 * HOUR, 5 * HOUR, HOUR / 2]) await event({ ago });
  const { name } = await rowOf("select current_database() as name");
  const migrate = (/** @type {string[]} */ ...args) =>
    execFileSync(
      process.execPath,
      [fileURLToPath(new URL("../migrate.mjs", import.meta.url)), ...args, "--with-test"],
      { env: { ...process.env, DATABASE_URL: urls(String(name)).migrator }, stdio: "pipe" },
    );
  const all = await rowsOf("select version from public.schema_migrations order by version desc");
  const mine = all.findIndex((/** @type {any} */ m) => String(m.version).startsWith("0025"));
  migrate("down", String(Number(mine) + 1));
  migrate("up");
  const { waiting, skipped, hours } = await rowOf(
    `select count(*)::int as waiting, count(*) filter (where e.at < r.latest)::int as skipped,
      extract(epoch from now() - min(r.first))::int / 3600 as hours
    from app.watch_events e, (select max(done_to) as latest, min(done_to) as first from app.watch_rolls) r`,
  );
  assert.deepEqual([waiting, skipped], [3, 0]);
  assert.ok(Number(hours) <= 48, `${String(hours)} hours to read again`);
});
