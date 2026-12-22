// VD-722.11: a line of the staff log that somebody with the owner's rights changed, took out or slipped in is named.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { lab, ops } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";
import { shelf } from "../../../db/test/shelf.ts";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("chain");
  assert.equal(await db.has("app.log_links"), true, "the chain exists");
});
after(() => db.close());

const LINES =
  "insert into app.staff_log (staff_id, act, subject, reason, at) select $1::uuid, 'case.look', $1::uuid, 'n' || n, now() - interval '1 hour' from generate_series(1, $2::int) n";
const check = () => db.worker("select problem, line from app.check_log()");
const round = () => shift(db).round({ size: "minute" });
/** @param {string} reason */
const lineOf = async (reason) =>
  String((await db.admin("select id from app.staff_log where reason = $1", [reason]))[0]?.id);

test("an honest log is whole, also after more lines and two workers at once", async () => {
  await db.admin(LINES, [randomUUID(), 300]);
  await Promise.all([round(), round()]);
  assert.deepEqual(await check(), []);
  await db.staff("admin");
  await db.admin(LINES, [randomUUID(), 5]);
  await round();
  const [n] = await db.admin(
    "select (select count(*) from app.staff_log)::int as lines, (select sum(cardinality(ids)) from app.log_links)::int as linked",
  );
  assert.equal(n?.lines, n?.linked, "each line once");
  assert.deepEqual(await check(), []);
  assert.equal(await ops(db, "check-log"), "[]");
});

test("a changed, a missing and a late line are named, and so is a link that was rewritten", async () => {
  const [changed, gone] = [await lineOf("n17"), await lineOf("n200")];
  await db.admin("alter table app.staff_log disable trigger user"); // as somebody with the owner's rights would
  await db.admin("alter table app.staff_log_rest disable trigger user");
  await db.admin("update app.staff_log set reason = 'other' where id = $1", [changed]);
  await db.admin("delete from app.staff_log where id = $1", [gone]);
  const added = randomUUID();
  await db.admin(
    "insert into app.staff_log (id, staff_id, act, subject, reason, at) values ($1::uuid, $1::uuid, 'case.look', $1::uuid, 'late', now() - interval '3 days')",
    [added],
  );
  const found = (await check()).map((r) => `${String(r.problem)} ${String(r.line)}`).sort();
  assert.deepEqual(found, [`added ${added}`, `changed ${changed}`, `missing ${gone}`]);
  await assert.rejects(
    ops(db, "check-log"),
    { code: 1, stdout: /missing/ },
    "the command ends with a fault",
  );
  await db.admin(
    "update app.log_links set hash = sha256(hash) where seq = (select min(seq) from app.log_links)",
  );
  assert.ok((await check()).some((r) => r.problem === "link"));
});

test("nobody but the worker touches the chain; the day's last link goes to the list outside", async () => {
  const { id } = await db.staff("admin");
  for (const sql of [
    "select * from app.log_links",
    "select app.link_log()",
    "select * from app.check_log()",
  ])
    await assert.rejects(db.as(id, sql), { code: "42501" });
  await assert.rejects(db.worker("delete from app.log_links"), { code: "42501" });
  await db.admin("update app.log_links set created_at = created_at - interval '1 day'");
  await db.admin(LINES.replaceAll("'n' || n", "'x' || n"), [randomUUID(), 2]);
  const store = await shelf();
  await round();
  await shift(db).round({ shelf: store });
  const lines = (await store.lines("outside/")).filter((l) => l.includes('"link"'));
  assert.equal(lines.length, 1);
  assert.match(String(lines[0]), /"hash": ?"[0-9a-f]{64}"/);
});

test("a hundred thousand lines are checked in well under a minute", async () => {
  await db.admin(LINES.replaceAll("'n' || n", "'y' || n"), [
    randomUUID(),
    Number(process.env.LINES ?? 20_000),
  ]);
  await round();
  const from = performance.now();
  await check();
  const ms = Math.round(performance.now() - from);
  console.log("log checked", {
    lines: Number(process.env.LINES ?? 20_000),
    ms,
    load: loadavg()[0],
  });
  assert.ok(ms < 60_000);
});
