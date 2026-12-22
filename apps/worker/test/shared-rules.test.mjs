// VD-319.01, .11, .12: the edges of the rule for shared passes: how many, for how long, who decides, and what goes wrong on the way.
import assert from "node:assert/strict";
import { test } from "node:test";
import { newAccount, newDrama, rowOf, rowsOf } from "../../../db/test/drama-lab.ts";
import { putFiles } from "../../../db/test/edge-lab.ts";
import {
  homes,
  lineSite,
  notices,
  passFor,
  playAll,
  playlist,
  wholePass,
} from "../../../db/test/line-lab.ts";
import { payer } from "../../../db/test/phone-lab.ts";
import { caller, hiring } from "../../../db/test/safety-kit.ts";
import { counter } from "../dist/src/edge/shared.js";

/** @typedef {import("@tribe/fixtures").SeededAccount} Who */
const creator = await newAccount();
const drama = await newDrama(creator.id, { released: 6 });
const grown = await newDrama(creator.id, { released: 6, rating: "UA16" });
for (const one of [drama, grown]) await putFiles(one, ["master.m3u8"]);
const file = playlist(drama, 6);
const s = await lineSite();
const HOUR = 3_600_000;

/** Fifty homes play a new pass of this viewer, and the finder looks. @param {Who} who */
async function sell(who) {
  await playAll(await wholePass(s.api, drama, who), file, homes(50));
  await s.look(91_000);
}
/** @param {Who} who */
const kinds = async (who) => (await notices(s.api, who)).map((n) => n.kind);
/** @param {Who} who */
const canPlay = async (who) => (await passFor(s.api, drama, who)).status;

test("49 addresses are no fifty, and one phone that changes the second half of its address is one", async () => {
  const who = await payer(drama);
  const pass = await wholePass(s.api, drama, who);
  const halves = Array.from({ length: 60 }, (_, i) => `2001:db8:1:1:${i + 1}:0:0:7`);
  await playAll(pass, file, [...homes(48), ...halves]);
  await s.look(91_000);
  assert.deepEqual([await kinds(who), s.said.splice(0)], [[], []]);
  const again = homes(48).map((ip) => (ip.includes(".") ? `::ffff:${ip}` : ip));
  await playAll(pass, file, again);
  await s.look(91_000);
  assert.deepEqual(s.said.splice(0), [], "an old address in the new form is the same one");
  await playAll(pass, file, homes(49));
  await s.look(91_000);
  assert.deepEqual(s.said.splice(0), [{ msg: "pass_closed", addresses: 50 }]);
});

test("a third closing goes to a person only when all three lie within 7 days", async () => {
  const who = await payer(drama);
  await sell(who);
  await sell(who);
  const older = `update app.notices set created_at = created_at - interval '7 days 1 second'
    where id = (select id from app.notices where owner_id = $1 order by created_at limit 1)`;
  await rowsOf(older, [who.id]);
  await sell(who);
  assert.deepEqual(new Set(await kinds(who)), new Set(["pass_closed"]));
  assert.equal(await canPlay(who), 200);
  await sell(who);
  assert.deepEqual([(await kinds(who))[0], await canPlay(who)], ["pass_waits", 403]);
});

test("an account that a person removed stays closed, and plays again when its appeal is won", async () => {
  const who = await payer(drama);
  for (let i = 0; i < 3; i++) await sell(who);
  const hire = hiring(rowsOf, new Map());
  const [first, second] = [await hire(["reviewer"]), await hire(["reviewer"])];
  const ask = caller(s.api.url);
  const { id } = await rowOf("select id from app.cases where target_id = $1", [who.id]);
  const removal = { version: 2, decision: "remove" };
  await ask(`POST /staff/cases/${String(id)}/claim`, { version: 1 }, first);
  const removed = await ask(`POST /staff/cases/${String(id)}/decide`, removal, first);
  assert.deepEqual([removed.status, await canPlay(who)], [200, 403]);
  const notice = (await notices(s.api, who)).find((n) => n.kind === "removed");
  const text = { text: "words of a test" };
  const appeal = await ask(`POST /me/notices/${String(notice.id)}/appeal`, text, who);
  const route = `POST /staff/appeals/${String(appeal.body.id)}/decide`;
  const won = await ask(route, { outcome: "overturned" }, second);
  assert.deepEqual([appeal.status, won.status], [201, 200]);
  assert.deepEqual([await canPlay(who), (await kinds(who)).includes("pass_back")], [200, true]);
});

test("nothing is closed for a pass that has ended or that opens free episodes alone", async () => {
  s.said.splice(0);
  const guest = (await passFor(s.api, grown)).body;
  const first = `${String(guest.episodes[0].path)}master.m3u8`;
  assert.deepEqual(await playAll(guest.passes[0], first, homes(50)), { 200: 50 });
  await s.look(91_000);
  assert.deepEqual(await playAll(guest.passes[0], first, homes(50)), { 200: 50 });
  const who = await payer(drama);
  const pass = await wholePass(s.api, drama, who);
  await playAll(pass, file, homes(50));
  await rowsOf("update app.passes set ends_at = now() where viewer_id = $1", [who.id]);
  await s.look(91_000);
  assert.deepEqual([s.said, await kinds(who)], [[], []]);
});

test("two workers that find the same pass at once close it once", async () => {
  const who = await payer(drama);
  await playAll(await wholePass(s.api, drama, who), file, homes(50));
  const twin = s.twin();
  s.clock.advance(91_000);
  await Promise.all([s.look(0), twin()]);
  assert.deepEqual(s.said.splice(0), [{ msg: "pass_closed", addresses: 50 }]);
  assert.deepEqual(await kinds(who), ["pass_closed"]);
});

test("a log that does not answer and a database that is away cost one look and no line", async () => {
  const who = await payer(drama);
  await playAll(await wholePass(s.api, drama, who), file, homes(50));
  const well = s.log.sick(500);
  await assert.rejects(s.look(91_000), { code: "FilterLogEvents_500" });
  well();
  await rowsOf("alter function app.close_pass(text, integer) rename to close_pass_gone");
  await s.look();
  await rowsOf("alter function app.close_pass_gone(text, integer) rename to close_pass");
  assert.deepEqual(s.said.splice(0), [{ msg: "pass_close_error", code: "42883" }]);
  await s.look();
  assert.deepEqual(s.said, [{ msg: "pass_closed", addresses: 50 }]);
});

test("an address is forgotten after four hours at most, and sooner when very many passes play", () => {
  const start = Date.now();
  const line = (/** @type {number} */ pass, /** @type {number} */ from) =>
    `pass ${pass.toString(16).padStart(16, "0")} ${from.toString(16).padStart(13, "0")}`;
  /** Forty addresses, then a while, then twenty more. @param {(c: ReturnType<typeof counter>) => void} between */
  const seen = (between) => {
    const c = counter(start);
    for (let i = 0; i < 40; i++) c.take(line(4096, i));
    between(c);
    for (let i = 40; i < 60; i++) c.take(line(4096, i));
    return [...c.over.values()];
  };
  const hours = (/** @type {number[]} */ ...times) =>
    seen((c) => {
      for (const time of times) c.turn(start + time * HOUR);
    });
  assert.deepEqual([hours(2), hours(2, 4)], [[60], []]);
  const crowd = (/** @type {ReturnType<typeof counter>} */ c) => {
    for (const first of [2_000_000, 4_000_000]) {
      for (let i = 0; i < 1_000_000; i++) c.take(line((first + i) * 4096, 1));
      c.turn(start);
    }
  };
  assert.deepEqual(seen(crowd), []);
});
