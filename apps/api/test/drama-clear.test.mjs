// VD-505.03 and VD-505.04 with the plan's numbers: exactly what a clear or a pause covers is gone, and late records bring none of it back.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, call, send, ticket } from "../../../db/test/beacon-lab.ts";
import { DAY, HOUR, read, rowsOf, span, uuid, uuids } from "../../../db/test/drama-lab.ts";

/** 1,000 places over 3 days, the first a second old. @param {string} viewer */
async function threeDays(viewer) {
  const [now, episodes] = [Date.now(), uuids(1000)];
  const ago = Array.from({ length: 1000 }, (_, i) => 1000 + i * 259_200);
  await rowsOf(
    "insert into app.watch_state (viewer_id, episode_id, position_ms, seq) select $1, e, 1, $3 - a from unnest($2::uuid[], $4::bigint[]) x (e, a)",
    [viewer, episodes, now, ago],
  );
  return ago.map((a, i) => ({ ago: a, episode: String(episodes[i]) }));
}
const places = async (/** @type {string} */ viewer) =>
  (await rowsOf("select episode_id from app.watch_state where viewer_id = $1", [viewer]))
    .map((/** @type {any} */ r) => String(r.episode_id))
    .sort();

test("clear the last hour, the last day or everything out of 1,000 rows over 3 days: exactly those go, and late records bring none back", async () => {
  for (const [name, back] of Object.entries({ hour: HOUR, day: DAY, all: 4 * DAY })) {
    const viewer = uuid();
    const all = await threeDays(viewer);
    const gone = await call(`DELETE history?span=${name}`, { ticket: ticket(viewer) });
    assert.ok(gone.ok);
    const left = all
      .filter(({ ago }) => ago > back)
      .map(({ episode }) => episode)
      .sort();
    assert.deepEqual(await places(viewer), left, name);
    const inside = all.filter(({ ago }) => ago < back - 5000).slice(-20);
    const late = inside.map(({ ago, episode }) => beacon({ episode, at: Date.now() - ago }));
    assert.equal((await read(await send(ticket(viewer), late))).accepted, late.length);
    assert.deepEqual(await places(viewer), left, `${name}, late records`);
  }
});

test("50 late batches with times before, inside and after two pauses: only what lies outside of them is saved", async () => {
  const [viewer, now] = [uuid(), Date.now()];
  const pauses = [
    [50, 40],
    [20, 10],
  ].map(([from = 0, until = 0]) => [now - from * 60_000, now - until * 60_000]);
  for (const [from = 0, until = 0] of pauses) await span(viewer, "pause", [from, until]);
  /** @type {string[]} */
  const want = [];
  for (let i = 0; i < 50; i++) {
    // Two a batch: the minutes 60 to 0 before now, each half minute once or twice, never within 5 s of a pause's edge.
    const two = [i * 2, i * 2 + 1].map((n) => ({
      episode: uuid(),
      at: now - (n * 36 + 18) * 1000,
    }));
    want.push(
      ...two
        .filter(({ at }) => pauses.every(([from = 0, until = 0]) => at < from || at > until))
        .map(({ episode }) => episode),
    );
    assert.equal(
      (
        await read(
          await send(
            ticket(viewer),
            two.map((more) => beacon(more)),
          ),
        )
      ).accepted,
      2,
    );
  }
  assert.ok(want.length > 60 && want.length < 70, `${want.length} of 100`);
  assert.deepEqual(await places(viewer), want.sort());
});
