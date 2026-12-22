// VD-501: impossible values are set aside one by one, with the reason; the call they came in still counts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { drama, ticket, beacon, send, events } from "../../../db/test/beacon-lab.ts";
import { DAY, uuid, read, refusal } from "../../../db/test/drama-lab.ts";

/** @type {[any, string][]} */
const bad = [
  [{ id: "x" }, "id"],
  [{ id: uuid().toUpperCase() }, "id"],
  [{ episode: null }, "episode"],
  [{ play: -1 }, "play"],
  [{ watched: 900_001 }, "watched"],
  [{ watched: -1 }, "watched"],
  [{ watched: 1.5 }, "watched"],
  [{ watched: "5" }, "watched"],
  [{ played: 3_600_001 }, "played"],
  [{ from: -1 }, "from"],
  [{ to: 2 ** 31 }, "to"],
  [{ start: 120_001 }, "start"],
  [{ stall: 900_001 }, "stall"],
  [{ quality: 0 }, "quality"],
  [{ source: "x y" }, "source"],
  [{ first: "__proto__" }, "first"],
  [{ outcome: "won" }, "outcome"],
  [{ share: "a,b" }, "share"],
  [{ share: "a".repeat(17) }, "share"],
  [{ cover: 100 }, "cover"],
];

test("impossible values are set aside by reason and never reach the database", async () => {
  const viewer = uuid();
  const call = bad.map(([more]) => beacon(more));
  /** @type {Record<string, number>} */
  const want = {};
  for (const [, name] of bad) want[name] = (want[name] ?? 0) + 1;
  assert.deepEqual(await read(await send(ticket(viewer), call)), {
    accepted: 0,
    late: 0,
    dropped: bad.length,
    reasons: want,
    stop: [],
    every: 30,
  });
  const shapes = [null, [], 7, beacon({ at: Date.now() - 31 * DAY })];
  const answer = await read(await send(ticket(viewer), shapes));
  assert.deepEqual([answer.dropped, answer.reasons], [4, { shape: 3, at: 1 }]);
  assert.equal((await events(viewer)).length, 0);
});

test("the limits themselves pass, and an unknown field is left out and counted while its record stays", async () => {
  const viewer = uuid();
  const most = {
    watched: 900_000,
    played: 3_600_000,
    to: 2 ** 31 - 1,
    from: 2 ** 31 - 1,
    start: 120_000,
    stall: 900_000,
    share: "A1b2C3d4E5f6G7h8",
    cover: 99,
    source: "alert",
    outcome: "failed",
  };
  const least = { watched: 0, played: 0, to: 0, start: 0, cover: 0, play: 0 };
  const edge = [beacon(most), beacon(least), { nothing: true }];
  assert.equal((await read(await send(ticket(viewer), edge))).accepted, 2);
  assert.equal((await events(viewer)).length, 2);
  const extra = await read(await send(ticket(viewer), [beacon({ phone_number: "1" })]));
  assert.deepEqual([extra.accepted, extra.reasons], [1, { field: 1 }]);
});

test("a signal or a list of cards that makes no sense is set aside too, and a call without sense is refused", async () => {
  const signals = [
    { id: uuid(), kind: "win", drama: drama.id, at: Date.now() },
    { id: uuid(), kind: "tell_me", drama: "x", at: Date.now() },
  ];
  /** @type {(list: string, n: number) => object} */
  const cards = (list, n) => ({
    id: uuid(),
    at: Date.now(),
    list,
    shown: Array.from({ length: n }, (_, place) => ({ drama: drama.id, place })),
  });
  /** @param {Record<string, unknown>} more */
  const reasons = async (more) => (await read(await send(ticket(), [], more))).reasons;
  assert.deepEqual(await reasons({ signals, cards: cards("v 7", 0) }), {
    kind: 1,
    drama: 1,
    list: 1,
  });
  assert.deepEqual(await reasons({ cards: cards("v7", 31) }), { shown: 1 });
  /** @type {[any, any][]} */
  const calls = [
    [[], {}],
    [Array.from({ length: 21 }, () => beacon()), {}],
    ["x", {}],
    [[beacon()], { sent: "now" }],
    [[beacon()], { signals: 3 }],
  ];
  for (const [beacons, more] of calls) {
    const r = await send(ticket(), beacons, more);
    assert.deepEqual(await refusal(r), [400, "VALIDATION_FAILED"]);
  }
});
