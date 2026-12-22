// VD-110, VD-115, VD-116 (plan 07): release, schedule, hide and show, for a drama and for a range of its episodes.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only } from "../../../db/test/drama.ts";
import { creator, draft, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("moves", startApi);
after(close);
const { account: as } = await creator(s, call);

/** A drama with `count` slots, all with a finished video. @param {number} count */
async function drama(count) {
  const { id } = await draft(call, as, count);
  await s.ready(id);
  return `/api/v1/dramas/${id}`;
}
/** @param {string} route @param {object} [body] */
const move = (route, body) => call(`POST ${route}`, { as, key: key(), ...(body && { body }) });
const soon = () => new Date(Date.now() + 3_600_000).toISOString();

const STATES = ["draft", "scheduled", "published", "hidden", "removed"];
/** Each move, the states it starts from and where it ends. */
const MOVES = {
  release: { from: ["draft", "scheduled"], to: "published" },
  schedule: { from: ["draft", "scheduled"], to: "scheduled" },
  unschedule: { from: ["scheduled"], to: "draft" },
  hide: { from: ["published"], to: "hidden" },
  show: { from: ["hidden"], to: "published" },
};

/** Sets a state no move would reach, past every trigger. @param {string} table @param {string} id @param {string} state */
async function put(table, id, state) {
  await s.seed("set session_replication_role = replica");
  await s.seed(
    `update app.${table} set state = $2, release_at = now() + interval '1 day',
      published_at = case when $2 in ('published', 'hidden') then now() end where id = $1`,
    [id, state],
  );
  await s.seed("set session_replication_role = origin");
}

const CASES = Object.entries(MOVES).flatMap(([name, { from, to }]) =>
  STATES.map((state) => ({ name, state, to, allowed: from.includes(state) })),
);
/** One case on one row: the answer, and the state the row is in afterwards. @param {string} table @param {string[]} target @param {typeof CASES[number]} one */
async function attempt(table, [route = "", row = ""], { name, state }) {
  await put(table, row, state);
  const timed = { schedule: { release_at: soon() }, unschedule: { release_at: null } };
  const time = Object.entries(timed).find(([move]) => move === name)?.[1];
  const range = table === "episodes" ? { from: 1 } : {};
  const answer = await move(`${route}/${name.replace("un", "")}`, { ...range, ...time });
  const now = only(await s.seed(`select state from app.${table} where id = $1`, [row])).state;
  return [answer.status === 200 ? 200 : answer.body.code, now];
}

test("VD-115 every move from every state, for a drama and for an episode", async () => {
  const base = await drama(1);
  const id = base.split("/").at(-1) ?? "";
  const episode = only(await s.seed("select id from app.episodes where drama_id = $1", [id])).id;
  const targets = { episodes: [`${base}/episodes`, episode], dramas: [base, id] };
  for (const [table, target] of Object.entries(targets))
    for (const one of CASES) {
      const code = one.state === "removed" ? "REMOVED_BY_PLATFORM" : "MOVE_REFUSED";
      const expected = one.allowed ? [200, one.to] : [code, one.state];
      const note = `${table} ${one.name} from ${one.state}`;
      assert.deepEqual(await attempt(table, target, one), expected, note);
    }
  await put("dramas", id, "removed");
  await put("episodes", episode, "draft");
  const closed = await move(`${base}/episodes/release`, { from: 1 });
  assert.equal(closed.body.code, "REMOVED_BY_PLATFORM", "nothing moves inside a removed drama");
});

test("VD-110 a release names every missing detail in one answer and changes nothing", async () => {
  const body = { title: "Bare", language: "hi" };
  const { id } = (await call("POST /api/v1/dramas", { as, key: key(), body })).body;
  for (const send of [undefined, { release_at: soon() }]) {
    const answer = await move(`/api/v1/dramas/${id}/${send ? "schedule" : "release"}`, send);
    assert.deepEqual([answer.status, answer.body.code], [409, "DETAILS_MISSING"]);
    assert.deepEqual(answer.body.issues, [
      { path: "genres", code: "missing" },
      { path: "rating", code: "missing" },
      { path: "ai_made", code: "missing" },
    ]);
  }
  const rated = { genres: ["crime"], rating: "UA16", ai_made: false };
  await call(`PATCH /api/v1/dramas/${id}`, { as, match: 1, body: rated });
  const last = await move(`/api/v1/dramas/${id}/release`);
  assert.deepEqual(last.body.issues, [{ path: "descriptors", code: "missing" }]);
  await call(`PATCH /api/v1/dramas/${id}`, { as, match: 2, body: { descriptors: ["violence"] } });
  assert.equal((await move(`/api/v1/dramas/${id}/release`)).status, 200);
  const emptied = await call(`PATCH /api/v1/dramas/${id}`, { as, match: 4, body: { genres: [] } });
  assert.deepEqual([emptied.status, emptied.body.code], [409, "DETAILS_MISSING"]);
});

test("VD-116 episode 6 waits for the first five; a whole range goes out in one call", async () => {
  const base = await drama(12);
  assert.equal((await move(`${base}/episodes/release`, { from: 1, to: 4 })).status, 200);
  const early = await move(`${base}/episodes/release`, { from: 6 });
  assert.deepEqual([early.status, early.body.code], [409, "FREE_EPISODES_FIRST"]);
  assert.equal((await move(`${base}/episodes/release`, { from: 5 })).status, 200);
  const rest = await move(`${base}/episodes/release`, { from: 6, to: 12 });
  assert.equal(rest.status, 200, rest.text);
  assert.deepEqual(
    rest.body.episodes.map((e) => [e.number, e.state]),
    [6, 7, 8, 9, 10, 11, 12].map((n) => [n, "published"]),
  );
  const whole = await drama(8);
  assert.equal((await move(`${whole}/episodes/release`, { from: 1, to: 8 })).status, 200);
});

test("VD-115 a range moves whole or not at all, and the answer names what stopped it", async () => {
  const { id } = await draft(call, as, 5);
  const base = `/api/v1/dramas/${id}`;
  await s.ready(id);
  await s.seed("update app.episodes set media_id = null where drama_id = $1 and number in (2, 4)", [
    id,
  ]);
  const waiting = await move(`${base}/episodes/release`, { from: 1, to: 5 });
  assert.deepEqual([waiting.status, waiting.body.code], [409, "VIDEO_NOT_READY"]);
  assert.deepEqual(
    waiting.body.issues.map((i) => i.path),
    ["episodes.2", "episodes.4"],
  );
  assert.equal((await move(`${base}/episodes/release`, { from: 1 })).status, 200);
  const mixed = await move(`${base}/episodes/hide`, { from: 1, to: 3 });
  assert.deepEqual([mixed.status, mixed.body.code], [409, "MOVE_REFUSED"]);
  assert.deepEqual(mixed.body.issues, [
    { path: "episodes.2", code: "draft" },
    { path: "episodes.3", code: "draft" },
  ]);
  assert.equal((await move(`${base}/episodes/hide`, { from: 90, to: 99 })).status, 404);
  assert.equal((await move(`${base}/episodes/hide`, { from: 3, to: 1 })).status, 400);
});

test("VD-115 the same key releases once, and the release time must lie ahead", async () => {
  const base = await drama(1);
  const send = { as, key: key() };
  const [one, two] = [
    await call(`POST ${base}/release`, send),
    await call(`POST ${base}/release`, send),
  ];
  assert.deepEqual([one.status, two.status], [200, 200]);
  assert.equal(one.text, two.text);
  for (const release_at of [new Date(Date.now() - 60_000).toISOString(), "tomorrow"]) {
    const answer = await move(`${base}/episodes/schedule`, { from: 1, release_at });
    assert.deepEqual([answer.status, answer.body.code], [400, "VALIDATION_FAILED"], release_at);
  }
});

test("VD-115 a scheduled episode shows its owner what it waits for", async () => {
  const { id } = await draft(call, as, 6);
  const base = `/api/v1/dramas/${id}`;
  const planned = await move(`${base}/episodes/schedule`, { from: 1, to: 6, release_at: soon() });
  assert.deepEqual(
    new Set(planned.body.episodes.map((e) => e.waiting)),
    new Set(["VIDEO_NOT_READY"]),
  );
  await s.ready(id);
  const list = (await call(`GET ${base}/episodes`, { as })).body.episodes;
  assert.deepEqual(
    list.map((e) => e.waiting),
    [null, null, null, null, null, "FREE_EPISODES_FIRST"],
  );
  const late =
    "update app.episodes set release_at = now() - interval '11 minutes' where drama_id = $1";
  await s.seed(late, [id]);
  const missed = (await call(`GET ${base}/episodes`, { as })).body.episodes;
  assert.deepEqual(new Set(missed.map((e) => e.waiting)), new Set(["RELEASE_MISSED"]));
});
