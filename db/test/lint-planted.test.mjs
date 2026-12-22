// VD-103.06: what the database lint must refuse, planted in a disposable copy of the real chain.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { after, test } from "node:test";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

await ensureTemplate();
const db = await cloneDb("planted");
const owner = new pg.Client({ connectionString: db.urls.migrator });
await owner.connect();
after(async () => {
  await owner.end();
  await db.drop();
});

/** The lint as `make dblint` and the pipeline run it. @returns {{ status: number | null, problems: string[] }} */
function lint() {
  const tool = join(import.meta.dirname, "..", "lint.mjs");
  const r = spawnSync(process.execPath, [tool, "db", db.name], { encoding: "utf8" });
  return { status: r.status, problems: JSON.parse(r.stdout).problems };
}
const POLICY = "for all to app_worker using ((select app.worker_id()) is not null)";
const CLOSED = "enable row level security, force row level security";

test("VD-103.06 the clean chain has no problem, and each of three planted faults is one", async () => {
  assert.deepEqual(lint(), { status: 0, problems: [] });
  await owner.query(`
    create table app.unforced (id uuid primary key);
    alter table app.unforced enable row level security;
    create policy worker on app.unforced ${POLICY} with check ((select app.worker_id()) is not null);
    create table app.watch_events_old partition of app.watch_events for values from ('2020-01-01') to ('2020-01-02');
    alter table app.watch_events_old ${CLOSED};
    grant update (held) on app.dramas to app_user;`);
  assert.deepEqual(lint(), {
    status: 1,
    problems: [
      "app.unforced: row security not forced",
      "app.watch_events_old: no policy",
      "app.dramas.held: only the platform writes it, but app_user has UPDATE",
    ],
  });
});

test("VD-103.06 a grant on the whole table or to everybody opens a platform column too", async () => {
  await owner.query(`drop table app.unforced, app.watch_events_old;
    revoke update (held) on app.dramas from app_user;
    grant update on app.episodes to app_user;
    grant insert (package) on app.media_assets to public;`);
  assert.deepEqual(lint(), {
    status: 1,
    problems: [
      "app.episodes.held: only the platform writes it, but app_user has UPDATE",
      "app.media_assets.package: only the platform writes it, but app_user has INSERT",
    ],
  });
});
