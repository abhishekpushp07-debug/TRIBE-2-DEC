// VD-503: day partitions of the watch tables. A missing day loses nothing and can always be made up; a drop blocks no writer.
import assert from "node:assert/strict";
import { test } from "node:test";
import { send, RAW, part, dropOne, raw, count, exists } from "./watch-lab.ts";
import {
  user,
  adminOf,
  admin,
  wait,
  failure,
  rowsOf,
  rowOf,
  indiaDay,
  makeDay,
  asActor,
  newAccount,
} from "./drama-lab.ts";

test("a day without its partition loses nothing, and its partition can still be made while records arrive", async () => {
  const [today, tomorrow] = [await indiaDay(0), await indiaDay(-1)];
  await send(300);
  await raw(tomorrow, 1000);
  assert.equal(await count("app.watch_events_rest"), 1300, "the default partition catches them");
  const writer = { on: true, sent: 0 };
  const write = async () => {
    while (writer.on) {
      await send(50);
      writer.sent += 50;
    }
  };
  const writing = write();
  assert.equal(
    await failure(makeDay(today)),
    null,
    "the partition is made although the default one holds rows of that day",
  );
  await send(100);
  writer.on = false;
  await writing;
  assert.equal(
    await count(part("watch_events", today)),
    300 + 100 + writer.sent,
    "today's rows moved, new ones follow",
  );
  assert.equal(await count("app.watch_events_rest"), 1000, "tomorrow's rows wait for tomorrow");
  await makeDay(tomorrow);
  assert.deepEqual(
    [await count("app.watch_events_rest"), await count(part("watch_events", tomorrow))],
    [0, 1000],
  );
  await makeDay(today);
  await assert.rejects(makeDay(await indiaDay(40)), { code: "22023" });
});

test("a partition is made beside a rollup or a batch that is under way: it waits for them and nobody meets a deadlock", async () => {
  const other = await adminOf();
  // The order in which the rollup and a batch of the API reach the tables.
  const [first, ...rest] = ["watch_events", "watch_viewers", "watch_signals", "watch_cards"];
  await other.query("begin");
  await other.query(`lock table app.${first}_rest in row exclusive mode`);
  const making = failure(makeDay(await indiaDay(-2)));
  await wait(400);
  const late = await failure(
    (async () => {
      for (const table of rest)
        await other.query(`lock table app.${table}_rest in row exclusive mode`);
      await other.query("commit");
    })(),
  );
  await other.end();
  assert.deepEqual([late?.code, (await making)?.code], [undefined, undefined]);
  assert.ok(await exists(part("watch_cards", await indiaDay(-2))));
});

test("a raw row lies on the day it arrived and says when it happened, so an offline play of last week needs no old table", async () => {
  const before = await count(part("watch_events", await indiaDay(0)));
  const ago = Date.now() - 6 * 86_400_000;
  await send(7, ago);
  assert.equal(await count(part("watch_events", await indiaDay(0))), before + 7);
  assert.equal(
    (
      await rowOf(
        "select count(*)::int n from app.watch_events where happened = to_timestamp($1 / 1000.0)",
        [ago],
      )
    ).n,
    7,
  );
});

test("a raw day goes after 3 days, the counting state after 8, passes when they have ended; never before all is counted", async () => {
  const [old, older] = [await indiaDay(4), await indiaDay(9)];
  for (const date of [old, older]) await makeDay(date);
  await admin.query("update app.watch_rolls set done_to = now() - interval '4 days'");
  await assert.rejects(dropOne("watch_events", old), { code: "55000" }, "not counted yet");
  await admin.query("update app.watch_rolls set done_to = now()");
  await admin.query("update app.walk_rolls set done_to = now() - interval '4 days'");
  await assert.rejects(dropOne("watch_events", old), { code: "55000" }, "not walked yet");
  await admin.query("update app.walk_rolls set done_to = now()");
  const open = { watch_events: 3, watch_viewers: 8, passes: 0, accounts: 9 };
  for (const [table, back] of Object.entries(open))
    await assert.rejects(
      dropOne(table, await indiaDay(back)),
      { code: "55000" },
      `${table} ${back}`,
    );
  await assert.rejects(user.query("select app.watch_drop('watch_events', $1::date)", [old]), {
    code: "42501",
  });
  await assert.rejects(user.query("select app.watch_partition($1::date)", [old]), {
    code: "42501",
  });
  for (const table of [...RAW, "passes"]) await dropOne(table, old);
  for (const table of [...RAW, "passes"])
    assert.equal(await exists(part(table, old)), false, table);
  assert.equal(
    await exists(part("watch_viewers", old)),
    true,
    "a play of that day may still arrive",
  );
  const salts = async (/** @type {string} */ date) =>
    (await rowOf("select count(*)::int n from app.watch_salts where day = $1", [date])).n;
  assert.deepEqual([await salts(old), await salts(older)], [1, 1]);
  await dropOne("watch_viewers", older);
  assert.deepEqual(
    [await salts(old), await salts(older), await exists(part("watch_viewers", older))],
    [1, 0, false],
    "without its salt a one-day code leads to nobody",
  );
});

/** Three writers that go on until they are told to stop, and the longest wait for a lock among them. */
function traffic() {
  const seen = { on: true, batches: 0, longest: 0 };
  const write = async () => {
    while (seen.on) {
      await send(500);
      seen.batches++;
    }
  };
  const watch = async () => {
    const eye = await adminOf();
    while (seen.on) {
      const { rows } =
        await eye.query(`select coalesce(max(extract(epoch from clock_timestamp() - l.waitstart) * 1000), 0)::float8 ms
        from pg_locks l join pg_stat_activity a using (pid) where not l.granted and a.usename = 'app_user' and a.datname = current_database()`);
      seen.longest = Math.max(seen.longest, rows[0].ms);
      await wait(2);
    }
    await eye.end();
  };
  const all = Promise.all([write(), write(), write(), watch()]);
  const stop = async () => {
    seen.on = false;
    await all;
  };
  return { seen, stop };
}

test("dropping a full day with writers running: under 1 s, and no writer waits 50 ms for a lock", async () => {
  const old = await indiaDay(4);
  await makeDay(old);
  await raw(old, 300_000);
  await admin.query("update app.watch_rolls set done_to = now()");
  await admin.query("update app.walk_rolls set done_to = now()");
  const { seen, stop } = traffic();
  await wait(200);
  const work = { tries: 0, took: 0 };
  const waiting = [...RAW];
  while (waiting.length > 0) {
    work.tries++;
    const from = performance.now();
    const error = await failure(dropOne(String(waiting[0]), old));
    if (error === null) {
      work.took = Math.max(work.took, performance.now() - from);
      waiting.shift();
      continue;
    }
    assert.equal(error.code, "55P03", "the only refusal is: busy, try again");
    assert.ok(work.tries < 400, "a quiet moment comes");
    await wait(20 + Math.random() * 60);
  }
  await stop();
  console.log(JSON.stringify({ evidence: "VD-503", rows_dropped: 300_000, ...work, ...seen }));
  assert.ok(work.took < 1000);
  assert.ok(seen.longest < 50, `${seen.longest} ms`);
  assert.equal(await exists(part("watch_events", old)), false);
});

test("no raw day table, the default one included, can be read by the API's login, and a new one is closed at once", async () => {
  await makeDay(await indiaDay(-3));
  const { id } = await newAccount();
  const rows = await rowsOf(
    "select c.oid::regclass::text as name, c.relrowsecurity and c.relforcerowsecurity as closed from pg_class c where c.relnamespace = 'app'::regnamespace and (c.relname ~ '^(watch_(events|signals|cards|viewers)|passes)' ) and c.relkind in ('r', 'p')",
  );
  assert.ok(rows.length > 14, `${String(rows.length)} tables`);
  for (const { name, closed } of rows) {
    assert.equal(closed, true, name);
    await assert.rejects(user.query(`select * from ${String(name)}`), { code: "42501" }, name);
    await assert.rejects(
      asActor(id, `select * from ${String(name)}`),
      { code: "42501" },
      `${String(name)} with a session`,
    );
    if (name !== "app.passes")
      await assert.rejects(
        user.query(`insert into ${String(name)} default values`),
        { code: "42501" },
        name,
      );
  }
  for (const table of ["watch_salts", "watch_rolls"])
    await assert.rejects(user.query(`select * from app.${table}`), { code: "42501" }, table);
  await assert.rejects(
    user.query(
      "insert into app.watch_state (viewer_id, episode_id, position_ms, seq) values (gen_random_uuid(), gen_random_uuid(), 1, 1)",
    ),
    { code: "42501" },
  );
  for (const table of ["watch_state", "watch_spans"])
    assert.equal(
      (await user.query(`select * from app.${table}`)).rows.length,
      0,
      "no viewer bound, no rows",
    );
});
