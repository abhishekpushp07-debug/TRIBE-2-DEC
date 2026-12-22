// VD-601: the Studio's first page. Which dramas there are, how each stands, and the one thing its creator can do next.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, openApi } from "../../../db/test/drama-api.ts";
import { only } from "../../../db/test/drama.ts";
import { KNOWN, known } from "../../../db/test/studio-lab.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("studiohome", startApi);
after(close);
const HOME = "GET /api/v1/me/studio/home";

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** @typedef {{ code: string, wait: boolean, field: string | null, episode: number | null, detail: string | null, percent: number | null, seconds_left: number | null }} Reason */
/** @typedef {{ id: string, title: string, state: string, reason: Reason | null }} Line */
/** The dramas of the home. @param {Account} as @returns {Promise<Line[]>} */
async function home(as) {
  const read = await call(HOME, { as });
  assert.equal(read.status, 200, read.text);
  return JSON.parse(read.text).dramas;
}
const NOTHING = { code: null, wait: false, episode: null, detail: null };
/** A line in the form of the answer key. @param {Line} line */
function told({ state, reason }) {
  const { code, wait, episode, detail } = reason ?? NOTHING;
  return [state, code, wait, episode, detail];
}

test("44 dramas in 22 known states: each has its state and the first open item its creator can mend; a live one has none", async () => {
  const { account, channel } = await creator(s, call);
  const key = new Map();
  for (const [name, want] of [...Object.entries(KNOWN), ...Object.entries(KNOWN)])
    key.set(await known(s, channel.id, want), [name, ...want.told]);
  const lines = await home(account);
  assert.equal(key.size, 44);
  const read = lines.map((line) => [line.id, ...told(line)]);
  const want = [...key].map(([id, [, ...answer]]) => [id, ...answer]);
  assert.deepEqual(read, want.toReversed(), "the newest first");
});

/** The one drama of a new creator, in a known state. @param {keyof typeof KNOWN} name @param {object} [more] */
async function alone(name, more) {
  const { account, channel } = await creator(s, call);
  return { account, channel, id: await known(s, channel.id, { ...KNOWN[name], ...more }) };
}
/** What the home says of a channel's only drama. @param {Account} as */
async function reason(as) {
  const line = only(await home(as));
  assert.ok(line.reason);
  return line.reason;
}
/** @param {number | null} seconds @param {number} want */
function about(seconds, want) {
  assert.ok(Math.abs(Number(seconds) - want) < 60, `${String(seconds)} is not about ${want}`);
}

test("a file with a person and no rating: the rating comes first; once it is set, the wait with its percent and the time left", async () => {
  const { account, id } = await alone("a file with a person");
  await s.seed("update app.dramas set rating = null where id = $1", [id]);
  assert.deepEqual(await reason(account), {
    code: "RATING_MISSING",
    wait: false,
    field: "drama.rating",
    episode: null,
    detail: null,
    percent: null,
    seconds_left: null,
  });
  const { body } = await call(`GET /api/v1/dramas/${id}`, { as: account });
  const rated = { as: account, match: body.revision, body: { rating: "U" } };
  assert.equal((await call(`PATCH /api/v1/dramas/${id}`, rated)).status, 200);
  const { seconds_left, ...waiting } = await reason(account);
  assert.deepEqual(waiting, {
    code: "WAITING_FOR_CHECK",
    wait: true,
    field: null,
    episode: 3,
    detail: null,
    percent: 99,
  });
  about(seconds_left, 86_400);
  const sent =
    "update app.media_assets set updated_at = now() - $2::interval where drama_id = $1 and state = 'review'";
  await s.seed(sent, [id, "23 hours"]);
  about((await reason(account)).seconds_left, 3600);
  await s.seed(sent, [id, "25 hours"]);
  assert.equal((await reason(account)).seconds_left, 0);
});

test("a file in the works says its percent, a planned drama the time until it goes out", async () => {
  const works = await alone("a file in the works");
  const file = await reason(works.account);
  assert.deepEqual([file.code, file.percent, file.seconds_left], ["CONVERTING", 40, null]);
  const planned = await alone("planned for the day after tomorrow");
  about((await reason(planned.account)).seconds_left, 2 * 86_400);
});

test("a short drama that is marked complete asks for its own episodes and no more", async () => {
  const two = { files: { 3: null, 4: null, 5: null } };
  const { account, id } = await alone("three of the free five", two);
  await s.seed("delete from app.episodes where drama_id = $1 and number > 3", [id]);
  assert.equal((await reason(account)).episode, 3);
  await s.seed("update app.dramas set completed = true where id = $1", [id]);
  assert.equal((await reason(account)).code, "FREE_FIVE_MISSING");
  await s.ready(id);
  assert.equal((await reason(account)).code, "NOT_RELEASED");
  await s.seed("update app.dramas set completed = false where id = $1", [id]);
  const { code, episode } = await reason(account);
  assert.deepEqual([code, episode], ["FREE_FIVE_MISSING", 4]);
});

test("the dramas of a channel that we stopped are held", async () => {
  const live = await alone("live");
  await s.seed("update app.channels set state = 'suspended' where id = $1", [live.channel.id]);
  assert.deepEqual(told(only(await home(live.account))), ["held", "HELD", true, null, null]);
});

test("nobody else opens a channel's home: no session, an ended one, a stranger; without a channel there is none", async () => {
  const { account, channel } = await alone("live");
  const own = `${HOME}?channel=${channel.id}`;
  assert.equal((await call(own, { as: account })).status, 200);
  const other = await creator(s, call);
  const hidden = await call(own, { as: other.account });
  const unknown = await call(`${HOME}?channel=${crypto.randomUUID()}`, { as: other.account });
  assert.deepEqual([hidden.status, unknown.status], [404, 404]);
  assert.deepEqual(await home(other.account), []);
  const nobody = await call(HOME, { as: await s.account() });
  assert.deepEqual([nobody.status, nobody.body.code], [409, "CHANNEL_REQUIRED"]);
  const wrong = await call(`${HOME}?channel=mine`, { as: account });
  assert.deepEqual(
    [wrong.status, wrong.body.issues],
    [400, [{ path: "channel", code: "invalid_format" }]],
  );
  assert.equal((await call(HOME)).status, 401);
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [account.id]);
  assert.equal((await call(HOME, { as: account })).status, 401);
});

// Last: from here on the database has rules to accept.
test("the creator rules that nobody accepted yet, and a pause after a strike", async () => {
  const { account, id } = await alone("all done, not out");
  const [first] = await s.seed(
    "insert into app.rule_editions (scope, edition, locale, body) select 'creator', 1, l, 'The rules' from unnest(array['en', 'hi']) l returning digest as id",
  );
  assert.equal((await reason(account)).code, "RULES_NOT_ACCEPTED");
  const rules = { scope: "creator", edition: 1, digest: first?.id };
  assert.equal((await call("POST /api/v1/me/rules", { as: account, body: rules })).status, 200);
  assert.equal((await reason(account)).code, "NOT_RELEASED");
  await s.seed(
    `insert into app.strikes (account_id, about, rule, day, level, by_id, ends_at, paused_until)
     values ($1, $2, 'violence', current_date, 'strike', $1, now() + interval '90 days', now() + interval '7 days')`,
    [account.id, id],
  );
  const paused = await reason(account);
  assert.deepEqual([paused.code, paused.wait], ["PAUSED", true]);
  about(paused.seconds_left, 7 * 86_400);
  await s.seed("update app.dramas set genres = '{}' where id = $1", [id]);
  assert.equal((await reason(account)).code, "GENRE_MISSING", "a pause hides nothing to mend");
});
