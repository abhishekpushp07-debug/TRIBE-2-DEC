// VD-122.09 and VD-122.11: worker processes with codes in the queue. A supplier fails, a worker is killed, each code goes out once.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { availableParallelism, loadavg } from "node:os";
import { after, before, test } from "node:test";
import { hangingServer, providerDouble } from "@tribe/fixtures";
import { seal } from "@tribe/policy";
import { lab, startWorker, until } from "../../../db/test/outbox-kit.ts";

const PEPPER = "synthetic-pepper-for-tests-only-0000";
const given = { to: "+919000000003", code: "135790" };
/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("smsmany");
});
after(() => db.close());

/** Codes in the queue, each for a number and a phone of its own. @param {number} count */
async function queue(count) {
  await db.sql("delete from app.outbox_events");
  const sealed = seal(PEPPER, "sms", JSON.stringify(given));
  for (let from = 1; from <= count; from += 500) {
    await db.user.query(
      `select count(*) from generate_series($2::integer, $3::integer) i, lateral app.code_start(gen_random_uuid(), 1,
         array[sha256(convert_to($4 || i, 'UTF8'))], 'sealed number of a phone', sha256(convert_to($4 || i, 'UTF8')),
         sha256('c'), 'pin_reset', $1, 1000000)`,
      [sealed, from, Math.min(from + 499, count), randomUUID()],
    );
  }
}
async function states() {
  const rows = await db.sql(
    "select state, count(*)::int as n from app.outbox_events group by 1 order by 1",
  );
  return rows.map((row) => `${Number(row.n)} ${String(row.state)}`).join();
}
const http = { AUTH_PEPPER: PEPPER, SMS_PROVIDER: "http" };

for (const how of ["dead", "silent"])
  test(`a first supplier that is ${how}: the second has twenty codes within ten seconds, each once`, async (t) => {
    const [first, second] = [await hangingServer(), await providerDouble()];
    t.after(() => Promise.all([first.close(), second.close()]));
    if (how === "dead") await first.close();
    await queue(20);
    const started = performance.now();
    const urls = { SMS_URL: `${first.url},${second.url}`, SMS_API_KEY: "key-1,key-2" };
    const worker = startWorker(t, db.url, { ...http, ...urls });
    const all = await until(async () => (await states()) === "20 done", 10_000);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(JSON.stringify({ evidence: "20 codes by the second supplier", how, seconds }));
    assert.equal(all, true, await states());
    assert.equal(second.posts(), 20);
    // Four codes are in hand at once, each with one question; after them the first supplier rests.
    assert.ok(first.hits() <= 8, String(first.hits()));
    assert.equal(await worker.stop(), 0);
    for (const secret of [given.to.slice(3), "key-1", "key-2"])
      assert.equal(worker.out().includes(secret), false);
  });

test("six thousand codes and fifty late ones, two workers, one killed in the middle: each good code is sent once, no late one", async (t) => {
  const supplier = await providerDouble({ delayMs: 5 });
  t.after(() => supplier.close());
  await queue(6050);
  await db.sql(
    `update app.otp_challenges set expires_at = now() - interval '1 second'
      where id in (select subject_id from app.outbox_events order by id desc limit 50)`,
  );
  const urls = { SMS_URL: supplier.url, SMS_API_KEY: "key-1", OUTBOX_LEASE_MS: "2000" };
  const start = () => startWorker(t, db.url, { ...http, ...urls });
  const started = performance.now();
  const [victim, other] = [start(), start()];
  assert.equal(await until(() => Promise.resolve(supplier.posts() > 2000), 60_000), true);
  victim.child.kill("SIGKILL");
  await until(() => Promise.resolve(supplier.posts() >= 6000), 60_000);
  const all = await until(async () => (await states()) === "6000 done,50 skipped_stale", 10_000);
  const seconds = (performance.now() - started) / 1000;
  const [taken] = await db.sql(
    "select count(*)::int as again from app.outbox_events where attempts > 1",
  );
  const line = { posts: supplier.posts(), again: taken?.again, seconds: seconds.toFixed(1) };
  const load = loadavg()[0] ?? 0;
  console.log(JSON.stringify({ evidence: "6,000 codes, 2 workers, 1 killed", ...line, load }));
  assert.equal(all, true, await states());
  assert.equal(supplier.posts(), 6000);
  assert.ok(Number(taken?.again) > 0, "the kill left codes in hand");
  if (load < availableParallelism()) assert.ok(seconds < 60, "a hundred a second");
  assert.equal(await other.stop(), 0);
});
