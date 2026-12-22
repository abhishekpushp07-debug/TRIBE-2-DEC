// VD-310.07 (plan 07): the viewer tickets of one busy evening do not all end in one minute of the next day.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import * as ticket from "../dist/src/drama/watch/ticket.js";
import { startApi } from "../dist/test/harness.js";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const KEY = "a-ticket-key-for-tests-of-32-characters";
await ensureTemplate();
const db = await cloneDb("tickets");
after(() => db.drop());

test("VD-310.07 100,000 tickets of ten minutes end over more than four hours, under 1% of them in one minute", (t) => {
  const start = Date.parse("2026-12-24T14:30:00Z");
  t.mock.timers.enable({ apis: ["Date"], now: start });
  const desk = ticket.ticketDesk(KEY);
  const made = Array.from({ length: 100_000 }, (_, i) => {
    const at = start + Math.floor((i / 100_000) * 10 * MINUTE);
    t.mock.timers.setTime(at);
    const claims = { viewer: randomUUID(), member: false, grown: false, beacons: 8_000 };
    const text = desk.make({ ...claims, expires: ticket.ticketEnd() });
    return { at, end: Number(desk.live(text)?.expires) * 1000 };
  });
  const lives = made.map(({ at, end }) => (end - at) / HOUR).toSorted((a, b) => a - b);
  const [least = 0, longest = 0] = [lives[0], lives.at(-1)];
  assert.ok(longest <= 24 && least > 18.99, `${least} to ${longest} hours`);
  assert.ok(longest - least >= 4, `${least} to ${longest} hours`);
  // A phone may come back at the end of its ticket or half way: neither is a crowd.
  for (const share of [1, 0.5]) {
    /** @type {Map<number, number>} */
    const minutes = new Map();
    for (const { at, end } of made) {
      const minute = Math.floor((at + (end - at) * share) / MINUTE);
      minutes.set(minute, (minutes.get(minute) ?? 0) + 1);
    }
    const most = Math.max(...minutes.values());
    console.log(JSON.stringify({ evidence: "tickets renewed a minute", share, most }));
    assert.ok(most < 1_000, `${most} of 100,000 in one minute`);
  }
});

test("VD-310.07 the tickets that the API gives are drawn so, and it says the time of the server", async (t) => {
  const api = await startApi({ DATABASE_URL: db.urls.app_user, VIEWER_TICKET_KEYS: KEY });
  t.after(() => api.stop());
  const lives = await Promise.all(
    Array.from({ length: 300 }, async () => {
      const answer = await fetch(`${api.url}/api/v1/viewer/ticket`, { method: "POST" });
      /** @type {{ now: string, expires_at: string }} */
      const said = JSON.parse(await answer.text());
      assert.equal(answer.status, 200);
      assert.ok(Math.abs(Date.parse(said.now) - Date.now()) < 30_000, said.now);
      return (Date.parse(said.expires_at) - Date.parse(said.now)) / HOUR;
    }),
  );
  const [least, longest] = [Math.min(...lives), Math.max(...lives)];
  assert.ok(longest <= 24 && least > 18.9 && longest - least >= 4, `${least} to ${longest} hours`);
});
