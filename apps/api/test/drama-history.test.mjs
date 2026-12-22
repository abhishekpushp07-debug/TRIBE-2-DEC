// VD-504 and VD-505: resume and history, and the viewer's word over them.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creator,
  drama,
  ep,
  ticket,
  beacon,
  send,
  call,
  state,
  list,
} from "../../../db/test/beacon-lab.ts";
import {
  admin,
  newAccount,
  newDrama,
  wait,
  uuid,
  read,
  refusal,
} from "../../../db/test/drama-lab.ts";

test("the newest device wins: a stale phone cannot move the position back, and finished stays finished", async () => {
  const viewer = uuid();
  const text = ticket(viewer);
  const now = Date.now();
  await send(text, [beacon({ at: now, to: 30_000, outcome: "finished" })]);
  await send(text, [beacon({ at: now - 60_000, to: 90_000 })]);
  assert.deepEqual(await state(viewer), [{ position_ms: 30_000, finished: true }]);
  await wait(5);
  await send(text, [beacon({ to: 1000 }), beacon({ at: now + 1, to: 9000 })]);
  assert.deepEqual(
    await state(viewer),
    [{ position_ms: 1000, finished: true }],
    "a rewind wins when it is newer",
  );
  const progress = await read(
    await call(`GET progress?drama=${String(drama.id)}`, { ticket: text }),
  );
  assert.deepEqual(
    progress.episodes.map((/** @type {any} */ e) => [e.number, e.position_ms, e.finished]),
    [[1, 1000, true]],
  );
  assert.equal(progress.last, ep(1));
  assert.deepEqual(
    await read(await call(`GET progress?drama=${String(drama.id)}`, { ticket: ticket() })),
    { episodes: [], last: null },
    "another viewer sees nothing",
  );
  assert.equal((await call("GET progress?drama=x", { ticket: text })).status, 404);
});

const FACTS =
  "at,drama,drama_title,duration_ms,finished,free,id,number,position_ms,season,title".split(",");

test("history: newest first in pages, with public facts only, and a hidden episode is gone", async () => {
  const many = await newDrama(creator.id, { released: 40 });
  const viewer = uuid();
  const text = ticket(viewer);
  const now = Date.now();
  const seen = many.episodes.map((/** @type {any} */ e) =>
    beacon({ episode: e.id, at: now - 100_000 + e.number * 1000 }),
  );
  await send(text, seen.slice(0, 20), { sent: now });
  await send(text, seen.slice(20), { sent: now });
  await admin.query("update app.episodes set state = 'hidden' where id = $1", [
    many.episodes[39].id,
  ]);
  const one = await call("GET history", { ticket: text });
  const body = await one.text();
  const first = JSON.parse(body);
  assert.deepEqual(
    first.items.map((/** @type {any} */ x) => x.number),
    Array.from({ length: 30 }, (_, i) => 39 - i),
  );
  assert.deepEqual(Object.keys(first.items[0]).sort(), FACTS);
  for (const e of many.episodes) assert.ok(!body.includes(e.package));
  assert.ok(!body.includes(creator.id) && !body.includes(viewer));
  const second = await read(
    await call(`GET history?before=${String(first.next)}`, { ticket: text }),
  );
  assert.deepEqual(
    second.items.map((/** @type {any} */ x) => x.number),
    [9, 8, 7, 6, 5, 4, 3, 2, 1],
  );
  assert.equal(second.next, null);
  assert.equal((await call("GET history?before=x", { ticket: text })).status, 400);
  assert.deepEqual((await read(await call("GET history", { ticket: ticket() }))).items, []);
});

test("remove an episode or a drama: late records bring nothing back, watching again does", async () => {
  const text = ticket();
  const [a, b] = drama.episodes;
  const early = Date.now() - 24 * 3_600_000;
  await send(text, [beacon({ episode: a.id, at: early }), beacon({ episode: b.id, at: early })]);
  assert.equal((await call(`DELETE history/${String(a.id)}`, { ticket: text })).status, 204);
  await send(text, [beacon({ episode: a.id, at: early + 1000 })]);
  assert.deepEqual(await list(text), [2]);
  await wait(5);
  await send(text, [beacon({ episode: a.id })]);
  assert.deepEqual(await list(text), [1, 2]);
  assert.equal((await call(`DELETE history/${String(drama.id)}`, { ticket: text })).status, 204);
  await send(text, [
    beacon({ episode: b.id, at: early + 5000 }),
    beacon({ episode: ep(3), at: early }),
  ]);
  assert.deepEqual(
    await list(text),
    [],
    "the whole drama, also an episode whose first record is still on its way",
  );
  assert.deepEqual(
    (await read(await call(`GET progress?drama=${String(drama.id)}`, { ticket: text }))).episodes,
    [],
  );
  await wait(5);
  await send(text, [beacon({ episode: b.id })]);
  assert.deepEqual(await list(text), [2]);
  for (const id of ["x", uuid()])
    assert.equal((await call(`DELETE history/${id}`, { ticket: text })).status, 404);
});

test("clear the last hour, the last day or everything: exactly that span goes and stays gone", async () => {
  const at = { hour: 30 * 60_000, day: 5 * 3_600_000, week: 6 * 86_400_000 };
  const fill = (/** @type {string} */ text, shift = 0) =>
    send(
      text,
      Object.values(at).map((ago, i) =>
        beacon({ episode: ep(i + 1), at: Date.now() - ago - shift }),
      ),
    );
  /** @type {[string, number[]][]} */
  const cases = [
    ["hour", [2, 3]],
    ["day", [3]],
    ["all", []],
  ];
  for (const [length, left] of cases) {
    const text = ticket();
    await fill(text);
    assert.deepEqual(await list(text), [1, 2, 3]);
    assert.equal((await call(`DELETE history?span=${length}`, { ticket: text })).status, 204);
    assert.deepEqual(await list(text), left, length);
    await send(
      text,
      left.includes(2)
        ? [beacon({ episode: ep(1), at: Date.now() - at.hour - 1000 })]
        : Object.values(at)
            .slice(0, 3 - left.length)
            .map((ago, i) => beacon({ episode: ep(i + 1), at: Date.now() - ago - 1000 })),
    );
    assert.deepEqual(await list(text), left, `${length}: late records bring back nothing`);
  }
  assert.deepEqual(await refusal(await call("DELETE history?span=year", { ticket: ticket() })), [
    400,
    "VALIDATION_FAILED",
  ]);
});

test("a member's history needs the member's live session, not just a ticket", async () => {
  const [a, b] = [await newAccount(), await newAccount()];
  const text = ticket(a.id, { member: true });
  await send(text, [beacon()]);
  assert.equal((await read(await call("GET history", { who: a }))).items.length, 1);
  assert.equal(
    (await read(await call("GET history", { who: b, ticket: text }))).items.length,
    0,
    "the session decides, not a borrowed ticket",
  );
  for (const [method, path] of [
    ["GET", "history"],
    ["GET", `progress?drama=${String(drama.id)}`],
    ["DELETE", "history"],
    ["DELETE", `history/${ep(1)}`],
  ]) {
    assert.deepEqual(
      await refusal(await call(`${String(method)} ${String(path)}`, { ticket: text })),
      [401, "NOT_AUTHENTICATED"],
      `${String(method)} ${String(path)}`,
    );
    assert.deepEqual(await refusal(await call(`${String(method)} ${String(path)}`, {})), [
      401,
      "NOT_AUTHENTICATED",
    ]);
    assert.deepEqual(
      await refusal(await call(`${String(method)} ${String(path)}`, { ticket: "x" })),
      [401, "TICKET_INVALID"],
    );
  }
  await admin.query("update app.session_epochs set epoch = epoch + 1 where actor_id = $1", [a.id]);
  assert.deepEqual(await refusal(await call("GET history", { who: a, ticket: text })), [
    401,
    "SESSION_EXPIRED",
  ]);
});
