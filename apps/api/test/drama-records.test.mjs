// VD-311.03 and VD-501 with the plan's numbers: what one call of a phone stores, and what it never stores.
import assert from "node:assert/strict";
import { test } from "node:test";
import { api, beacon, call, events, send, ticket } from "../../../db/test/beacon-lab.ts";
import {
  adminOf,
  ask,
  boot,
  inLines,
  read,
  refusal,
  rowOf,
  rowsOf,
  uuid,
  wait,
} from "../../../db/test/drama-lab.ts";

const many = (/** @type {number} */ n, more = {}) => Array.from({ length: n }, () => beacon(more));
const INDIA = { "cloudfront-viewer-country": "IN", "cloudfront-viewer-country-region": "MH" };

test("a call holds 1 to 20 records, and at its 200 another connection finds every row", async () => {
  for (const n of [1, 20]) {
    const viewer = uuid();
    assert.equal((await send(ticket(viewer), many(n))).status, 200);
    assert.equal((await events(viewer)).length, n);
  }
  const rows = async () => (await rowOf("select count(*)::int as n from app.watch_events")).n;
  const before = await rows();
  for (const n of [0, 21])
    assert.deepEqual(await refusal(await send(ticket(), many(n))), [400, "VALIDATION_FAILED"]);
  const body = {
    sent: Date.now(),
    app: "1.4.0",
    net: "4g",
    phone: "mid",
    supplier: "bunny",
    beacons: many(20),
  };
  assert.deepEqual(await refusal(await ask(api, "POST /api/v1/viewer/beacons", { body })), [
    401,
    "TICKET_INVALID",
  ]);
  assert.equal(await rows(), before);
});

test("40 false and 40 good records in one run: 40 rows, 40 counted by reason, every call 200", async () => {
  const viewer = uuid();
  const bad = [{ to: -1 }, { watched: 900_001 }, { source: "a friend" }, { id: "7" }];
  /** @type {Record<string, number>} */
  const reasons = {};
  const sum = { accepted: 0, dropped: 0 };
  for (const more of bad) {
    const mixed = [...many(10), ...many(10, more)].sort(() => Math.random() - 0.5);
    const r = await send(ticket(viewer), mixed);
    assert.equal(r.status, 200);
    const answer = await read(r);
    sum.accepted += Number(answer.accepted);
    sum.dropped += Number(answer.dropped);
    for (const [name, n] of Object.entries(answer.reasons))
      reasons[name] = (reasons[name] ?? 0) + Number(n);
  }
  assert.deepEqual(
    [sum, reasons],
    [
      { accepted: 40, dropped: 40 },
      { to: 10, watched: 10, source: 10, id: 10 },
    ],
  );
  assert.equal((await events(viewer)).length, 40);
});

test("app, network and phone are said once in a call and stand on each of its 20 rows; a made-up phone of 300 letters is 'other'", async () => {
  for (const [phone, stored] of [
    ["low", "low"],
    ["x".repeat(300), "other"],
  ]) {
    const viewer = uuid();
    await send(ticket(viewer), many(20), { app: "2.0.1", net: "wifi", phone });
    const said = (await events(viewer)).map((/** @type {any} */ e) =>
      [e.app, e.net, e.phone].join(),
    );
    assert.deepEqual(said, Array(20).fill(`2.0.1,wifi,${String(stored)}`));
  }
});

test("SIGTERM with 900 records waiting: every one is written and answered, and a call after the signal is told to come back", async () => {
  const soft = await boot();
  const lock = await adminOf();
  await lock.query("begin; lock table app.watch_events in exclusive mode");
  const sent = Array.from({ length: 45 }, () =>
    send(ticket(), many(20, { share: "soft900" }), { at: soft }),
  );
  await wait(800);
  const from = performance.now();
  soft.proc.kill("SIGTERM");
  await wait(200);
  const late = await send(ticket(), many(1), { at: soft });
  assert.ok(Number(late.headers.get("retry-after")) > 0);
  assert.deepEqual(await refusal(late), [503, "SHUTTING_DOWN"]);
  await lock.query("commit");
  await lock.end();
  assert.deepEqual(
    (await Promise.all(sent)).map((r) => r.status),
    Array(45).fill(200),
  );
  assert.equal(await soft.exited, 0);
  assert.ok(performance.now() - from < 10_000);
  const { n } = await rowOf(
    "select count(*)::int as n from app.watch_events where share = 'soft900'",
  );
  assert.equal(n, 900);
});

/** Everything the database holds, as text. */
async function everything() {
  const tables = await rowsOf(
    "select c.oid::regclass::text as name from pg_class c where relnamespace = 'app'::regnamespace and relkind = 'r'",
  );
  const texts = [];
  for (const { name } of tables)
    texts.push(
      (await rowOf(`select string_agg(t::text, ' ') as all from ${String(name)} t`)).all ?? "",
    );
  return texts.join("\n");
}

/** A phone with its device, advertising and network number, and what it says of them in every call. @param {number} i */
function phone(i) {
  const [device, advertising, network] = [`device-${uuid()}`, uuid(), [203, 0, 113, i].join(".")];
  const headers = {
    ...INDIA,
    "user-agent": `Phone ${device}`,
    "x-device-id": device,
    "x-advertising-id": advertising,
    "x-forwarded-for": network,
    "cloudfront-viewer-address": `${network}:4711`,
  };
  /** A new install asks for a ticket and sends a record; what comes back is the ticket. */
  const install = async () => {
    const { ticket: text } = await read(await call("POST ticket", { headers }));
    const sent = { headers, advertising, device };
    assert.equal((await send(text, many(1, { device, share: "hundred" }), sent)).status, 200);
    return Buffer.from(String(text), "base64url").toString("latin1");
  };
  return { names: [device, advertising, network], install };
}

test("100 guests, each with a device, an advertising and a network number: a state is kept, and none of these in any table or log", async () => {
  const phones = Array.from({ length: 100 }, (_, i) => phone(i));
  /** @type {string[]} */
  const tickets = [];
  await inLines(phones, async ({ install }) => {
    tickets.push(await install(), await install());
  });
  const rows = await rowsOf(
    "select viewer_id, region from app.watch_events where share = 'hundred'",
  );
  const viewers = rows.map((/** @type {any} */ r) => String(r.viewer_id));
  assert.equal(new Set(viewers).size, 200, "two installs on one phone are two guests");
  assert.deepEqual([...new Set(rows.map((/** @type {any} */ r) => r.region))], ["MH"]);
  const kept = [await everything(), ...api.logs, ...tickets].join("\n");
  const named = phones.flatMap(({ names }) => names);
  assert.deepEqual(
    named.filter((text) => kept.includes(text)),
    [],
  );
  assert.ok(kept.includes(viewers[0]), "the search finds what is there");
});

test("the Indian state comes from the edge's header alone: missing, foreign or made up it is unknown", async () => {
  /** @type {[Record<string, string>, string][]} */
  const cases = [
    [INDIA, "MH"],
    [{}, "unknown"],
    [{ ...INDIA, "cloudfront-viewer-country": "US" }, "unknown"],
    [{ "cloudfront-viewer-country-region": "MH" }, "unknown"],
    [{ ...INDIA, "cloudfront-viewer-country-region": "Mumbai, a long way home" }, "unknown"],
  ];
  for (const [headers, region] of cases) {
    const viewer = uuid();
    await send(ticket(viewer), many(1), { headers });
    assert.equal((await events(viewer))[0].region, region, JSON.stringify(headers));
  }
});
