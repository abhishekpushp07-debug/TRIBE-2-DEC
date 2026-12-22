// VD-305 and VD-307: no way around what was taken back: a pass asked for in the moment of a sign-out, a token that is still good
// in memory, a stopped channel. And what a cut never closes: episodes 1 to 5.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cut, heard } from "../../../db/test/back-lab.ts";
import { dramaA, sites, pass, grant, code } from "../../../db/test/play-lab.ts";
import { get, putFiles } from "../../../db/test/edge-lab.ts";
import {
  admin,
  adminOf,
  ask,
  asWorker,
  boot,
  built,
  newAccount,
  newDrama,
  read,
  rowOf,
  rowsOf,
  uuid,
  wait,
} from "../../../db/test/drama-lab.ts";

const both = Object.values(sites);

test("a phone that is being signed out gets no pass that the list does not know", async (t) => {
  const { api } = sites.cloudfront;
  const [slow, other] = [await adminOf(), await adminOf()];
  t.after(() => Promise.all([slow.end(), other.end()]));
  const who = await newAccount();
  await grant(who, dramaA.id);
  const session = await rowOf("select id from app.sessions where account_id = $1", [who.id]);
  const lines = () =>
    rowsOf(
      "select 1 from app.passes p left join app.edge_blocks b on b.kind = 'pass' and b.name = p.number where p.viewer_id = $1 and b.name is null",
      [who.id],
    );
  // A pass is on its way when the sign-out comes: the sign-out waits for it and lists it.
  await slow.query("begin");
  await slow.query("select pg_advisory_xact_lock_shared(24, app.pass_lock($1))", [who.id]);
  await slow.query(
    "insert into app.passes (day, number, viewer_id, drama_id, session_id, ends_at) values (current_date, 'aaaaaaaaaaaaaaa1', $1, $2, $3, now() + interval '7 days')",
    [who.id, dramaA.id, session.id],
  );
  await other.query("begin");
  const out = other.query("update app.sessions set revoked_at = now() where id = $1", [session.id]);
  await wait(200);
  await slow.query("commit");
  await out;
  // And one that is asked for while the sign-out is not yet through waits for it and is refused.
  const asked = pass(api, dramaA.id, who);
  await wait(200);
  await other.query("commit");
  const answer = await asked;
  assert.deepEqual([answer.status, await code(answer)], [401, "SESSION_EXPIRED"]);
  assert.equal((await lines()).length, 0, "every pass of this phone is on the list");
});

test("a signed access token gives no pass once its session has ended, although the process still knows it as good", async () => {
  const key = "a-key-of-the-tests-for-access-tokens-00";
  const api = await boot({ ...sites.cloudfront.env, ACCESS_TOKEN_KEYS: key });
  const { issueAccess } = await built("apps/api/dist/src/access/api.js");
  const who = await newAccount();
  await grant(who, dramaA.id);
  const s = await rowOf(
    "select id, generation, expires_at from app.sessions where account_id = $1",
    [who.id],
  );
  const { accessToken } = issueAccess(
    [key],
    {
      accountId: who.id,
      sessionId: s.id,
      generation: Number(s.generation),
      shared: false,
    },
    { now: new Date(), sessionEnds: s.expires_at },
  );
  const phone = { id: who.id, token: accessToken };
  assert.equal((await pass(api, dramaA.id, phone)).status, 200);
  await admin.query("update app.sessions set revoked_at = now() where id = $1", [s.id]);
  assert.equal((await pass(api, dramaA.id, phone)).status, 401);
});

test("a cut closes the locked episodes only: 1 to 5 stay open, also where a pass is the only way to them", async () => {
  const maker = await newAccount();
  const x = await newDrama(maker.id, { released: 7, rating: "UA16" });
  await putFiles(x);
  const who = await newAccount();
  await grant(who, x.id);
  await admin.query("update app.outbox_events set state = 'done' where state = 'queued'");
  for (const { api } of both) {
    const { ticket } = await read(
      await ask(api, "POST /api/v1/viewer/ticket", {
        who,
        body: { age_confirmed: true },
      }),
    );
    const call = () => ask(api, `POST /api/v1/dramas/${String(x.id)}/pass`, { who, ticket });
    assert.equal((await read(await call())).episodes.length, 7);
    await cut(who, undefined, x.id);
    const after = await read(await call());
    assert.deepEqual(
      after.episodes?.map((/** @type {any} */ e) => e.number),
      [1, 2, 3, 4, 5],
    );
    await cut(who);
    await heard();
    for (const [i, free] of after.passes.entries())
      assert.equal((await get(free, "master.m3u8")).status, 200, `episode ${Number(i) + 1}`);
    assert.equal(
      await code(await ask(api, `POST /api/v1/dramas/${String(x.id)}/pass`, { who })),
      "AGE_CHECK_REQUIRED",
      "the age step still stands in front",
    );
    assert.equal(await code(await pass(api, dramaA.id, who)), "FORBIDDEN");
    await admin.query("update app.pass_blocks set until = now() where viewer_id = $1", [who.id]);
    assert.equal((await read(await call())).episodes.length, 7);
  }
});

/** The statuses of a locked episode's old pass and of a free address. @type {(x: any, old: any, free: any) => Promise<number[]>} */
const statuses = async (x, old, free) => [
  (await get(old, `${String(x.episodes[6].package)}/master.m3u8`)).status,
  (await get(free, free.file)).status,
];
/** What a phone that plays episode 1 hears. @param {import("../dist/test/harness.js").Api} api @param {any} x */
async function toldToStop(api, x) {
  const { ticket } = await read(await ask(api, "POST /api/v1/viewer/ticket"));
  const [play, length] = [
    { play: 1, watched: 1000, played: 1000 },
    { from: 0, to: 1000, stall: 0 },
  ];
  const send = async () => {
    const at = Date.now();
    const said = { id: uuid(), episode: x.episodes[0].id, at, source: "feed", outcome: "playing" };
    const body = { sent: at, beacons: [{ ...said, ...play, ...length }] };
    return read(await ask(api, "POST /api/v1/viewer/beacons", { ticket, body }));
  };
  await send(); // the list of episodes that left is read again behind this answer
  await wait(300);
  return (await send()).stop;
}

test("a channel that is stopped or closed takes every address of its dramas back and gives no new pass but its owner's", async () => {
  for (const [state, { api, env }] of [
    ["suspended", sites.cloudfront],
    ["closed", sites.bunny],
  ]) {
    const [maker, who] = [await newAccount(), await newAccount()];
    const x = await newDrama(maker.id, { released: 7 });
    await putFiles(x);
    await grant(who, x.id);
    const old = (await read(await pass(api, x.id, who))).passes[0];
    const next = await read(await ask(api, `GET /api/v1/public/dramas/${String(x.id)}/next`));
    const free = next.episodes[0].play;
    assert.deepEqual(await statuses(x, old, free), [200, 200]);
    await asWorker("update app.channels set state = $2 where owner_id = $1", [maker.id, state]);
    await heard(env);
    assert.deepEqual(await statuses(x, old, free), [403, 403], state);
    assert.equal((await pass(api, x.id, who)).status, 404, state);
    const own = await read(await pass(api, x.id, maker));
    const path = `${String(own.episodes[6].path)}master.m3u8`;
    assert.equal(
      (await get(own.passes[0], path)).status,
      200,
      "the owner sees it at its new place",
    );
    assert.deepEqual(await toldToStop(api, x), [x.episodes[0].id]);
  }
});
