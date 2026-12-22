// VD-714.05, VD-714.08: the verified mark comes from two staff members and the database, and older look-alikes are listed for a person.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { outcome } from "./drama.ts";
import { MarkApp } from "./mark-app.ts";
import { rowsOf } from "./safety-kit.ts";
import { inRoman } from "./search-titles.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const desk = await MarkApp.open("ch_mark", startApi, buildFeed);
after(() => desk.app.close());
const { ann, ben } = desk;
const { s, call } = desk.app;

/** The channels that wait for a second person or a check. */
const asks = async () =>
  rowsOf((await desk.ask("GET /api/v1/staff/marks", ann)).body.items).map((a) => [a.name, a.mine]);
const GIVEN = { verified: true, waits: false };
const ASKED = { verified: false, waits: true };
const LOG =
  "select act, reason, staff_id as who from app.staff_log where subject = $1 and not refused order by at";

test("VD-714.05 no creator takes the mark, by the API or by SQL, and one staff member alone cannot give it", async () => {
  const { account, id } = await desk.channel("Sangam Rang Manch");
  const body = { verified: true };
  const tried = await call("PATCH /api/v1/me/channel", { as: account, match: 2, body });
  assert.equal(tried.status, 400);
  const sql = "update app.channels set verified = true where id = $1 returning id";
  assert.equal(await outcome(s.as(account, sql, [id])), "42501");
  assert.equal((await desk.mark(account, id)).status, 404, "a session of the app opens no page");
  for (const reason of [undefined, "", "because"])
    assert.equal((await desk.mark(ann, id, { reason })).status, 400);
  assert.deepEqual((await desk.mark(ann, id)).body, ASKED);
  assert.equal((await desk.mark(ann, id)).status, 403);
  assert.deepEqual(await asks(), [["Sangam Rang Manch", true]]);
  const [row] = await s.seed("select verified as state from app.channels where id = $1", [id]);
  assert.equal(row?.state, false);
  assert.deepEqual((await desk.mark(ann, id, { on: false, reason: "wrong_mark" })).status, 409);
});

test("VD-714.05 given by a second person every place shows it within 60 s, and a new name takes it off until checked", async () => {
  const c = await desk.shown("Neelgagan Natya Kendra");
  await desk.allSay(c, false);
  await desk.mark(ann, c.id);
  assert.deepEqual((await desk.mark(ben, c.id, { reason: "known_brand" })).body, GIVEN);
  await desk.allSay(c, true);
  assert.deepEqual(await s.seed(LOG, [c.id]), [
    { act: "mark.ask", reason: "papers_seen", who: ann.id },
    { act: "mark.give", reason: "known_brand", who: ben.id },
  ]);
  const name = "Neelgagan Cinema";
  assert.equal((await desk.rename(c.account, name)).status, 200);
  await desk.allSay({ ...c, name }, false);
  assert.ok(
    (await asks()).some(([asked, mine]) => asked === name && mine === false),
    "listed",
  );
  assert.deepEqual((await desk.mark(ben, c.id)).body, ASKED);
  assert.deepEqual((await desk.mark(ann, c.id)).body, GIVEN);
  await desk.allSay({ ...c, name }, true);
  const off = await desk.mark(ann, c.id, { on: false, reason: "wrong_mark" });
  assert.deepEqual(off.body, { verified: false, waits: false });
  await desk.allSay({ ...c, name }, false);
});

test("VD-714.05 a new name and the second yes at the same moment: the mark never stands on a name nobody looked at", async () => {
  for (let n = 0; n < 25; n++) {
    const [old, now] = [inRoman([n, n + 100]), inRoman([n + 200, n + 300])];
    const c = await desk.channel(old);
    assert.deepEqual((await desk.mark(ann, c.id)).body, ASKED);
    await Promise.all([desk.mark(ben, c.id), desk.rename(c.account, now)]);
    const sql = "select name as state, verified::text as word from app.channels where id = $1";
    assert.deepEqual(await s.seed(sql, [c.id]), [{ state: now, word: "false" }]);
  }
});

const COPY = "Chitrakoot Pictures Official";
const NAMES = [
  "चित्रकूट पिक्चर्स",
  "Chitrakut Pictures",
  COPY,
  "Ch1trakoot P1ctures",
  "Chitrakoot.Pictures",
];
test("VD-714.08 the older names that look like a newly verified one are listed for a person, and none is hidden", async () => {
  const real = await desk.channel("Chitrakoot Pictures");
  const old = [];
  for (const name of NAMES) old.push(await desk.channel(name));
  await desk.mark(ann, real.id);
  assert.deepEqual((await desk.mark(ben, real.id)).body, GIVEN);
  const listed = rowsOf((await desk.ask("GET /api/v1/staff/names", ann)).body.items);
  assert.deepEqual(
    new Set(listed.map((n) => [n.handle, n.name, n.like, n.live].join())),
    new Set(old.map((o) => [o.handle, o.name, "Chitrakoot Pictures", true].join())),
  );
  for (const { handle, name } of old) await desk.shows(handle, name);
  for (const { handle, name } of old) {
    const allow = name !== COPY;
    const body = { allow, reason: allow ? "honest_name" : "copies_another" };
    const id = listed.find((n) => n.handle === handle)?.id;
    const said = await desk.ask(`POST /api/v1/staff/names/${String(id)}/decide`, ann, body);
    assert.deepEqual(said.body, { allowed: allow });
    await desk.shows(handle, allow ? name : "Channel");
  }
});
