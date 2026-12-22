// VD-708.12: one grave breach ends a channel without the ladder, and never by one person.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import {
  appeal,
  appealed,
  known,
  noticeOf,
  noticesOf,
  seen,
  settled,
} from "../../../db/test/appeal-kit.ts";
import { edgeEnv } from "../../../db/test/edge-lab.ts";
import { decide } from "../../../db/test/removal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";

const world = await served("grave", await edgeEnv("cloudfront"));
const { db, call } = world;
after(world.close);

/** @typedef {import("../../../db/test/safety-kit.ts").Drama} Drama */
/** Every public page of a channel and its drama. @param {Drama} d */
async function addresses(d) {
  const [row] = await db.admin(
    `select h.handle, s.code from app.handles h, app.share_codes s
     where h.channel_id = $1 and s.drama_id = $2 and s.episode_id is null`,
    [d.channel, d.id],
  );
  const { handle, code } = { ...row };
  return [
    `channels/${String(handle)}`,
    `dramas/${d.id}`,
    `dramas/${d.id}/episodes`,
    `s/${String(code)}`,
  ];
}
/** The status of each address, once the first one answers so. @param {string[]} all @param {number} status */
async function statuses(all, status) {
  await Promise.all(all.map((path) => seen(world, path, status)));
  return Promise.all(all.map(async (path) => (await call(`GET /public/${path}`)).status));
}
/** @param {string} id The second yes, or the first one again. @param {{ token: string }} staff */
const yes = (id, staff) =>
  call(`POST /staff/cases/${id}/decide`, { version: 3, decision: "remove" }, staff);
/** @param {import("../../../db/test/safety-kit.ts").Answer} answer @param {string} why */
function refused({ status, body }, why) {
  assert.deepEqual([status, body.code], [409, "MOVE_REFUSED"], why);
}
/** A case about a drama in which one person has asked for the end of the whole channel.
 * @param {string} category @param {string[]} roles */
async function asked(category, ...roles) {
  const made = await known(db);
  const { d } = made;
  const c = await db.report(d.id, category);
  const id = String(c.id);
  const one = await db.staff(...roles);
  const first = await decide(call, [one, id], { only: { kind: "channel" } });
  assert.deepEqual([first.status, first.body.waits], [200, true], JSON.stringify(first.body));
  const [row] = await db.admin("select held from app.channels where id = $1", [d.channel]);
  assert.equal(row?.held, false, "one person alone ends nothing");
  refused(await yes(id, one), "twice the same person");
  return { ...made, id };
}

test("a channel of stolen dramas: one person is refused, two end it; one notice, one appeal, and a won one brings all back", async () => {
  const { d, owner, viewer, id } = await asked("copyright", "senior");
  const all = await addresses(d);
  const ok = all.map(() => 200);
  assert.deepEqual(await statuses(all, 200), ok, "nothing has changed yet");
  refused(await yes(id, await db.staff("reviewer")), "the second is a senior");
  const second = await db.staff("senior");
  const other = await call(
    `POST /staff/cases/${id}/decide`,
    { version: 3, decision: "remove", only: { kind: "cover" } },
    second,
  );
  refused(other, "who says yes says it to the same thing");
  const since = Date.now();
  const done = await yes(id, second);
  assert.deepEqual([done.status, done.body.waits], [200, false], JSON.stringify(done.body));
  assert.deepEqual(
    await statuses(all, 410),
    all.map(() => 410),
  );
  assert.notEqual(
    (await call(`GET /public/episodes/${String(d.episodes[0])}/comments`)).status,
    200,
  );
  assert.ok(Date.now() - since < 60_000);

  const notices = await noticesOf(world, owner);
  assert.deepEqual(
    notices.map((n) => [n.kind, n.rule, n.targetKind, n.appeal]),
    [["channel_ended", "copyright", "channel", "possible"]],
  );
  // Whoever holds access keeps it, and reads why there is nothing to play.
  const page = await call(`GET /public/dramas/${d.id}`, null, viewer);
  assert.deepEqual([page.status, page.body.code, page.body.reason], [410, "GONE", "legal"]);
  assert.notEqual((await call(`POST /dramas/${d.id}/pass`, {}, viewer)).status, 200);

  const appealId = await appealed(world, owner, "channel_ended");
  const again = await appeal(world, owner, await noticeOf(world, owner, "channel_ended"));
  assert.equal(again.status, 409, "one appeal");
  await settled(world, appealId, { outcome: "overturned" });
  assert.deepEqual(await statuses(all, 200), ok);
  assert.equal((await call(`POST /dramas/${d.id}/pass`, {}, viewer)).status, 200);
});

test("abuse of a child: two people of child safety end the channel, and nobody else sees or decides it", async () => {
  const { d, owner, id } = await asked("child_safety", "child_safety");
  assert.equal((await yes(id, await db.staff("senior"))).status, 404, "a senior without that role");
  assert.equal((await yes(id, await db.staff("child_safety"))).status, 200);
  const all = await addresses(d);
  assert.deepEqual(
    await statuses(all, 410),
    all.map(() => 410),
  );
  const kinds = (await noticesOf(world, owner)).map((n) => [n.kind, n.rule]).sort();
  assert.deepEqual(kinds, [
    ["channel_ended", "safety_review"],
    ["frozen", "safety_review"],
    ["held", "safety_review"],
  ]);
});

test("every end of a channel reads as one: by its own case, by one drama of it, or by the third strike", async () => {
  const { d, owner } = await known(db);
  const c = await db.report(d.channel, "spam", { kind: "channel" });
  const one = await decide(call, [await db.staff("reviewer"), c.id]);
  assert.deepEqual(
    [one.status, one.body.waits],
    [200, false],
    "a small channel, as VD-704.07 has it",
  );
  assert.equal((await noticeOf(world, owner, "channel_ended")).rule, "spam");
});
