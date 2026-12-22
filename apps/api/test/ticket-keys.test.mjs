// VD-311.06: the key of the viewer tickets is changed while phones send their records, in the steps that the settings list names.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";
import { beacon, send } from "../../../db/test/beacon-lab.ts";
import { ask, boot, DAY, KEY, read, refusal, rowsOf, wait } from "../../../db/test/drama-lab.ts";
import { ahead, CROWD, upTo } from "../../../db/test/ticket-lab.ts";

const [OLD, NEW] = [KEY, randomBytes(32).toString("hex")];
const machine = (/** @type {string} */ keys, more = {}) =>
  boot({ ...CROWD, VIEWER_TICKET_KEYS: keys, ...more });
/** @typedef {Awaited<ReturnType<typeof machine>>} Machine */
/** @param {Machine} at @param {string} [ticket] @returns {Promise<string>} */
const mint = async (at, ticket) => {
  const r = await ask(at, "POST /api/v1/viewer/ticket", ticket === undefined ? {} : { ticket });
  assert.equal(r.status, 200);
  return (await read(r)).ticket;
};

/** Phones that send 500 records a second to two machines in turn, until they are told to stop. */
class Phones {
  /** @type {string[]} */
  ids = [];
  /** @type {unknown[]} */
  refused = [];
  /** @type {string[]} */
  tickets = [];
  /** @type {Promise<void>[]} */
  calls = [];
  began = Date.now();
  /** @param {[Machine, Machine]} machines */
  constructor(machines) {
    this.machines = machines;
    this.timer = setInterval(() => {
      while (this.calls.length * 40 <= Date.now() - this.began)
        this.calls.push(this.tick(this.calls.length));
    }, 10);
  }
  /** A new ticket from one machine, ten records with it at the other, and ten with one that is two seconds old. @param {number} n */
  async tick(n) {
    const ticket = await mint(this.machines[n % 2 === 0 ? 0 : 1]);
    this.tickets[n] = ticket;
    await Promise.all([
      this.say(ticket, this.machines[n % 2 === 0 ? 1 : 0]),
      this.say(this.tickets[n - 50] ?? ticket, this.machines[n % 4 < 2 ? 0 : 1]),
    ]);
  }
  /** @param {string} ticket @param {Machine} at */
  async say(ticket, at) {
    const said = upTo(10).map(() => beacon());
    this.ids.push(...said.map((one) => String(one.id)));
    const r = await send(ticket, said, { at });
    const answer = await read(r);
    if (r.status !== 200 || answer.accepted !== 10) this.refused.push([r.status, answer]);
  }
  /** The records a second they came to. */
  async stop() {
    clearInterval(this.timer);
    const seconds = (Date.now() - this.began) / 1_000;
    await Promise.all(this.calls);
    return Math.round(this.ids.length / seconds);
  }
}

test("VD-311.06 the ticket key changes on two machines during 500 records a second: none is refused; without the old key an old ticket gets a fresh one", async (t) => {
  /** @type {[Machine, Machine]} */
  const machines = [await machine(OLD), await machine(OLD)];
  const first = await mint(machines[0]);
  const phones = new Phones(machines);
  t.after(() => phones.stop());
  for (const keys of [`${OLD},${NEW}`, `${NEW},${OLD}`])
    for (const i of /** @type {const} */ ([0, 1])) {
      const before = machines[i];
      machines[i] = await machine(keys);
      await wait(300); // what was on its way to the machine before is answered
      await before.stop();
    }
  await wait(1_000);
  const rate = await phones.stop();
  assert.ok(rate >= 500, `${rate} records a second`);
  assert.deepEqual(phones.refused, []);
  const [{ n }] = await rowsOf(
    "select count(*)::int as n from app.watch_events where id = any ($1)",
    [phones.ids],
  );
  assert.equal(n, phones.ids.length, "every record is stored");

  const guest = ticketDesk(OLD).read(first)?.viewer;
  const now = ticketDesk(NEW);
  const renewed = now.read(await mint(machines[0], first));
  assert.equal(renewed?.viewer, guest, "who came by during the change is still known");
  for (const more of [{}, ahead(91 * DAY)]) {
    const last = await machine(NEW, more);
    const history = await ask(last, "GET /api/v1/viewer/history", { ticket: first });
    assert.deepEqual(await refusal(history), [401, "TICKET_INVALID"]);
    const fresh = now.read(await mint(last, first));
    assert.equal(fresh?.member, false);
    assert.notEqual(fresh.viewer, guest);
    await last.stop();
  }
});
