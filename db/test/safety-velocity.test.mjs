// VD-723: a bot gets the limit and no more, however many processes it asks; a crowd behind one address gets through.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("velocity");
});
after(() => db.close());

/** How many of `n` tries go through: the API's and the worker's login at once, fifty tries a statement. One counter lets one
 * statement in at a time, so more than one from each login would only wait. @param {string} action @param {(i: number) => object} keys @param {number} n */
async function allowed(action, keys, n) {
  const sql =
    "select count(*) filter (where app.velocity($1, k) = 0)::int as ok from unnest($2::jsonb[]) k";
  const all = Array.from({ length: n }, (_, i) => JSON.stringify(keys(i)));
  /** @param {(part: string[]) => Promise<import("./safety-kit.ts").Row[]>} ask @param {number} first */
  const login = async (ask, first) => {
    let ok = 0;
    for (let at = first; at < n; at += 100)
      ok += Number((await ask(all.slice(at, at + 50)))[0]?.ok);
    return ok;
  };
  const both = await Promise.all([
    login((part) => db.as(null, sql, [action, part]), 0),
    login((part) => db.worker(sql, [action, part]), 50),
  ]);
  return both[0] + both[1];
}
const RULES =
  "select action, scope, min(most) as most from app.velocity_rules where action = any ($1) and scope in ('viewer', 'device') group by action, scope order by action";
const ACTIONS = ["comment", "follow", "like", "sign_in", "sign_up", "view"];

test("fifty times the limit, over two logins at once: exactly the limit goes through, for every action", async () => {
  const rules = await db.admin(RULES, [ACTIONS]);
  assert.deepEqual(
    rules.map((r) => r.action),
    ACTIONS,
  );
  for (const { action, scope, most } of rules) {
    const tries = Math.min(50 * Number(most), 3000);
    assert.equal(
      await allowed(String(action), () => ({ [String(scope)]: "bot" }), tries),
      Number(most),
      String(action),
    );
  }
});

test("five thousand people behind one address are not stopped, and a machine behind it is", async () => {
  const from = performance.now();
  for (const action of ["comment", "sign_up", "view"]) {
    const keys = (/** @type {number} */ i) => ({
      viewer: `p${String(i)}`,
      device: `p${String(i)}`,
      address: "one",
    });
    assert.equal(await allowed(action, keys, 5000), 5000, action);
  }
  const machine = () => ({ viewer: "machine", address: "one" });
  assert.equal(await allowed("comment", machine, 600), 60, "a machine behind the same address");
  console.log("limit checks", {
    of: 15_000,
    ms: Math.round(performance.now() - from),
    load: loadavg()[0],
  });
});

test("one phone joins three accounts a day; the counts are gone after three days", async () => {
  assert.equal(await allowed("sign_up", () => ({ device: "shared" }), 50), 3);
  await db.admin("update app.velocity_counts set bucket = bucket - interval '4 days'");
  await db.worker("select app.tidy_safety($1)", [new Date()]);
  assert.deepEqual(await db.admin("select count(*)::int as n from app.velocity_counts"), [
    { n: 0 },
  ]);
});
