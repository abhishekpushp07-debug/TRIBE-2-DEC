// VD-703.07: five kinds of restriction by five actions of one creator; only the named action is refused.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { edgeEnv } from "../../../db/test/edge-lab.ts";
import { served } from "../../../db/test/safety-api.ts";
import { named, owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, api, call, close } = await served("holdsacts", {
  ...(await edgeEnv("cloudfront")),
  RATE_LIMIT_PER_MIN: "100000",
});
after(close);

const UPLOAD =
  "insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key) values ($1, $2, $3, 'episode', 1, '{x}', 'm/' || gen_random_uuid())";
/** @param {{ code?: string }} e */
const refusedAs = (e) =>
  ({ TS008: 403, 42501: 403 })[String(e.code)] ?? `unknown ${String(e.code)}`;
/** The five actions of one creator, each with the answer it gets: 200, 201 or the refusal.
 * @param {Awaited<ReturnType<typeof owned>>} mine @param {string} elsewhere */
async function tries({ d, owner }, elsewhere) {
  const [first] = d.episodes;
  const change = await fetch(`${api.url}/api/v1/me/channel`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${owner.token}`,
      "content-type": "application/json",
      "if-match": '"1"',
    },
    body: JSON.stringify({ name: "New name" }),
  });
  return {
    play: (await call(`GET /public/dramas/${d.id}`)).status,
    upload: await db.as(owner.id, UPLOAD, [owner.id, d.id, first]).then(() => 200, refusedAs),
    release: (await call(`POST /dramas/${d.id}/episodes/release`, { from: 6 }, owner)).status,
    comment: (
      await call(`POST /episodes/${elsewhere}/comments`, { id: randomUUID(), text: "Nice" }, owner)
    ).status,
    change: change.status,
  };
}
/** A creator whose sixth episode waits, and an act stopped by a reviewer's decision on the channel.
 * @param {string | null} act */
async function stopped(act) {
  const [mine, reviewer] = [await owned(db, 5), await db.staff("reviewer")];
  await named(db, mine.d);
  const play = act === null;
  const c = await db.report(play ? mine.d.id : mine.d.channel, "spam", {
    kind: play ? "drama" : "channel",
  });
  await call(`POST /staff/cases/${String(c.id)}/claim`, { version: 1 }, reviewer);
  const only = play ? {} : { only: { kind: "acts", acts: [act] } };
  const body = { version: 2, decision: "remove", ...only };
  assert.equal(
    (await call(`POST /staff/cases/${String(c.id)}/decide`, body, reviewer)).status,
    200,
    String(act),
  );
  return { mine, caseId: String(c.id) };
}

test("play, upload, release, comments or account changes: each restriction stops the action it names and no other", async () => {
  const elsewhere = String((await db.drama()).episodes[0]);
  const free = { play: 200, upload: 200, release: 200, comment: 200, change: 200 };
  assert.deepEqual(await tries(await stopped("upload").then((s) => s.mine), elsewhere), {
    ...free,
    upload: 403,
  });
  assert.deepEqual(await tries(await stopped("release").then((s) => s.mine), elsewhere), {
    ...free,
    release: 403,
  });
  assert.deepEqual(await tries(await stopped("comment").then((s) => s.mine), elsewhere), {
    ...free,
    comment: 403,
  });
  assert.deepEqual(await tries(await stopped("change").then((s) => s.mine), elsewhere), {
    ...free,
    change: 403,
  });
  assert.deepEqual(await tries((await stopped(null)).mine, elsewhere), { ...free, play: 410 });
});

test("a frozen account can neither release nor delete, and its public dramas still play", async () => {
  const mine = await owned(db, 5);
  const { d, owner } = mine;
  await named(db, d);
  await db.report(d.channel, "underage", { kind: "channel" });
  const elsewhere = String((await db.drama()).episodes[0]);
  const all = await tries(mine, elsewhere);
  assert.deepEqual(all, { play: 200, upload: 403, release: 403, comment: 403, change: 403 });
  assert.equal(
    (await call("POST /me/deletion", { confirm: true }, owner)).status,
    403,
    "the account",
  );
  const [other] = await db.admin(
    "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'Draft', 'hi') returning id, revision",
    [d.channel, owner.id],
  );
  const gone = await fetch(`${api.url}/api/v1/dramas/${String(other?.id)}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${owner.token}`, "if-match": `"${String(other?.revision)}"` },
  });
  assert.equal(gone.status, 403, "a draft");
  const page = await call(`GET /public/dramas/${d.id}`);
  assert.equal(page.status, 200);
  assert.match(JSON.stringify(page.body.episodes), /"play":\{/, "free episodes keep their address");
});

test("the creator reads which act stopped and by which rule, in both languages", async () => {
  const { mine } = await stopped("comment");
  const [notice] = rowsOf((await call("GET /me/notices", null, mine.owner)).body.items);
  assert.match(JSON.stringify(notice?.en), /you cannot comment for now\. Reason: spam/);
  assert.match(JSON.stringify(notice?.hi), /अभी आप टिप्पणी नहीं कर सकते/);
});
