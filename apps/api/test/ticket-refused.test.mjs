// VD-311.02 and VD-311.05: a broken ticket and a mark set by hand open nothing. The API of these tests has lost its database, so
// one question to it would turn the refusal into a 503.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { ticketDesk } from "../dist/src/drama/watch/ticket.js";
import { openLine } from "../../../db/test/cut-lab.ts";
import { ask, boot, KEY, links, read, refusal, uuid } from "../../../db/test/drama-lab.ts";
import { CROWD, fiftyAtOnce, upTo } from "../../../db/test/ticket-lab.ts";

const line = await openLine(links.app_user);
const api = await boot({ ...CROWD, DATABASE_URL: line.url });
await line.cut();

const DAY = 86_400;
const [desk, foreign] = [ticketDesk(KEY), ticketDesk(randomBytes(32).toString("hex"))];
/** A guest's ticket that ends in so many seconds. */
const make = (left = 3600, by = desk, more = {}) =>
  by.make({
    viewer: uuid(),
    member: false,
    grown: false,
    paused: false,
    beacons: 8000,
    expires: Math.floor(Date.now() / 1000) + left,
    ...more,
  });
/** The ticket with one of its bytes written anew, under the signature it had. @param {string} text @param {number} at @param {(byte: number) => number} change */
function write(text, at, change) {
  const bytes = Buffer.from(text, "base64url");
  bytes.writeUInt8(change(bytes.readUInt8(at)), at);
  return bytes.toString("base64url");
}
/** @type {((i: number) => string)[]} */
const BROKEN = [
  (i) => write(make(), i % 42, (byte) => byte ^ (1 + (i % 255))),
  (i) => make(-9 * DAY - i), // eight days after its end nothing of it counts, not even what the phone kept
  () => make(3600, foreign),
  () => "",
  (i) => (i % 4 === 0 ? `${make()}A` : make().slice(0, 20 + (i % 36))),
  (i) => write(make(), 0, () => 2 + (i % 254)),
];
const HISTORY = "GET /api/v1/viewer/history";
const PASS = `POST /api/v1/dramas/${uuid()}/pass`;
const DOORS = [
  HISTORY,
  `GET /api/v1/viewer/progress?drama=${uuid()}`,
  "PUT /api/v1/viewer/history/paused",
  "POST /api/v1/viewer/beacons",
  PASS,
];
/** All that an answer tells, without the number of the call. @param {string} door @param {string} ticket */
async function told(door, ticket) {
  const r = await ask(api, door, { ticket });
  const problem = await read(r);
  delete problem.correlationId;
  return JSON.stringify([r.status, r.headers.get("retry-after"), problem]);
}

test("VD-311.02 10,000 broken tickets of six kinds: none is accepted, all get one answer, no question reaches the database and no ticket the log", async () => {
  assert.deepEqual(
    await refusal(await ask(api, HISTORY, { ticket: make() })),
    [503, "PLAYBACK_UNAVAILABLE"],
    "a good ticket is let through to the database that is not there",
  );
  const [sent, answers] = [new Set(), new Set()];
  await fiftyAtOnce(upTo(10_000), async (i) => {
    const ticket = BROKEN[i % 6]?.(i) ?? "";
    sent.add(ticket);
    answers.add(await told(DOORS[i % 5] ?? HISTORY, ticket));
  });
  const [only, ...others] = [...answers].map((text) => JSON.parse(String(text)));
  assert.deepEqual(others, []);
  assert.deepEqual([only[0], only[1], only[2].code], [401, null, "TICKET_INVALID"]);
  const words = api.logs.join("\n").match(/[\w-]{20,}/gu) ?? [];
  assert.ok(words.length > 0, "the calls are in the log");
  assert.deepEqual(
    words.filter((word) => sent.has(word)),
    [],
  );
});

test("VD-311.05 the age step and the pause, set by hand in 1,000 tickets each: none is accepted", async () => {
  const flags = (/** @type {string} */ text) => Buffer.from(text, "base64url").readUInt8(1);
  for (const mark of ["grown", "paused", "member"]) {
    const marked = make(3600, desk, { [mark]: true });
    assert.equal(desk.read(marked)?.[mark], true, `the ticket carries ${mark}`);
    const bit = flags(marked) ^ flags(make());
    await fiftyAtOnce(upTo(1_000), async (i) => {
      const forged = write(make(), 1, (byte) => byte ^ bit);
      assert.equal(desk.read(forged), null);
      const door = i % 2 === 0 ? PASS : HISTORY;
      assert.deepEqual(await refusal(await ask(api, door, { ticket: forged })), [
        401,
        "TICKET_INVALID",
      ]);
    });
  }
});
