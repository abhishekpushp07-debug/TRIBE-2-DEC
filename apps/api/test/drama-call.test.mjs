// VD-909.05, VD-824.22, VD-316.04, VD-806.13: what a call of the phone may carry beside the plays, what the answer asks of it, and
// a play at double speed from the call to the numbers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, events, send, ticket } from "../../../db/test/beacon-lab.ts";
import { boot, newDrama, read, rowsOf, uuid } from "../../../db/test/drama-lab.ts";
import { countNow, creator, days } from "../../../db/test/roll-lab.ts";

test("VD-909.05 every answer says how often to send: 30 s, and 60 s while the server asks for half as many calls", async () => {
  const calm = await read(await send(ticket(), [beacon()]));
  assert.equal(calm.every, 30);
  const busy = await boot({ WATCH_EVERY_S: "60" });
  assert.equal((await read(await send(ticket(), [beacon()], { at: busy }))).every, 60);
});

const note = (/** @type {object} */ more) => ({
  id: uuid(),
  at: Date.now() - 60_000,
  app: "1.4.0",
  kind: "hang",
  ...more,
});

test("VD-824.22 a crash, a hang and a kill arrive with the next records, once, and no text or person is in them", async () => {
  const place = "NullPointerException dev.tribe.app.feed.SwipeScreenKt.SwipePage:57";
  const faults = [note({ kind: "crash", place }), note({}), note({ kind: "kill" })];
  const text = ticket();
  const first = await read(await send(text, [beacon()], { faults }));
  assert.deepEqual([first.accepted, first.dropped], [4, 0]);
  const again = await send(text, [], { faults });
  assert.equal(again.status, 200, "the answer was lost, so the phone says it again");
  const rows = await rowsOf("select * from app.app_faults order by kind");
  assert.deepEqual(
    rows.map((/** @type {any} */ row) => [row.kind, row.app, row.place]),
    [
      ["crash", "1.4.0", place],
      ["hang", "1.4.0", null],
      ["kill", "1.4.0", null],
    ],
  );
  assert.deepEqual(Object.keys(rows[0]).sort(), ["app", "at", "happened", "id", "kind", "place"]);
});

test("VD-824.22 a note with a sentence in it, of a kind or a version nobody knows is set aside and takes nothing with it", async () => {
  const faults = [{ place: "user 98765 is not there" }, { kind: "sigh" }, { app: "one" }].map(note);
  const body = await read(await send(ticket(), [beacon()], { faults }));
  assert.deepEqual([body.accepted, body.reasons], [1, { place: 1, kind: 1, app: 1 }]);
});

test("VD-316.04 how long somebody waited who left before the first picture is kept with his record", async () => {
  const viewer = uuid();
  const none = { start: undefined, watched: 0, played: 0, to: 0 };
  const left = beacon({ ...none, waited: 2300, outcome: "left" });
  const body = await read(await send(ticket(viewer), [left]));
  assert.deepEqual([body.accepted, body.reasons], [1, {}]);
  const [row] = await events(viewer);
  assert.deepEqual([row.start_ms, row.waited_ms, row.outcome], [null, 2300, "left"]);
});

test("VD-806.13 100 views of 90 s, half at double speed: place and watch time are 90 s for all, real time 90 s and 45 s, one view each", async () => {
  const drama = await newDrama(creator.id, { released: 1, durationMs: 90_000 });
  const episode = drama.episodes[0].id;
  const view = async (/** @type {number} */ i) => {
    const [text, play] = [ticket(), i];
    const watched = i % 2 === 0 ? 30_000 : 15_000;
    const records = [0, 30_000, 60_000].map((from) =>
      beacon({
        episode,
        play,
        watched,
        played: 30_000,
        from,
        to: from + 30_000,
        start: from === 0 ? 300 : undefined,
        outcome: from === 60_000 ? "finished" : "playing",
        at: Date.now() - 60_000 + from,
      }),
    );
    assert.equal((await read(await send(text, records))).accepted, 3);
  };
  await Promise.all(Array.from({ length: 100 }, (_, i) => view(i)));
  await countNow();
  const [day] = await days();
  assert.deepEqual(
    [day.views, day.starts, day.finishes, day.played_ms, day.watched_ms],
    [100, 100, 100, 100 * 90_000, 50 * 90_000 + 50 * 45_000],
  );
  const places = await rowsOf(
    "select distinct position_ms, finished from app.watch_state where episode_id = $1",
    [episode],
  );
  assert.deepEqual(places, [{ position_ms: 90_000, finished: true }]);
});
