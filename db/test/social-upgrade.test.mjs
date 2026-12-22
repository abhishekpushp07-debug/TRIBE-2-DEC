// VD-519, VD-521: a database that was filled before the releases table existed: nothing old is told as news.
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { after, before, test } from "node:test";
import { migrate } from "../testdb.mjs";
import { items, World } from "./social-world.ts";

/** @type {World} */
let w;
/** @type {import("./social-world.ts").Person} */
let creator;
before(async () => {
  w = await World.open("socupgrade", "app.releases");
  creator = await w.person();
});
after(async () => {
  await w.close();
});

test("episodes that were out before this table are no news after an edit", async () => {
  const drama = await w.drama(creator, 2);
  const [open = "", held = ""] = drama.episodes;
  await w.admin.query("update app.episodes set held = true where id = $1", [held]);
  const me = await w.person();
  await w.call(`PUT /api/v1/me/dramas/${drama.id}/follow`, me);
  const files = readdirSync(new URL("../test-migrations", import.meta.url));
  const extra = files.filter((f) => f.endsWith(".sql") && !f.endsWith(".down.sql")).length;
  const above = readdirSync(new URL("../migrations", import.meta.url)).filter(
    (f) => /^\d{4}_.*(?<!\.down)\.sql$/u.test(f) && f >= "0033",
  ).length;
  migrate(w.name, ["down", String(extra + above), "--with-test"]);
  migrate(w.name, ["up", "--with-test"]);
  await w.admin.query("update app.episodes set title = 'New title' where id = $1", [open]);
  await w.admin.query("update app.episodes set held = false where id = $1", [held]);
  const waiting = "select count(*) n from app.releases where push <> 'done'";
  assert.equal(await w.count(waiting), 0);
  assert.equal(
    await w.count(
      "select count(*) n from app.releases r join app.episodes e on e.id = r.episode_id where r.released_at = e.published_at and r.drama_id = $1",
      [drama.id],
    ),
    2,
  );
  assert.equal(items((await w.call("GET /api/v1/me/alerts", me)).body).length, 0);
  const forced =
    "select count(*) n from pg_class where oid = 'app.episodes'::regclass and relforcerowsecurity";
  assert.equal(await w.count(forced), 1);
});
