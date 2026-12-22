// VD-106, VD-107, VD-108 (plan 07): a creator's channel, its handles for life, and its public page.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { creator, freshHandle as fresh, key, openApi } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

const { s, call, close } = await openApi("channel", startApi);
after(close);

const MINE = "/api/v1/me/channel";
const PUBLIC = "/api/v1/public/channels";

test("VD-106 one channel for each account; the same key answers again and makes nothing", async () => {
  const account = await s.account();
  assert.equal((await call(`GET ${MINE}`, { as: account })).status, 404);
  const send = { as: account, key: key(), body: { handle: fresh(), name: "Rang Manch" } };
  const [one, two] = [await call(`POST ${MINE}`, send), await call(`POST ${MINE}`, send)];
  assert.deepEqual([one.status, two.status], [201, 201]);
  assert.equal(one.text, two.text);
  const again = await call(`POST ${MINE}`, {
    ...send,
    key: key(),
    body: { handle: fresh(), name: "B" },
  });
  assert.deepEqual([again.status, again.body.code], [409, "CHANNEL_EXISTS"]);
  assert.equal((await call(`GET ${MINE}`, { as: account })).text, one.text);
});

test("VD-106 no session and an ended session are refused, and a second account finds nothing of the first", async () => {
  const { handle } = await creator(s, call);
  const [stranger, ended] = [await s.account(), await creator(s, call)];
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    ended.account.id,
  ]);
  const body = { handle: fresh(), name: "X" };
  /** @type {Record<string, import("../../../db/test/drama-api.ts").Call>} */
  const routes = {
    [`GET ${MINE}`]: {},
    [`POST ${MINE}`]: { key: key(), body },
    [`PATCH ${MINE}`]: { match: 1, body: { name: "X" } },
  };
  for (const [route, extra] of Object.entries(routes)) {
    const guest = await call(route, extra);
    assert.deepEqual([guest.status, guest.body.code], [401, "NOT_AUTHENTICATED"], route);
    const gone = await call(route, { ...extra, as: ended.account });
    assert.deepEqual([gone.status, gone.body.code], [401, "SESSION_EXPIRED"], route);
  }
  const patch = await call(`PATCH ${MINE}`, { as: stranger, match: 1, body: { name: "X" } });
  assert.equal(patch.status, 404);
  assert.equal((await call(`GET ${PUBLIC}/${handle}`)).body.name, "Rang Manch");
});

test("VD-107 two racing claims have one winner, whatever the letter case, and the loser can try again", async () => {
  const handle = fresh();
  const racers = await Promise.all(Array.from({ length: 8 }, () => s.account()));
  const answers = await Promise.all(
    racers.map((as, i) =>
      call(`POST ${MINE}`, {
        as,
        key: key(),
        body: { handle: i % 2 === 0 ? handle : handle.toUpperCase(), name: `N${i}` },
      }),
    ),
  );
  assert.deepEqual(
    answers.map((a) => a.status).toSorted(),
    [201, 409, 409, 409, 409, 409, 409, 409],
  );
  const loser = answers.findIndex((a) => a.status === 409);
  assert.equal(answers[loser]?.body.code, "HANDLE_TAKEN");
  const second = await call(`POST ${MINE}`, {
    as: racers[loser],
    key: key(),
    body: { handle: fresh(), name: "Second" },
  });
  assert.equal(second.status, 201);
});

test("VD-107 a reserved handle is taken and a malformed one is not valid", async () => {
  const as = await s.account();
  for (const [handle, status, code] of [
    ["tribe_help", 409, "HANDLE_TAKEN"],
    ["9lives", 400, "VALIDATION_FAILED"],
    ["ab", 400, "VALIDATION_FAILED"],
    ["रंगमंच", 400, "VALIDATION_FAILED"],
  ]) {
    const a = await call(`POST ${MINE}`, { as, key: key(), body: { handle, name: "X" } });
    assert.deepEqual([a.status, a.body.code], [status, code], String(handle));
  }
});

test("VD-107 a rename keeps the old handle pointing home, and nobody else can ever take it", async () => {
  const { account: as, handle: old } = await creator(s, call);
  const next = fresh();
  const none = await call(`PATCH ${MINE}`, { as, body: { handle: next } });
  assert.deepEqual([none.status, none.body.code], [428, "PRECONDITION_REQUIRED"]);
  const moved = await call(`PATCH ${MINE}`, { as, match: 1, body: { handle: next } });
  assert.deepEqual([moved.status, moved.body.handle, moved.body.revision], [200, next, 2]);
  const stale = await call(`PATCH ${MINE}`, { as, match: 1, body: { name: "Late" } });
  assert.deepEqual([stale.status, stale.body.code], [412, "REVISION_CHANGED"]);
  const [byOld, byNew] = [await call(`GET ${PUBLIC}/${old}`), await call(`GET ${PUBLIC}/${next}`)];
  assert.equal(byOld.status, 200);
  assert.equal(byOld.body.handle, next);
  assert.equal(byOld.text, byNew.text);
  const thief = await call(`POST ${MINE}`, {
    as: await s.account(),
    key: key(),
    body: { handle: old, name: "Thief" },
  });
  assert.deepEqual([thief.status, thief.body.code], [409, "HANDLE_TAKEN"]);
  const back = await call(`PATCH ${MINE}`, { as, match: 2, body: { handle: old } });
  assert.deepEqual([back.status, back.body.handle], [200, old]);
});

test("VD-107 a rename that fails changes nothing, and one channel cannot hoard handles", async () => {
  const [mine, other] = [await creator(s, call), await creator(s, call)];
  const lost = await call(`PATCH ${MINE}`, {
    as: mine.account,
    match: 1,
    body: { handle: other.handle, name: "Changed" },
  });
  assert.deepEqual([lost.status, lost.body.code], [409, "HANDLE_TAKEN"]);
  const now = await call(`GET ${MINE}`, { as: mine.account });
  assert.deepEqual(
    [now.body.handle, now.body.name, now.body.revision],
    [mine.handle, "Rang Manch", 1],
  );
  await s.seed(
    "insert into app.handles (handle, channel_id, current) select 'h' || n || $2, $1, false from generate_series(1, 9) n",
    [mine.channel.id, fresh()],
  );
  const eleventh = await call(`PATCH ${MINE}`, {
    as: mine.account,
    match: 1,
    body: { handle: fresh() },
  });
  assert.deepEqual([eleventh.status, eleventh.body.code], [409, "MOVE_REFUSED"]);
});

test("VD-108 the public page is the same bytes for guest and member and holds only the allowed fields", async () => {
  const { account, handle } = await creator(s, call);
  const [guest, member] = [
    await call(`GET ${PUBLIC}/${handle}`),
    await call(`GET ${PUBLIC}/${handle.toUpperCase()}`, { as: account }),
  ];
  assert.equal(guest.status, 200);
  assert.equal(guest.text, member.text);
  assert.deepEqual(Object.keys(guest.body).toSorted(), [
    "bio",
    "drama_count",
    "dramas",
    "handle",
    "id",
    "name",
    "next",
  ]);
  assert.equal(guest.text.includes(account.id), false);
  assert.match(
    guest.headers.get("cache-control") ?? "",
    /^public, max-age=10, s-maxage=(?:1[1-9]|2\d|30),/u,
  );
});

/** Released dramas put straight into the database. @param {string} channel @param {string} owner @param {number} count */
const release = (channel, owner, count) =>
  s.seed(
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, published_at)
     select $1, $2, 'D' || n, 'hi', '{family}', 'U', false, 'published', date_trunc('day', now()) - (n / 40) * interval '1 day'
     from generate_series(1, $3::int) n returning id`,
    [channel, owner, count],
  );

test("VD-108 released dramas page by 30 without a gap or repeat; drafts, hidden and held ones never show", async () => {
  const { account, handle, channel } = await creator(s, call);
  const made = await release(channel.id, account.id, 68);
  await s.seed("update app.dramas set state = 'hidden' where id = $1", [made[0]?.id]);
  await s.seed("update app.dramas set held = true where id = $1", [made[1]?.id]);
  await s.seed(
    "insert into app.dramas (channel_id, owner_id, title, language) values ($1, $2, 'Secret', 'hi')",
    [channel.id, account.id],
  );
  /** @type {string[]} */
  const ids = [];
  const sizes = [];
  /** @type {string | null} */
  let next = "";
  while (next !== null) {
    const page = await call(`GET ${PUBLIC}/${handle}${next && `?after=${next}`}`);
    assert.equal(page.status, 200, page.text);
    assert.equal(page.text.includes("Secret"), false);
    ids.push(...page.body.dramas.map((d) => d.id));
    sizes.push(page.body.dramas.length);
    next = page.body.next;
  }
  assert.deepEqual(sizes, [30, 30, 6]);
  assert.deepEqual(
    ids.toSorted(),
    made
      .slice(2)
      .map((d) => d.id)
      .toSorted(),
  );
  const bad = await call(`GET ${PUBLIC}/${handle}?after=x`);
  assert.deepEqual([bad.status, bad.headers.get("cache-control")], [400, "no-store"]);
});

test("ruling 54: a channel that left says why and no name; one never public, an unknown and a malformed handle are one 404", async () => {
  const [shut, closed] = [await creator(s, call), await creator(s, call)];
  const renamed = fresh();
  const rename = { as: shut.account, match: 1, body: { handle: renamed } };
  assert.equal((await call(`PATCH ${MINE}`, rename)).status, 200);
  const [never, owner] = [fresh(), await s.account()];
  await s.seed(
    `with c as (insert into app.channels (owner_id, name, state) values ($1, 'Rang Manch', 'suspended') returning id)
     insert into app.handles (handle, channel_id) select $2, id from c`,
    [owner.id, never],
  );
  const change = "update app.channels set state = $2 where id = $1";
  await s.asWorker(change, [shut.channel.id, "suspended"]);
  await s.asWorker(change, [closed.channel.id, "closed"]);
  /** @param {string[]} handles */
  const read = (handles) => Promise.all(handles.map((h) => call(`GET ${PUBLIC}/${h}`)));
  const gone = await read([shut.handle, renamed, closed.handle]);
  assert.deepEqual(
    gone.map((a) => `${a.status} ${a.body.reason}`),
    ["410 rules", "410 rules", "410 creator"],
  );
  for (const { text } of gone)
    for (const word of ["Rang", renamed, shut.handle, shut.channel.id])
      assert.equal(text.includes(word), false, word);
  const unknown = await read([never, fresh(), "a", "%F0%9F%8E%AD"]);
  assert.deepEqual(new Set(unknown.map((a) => a.status)), new Set([404]));
  assert.equal(new Set(unknown.map((a) => a.text)).size, 1);
  for (const { headers } of [...gone, ...unknown])
    assert.match(headers.get("cache-control") ?? "", /^public, max-age=5, s-maxage=10,/u);
  const own = await call(`GET ${MINE}`, { as: shut.account });
  assert.deepEqual([own.status, own.body.state], [200, "suspended"]);
});

test("VD-104 1,000 public reads with a session token make no session query", async () => {
  const { account, handle } = await creator(s, call);
  // With the lookup gone from the database, a request that looks its session up cannot be answered.
  await s.seed("alter function app.session_actor(bytea) rename to session_actor_away");
  const statuses = new Set();
  for (let round = 0; round < 20; round += 1) {
    const read = () => call(`GET ${PUBLIC}/${handle}`, { as: account });
    for (const answer of await Promise.all(Array.from({ length: 50 }, read)))
      statuses.add(answer.status);
  }
  const looked = await call(`GET ${MINE}`, { as: account });
  await s.seed("alter function app.session_actor_away(bytea) rename to session_actor");
  assert.deepEqual([...statuses], [200]);
  assert.equal(looked.status, 500, "the measure sees a session query when there is one");
  assert.equal((await call(`GET ${MINE}`, { as: account })).status, 200);
});
