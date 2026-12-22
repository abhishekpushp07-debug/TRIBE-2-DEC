// VD-311.05 and VD-311.07: what a pause does to a ticket, and how many new guests one address may bring.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";
import { beacon, call, events, send } from "../../../db/test/beacon-lab.ts";
import { edgeEnv, get, openDouble, putFiles } from "../../../db/test/edge-lab.ts";
import { countNow, days, ep, now } from "../../../db/test/roll-lab.ts";
import { ask, boot, KEY, newAccount, read, wait } from "../../../db/test/drama-lab.ts";
import { address, CROWD, fiftyAtOnce, upTo } from "../../../db/test/ticket-lab.ts";

const { read: open } = ticketDesk(KEY);
/** The API these guests ask. @typedef {Awaited<ReturnType<typeof boot>>} Door */
/** @param {Door} door @param {string} from @param {{ ticket?: string }} [more] */
const mint = (door, from, more = {}) =>
  ask(door, "POST /api/v1/viewer/ticket", { headers: { "x-forwarded-for": from }, ...more });

test("VD-311.05 a pause stands in the next ticket within 5 s: records with it keep no place, and their plays count", async () => {
  for (const more of [{}, { who: await newAccount() }]) {
    const renew = async (/** @type {string} */ ticket = "") =>
      (await read(await call("POST ticket", { ...more, ...(ticket && { ticket }) }))).ticket;
    const ticket = await renew();
    await send(ticket, [beacon({ episode: ep(1) })]);
    const pause = (/** @type {boolean} */ paused) =>
      call("PUT history/paused", { ...more, ticket, body: { paused } });
    const asked = Date.now();
    assert.equal((await pause(true)).status, 200);
    const next = await renew(ticket);
    assert.ok(Date.now() - asked < 5_000);
    const said = open(next);
    assert.equal(said?.paused, true);
    await wait(5);
    const told = await read(await send(next, [beacon({ episode: ep(2) })]));
    assert.equal(told.accepted, 1);
    const stored = (await events(said.viewer)).map((/** @type {any} */ e) => e.episode_id);
    assert.deepEqual(stored, [ep(1)], "the paused play is under no name");
    const { items } = await read(await call("GET history", { ...more, ticket: next }));
    assert.deepEqual(
      items.map((/** @type {any} */ item) => item.id),
      [ep(1)],
    );
    await pause(false);
    assert.equal(open(await renew(next))?.paused, false);
  }
  await countNow();
  const views = (await days()).map((/** @type {any} */ day) => [day.episode_id, day.views]);
  assert.deepEqual(
    views.sort(),
    [
      [ep(1), 2],
      [ep(2), 2],
    ].sort(),
  );
});

/** One who was here before: the same guest again, a free episode that plays, and a record that is taken. @param {Door} door @param {string} ticket */
async function goesOn(door, ticket) {
  const again = (await read(await mint(door, address(1), { ticket }))).ticket;
  assert.equal(open(again)?.viewer, open(ticket)?.viewer);
  const headers = { "x-forwarded-for": address(1) };
  const page = `GET /api/v1/public/dramas/${String(now.drama.id)}/next`;
  const [first] = (await read(await ask(door, page, { headers }))).episodes;
  assert.equal((await get(first.play, first.play.file)).status, 200);
  const told = await send(again, [beacon({ episode: first.id })], { at: door, headers });
  assert.deepEqual([told.status, (await read(told)).accepted], [200, 1]);
}

test("VD-311.07 5,000 new guests in an hour from one address: 3,000 get tickets, the rest a wait; 500 people with tickets there play and count as before", async () => {
  const env = await edgeEnv("bunny");
  await openDouble(env);
  await putFiles(now.drama);
  const door = await boot({ ...env, ...CROWD });
  /** @type {[string[], number[]]} */
  const [tickets, waits] = [[], []];
  await fiftyAtOnce(upTo(5_000), async (i) => {
    const r = await mint(door, address(1));
    const { ticket, code } = await read(r);
    if (r.status === 200) {
      tickets.push(ticket);
      return;
    }
    assert.deepEqual([r.status, code], [429, "RATE_LIMITED"]);
    assert.ok(i >= 3_000, `call ${i} is one of the first 3,000`);
    waits.push(Number(r.headers.get("retry-after")));
  });
  assert.deepEqual([tickets.length, waits.length], [3_000, 2_000]);
  const hour = waits.every((seconds) => seconds > 3_000 && seconds <= 3_600);
  assert.ok(hour, "a wait until the hour is over");
  await fiftyAtOnce(tickets.slice(0, 500), (ticket) => goesOn(door, ticket));
  await countNow();
  const [day] = await days();
  assert.deepEqual([day.episode_id, day.views, day.removed], [ep(1), 500, 0]);
  assert.equal((await mint(door, address(2))).status, 200, "another address has its own hour");
});

test("VD-311.07 a phone that writes its own network in ever new ways is still one address", async () => {
  const door = await boot(CROWD);
  const home = ["2001", "db8", "0", "7"];
  await fiftyAtOnce(upTo(3_000), async (i) => {
    const { status } = await mint(door, [...home, "", i.toString(16)].join(":"));
    assert.equal(status, 200);
  });
  assert.equal((await mint(door, [...home, "a", "b", "c", "d"].join(":"))).status, 429);
  assert.equal((await mint(door, "2001:db8:0:8::1")).status, 200);
});
