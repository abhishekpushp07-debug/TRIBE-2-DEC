// VD-708.03: what a channel in its pause may not do and what it still may, each asked of the API.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { front } from "../../../packages/store/dist/test/front.js";
import { appeal, noticeOf } from "../../../db/test/appeal-kit.ts";
import { edgeEnv } from "../../../db/test/edge-lab.ts";
import { Desk } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";

const door = await front();
const world = await served("limits", { ...door.env, ...(await edgeEnv("cloudfront")) });
const { db, call } = world;
after(async () => {
  await world.close();
  door.close();
});
const desk = await Desk.open(world);
const DAY = 86_400_000;

/** @typedef {import("../../../db/test/safety-acts.ts").Creator} Creator */
/** A creator whose seventh episode is a draft, with a warning and then a strike. */
async function struck() {
  const made = await desk.creator();
  const seventh = "insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 7)";
  await db.admin(seventh, [made.d.id, made.owner.id]);
  await desk.struck(made.d, ["hate", "privacy"]);
  return made;
}
/** The four that stop. @param {Creator} mine */
const stopped = ({ d, owner }) => ({
  upload: () => call(`POST /dramas/${d.id}/uploads`, { files: [file(d.episodes[5])] }, owner),
  schedule: () =>
    call(
      `POST /dramas/${d.id}/episodes/schedule`,
      { from: 7, to: 7, release_at: new Date(Date.now() + 9 * DAY).toISOString() },
      owner,
    ),
  cover: () =>
    call(
      `POST /dramas/${d.id}/uploads`,
      { files: [{ kind: "cover", type: "image/png", bytes: 9 }] },
      owner,
    ),
  drama: () => call("POST /dramas", { title: "New", language: "hi" }, owner),
});
/** @param {string | undefined} episode_id */
const file = (episode_id) => ({ kind: "episode", episode_id, type: "video/mp4", bytes: 9 });
/** @param {Record<string, () => Promise<import("../../../db/test/safety-kit.ts").Answer>>} acts */
async function answers(acts) {
  /** @type {Record<string, unknown>} */
  const all = {};
  for (const [name, act] of Object.entries(acts)) {
    const { status, body } = await act();
    all[name] = status < 300 ? status : [status, body.code, body.until];
  }
  return all;
}

test("in the seven days of a strike the server refuses four acts with the end date, and five go on", async () => {
  const mine = await struck();
  const { d, owner } = mine;
  const { owner: viewer } = await desk.creator(); // who comments has a public name
  const first = String(d.episodes[0]);
  const said = { id: randomUUID(), text: "When is the next one?" };
  const asked = await call(`POST /episodes/${first}/comments`, said, viewer);
  assert.equal(asked.status, 200, JSON.stringify(asked.body));
  const strike = await noticeOf(world, owner, "strike");
  const until = String(strike.until);
  const days = (Date.parse(until) - Date.now()) / DAY;
  assert.ok(days > 6.9 && days <= 7, String(days));
  const no = [403, "CHANNEL_PAUSED", until];
  assert.deepEqual(await answers(stopped(mine)), {
    upload: no,
    schedule: no,
    cover: no,
    drama: no,
  });
  const reply = { id: randomUUID(), text: "Soon", parent_id: said.id };
  const goes = await answers({
    play: () => call(`POST /dramas/${d.id}/pass`, {}, owner),
    numbers: () => call(`GET /public/counts?ids=${d.id},${d.channel}`, null, owner),
    comment: () => call(`POST /episodes/${first}/comments`, reply, owner),
    appeal: () => appeal(world, owner, strike),
    record: () => call("GET /me/standing", null, owner),
  });
  assert.deepEqual(goes, { play: 200, numbers: 200, comment: 200, appeal: 201, record: 200 });
  await db.admin("update app.strikes set paused_until = now() where account_id = $1", [owner.id]);
  const after = await answers(stopped(mine));
  assert.deepEqual(after, { upload: 201, schedule: 200, cover: 201, drama: 201 });
});

test("a stop without an end names none, and nobody is told the day of another one", async () => {
  const mine = await struck();
  const { d, owner } = mine;
  await db.report(d.channel, "underage", { kind: "channel" });
  const no = [403, "CHANNEL_PAUSED", null];
  const all = await answers(stopped(mine));
  assert.deepEqual(all, { upload: no, schedule: no, cover: no, drama: no });
  const standing = await call("GET /me/standing", null, owner);
  assert.equal(standing.body.uploadsPerDay, 0);
});
