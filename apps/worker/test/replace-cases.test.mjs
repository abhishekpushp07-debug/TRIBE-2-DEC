// VD-220 beside the safety lane: a hide that races a switch, a video that was taken down, and what a case or a hold keeps.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";
import { liveOf, sent, SETTLE, standOf } from "../../../db/test/replace-lab.ts";

/** @type {Awaited<ReturnType<typeof served>>} */
let site;
/** @type {typeof site.db} */
let l;
before(async () => {
  site = await served("replacecase");
  l = site.db;
});
after(() => site.close());

const settle = (/** @type {{ id: string }} */ { id }) => l.worker(SETTLE, [id]);
const live = (/** @type {string} */ episode) => liveOf(l.admin, episode);
/** A report on the live video of an episode, taken up by a reviewer. @param {string} episode @param {any} staff */
async function taken(episode, staff) {
  const c = await l.report(episode, "violence", { kind: "episode" });
  await l.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  return String(c.id);
}
/** The order of a court on it. @param {string} episode @param {any} staff */
async function ordered(episode, staff) {
  const order = { kind: "episode", id: episode, receivedAt: new Date().toISOString() };
  const [c] = await l.as(staff.id, "select case_id as id from app.order_enter($1)", [order]);
  await l.as(staff.id, "select app.case_claim($1, 1)", [c?.id]);
  return String(c?.id);
}
const REMOVE = "select app.case_decide($1, 2, 'remove', false)";
const BACK = "update app.episodes set media_id = $2 where id = $1";
/** Removed by the platform. */
const down = { code: "TR002" };
/** Neither the API nor a statement of its own login brings a video back for its creator, and the studio shows no button.
 * @param {any} owner @param {string} episode @param {{ file: string, when: string }} more */
async function stays(owner, episode, { file, when }) {
  await assert.rejects(l.as(owner.id, BACK, [episode, file]), down, when);
  const { files } = (await site.call(`GET /episodes/${episode}/files`, null, owner)).body;
  const { offer } = rowsOf(files).find(({ id }) => id === file) ?? {};
  const { status, body } = await site.call(`POST /uploads/${file}/use`, {}, owner);
  assert.deepEqual([offer, status, body.code], [null, 403, "REMOVED_BY_PLATFORM"], when);
}

test("VD-220.07 a hide or a removal by staff that races a switch wins 200 times of 200, and the new package is not served", async () => {
  const staff = await Promise.all(Array.from({ length: 10 }, () => l.staff("reviewer")));
  const dramas = await Promise.all(Array.from({ length: 10 }, () => l.drama(20, 20)));
  const episodes = dramas.flatMap((d) => d.episodes);
  assert.equal(episodes.length, 200);
  const wins = { hide: 0, switch: 0 };
  for (const [i, episode] of episodes.entries()) {
    const newer = await sent(l.admin, episode);
    const caseId = await taken(episode, staff[i % 10]);
    const hide = () =>
      i % 2 === 0
        ? l.as(staff[i % 10]?.id ?? "", REMOVE, [caseId])
        : l.worker("select app.restrict('episode', $1, 'hold', 'report', 'violence', $2)", [
            episode,
            caseId,
          ]);
    /** @type {("hide" | "switch")[]} */
    const done = [];
    await Promise.all([
      pause(Math.random() * 8)
        .then(hide)
        .then(() => done.push("hide")),
      pause(Math.random() * 8)
        .then(() => settle(newer))
        .then(() => done.push("switch")),
    ]);
    wins[done[0] ?? "hide"]++;
    const [row] = await l.admin("select held, media_id from app.episodes where id = $1", [episode]);
    assert.deepEqual(row, { held: true, media_id: newer.id }, `race ${i}`);
    const seen = await l.as(null, "select id from app.episodes where id = $1", [episode]);
    assert.deepEqual(seen, [], "nobody sees it");
    const cases = await l.admin("select id from app.cases where target_id = $1", [episode]);
    assert.equal(cases.length, 1, "one case");
    // Whatever address the new package had by then is refused, and the one it has now was given to nobody.
    const sql = "select from app.edge_blocks where kind = 'package' and name = $1";
    assert.equal((await l.admin(sql, [newer.package])).length, 1, `race ${i}`);
    assert.notEqual((await standOf(l.admin, newer)).package, newer.package);
  }
  assert.ok(wins.hide > 20 && wins.switch > 20, `both orders happen: ${JSON.stringify(wins)}`);
});

test("VD-220.06 a video that was taken down after another took its place is never brought back by its creator", async () => {
  const reviewer = await l.staff("reviewer");
  const senior = await l.staff("senior");
  for (const open of [taken, ordered]) {
    const { d, owner } = await owned(l);
    const [episode = ""] = d.episodes;
    const file = String(await live(episode));
    const caseId = await open(episode, reviewer);
    const newer = await sent(l.admin, episode);
    await settle(newer);
    assert.equal(await live(episode), newer.id);
    await stays(owner, episode, { file, when: "while a person looks at it" });
    await l.as(reviewer.id, REMOVE, [caseId]);
    await stays(owner, episode, { file, when: "while the episode is down" });
    const [r] = await l.admin(
      "select id from app.restrictions where case_id = $1 and effect = 'removal'",
      [caseId],
    );
    await l.as(senior.id, "select app.restriction_lift($1, 'NEW_VIDEO_CLEAN')", [r?.id]);
    const [shown] = await l.admin("select held from app.episodes where id = $1", [episode]);
    assert.equal(shown?.held, false, "the new video is on show again");
    await stays(owner, episode, { file, when: "after that" });
    assert.equal(await live(episode), newer.id);
  }
});

test("VD-220.06 what staff cleared, or an appeal gave back, may come back; what the judge blocked later may not", async () => {
  const [reviewer, second] = [await l.staff("reviewer"), await l.staff("senior")];
  const { d, owner } = await owned(l);
  const [cleared = "", appealed = "", blocked = ""] = d.episodes;
  const olds = await Promise.all([cleared, appealed, blocked].map(live));
  const quiet = await taken(cleared, reviewer);
  const loud = await taken(appealed, reviewer);
  for (const episode of [cleared, appealed, blocked]) await settle(await sent(l.admin, episode));
  await l.as(reviewer.id, "select app.case_decide($1, 2, 'no_breach', false)", [quiet]);
  await l.as(owner.id, BACK, [cleared, olds[0]]);
  assert.equal(await live(cleared), olds[0]);
  await l.as(reviewer.id, REMOVE, [loud]);
  const [notice] = await l.admin(
    "select id from app.notices where kind = 'removed' and target_id = $1",
    [appealed],
  );
  const [appeal] = await l.as(owner.id, "select app.appeal($1, 'please look again') as id", [
    notice?.id,
  ]);
  await l.as(second.id, "select app.appeal_decide($1, 'overturned')", [appeal?.id]);
  await l.as(owner.id, BACK, [appealed, olds[1]]);
  assert.equal(await live(appealed), olds[1]);
  const [{ sha256 } = {}] = await l.admin("select sha256 from app.media_assets where id = $1", [
    olds[2],
  ]);
  await l.worker("select app.judge_media($1, $2, $3)", [
    olds[2],
    sha256,
    { verdict: "block", judge: "later", policy: "p", worst: 1, frames: [] },
  ]);
  await assert.rejects(l.as(owner.id, BACK, [blocked, olds[2]]), down);
});
