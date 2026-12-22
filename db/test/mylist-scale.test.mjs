// VD-512.03, VD-512.12: places stay exact after thousands of moves into one gap, and the hundredth page of a list of 5,000
// dramas costs what the first one costs.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { urls } from "../testdb.mjs";
import { LIST, dramas, ids, order, save, shelf } from "./lists-kit.ts";
import { at, items, word, World } from "./social-world.ts";
import { wire } from "./wire.ts";

/** @type {World} */
let w;
/** @type {import("./social-world.ts").Person} */
let creator;

before(async () => {
  w = await World.open("mylistscale", "app.playlists");
  creator = await w.person();
});
after(() => w.close());

test("VD-512.03 1,000 moves between the same two dramas: 300 places are all different and in the right order", async () => {
  const me = await w.person();
  const all = ids(await shelf(w, creator, [300, 1]));
  await save(w, me, all);
  const model = all.toReversed();
  const [top = "", , ...others] = model; // whatever moves goes between the first two, which never move
  for (let n = 0; n < 1000; n += 1) {
    const moved = others[(n * 7) % others.length] ?? "";
    model.splice(model.indexOf(moved), 1);
    model.splice(1, 0, moved);
    const done = await w.call(`PUT ${LIST}/${moved}/place`, me, { after: top });
    assert.equal(done.status, 200);
  }
  assert.deepEqual(await order(w, me), model);
  const places = "select count(distinct position) n from app.marks where account_id = $1";
  assert.equal(await w.count(places, [me.id]), 300);
  const [late = ""] = ids(await shelf(w, creator, [1, 1]));
  await save(w, me, [late]);
  assert.deepEqual(await order(w, me), [late, ...model], "a new save still goes on top");
});

test("VD-512.12 page 1 and page 100 of a list of 5,000 dramas cost one query each, in every order", async (t) => {
  const me = await w.person();
  await w.admin.query("set session_replication_role = replica");
  const all = ids(await shelf(w, creator, [5000, 1]));
  await w.admin.query(
    `insert into app.marks (account_id, target_id, kind, position, created_at)
       select $1, drama, 'save', -n * 4294967296, now() - (5001 - n) * interval '1 second' from unnest($2::uuid[]) with ordinality x(drama, n)`,
    [me.id, all],
  );
  await w.admin.query("set session_replication_role = origin");
  await w.admin.query("analyze");
  const line = await wire(urls(w.name).app_user, "app.marks");
  t.after(line.close);
  const api = await w.twin({ DATABASE_URL: line.url });
  t.after(() => api.stop());
  for (const sort of ["own", "added", "watched"]) {
    /** @type {{ queries: number, ms: number, dramas: unknown[] }[]} */
    const pages = [];
    /** @type {string | null} */
    let end = "";
    while (end !== null) {
      const [sent, start] = [line.sent(), performance.now()];
      const page = await w.call(`GET ${api.url}${LIST}?sort=${sort}&after=${end}`, me);
      const ms = performance.now() - start;
      pages.push({ queries: line.sent() - sent, ms, dramas: dramas(items(page.body)) });
      end = at(page.body, "next") === null ? null : word(page.body, "next");
    }
    assert.deepEqual(
      pages.flatMap((page) => page.dramas),
      all.toReversed(),
      sort,
    );
    const [first = assert.fail(), hundredth = assert.fail()] = [pages[0], pages[99]];
    assert.deepEqual([first.queries, hundredth.queries], [1, 1], sort);
    const ms = `${first.ms.toFixed(0)} and ${hundredth.ms.toFixed(0)}`;
    t.diagnostic(`${sort}: page 1 and page 100 in ${ms} ms, load ${String(loadavg()[0])}`);
  }
});
