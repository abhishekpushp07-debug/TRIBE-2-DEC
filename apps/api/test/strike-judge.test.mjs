// VD-708.02: a machine holds what it finds and asks a person once. Only a person gives a strike or ends a channel.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("judge");
after(close);

const FILES = `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
  select $2, $1, $3, 'episode', 1, '{x}', 'm/' || gen_random_uuid(), 'ready', encode(sha256(($1::uuid::text || n)::bytea), 'hex'), replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{}'
    from generate_series(1, 20) n returning id, sha256`;
/** The word of the machine about one file, as the worker writes it. @param {string} verdict */
const word = (verdict) => ({
  verdict,
  judge: "model 1",
  policy: "2026-12-22",
  worst: 0.99,
  frames: [{ ms: 1000, score: 0.99 }],
});

test("twenty blocked uploads of one channel: twenty held, no strike, one line in the reviewer's list", async () => {
  const [{ d, owner }, reviewer] = [await owned(db), await db.staff("reviewer")];
  const files = await db.admin(FILES, [d.id, owner.id, d.episodes[5]]);
  for (const f of files)
    await db.worker("select app.judge_media($1, $2, $3)", [f.id, f.sha256, word("block")]);
  const held =
    "select id from app.media_assets where owner_id = $1 and state = 'review' and reason = 'SAFETY_BLOCKED'";
  assert.equal((await db.admin(held, [owner.id])).length, 20);
  assert.deepEqual(await db.admin("select from app.strikes"), []);
  const list = rowsOf((await call("GET /staff/cases", null, reviewer)).body.items);
  assert.deepEqual(
    list.map((c) => [c.kind, c.targetId, c.category]),
    [["channel", d.channel, "nudity"]],
  );
  const file = await call(`GET /staff/cases/${String(list[0]?.id)}`, null, reviewer);
  assert.deepEqual(
    rowsOf(file.body.blocked)
      .map((b) => b.media)
      .sort(),
    files.map((f) => f.id).sort(),
    "and the case names the files",
  );
  const [line] = await db.admin("select held from app.channels where id = $1", [d.channel]);
  assert.equal(line?.held, false, "the channel itself plays on");
});

test("what a person passed, and what the machine is not sure of, opens no case about a channel", async () => {
  const [{ d, owner }, staff] = [await owned(db), await db.staff("reviewer")];
  const [unsure, passed] = await db.admin(FILES, [d.id, owner.id, d.episodes[5]]);
  await db.worker("select app.judge_media($1, $2, $3)", [
    unsure?.id,
    unsure?.sha256,
    word("review"),
  ]);
  await db.worker("select app.judge_media($1, $2, $3)", [passed?.id, passed?.sha256, word("pass")]);
  await db.worker("select app.decide_media($1, $2, 'block', $3)", [
    unsure?.id,
    unsure?.sha256,
    staff.id,
  ]);
  assert.deepEqual(await db.admin("select from app.cases where target_id = $1", [d.channel]), []);
});

test("the tables refuse a strike and the end of a channel without a person", async () => {
  const [d, staff] = [await db.drama(), await db.staff("senior")];
  const c = await db.report(d.channel, "spam", { kind: "channel" });
  const strike = `insert into app.strikes (account_id, about, rule, day, level, by_id, ends_at)
    values ($1, $2, 'spam', current_date, 'strike', $3, now() + interval '90 days')`;
  await assert.rejects(db.admin(strike, [d.owner, d.id, null]), { code: "23502" });
  const end = `insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id)
    values ($1, $2, $3, 'removal', 'match', 'channel_end', $4, $5)`;
  for (const [kind, id] of [
    ["channel", d.channel],
    ["account", d.owner],
  ])
    await assert.rejects(db.admin(end, [kind, id, d.owner, c.id, null]), { code: "23514" }, kind);
  await db.admin(strike, [d.owner, d.id, staff.id]);
  await db.admin(end, ["channel", d.channel, d.owner, c.id, staff.id]);
});
