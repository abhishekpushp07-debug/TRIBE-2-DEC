// VD-501: one call of a phone, clause by clause. What is stored at the moment of the answer, under which words, and what the count
// job then reads of it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { api, beacon, events, send, ticket } from "../../../db/test/beacon-lab.ts";
import { countNow, counts, days, ep, now, shareCode } from "../../../db/test/roll-lab.ts";
import { boot, read, refusal, rowOf, rowsOf, uuid } from "../../../db/test/drama-lab.ts";

/** @typedef {any} Row */
const INDIA = { "cloudfront-viewer-country": "IN", "cloudfront-viewer-country-region": "MH" };
const records = (/** @type {number} */ n, more = {}) =>
  Array.from({ length: n }, () => beacon({ episode: ep(1), ...more }));
const rows = async () => (await rowOf("select count(*)::int as n from app.watch_events")).n;

test("VD-501.01 1 to 20 records: at the moment of the 200 a second connection finds every row", async () => {
  for (const n of [1, 7, 20]) {
    const viewer = uuid();
    const mine = records(n);
    const { status } = await send(ticket(viewer), mine); // resolves with the head of the answer
    const stored = await events(viewer); // on a connection of its own
    assert.equal(status, 200);
    assert.deepEqual(
      stored.map((/** @type {Row} */ r) => r.id).sort(),
      mine.map((b) => b.id).sort(),
    );
  }
});

test("VD-501.01 no record or 21 of them are 400, a call without a ticket is 401, and none leaves a row", async () => {
  const before = await rows();
  for (const n of [0, 21])
    assert.deepEqual(await refusal(await send(ticket(), records(n))), [400, "VALIDATION_FAILED"]);
  assert.deepEqual(await refusal(await send("", records(20))), [401, "TICKET_INVALID"]);
  const { status } = await fetch(`${api.url}/api/v1/viewer/beacons`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sent: Date.now(), beacons: records(1) }),
  });
  assert.equal(status, 401, "no ticket at all");
  assert.equal(await rows(), before);
});

test("VD-501.06 40 false records and 40 good ones in one run: 40 rows, 40 counted by reason, every call 200", async () => {
  const viewer = uuid();
  const wrong = [{ from: -1 }, { watched: 900_001 }, { source: "not a door" }, { id: "17" }];
  const good = records(40);
  /** @type {Record<string, number>} */
  const reasons = {};
  for (let i = 0; i < 4; i++) {
    const mixed = good
      .slice(i * 10, i * 10 + 10)
      .flatMap((one, k) => [beacon({ episode: ep(1), ...wrong[(i + k) % 4] }), one]);
    const r = await send(ticket(viewer), mixed);
    assert.equal(r.status, 200);
    const said = await read(r);
    assert.deepEqual([said.accepted, said.dropped], [10, 10]);
    for (const [why, n] of Object.entries(said.reasons))
      reasons[why] = (reasons[why] ?? 0) + Number(n);
  }
  assert.deepEqual(reasons, { from: 10, watched: 10, source: 10, id: 10 });
  const stored = (await events(viewer)).map((/** @type {Row} */ r) => r.id);
  assert.deepEqual(stored.sort(), good.map((b) => b.id).sort());
});

test("VD-501.10 one play with each rare field is read back by the count job with the same value; an old app has none and gets 200", async () => {
  const [viewer, text] = [uuid(), await shareCode()];
  const kinds = ["wall_seen", "wall_tapped", "tell_me", "card_seen", "card_tapped"];
  const about = { drama: now.drama.id, episode: ep(6), at: Date.now() };
  const signals = kinds.map((kind) => ({ id: uuid(), kind, ...about }));
  const [play] = records(1, { share: text, cover: 7 });
  const strange = { ...play, id: uuid(), mood: "happy" };
  const r = await read(await send(ticket(viewer), [play, strange], { signals }));
  assert.deepEqual([r.accepted, r.dropped, r.reasons], [7, 0, { field: 1 }]);
  const raw = await rowsOf("select kind, episode_id from app.watch_signals where viewer_id = $1", [
    viewer,
  ]);
  assert.deepEqual(
    raw.map((/** @type {Row} */ x) => [x.kind, x.episode_id]).sort(),
    kinds.map((kind) => [kind, ep(6)]).sort(),
  );
  const {
    id,
    episode,
    at,
    play: number,
    watched,
    played,
    from,
    to,
    stall,
    source,
    outcome,
  } = beacon({ episode: ep(2) });
  const old = { id, episode, at, play: number, watched, played, from, to, stall, source, outcome };
  assert.equal((await send(ticket(), [old])).status, 200);
  await countNow();
  assert.deepEqual(await counts("share"), [[text, 1, 1]]);
  assert.deepEqual(await counts("cover"), [["7", 1, 1]]);
  for (const kind of kinds) assert.deepEqual(await counts(kind), [["", 1, 1]], kind);
});

test("VD-501.11 the edge's header for Maharashtra gives MH; a missing or a foreign one gives unknown, and the states add up", async () => {
  /** @type {[object, string][]} */
  const callers = [
    [INDIA, "MH"],
    [{}, "unknown"],
    [{ ...INDIA, "cloudfront-viewer-country": "US" }, "unknown"],
    [{ "cloudfront-viewer-country": "IN" }, "unknown"],
    [{ ...INDIA, "cloudfront-viewer-country-region": "Mumbai 400001" }, "unknown"],
  ];
  for (const [headers, state] of callers) {
    const viewer = uuid();
    const [one, two] = [ticket(viewer), records(2)];
    assert.equal((await send(one, two, { headers: { ...headers } })).status, 200);
    const regions = (await events(viewer)).map((/** @type {Row} */ r) => r.region);
    assert.deepEqual(regions, [state, state]);
  }
  await countNow();
  assert.deepEqual(await counts("region"), [
    ["MH", 2, 1],
    ["unknown", 8, 4],
  ]);
});

test("VD-501.11 the caller's address stands in no table and in no log line", async () => {
  const [address, long] = ["203.0.113.77", "2001:db8:77:77::77"];
  const own = await boot({ LOG_SAMPLE: "1" });
  const signals = [{ id: uuid(), kind: "wall_seen", drama: now.drama.id, at: Date.now() }];
  for (const from of [address, long]) {
    const headers = { ...INDIA, "x-forwarded-for": from };
    assert.equal((await send(ticket(), records(20), { at: own, headers, signals })).status, 200);
    const bad = await send("", records(1), { at: own, headers });
    assert.equal(bad.status, 401);
  }
  await countNow();
  const tables = await rowsOf(
    "select c.oid::regclass::text as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where c.relkind = 'r' and n.nspname in ('app', 'platform')",
  );
  assert.ok(tables.length > 80, `${String(tables.length)} tables`);
  for (const { name } of tables) {
    const sql = `select count(*)::int as n from ${String(name)} t where t::text like any ($1)`;
    const { n } = await rowOf(sql, [[`%${address}%`, `%${long}%`]]);
    assert.equal(n, 0, name);
  }
  assert.ok(
    own.logs.some((line) => line.includes('"msg":"request"')),
    "the calls are in the log",
  );
  assert.ok(!own.logs.join("\n").includes(address) && !own.logs.join("\n").includes("db8:77"));
});

test("VD-501.12 a share link and then four episodes by themselves: each its own source, the first source on all five", async () => {
  const viewer = uuid();
  const sources = ["share", "next", "next", "next", "next"];
  for (const [i, source] of sources.entries())
    await send(ticket(viewer), [beacon({ episode: ep(i + 1), source, first: "share" })]);
  const stored = await events(viewer);
  assert.deepEqual(
    stored.map((/** @type {Row} */ r) => [r.source, r.first]),
    sources.map((source) => [source, "share"]),
  );
  await countNow();
  const by = Object.fromEntries((await days()).map((/** @type {Row} */ d) => [d.episode_id, d]));
  assert.deepEqual(
    sources.map((_, i) => by[ep(i + 1)].sources),
    [{ share: 1 }, { next: 1 }, { next: 1 }, { next: 1 }, { next: 1 }],
  );
  assert.deepEqual(await counts("first"), [["share", 5, 1]]);
});

test("VD-501.12 a door that this server does not know yet is stored as other, and the record is kept", async () => {
  const viewer = uuid();
  const doors = [{ source: "watch_party", first: "tv-row" }, { source: "constructor" }];
  const r = await read(
    await send(
      ticket(viewer),
      records(2).map((b, i) => ({ ...b, ...doors[i] })),
    ),
  );
  assert.deepEqual([r.accepted, r.dropped], [2, 0]);
  assert.deepEqual(
    (await events(viewer)).map((/** @type {Row} */ x) => [x.source, x.first]).sort(),
    [
      ["other", "feed"],
      ["other", "other"],
    ],
  );
  for (const source of ["", "x".repeat(21), "Feed", 7, null, undefined]) {
    const { reasons } = await read(await send(ticket(), records(1, { source })));
    assert.deepEqual(reasons, { source: 1 }, `no word at all: ${String(source)}`);
  }
});

test("VD-501.13 version, network and phone class are said once in a call of 20 and stand on each row; a phone of 300 letters is other", async () => {
  const viewer = uuid();
  const head = { app: "2.13.1", net: "5g", phone: "low" };
  assert.equal((await send(ticket(viewer), records(20), head)).status, 200);
  const stored = await events(viewer);
  assert.equal(stored.length, 20);
  for (const r of stored) assert.deepEqual({ app: r.app, net: r.net, phone: r.phone }, head);
  const strange = uuid();
  assert.equal((await send(ticket(strange), records(1), { phone: "Z".repeat(300) })).status, 200);
  assert.equal((await events(strange))[0].phone, "other");
});
