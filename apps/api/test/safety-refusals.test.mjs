// VD-723.11: the last refusals in memory: short, exact, and never more than so many.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";

const { db, api, close } = await served("refusals");
after(close);

const file = new URL("../dist/src/drama/safety/refusals.js", import.meta.url);
test("a refusal holds for its time and at most ten seconds; the oldest go when it is full", async () => {
  assert.equal(existsSync(file), true, "the memory exists");
  /** @type {typeof import("../dist/src/drama/safety/refusals.js")} */
  const { Refusals } = await import(file.href);
  const last = new Refusals(3);
  last.note("a", 5, 0);
  last.note("b", 86_400, 0);
  assert.deepEqual([last.wait("a", 4001), last.wait("a", 5000), last.wait("b", 0)], [1, 0, 10]);
  assert.deepEqual([last.wait("b", 10_000), last.wait("c", 0)], [0, 0]);
  for (const k of ["b", "c", "d", "e"]) last.note(k, 5, 0);
  assert.deepEqual([last.wait("b", 0), last.wait("e", 0)], [0, 5]);
});

test("one guest's refusal is not the refusal of the next guest behind the same address", async () => {
  const { id } = await db.drama();
  const body = JSON.stringify({ kind: "drama", id, category: "violence", text: "x" });
  /** @param {string} ticket */
  const send = async (ticket) => {
    const headers = {
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
      "x-viewer-ticket": ticket,
    };
    const url = `${api.url}/api/v1/public/reports`;
    return (await fetch(url, { method: "POST", headers, body })).status;
  };
  await db.admin("delete from app.velocity_rules where action = 'report'");
  await db.admin("insert into app.velocity_rules values ('report', 'address', '1 hour', 1)");
  assert.deepEqual([await send("one"), await send("one")], [201, 429]);
  await db.admin("delete from app.velocity_counts");
  assert.deepEqual([await send("one"), await send("two")], [429, 201]);
});
