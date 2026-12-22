import assert from "node:assert/strict";
import { formatIST, fromIST } from "../../packages/policy/src/presentation/india.ts";
import { test } from "node:test";
import pg from "pg";
import { emptyDb, migrate } from "../testdb.mjs";

test("R an Indian evening is stored at 12:30 UTC and displayed at 18:00 IST", () => {
  assert.doesNotThrow(() => fromIST("2026-12-08 18:00"));
  const stored = fromIST("2026-12-08 18:00");
  assert.equal(stored.toISOString(), "2026-12-08T12:30:00.000Z");
  assert.equal(formatIST(stored), "2026-12-08 18:00 IST");
  assert.equal(formatIST(new Date("2026-12-08T12:30:59.999Z")), "2026-12-08 18:00 IST");
});

test("R Indian midnight crosses year and leap-day boundaries", () => {
  const pairs = [
    ["2027-01-01 00:00", "2026-12-31T18:30:00.000Z"],
    ["2024-02-29 00:07", "2024-02-28T18:37:00.000Z"],
    ["2024-03-01 05:29", "2024-02-29T23:59:00.000Z"],
    ["2026-08-31 23:59", "2026-08-31T18:29:00.000Z"],
  ];
  for (const [local, instant] of pairs) {
    assert.ok(local !== undefined && instant !== undefined);
    const input = new Date(instant);
    assert.doesNotThrow(() => fromIST(local));
    assert.equal(formatIST(input), local + " IST");
    assert.equal(input.toISOString(), instant);
    assert.equal(fromIST(local).toISOString(), instant);
  }
});

test("R only exact valid calendar minutes and instants are accepted", () => {
  const wall = "2026-12-08 18:00";
  for (const bad of [
    "2025-02-29 00:00",
    "2026-04-31 01:20",
    "2026-01-01 24:00",
    "2026-12-08 23:60",
    "2026-12-08 1:00",
    "2026-12-08T18:00",
    " " + wall,
    wall + " ",
    wall + "Z",
    wall + ":00",
    wall + "+05:30",
    wall + "\n",
    null,
    [wall],
    undefined,
  ]) {
    assert.throws(() => fromIST(bad), {
      name: "RangeError",
      message: "Invalid Indian calendar minute",
    });
  }
  assert.throws(() => formatIST(new Date(NaN)), { name: "RangeError", message: "Invalid instant" });
});

test("Q event time is database time across two session zones", async (t) => {
  const db = await emptyDb("clock");
  const api = new pg.Client({ connectionString: db.urls.app_user });
  const observer = new pg.Client({ connectionString: db.urls.provisioner });
  t.after(async () => {
    await Promise.allSettled([api.end(), observer.end()]);
    await db.drop();
  });
  migrate(db.name, ["up"]);
  await Promise.all([api.connect(), observer.connect()]);
  await observer.query("set time zone 'Pacific/Auckland'");
  await api.query("begin");
  await api.query("set local time zone 'America/Los_Angeles'");
  const clock = await api.query("select transaction_timestamp()::text as start");
  await api.query(
    `select * from app.record_delivery('probe','clock','event_1',repeat('a',64),'item.changed','item_1')`,
  );
  await api.query("commit");
  /** @type {unknown} */
  const start = clock.rows[0];
  assert.ok(typeof start === "object" && start !== null && "start" in start);
  const actual = await observer.query(
    `select received_at=$1::timestamptz and pending_since=received_at as same,
 pg_typeof(received_at)::text as type from app.provider_inbox`,
    [start.start],
  );
  assert.deepEqual(actual.rows, [{ same: true, type: "timestamp with time zone" }]);
  const fixture = fromIST("2026-12-08 18:00");
  const seeded = await observer.query(
    `update app.provider_inbox set received_at=$1,pending_since=$1
 returning received_at, to_char(received_at at time zone 'Asia/Kolkata','YYYY-MM-DD HH24:MI') as local`,
    [fixture],
  );
  assert.deepEqual(seeded.rows, [
    { received_at: new Date("2026-12-08T12:30:00Z"), local: "2026-12-08 18:00" },
  ]);
  /** @type {unknown} */
  const row = seeded.rows[0];
  assert.ok(typeof row === "object" && row !== null && "received_at" in row);
  assert.ok(row.received_at instanceof Date);
  assert.equal(formatIST(row.received_at), "2026-12-08 18:00 IST");
});
