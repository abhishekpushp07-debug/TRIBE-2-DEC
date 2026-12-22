// VD-109.06 (plan 07): what was public once stays: not deleted, not made unreleased, not brought back after the platform took
// it away, also not by the API's own login in plain SQL. The second test shows that 0020 is what stops the last two.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Stage, outcome } from "./drama.ts";
import { Studio } from "./drama-studio.ts";
import { emptyDb, migrate } from "../testdb.mjs";

const REMOVE = "update app.dramas set state = 'removed' where id = $1";
/** @param {Studio} creator @param {string} id */
const remove = (creator, id) =>
  outcome(creator.s.as(creator.creator, "delete from app.dramas where id = $1 returning id", [id]));

test("VD-109.06 as the API's login: no delete, no way back to unreleased, no return after a removal", async (t) => {
  const creator = await Studio.open("guard");
  t.after(() => creator.s.close());
  const id = await creator.released(1);
  const first = await creator.value(id, "d.published_at");
  assert.ok(first !== null);
  for (const state of ["published", "hidden"]) {
    if (state === "hidden") await creator.set(id, "state = 'hidden'");
    assert.equal(await remove(creator, id), 0, `${state}: a delete reaches no row`);
    for (const back of ["draft", "scheduled"])
      assert.equal(await outcome(creator.set(id, `state = '${back}'`)), "TR005", back);
    assert.equal(await outcome(creator.set(id, "published_at = null")), 1);
    assert.equal(await creator.value(id, "d.published_at"), first, "the first release stays");
    assert.equal(await creator.value(id, "d.state"), state);
  }
  await creator.s.asWorker(REMOVE, [id]);
  for (const change of ["state = 'published'", "state = 'draft'", "published_at = null"])
    assert.equal(await outcome(creator.set(id, change)), "TR002", change);
  assert.equal(await remove(creator, id), 0);
  assert.equal(
    await creator.value(id, "concat_ws(' ', d.state, d.published_at)"),
    `removed ${first}`,
  );
  const draft = await creator.drama();
  assert.equal(await remove(creator, draft), 1, "a draft that never went out does go");
});

test("VD-109.06 on 0017 alone the same login clears the release and brings a removed drama back", async (t) => {
  const from = join(import.meta.dirname, "../migrations");
  const chain = mkdtempSync(join(tmpdir(), "drama-guard-"));
  for (const file of readdirSync(from).filter((name) => name < "0018"))
    cpSync(join(from, file), join(chain, file));
  process.env.MIGRATE_DIRS = chain;
  const s = await Stage.open("guard17", async (tag) => {
    const database = await emptyDb(tag);
    migrate(database.name, ["up"]);
    return database;
  });
  t.after(async () => {
    await s.close();
    rmSync(chain, { recursive: true });
  });
  const creator = await Studio.of(s);
  const id = await creator.drama();
  await creator.set(id, "state = 'published', published_at = now()");
  await creator.set(id, "state = 'hidden'");
  assert.equal(await remove(creator, id), 0, "0017 alone keeps it from being deleted");
  assert.equal(await outcome(creator.set(id, "published_at = null")), 1);
  assert.equal(await creator.value(id, "d.published_at"), null, "unreleased again");
  await s.asWorker(REMOVE, [id]);
  const back = "state = 'published', published_at = now()";
  assert.equal(await outcome(creator.set(id, back)), 1);
  assert.equal(await creator.value(id, "d.state"), "published", "back after a removal");
});
