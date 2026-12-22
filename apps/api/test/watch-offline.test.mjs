// VD-502.06: a guest's phone was away for three days. Its ticket has run out, its guest has not.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, call, ep, events, seconds, send, ticket } from "../../../db/test/beacon-lab.ts";
import { DAY, HOUR, read, refusal, uuid } from "../../../db/test/drama-lab.ts";
import { open } from "../../../db/test/viewer-lab.ts";

const renew = async (/** @type {string} */ old) => {
  const r = await call("POST ticket", { ticket: old });
  assert.equal(r.status, 200);
  return read(r);
};

test("VD-502.06 three days offline: the old ticket brings the same guest id, and every stored record is taken with a 200", async () => {
  const guest = uuid();
  const old = ticket(guest, { expires: seconds() - 2 * 86_400 }); // made three days ago, for 24 hours
  assert.deepEqual(await refusal(await send(old, [beacon()])), [401, "TICKET_INVALID"]);
  const fresh = await renew(old);
  assert.deepEqual([fresh.kind, open(fresh.ticket).viewer], ["guest", guest]);
  const stored = Array.from({ length: 100 }, (_, i) =>
    beacon({ at: Date.now() - 3 * DAY + i * 0.7 * HOUR, episode: ep(1 + (i % 5)) }),
  );
  for (let i = 0; i < 5; i++) {
    const r = await send(fresh.ticket, stored.slice(i * 20, i * 20 + 20));
    assert.equal(r.status, 200);
    const { accepted, dropped } = await read(r);
    assert.deepEqual([accepted, dropped], [20, 0]);
  }
  const rows = await events(guest);
  assert.deepEqual(rows.map((/** @type {any} */ r) => r.id).sort(), stored.map((b) => b.id).sort());
});

test("VD-502.06 a ticket with another id or another signature is 401, and asking with it makes a new guest", async () => {
  const guest = uuid();
  const old = ticket(guest, { expires: seconds() - 2 * 86_400 });
  const bytes = Buffer.from(old, "base64url");
  const changed = (/** @type {number} */ at) => {
    const copy = Buffer.from(bytes);
    copy.writeUInt8(copy.readUInt8(at) ^ 1, at);
    return copy.toString("base64url");
  };
  const other = changed(5); // a byte of the guest id
  const forged = changed(bytes.length - 1); // a byte of the signature
  const stored = [beacon({ at: Date.now() - 2.5 * DAY })];
  const seen = new Set([guest]);
  for (const text of [other, forged]) {
    assert.deepEqual(await refusal(await send(text, stored)), [401, "TICKET_INVALID"]);
    const { viewer } = open((await renew(text)).ticket);
    assert.ok(!seen.has(viewer), "nobody becomes a guest by changing a ticket");
    seen.add(viewer);
  }
  assert.equal((await events(guest)).length, 0);
});
