// VD-311.03: a guest is a random number, whatever the phone tells about itself.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";
import { beacon, drama, ep, send } from "../../../db/test/beacon-lab.ts";
import { ask, boot, KEY, read, rowsOf, uuid } from "../../../db/test/drama-lab.ts";
import { address, CROWD, fiftyAtOnce, upTo } from "../../../db/test/ticket-lab.ts";

const { read: open } = ticketDesk(KEY);
const door = await boot(CROWD);
const hex = (/** @type {number} */ bytes) => randomBytes(bytes).toString("hex");

/** Everything by which a phone could be known, and every way in which an app could let it slip out. @param {number} i */
function phone(i) {
  const [advertising, android, serial, wifi] = [uuid(), hex(8), `sn${hex(6)}`, `wifi-${hex(5)}`];
  const [number, from] = [String(9_000_000_000 + i * 7_654_321), address(i)];
  const headers = {
    "x-forwarded-for": from,
    "x-real-ip": from,
    "x-advertising-id": advertising,
    "x-device-id": android,
    "x-msisdn": number,
    "user-agent": `Tribe (${serial}; ${wifi})`,
    cookie: `device=${android}`,
  };
  const body = { advertising_id: advertising, device: android, number, phone: serial, net: wifi };
  return { headers, body, ids: [advertising, android, serial, wifi, number, from] };
}
/** @typedef {ReturnType<typeof phone>} Phone */
/** @param {Phone} one @returns {Promise<string>} */
const mint = async ({ headers, body }) =>
  (await read(await ask(door, "POST /api/v1/viewer/ticket", { headers, body }))).ticket;

/** A record of every kind and a pause, each with all the ids beside it. @param {string} ticket @param {Phone} one */
async function watch(ticket, { headers, body }) {
  const signal = { ...body, id: uuid(), at: Date.now(), kind: "card_seen", drama: drama.id };
  const shown = { id: uuid(), at: Date.now(), list: "home", shown: [{ ...signal, place: 1 }] };
  const more = { ...body, signals: [signal], cards: shown };
  const told = await send(ticket, [{ ...body, ...beacon({ episode: ep(1) }) }], {
    at: door,
    headers,
    ...more,
  });
  assert.equal((await read(told)).accepted, 3);
  const pause = { headers, ticket, body: { ...body, paused: true } };
  assert.equal((await ask(door, "PUT /api/v1/viewer/history/paused", pause)).status, 200);
}
/** In how many rows of each table one of these words stands. @param {string[]} words */
async function search(words) {
  const tables = await rowsOf(
    "select format('app.%I', tablename) as name from pg_tables where schemaname = 'app'",
  );
  const like = words.map((word) => `%${word}%`);
  /** @type {Record<string, number>} */
  const found = {};
  for (const { name } of tables) {
    const sql = `select count(*)::int as n from ${String(name)} x where x::text ilike any ($1)`;
    const [{ n }] = await rowsOf(sql, [like]);
    if (n > 0) found[name] = n;
  }
  return found;
}

test("VD-311.03 100 guests whose phones tell all their ids: none is in a ticket, a row or the log; two installs on one phone are two guests", async () => {
  const phones = upTo(100).map(phone);
  /** @type {string[]} */
  const guests = [];
  await fiftyAtOnce(phones, async (one) => {
    const ticket = await mint(one);
    const said = open(ticket);
    const viewer = String(said?.viewer);
    assert.match(viewer, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-/u, "random");
    const rest = { member: false, grown: false, paused: false, beacons: 8000 };
    assert.deepEqual(said, { viewer, ...rest, expires: said?.expires });
    const bytes = Buffer.from(ticket, "base64url");
    const seen = [ticket, bytes.toString("hex"), bytes.toString("latin1")].join(" ");
    for (const id of one.ids) assert.ok(!seen.includes(id.replaceAll("-", "")), id);
    await watch(ticket, one);
    guests.push(viewer);
  });
  const [first = assert.fail()] = phones;
  const twice = [open(await mint(first)), open(await mint(first))].map((said) => said?.viewer);
  assert.equal(new Set([...guests, ...twice]).size, 102);

  const rows = await search(guests);
  assert.deepEqual(
    ["watch_state", "watch_events", "watch_signals", "watch_cards", "watch_spans"].map(
      (table) => rows[`app.${table}`],
    ),
    [100, 100, 100, 100, 100],
    "the search finds the guests themselves",
  );
  const ids = phones.flatMap((one) => one.ids);
  assert.deepEqual(await search(ids), {});
  const log = door.logs.join("\n");
  assert.deepEqual(
    ids.filter((id) => log.includes(id)),
    [],
  );
});
