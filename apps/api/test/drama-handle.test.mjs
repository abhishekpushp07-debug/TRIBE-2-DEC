// VD-107 (plan 07): a handle has one owner for life. Two people at once, an old handle, a program killed in the middle of a
// rename, letter case and @, names nobody may have, and the question whether a handle is free.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { only, outcome } from "../../../db/test/drama.ts";
import { caller, creator, freshHandle as fresh, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("handle", startApi);
after(close);

const MINE = "/api/v1/me/channel";
const PUBLIC = "/api/v1/public/channels";
const LIMITS = { RATE_LIMIT_IP_PER_MIN: "1000000", RATE_LIMIT_PER_MIN: "100000" };
const another = () => startApi({ DATABASE_URL: s.url, ...LIMITS });
/** @typedef {import("../../../db/test/drama-api.ts").Answer} Answer */
/** @typedef {import("../../../db/test/drama.ts").Account} Account */
/** Answers counted by status and code. @param {readonly Answer[]} answers */
function tally(answers) {
  /** @type {Record<string, number>} */
  const seen = {};
  for (const { status, body } of answers) {
    const word = status < 300 ? String(status) : `${status} ${body.code}`;
    seen[word] = (seen[word] ?? 0) + 1;
  }
  return seen;
}
/** @param {typeof call} door @param {Account} as @param {string} handle */
const claim = (door, as, handle) =>
  door(`POST ${MINE}`, { as, key: key(), body: { handle, name: "Rang Manch" } });
/** Channels whose number of current handles is not 1. */
const broken = () =>
  s.seed(
    `select c.id from app.channels c left join app.handles h on h.channel_id = c.id and h.current
     group by c.id having count(h.handle) <> 1`,
  );
/** The current handle and the revision of each channel. @param {string[]} ids */
const stand = (ids) =>
  s.seed(
    `select c.id, h.handle, c.revision from app.channels c join app.handles h on h.channel_id = c.id and h.current
     where c.id = any ($1) order by c.id`,
    [ids],
  );

test("VD-107.01 100 rounds of two claims through two API processes: 100 winners, 100 losers, no channel without a handle", async (t) => {
  const second = await another();
  t.after(second.stop);
  const doors = [call, caller(second.url)];
  const answers = [];
  for (let round = 0; round < 100; round += 1) {
    const [handle, pair] = [fresh(), [await s.account(), await s.account()]];
    const both = await Promise.all(pair.map((as, i) => claim(doors[i] ?? call, as, handle)));
    assert.deepEqual(tally(both), { 201: 1, "409 HANDLE_TAKEN": 1 }, `round ${round}`);
    answers.push(...both);
  }
  assert.deepEqual(tally(answers), { 201: 100, "409 HANDLE_TAKEN": 100 });
  assert.equal((await s.seed("select from app.channels")).length, 100);
  assert.deepEqual(await broken(), []);
});

test("VD-107.02 rangmanch becomes rangstage: the old link leads home, and a second account gets it neither by the API nor by SQL", async () => {
  const { account: as, channel } = await creator(s, call);
  for (const [i, handle] of ["rangmanch", "rangstage"].entries())
    assert.equal((await call(`PATCH ${MINE}`, { as, match: i + 1, body: { handle } })).status, 200);
  const old = await call(`GET ${PUBLIC}/rangmanch`);
  assert.deepEqual([old.status, old.body.id, old.body.handle], [200, channel.id, "rangstage"]);
  const thief = await creator(s, call);
  const asked = await call(`PATCH ${MINE}`, {
    as: thief.account,
    match: 1,
    body: { handle: "rangmanch" },
  });
  assert.deepEqual([asked.status, asked.body.code], [409, "HANDLE_TAKEN"]);
  const id = [thief.channel.id];
  // Without a current handle of his own, only the old owner's right is in the way.
  const own = "update app.handles set current = $2 where channel_id = $1";
  await s.as(thief.account, own, [...id, false]);
  const his = "where handle = 'rangmanch'";
  /** @type {[string, unknown[], string | number][]} */
  const tries = [
    ["insert into app.handles (handle, channel_id) values ('rangmanch', $1)", id, "23505"],
    [`update app.handles set current = true ${his} returning handle`, [], 0],
    [`update app.handles set channel_id = $1 ${his}`, id, "42501"],
    [`delete from app.handles ${his}`, [], "42501"],
  ];
  for (const [sql, values, want] of tries)
    assert.equal(await outcome(s.as(thief.account, sql, values)), want, sql);
  assert.equal((await call(`GET ${PUBLIC}/rangmanch`)).body.id, channel.id);
  await s.as(thief.account, own, [...id, true]);
});

test("VD-107.03 50 renames killed between the two writes leave the old handle and the revision", async (t) => {
  const doors = Array.from({ length: 5 }, another);
  const apis = await Promise.all(doors);
  t.after(() => Promise.all(apis.map((api) => api.stop())));
  const crew = () => Promise.all(Array.from({ length: 10 }, () => creator(s, call)));
  const crews = await Promise.all(apis.map(crew));
  const ids = crews.flat().map(({ channel }) => channel.id);
  const before = await stand(ids);
  // The second write of each rename waits here, so all fifty stand between the two when their program dies.
  await s.seed(`create function app.test_wait() returns trigger language plpgsql as
    $$ begin perform pg_advisory_xact_lock(107); return new; end $$`);
  await s.seed(
    "create trigger test_wait before insert on app.handles for each row execute function app.test_wait()",
  );
  await s.seed("select pg_advisory_lock(107)");
  const waiting = "select pid from pg_locks where locktype = 'advisory' and not granted";
  for (const [i, api] of apis.entries()) {
    const rename = caller(api.url);
    const sent = (crews[i] ?? []).map(({ account: as }) =>
      rename(`PATCH ${MINE}`, { as, match: 1, body: { handle: fresh() } }),
    );
    const ended = Promise.allSettled(sent);
    while ((await s.seed(waiting)).length < 10) await new Promise((ok) => setTimeout(ok, 5));
    api.proc.kill("SIGKILL");
    for (const { status } of await ended) assert.equal(status, "rejected", "no answer came");
    while ((await s.seed(waiting)).length > 0) await new Promise((ok) => setTimeout(ok, 20));
  }
  await s.seed("select pg_advisory_unlock(107)");
  await s.seed("drop trigger test_wait on app.handles");
  assert.equal(before.length, 50);
  assert.deepEqual(await stand(ids), before);
  assert.deepEqual(await broken(), []);
});

test("VD-107.03 100 races of two renames: one current handle each time, and the loser changes nothing", async () => {
  const racers = await Promise.all(Array.from({ length: 20 }, () => creator(s, call)));
  for (let round = 1; round <= 5; round += 1) {
    await Promise.all(
      racers.map(async ({ account: as, channel }) => {
        const wanted = [fresh(), fresh()];
        const both = await Promise.all(
          wanted.map((handle) => call(`PATCH ${MINE}`, { as, match: round, body: { handle } })),
        );
        assert.deepEqual(tally(both), { 200: 1, "412 REVISION_CHANGED": 1 });
        const won = both.find((a) => a.status === 200)?.body.handle;
        const now = only(await stand([channel.id]));
        assert.deepEqual([now.handle, now.revision], [won, round + 1]);
        const lost = wanted.filter((handle) => handle !== won);
        const kept = "select from app.handles where handle = any ($1)";
        assert.equal((await s.seed(kept, [lost])).length, 0, "the loser's handle is still free");
      }),
    );
  }
  assert.deepEqual(await broken(), []);
});

test("VD-107.04 RangManch, @rangmanch and rangmanch are one handle, and /@RangManch finds its channel", async () => {
  const three = await Promise.all(["", "", ""].map(() => s.account()));
  const spelt = ["RangKalakar", "@rangkalakar", "rangkalakar"];
  const answers = await Promise.all(three.map((as, i) => claim(call, as, spelt[i] ?? "")));
  assert.deepEqual(tally(answers), { 201: 1, "409 HANDLE_TAKEN": 2 });
  const made = only(answers.filter((a) => a.status === 201)).body;
  assert.equal(made.handle, "rangkalakar");
  const plain = await call(`GET ${PUBLIC}/rangkalakar`);
  assert.deepEqual([plain.status, plain.body.id], [200, made.id]);
  for (const path of ["@RangKalakar", "%40RangKalakar", "@rangkalakar", "RANGKALAKAR"])
    assert.equal((await call(`GET ${PUBLIC}/${path}`)).text, plain.text, path);
  const twice = await claim(call, await s.account(), "@@rangkalakar2");
  assert.deepEqual([twice.status, twice.body.code], [400, "VALIDATION_FAILED"]);
  assert.equal((await call(`GET ${PUBLIC}/@@rangkalakar`)).status, 404);
});

const RESERVED =
  "tribe admin administrator official support moderator staff aadhaar government govt hdfc icici npci pmo rbi sbi uidai upi " +
  "about account accounts api app billing channel contact copyright drama episode explore feed grievance help home legal " +
  "login logout news null password payments press privacy public root safety search security settings signin signup system " +
  "team terms undefined www certin incometax police";

test("VD-107.05 60 reserved names with digits and underscores: 60 refusals by the API and 60 as its login", async () => {
  const tails = ["1", "_24", "_", "2026"];
  const names = RESERVED.split(" ").map((word, i) => word + (tails[i % tails.length] ?? ""));
  names.push("tribe_help", "rbi_official", "admin1");
  assert.ok(new Set(names).size >= 60, `${new Set(names).size} names`);
  const [as, { account, channel }] = [await s.account(), await creator(s, call)];
  const answers = [];
  for (const name of names) answers.push(await claim(call, as, name));
  assert.deepEqual(tally(answers), { "409 HANDLE_TAKEN": names.length });
  const add = "insert into app.handles (handle, channel_id) values ($1, $2)";
  for (const name of names)
    assert.equal(await outcome(s.as(account, add, [name, channel.id])), "23514", name);
  assert.equal(
    (await s.seed("select from app.channels where owner_id = $1", [as.id])).length,
    0,
    "a refused name makes no channel",
  );
});

/** @param {Account | undefined} as @param {string} handle */
const ask = (as, handle) => call(`GET /api/v1/handles/${handle}`, { as });

test("VD-107.08 the question is answered available, unavailable or invalid, and never says why or who", async () => {
  const owner = await creator(s, call);
  const current = fresh();
  const rename = { as: owner.account, match: 1, body: { handle: current } };
  assert.equal((await call(`PATCH ${MINE}`, rename)).status, 200);
  const asker = await s.account();
  const free = await ask(asker, fresh());
  assert.deepEqual([free.status, free.text], [200, '{"answer":"available"}']);
  const taken = [current, owner.handle, "tribe_help", `@${current.toUpperCase()}`, `${current}_`];
  for (const handle of taken) {
    const answer = await ask(asker, handle);
    assert.deepEqual([answer.status, answer.text], [200, '{"answer":"unavailable"}'], handle);
  }
  for (const handle of ["9lives", "ab", "%E0%A4%B0%E0%A4%82%E0%A4%97", "a".repeat(31), "a%00bc"]) {
    const answer = await ask(asker, handle);
    assert.deepEqual([answer.status, answer.text], [200, '{"answer":"invalid"}'], handle);
  }
  const own = await ask(owner.account, owner.handle);
  assert.equal(own.text, '{"answer":"available"}', "the owner may go back to an old handle");
  const guest = await ask(undefined, fresh());
  assert.deepEqual([guest.status, guest.body.code], [401, "NOT_AUTHENTICATED"]);
});

test("VD-107.08 an available handle can be claimed; the 31st question in a minute is refused, for this account alone", async () => {
  const [asker, other] = [await s.account(), await s.account()];
  const handles = Array.from({ length: 30 }, fresh);
  const answers = [];
  for (const handle of handles) answers.push(await ask(asker, handle));
  assert.deepEqual(new Set(answers.map((a) => a.text)), new Set(['{"answer":"available"}']));
  const more = await ask(asker, handles[0] ?? "");
  assert.deepEqual([more.status, more.body.code], [429, "RATE_LIMITED"]);
  const wait = Number(more.headers.get("retry-after"));
  assert.ok(wait > 0 && wait <= 60, `retry-after ${wait}`);
  assert.equal((await ask(other, handles[0] ?? "")).status, 200);
  assert.equal((await claim(call, asker, handles[0] ?? "")).status, 201, "claiming goes on");
  assert.equal((await ask(other, handles[0] ?? "")).text, '{"answer":"unavailable"}');
});
