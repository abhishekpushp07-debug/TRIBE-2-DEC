// VD-518, VD-519: one inbox entry per event, none from blocked people, and releases told from one row for everyone.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { at, items, stage, word } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Named} Named */
/** @typedef {import("./social-world.ts").Json} Json */
/** @type {Named} */
let creator;
/** @type {import("./social-world.ts").Drama} */
let drama;
let ep = "";
/** @type {import("./social-world.ts").World} */
let w;

before(async () => {
  ({ w, creator, drama, ep } = await stage("socinbox", "app.inbox"));
});
after(async () => {
  await w.close();
});

/** @param {Named} me */
const inbox = async (me) => (await w.call("GET /api/v1/me/inbox", me)).body;
/** @param {Json} body */
const kinds = (body) => items(body).map((x) => at(x, "kind"));
/** @param {Named} me @param {string} text @param {string} [parent] */
async function say(me, text, parent) {
  const body = { id: randomUUID(), text, parent_id: parent };
  const sent = await w.call(`POST /api/v1/episodes/${ep}/comments`, me, body);
  assert.equal(sent.status, 200, sent.text);
  return body.id;
}

test("a reply, a mention and a heart are one entry each, however often they are sent or edited", async () => {
  const [me, friend] = [await w.named(), await w.named()];
  const mine = await say(me, "What a scene");
  const reply = await say(friend, `@${me.handle} yes! @${me.handle.toUpperCase()} yes`, mine);
  for (const text of ["yes, it was", `yes @${me.handle}`, `yes, truly @${me.handle}`])
    await w.call(`PATCH /api/v1/me/comments/${reply}`, friend, { text });
  const again = { id: reply, text: "yes", parent_id: mine };
  await w.call(`POST /api/v1/episodes/${ep}/comments`, friend, again);
  await say(friend, `Ask @${me.handle}, mail a@${me.handle}.example or @${friend.handle}`);
  for (const verb of ["PUT", "DELETE", "PUT"])
    await w.call(`${verb} /api/v1/creator/comments/${mine}/heart`, creator);
  const box = await inbox(me);
  assert.deepEqual(kinds(box), ["heart", "mention", "reply"], "newest first, one each");
  assert.equal(at(box, "unread"), 3);
  assert.partialDeepStrictEqual(items(box)[2], {
    comment_id: reply,
    episode_id: ep,
    by: `Viewer ${friend.handle}`,
    text: `yes, truly @${me.handle}`,
    new: true,
  });
  assert.deepEqual(kinds(await inbox(friend)), [], "nobody tells himself");
  assert.ok(!JSON.stringify(box).includes(friend.id));
});

test("the bell opens the exact reply, also far down, and nothing that is not shown", async () => {
  const [me, friend] = [await w.named(), await w.named()];
  const mine = await say(me, "Which song is this?");
  const reply = await say(friend, "It is the title track", mine);
  const open = `GET /api/v1/public/comments/${reply}`;
  assert.partialDeepStrictEqual((await w.call(open)).body, {
    episode_id: ep,
    drama_id: drama.id,
    comment: { id: mine, text: "Which song is this?" },
    reply: { id: reply, text: "It is the title track", by: { handle: friend.handle } },
  });
  const above = await w.call(`GET /api/v1/public/comments/${mine}`);
  assert.partialDeepStrictEqual(above.body, { comment: { id: mine }, reply: null });
  assert.ok(!above.text.includes(me.id));
  await w.call(`PUT /api/v1/creator/comments/${reply}/hide`, creator);
  assert.equal((await w.call(open)).status, 404);
  assert.equal((await w.call(`GET /api/v1/public/comments/${randomUUID()}`)).status, 404);
});

test("no more than five people hear of one comment", async () => {
  const crowd = [];
  while (crowd.length < 7) crowd.push(await w.named());
  const id = await say(await w.named(), crowd.map((x) => `@${x.handle}`).join(" "));
  assert.equal(await w.count("select count(*) n from app.inbox where comment_id = $1", [id]), 5);
});

test("nothing comes from a blocked person, in either direction, and he sees no sign of it", async () => {
  const [me, pest] = [await w.named(), await w.named()];
  const mine = await say(me, "Peaceful evening");
  const early = await say(pest, `Hello @${me.handle}`);
  assert.deepEqual(kinds(await inbox(me)), ["mention"]);
  assert.equal((await w.call(`PUT /api/v1/me/comments/${early}/block`, me)).status, 200);
  assert.deepEqual(kinds(await inbox(me)), [], "what came before the block goes too");
  assert.equal(at(await inbox(me), "unread"), 0);
  const hidden = async (/** @type {Named} */ who) =>
    at((await w.call(`GET /api/v1/me/comments?episode=${ep}`, who)).body, "blocked");
  assert.deepEqual(await hidden(me), [early], "my phone leaves his comments out");
  assert.deepEqual(await hidden(pest), []);
  await say(pest, `Hello again @${me.handle}`);
  await say(pest, "Answer me", mine);
  await say(me, `No @${pest.handle}`);
  assert.deepEqual(kinds(await inbox(me)), []);
  assert.deepEqual(kinds(await inbox(pest)), [], "nor does the blocker's word reach him");
});

test("a held comment tells people only once it is let through, and a removed one takes its entry away", async () => {
  const [me, friend] = [await w.named(), await w.named()];
  const id = await say(friend, `@${me.handle} watch it on films-hub.xyz`);
  assert.deepEqual(kinds(await inbox(me)), []);
  await w.call(`DELETE /api/v1/creator/comments/${id}/hide`, creator);
  assert.deepEqual(kinds(await inbox(me)), ["mention"]);
  await w.call(`PUT /api/v1/creator/comments/${id}/hide`, creator);
  assert.deepEqual(kinds(await inbox(me)), []);
  await w.call(`DELETE /api/v1/creator/comments/${id}/hide`, creator);
  await w.call(`DELETE /api/v1/me/comments/${id}`, friend);
  const box = await inbox(me);
  assert.deepEqual(kinds(box), []);
  assert.equal(at(box, "unread"), 0);
});

test("strikes and decisions arrive from the platform, the inbox is read once, and it is closed to others", async () => {
  const [me, other] = [await w.named(), await w.named()];
  const add =
    "insert into app.inbox (account_id, kind, event_key, note) values ($1, 'strike', 'strike:1', 'music') on conflict do nothing";
  await w.work((c) => c.query(add, [me.id]));
  await w.work((c) => c.query(add, [me.id]));
  assert.partialDeepStrictEqual(items(await inbox(me)), [
    { kind: "strike", note: "music", new: true },
  ]);
  assert.equal((await w.call("PUT /api/v1/me/inbox/seen", me)).status, 200);
  assert.partialDeepStrictEqual(await inbox(me), { unread: 0, items: [{ new: false }] });
  await assert.rejects(w.as(me, add, [me.id]), { code: "42501" });
  assert.deepEqual(await w.as(other, "select 1 from app.inbox where account_id = $1", [me.id]), []);
  assert.deepEqual(items(await inbox(other)), []);
  for (const path of ["GET /api/v1/me/inbox", "PUT /api/v1/me/inbox/seen", "GET /api/v1/me/alerts"])
    assert.equal((await w.call(path)).status, 401);
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  assert.equal(at((await w.call("GET /api/v1/me/inbox", me)).body, "code"), "SESSION_EXPIRED");
});

/** @param {Named} me */
const alerts = async (me) => items((await w.call("GET /api/v1/me/alerts", me)).body);
/** Releases the next episodes of a drama. @param {{ id: string }} of @param {number} from @param {number} to */
const release = (of, from, to) =>
  w.admin.query(
    `insert into app.episodes (drama_id, owner_id, number, state, published_at)
     select $1, $2, n, 'published', now() from generate_series($3::int, $4::int) n`,
    [of.id, creator.id, from, to],
  );

test("a release is one row for all followers: told once, grouped, never twice, never while hidden", async () => {
  const [me, stranger, late] = [await w.named(), await w.named(), await w.named()];
  const story = await w.drama(creator, 5);
  await w.call(`PUT /api/v1/me/dramas/${story.id}/follow`, me);
  await w.call(`PUT /api/v1/me/channels/${story.channel}/follow`, me);
  const before = await w.count("select count(*) n from app.releases");
  await release(story, 6, 8);
  assert.equal(await w.count("select count(*) n from app.releases"), before + 3);
  assert.equal(await w.count("select count(*) n from app.inbox where account_id = $1", [me.id]), 0);
  await w.call(`PUT /api/v1/me/dramas/${story.id}/follow`, late);
  const told = await alerts(me);
  assert.equal(told.length, 1, "drama and channel followed: told once");
  assert.partialDeepStrictEqual(told[0], {
    drama_id: story.id,
    title: "Secret title",
    first: 6,
    last: 8,
    count: 3,
    new: true,
  });
  assert.deepEqual(await alerts(stranger), []);
  assert.deepEqual(await alerts(late), [], "what came out before the follow is no news");
  const six = word(told[0] ?? null, "episode_id");
  const set = (/** @type {string} */ sql) =>
    w.admin.query(`update app.episodes set ${sql} where id = $1`, [six]);
  await set("held = true");
  assert.partialDeepStrictEqual(await alerts(me), [{ first: 7, count: 2 }]);
  await set("held = false");
  assert.equal(
    await w.count("select count(*) n from app.releases where episode_id = $1", [six]),
    1,
  );
});

test("episodes that come out while a drama is held are news once it is back, the others never again", async () => {
  const [me, story] = [await w.named(), await w.drama(creator, 5)];
  await w.call(`PUT /api/v1/me/dramas/${story.id}/follow`, me);
  await release(story, 6, 6);
  const told = () => w.count("select count(*) n from app.releases where drama_id = $1", [story.id]);
  const hold = (/** @type {boolean} */ on) =>
    w.admin.query("update app.dramas set held = $2 where id = $1", [story.id, on]);
  await hold(true);
  assert.deepEqual(await alerts(me), []);
  await release(story, 7, 7);
  assert.equal(await told(), 6, "no news while held");
  await hold(false);
  assert.equal(await told(), 7);
  assert.partialDeepStrictEqual(await alerts(me), [{ last: 7 }]);
});

test("the bell: the choice for a drama beats the choice for its channel, in all nine mixes", async () => {
  const story = await w.drama(creator, 5);
  /** @type {{ me: Named, told: boolean, mix: string }[]} */
  const mixes = [];
  for (const channel of ["all", "some", "none"]) {
    for (const own of ["all", "some", "none"]) {
      const me = await w.named();
      await w.call(`PUT /api/v1/me/channels/${story.channel}/follow`, me, { alerts: channel });
      await w.call(`PUT /api/v1/me/dramas/${story.id}/follow`, me, { alerts: own });
      mixes.push({ me, told: own !== "none", mix: `${channel}/${own}` });
    }
  }
  await release(story, 6, 6);
  for (const { me, told, mix } of mixes) assert.equal((await alerts(me)).length, told ? 1 : 0, mix);
});
