import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

async function load() {
  assert.ok(
    existsSync(new URL("../p002/recovery.ts", import.meta.url)),
    "No database recovery rehearsal is available",
  );
  return import("../p002/recovery.ts");
}

function healthy() {
  return Response.json({ ok: true, db: true });
}

function unavailable(code = "DB_UNAVAILABLE", retry = "5", correlationId = "sample") {
  return Response.json(
    {
      type: "https://tribe.invalid/problems/db-unavailable",
      title: "The database is unavailable",
      status: 503,
      code,
      correlationId,
    },
    {
      status: 503,
      headers: {
        "content-type": "application/problem+json",
        "x-correlation-id": "sample",
        "retry-after": retry,
      },
    },
  );
}

/** @param {Response[]} answers */
function fixture(...answers) {
  /** @type {string[]} */
  const events = [];
  return {
    events,
    actions: {
      probe: () => {
        events.push("probe");
        const result = answers.shift();
        assert.ok(result);
        return Promise.resolve(result);
      },
      disconnect: () => {
        events.push("stop");
      },
      restore: () => {
        events.push("start");
      },
    },
  };
}

test("P002-A.S each trial brackets a real health transition with two successful requests", async () => {
  const { cycle } = await load();
  const { actions, events } = fixture(healthy(), unavailable(), healthy());
  const result = await cycle(actions);
  assert.deepEqual(events, ["probe", "stop", "probe", "start", "probe"]);
  assert.deepEqual(result.statuses, [200, 503, 200]);
  assert.ok(result.recoveryMs >= 0);
});

test("P002-A.S an unrelated outage or stale success fails and always restores", async () => {
  const { cycle } = await load();
  for (const answer of [
    healthy(),
    unavailable("SHUTTING_DOWN"),
    unavailable(undefined, "1"),
    unavailable(undefined, "5", "wrong"),
  ]) {
    const { actions, events } = fixture(healthy(), answer, healthy());
    await assert.rejects(cycle(actions));
    assert.deepEqual(events, ["probe", "stop", "probe", "start"]);
  }
  const lost = fixture(healthy());
  await assert.rejects(cycle(lost.actions));
  assert.deepEqual(lost.events, ["probe", "stop", "probe", "start"]);
});

test("P002-A.S refuses a broken baseline and a false recovery", async () => {
  const { cycle } = await load();
  const bad = fixture(unavailable());
  await assert.rejects(cycle(bad.actions));
  assert.deepEqual(bad.events, ["probe"]);
  await assert.rejects(
    cycle(fixture(healthy(), unavailable(), Response.json({ ok: true, db: false })).actions),
  );
});
