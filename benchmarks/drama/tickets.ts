// VD-311.01: how many viewer tickets one processor core checks in a second.
//   node benchmarks/drama/tickets.ts     prints the row for tickets.csv; it counts at a machine load under 4
// The process is given no database, so a check that asked one would fail.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { loadavg } from "node:os";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";

const CHECKS = 1_000_000;
const PEOPLE = 10_000;
const LEAST = 100_000;

assert.equal(process.env.DATABASE_URL, undefined);
const desk = ticketDesk("a-key-of-the-measurement-and-nothing-else");
const expires = Math.floor(Date.now() / 1_000) + 3_600;
const marks = { member: false, grown: false, paused: false, beacons: 8_000 };
const tickets = Array.from({ length: PEOPLE }, () =>
  desk.make({ viewer: randomUUID(), ...marks, expires }),
);
const load = loadavg()[0] ?? 0;
let good = 0;
const began = performance.now();
for (let i = 0; i < CHECKS; i++) if (desk.live(tickets[i % PEOPLE] ?? "")) good++;
const rate = Math.round(CHECKS / ((performance.now() - began) / 1_000));
assert.equal(good, CHECKS);
const thousands = (n: number) => `"${n.toLocaleString("en")} a second"`;
const what = '"1,000,000 checks of 10,000 tickets one after the other, no database"';
const result = load < 4 && rate >= LEAST ? "ok" : "not shown";
console.log(
  [
    "ticket check",
    "VD-311.01",
    what,
    thousands(rate),
    thousands(LEAST),
    load.toFixed(1),
    result,
  ].join(","),
);
