// VD-715.01: a report about a child stands first in the list, whatever else waits, and a text alone is taken too.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("childfirst");
after(close);
/** A thousand cases of eight other kinds, the graver ones due as soon as a child's. */
const OTHERS = `select (app.file_report(jsonb_build_object('receipt', 'R' || upper(left(md5(n::text), 16)), 'key', gen_random_uuid(),
    'hash', repeat('a', 64), 'kind', 'service', 'text', 'x', 'category', (array['impersonation', 'intimate_image', 'nudity', 'violence',
      'hate', 'copyright', 'spam', 'age_rating'])[1 + n % 8]), null, '{}')).outcome from generate_series(1, 1000) n`;
/** @param {object} about */
const report = (about) => call("POST /public/reports", { category: "child_safety", ...about });

test("ten reports about a child among 1,000 other cases stand in places 1 to 10, one of them a text without a link", async () => {
  const others = await db.as(null, OTHERS);
  assert.deepEqual(
    [others.length, new Set(others.map((r) => r.outcome))],
    [1000, new Set(["filed"])],
  );
  const keeper = await db.staff("reviewer", "child_safety");
  const dramas = [];
  for (let i = 0; i < 9; i++) {
    const { id } = await db.drama();
    dramas.push(id);
    assert.equal((await report({ kind: "drama", id })).status, 201);
  }
  const alone = await report({ kind: "service", text: "a name and a place, no link" });
  assert.deepEqual([alone.status, typeof alone.body.receipt], [201, "string"]);
  const list = rowsOf((await call("GET /staff/cases", null, keeper)).body.items);
  assert.deepEqual(
    list.map((c) => c.category === "child_safety"),
    list.map((_, place) => place < 10),
  );
  const first = list.slice(0, 10);
  assert.deepEqual(
    first.flatMap((c) => (c.kind === "drama" ? [c.targetId] : [])),
    dramas,
    "among them the oldest first",
  );
  const told = first.find((c) => c.kind === "service");
  const file = await call(`GET /staff/cases/${String(told?.id)}`, null, keeper);
  assert.match(JSON.stringify(file.body.file ?? file.body), /a name and a place, no link/);
});
