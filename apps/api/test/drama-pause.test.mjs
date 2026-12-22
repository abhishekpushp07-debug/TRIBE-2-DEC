// VD-505: a paused history keeps nothing under the viewer's name, at once and on every phone.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creator,
  ep,
  ticket,
  beacon,
  send,
  call,
  events,
  list,
} from "../../../db/test/beacon-lab.ts";
import {
  admin,
  wait,
  uuid,
  rowOf,
  read,
  refusal,
  FOREVER,
  ms,
  span,
} from "../../../db/test/drama-lab.ts";

test("a pause holds at once on every phone, although their tickets are older; the plays still count, under no name", async () => {
  const viewer = uuid();
  const [one, two] = [
    ticket(viewer),
    ticket(viewer, { expires: Math.floor(Date.now() / 1000) + 3600 }),
  ];
  await send(two, [beacon()]);
  const paused = await read(
    await call("PUT history/paused", { ticket: one, body: { paused: true } }),
  );
  assert.deepEqual(paused, { paused: true, until: null });
  await wait(5);
  await send(two, [beacon({ episode: ep(2) })]);
  assert.deepEqual(await list(two), [1]);
  assert.equal((await events(viewer)).length, 1, "the second play is not under this viewer");
  const { n } = await rowOf(
    "select count(*)::int n from app.watch_events where episode_id = $1 and viewer_id <> $2 and at > now() - interval '3 seconds'",
    [ep(2), viewer],
  );
  assert.ok(n >= 1, "but it is there");
  assert.equal((await read(await call("POST ticket", { ticket: one }))).paused, true);
  await call("PUT history/paused", { ticket: one, body: { paused: false } });
  await wait(5);
  await send(two, [beacon({ episode: ep(3) })]);
  assert.deepEqual(await list(two), [1, 3]);
});

test("a pause may end by itself, and a pause that makes no sense is refused", async () => {
  const one = ticket();
  const hour = await read(
    await call("PUT history/paused", { ticket: one, body: { paused: true, minutes: 60 } }),
  );
  const minutes = (ms(hour.until) - Date.now()) / 60_000;
  assert.ok(minutes > 59 && minutes <= 60, "private for one hour ends by itself");
  for (const body of [
    { paused: "yes" },
    { paused: true, minutes: 0 },
    { paused: true, minutes: 1.5 },
    {},
  ])
    assert.deepEqual(await refusal(await call("PUT history/paused", { ticket: one, body })), [
      400,
      "VALIDATION_FAILED",
    ]);
});

test("the creator's own paused plays are not counted under a code either", async () => {
  const text = ticket(creator.id, { member: true });
  await span(creator.id, "pause", [0, FOREVER]);
  const count = async () => (await rowOf("select count(*)::int n from app.watch_events")).n;
  const before = await count();
  assert.equal((await send(text, [beacon()])).status, 200);
  assert.equal(await count(), before);
  await admin.query("delete from app.watch_spans where viewer_id = $1", [creator.id]);
});
