// VD-504 to VD-506 in the database: the newest watch wins, and what a pause, a clear, a removal or a sign-in does to late records.
import assert from "node:assert/strict";
import { test } from "node:test";
import { send, count, states } from "./watch-lab.ts";
import { admin, uuids, rowsOf, rowOf, indiaDay, makeDay, span } from "./drama-lab.ts";

test("the newest watch wins: 100 late records move nothing, the same time writes once, a newer rewind wins", async () => {
  const [viewer, episode] = uuids(2);
  const now = Date.now();
  /** @type {(n: number, at: any) => Promise<unknown>} */
  const one = (n, at) =>
    send(n, at, { viewers: Array(n).fill(viewer), episodes: Array(n).fill(episode) });
  await one(1, now);
  const before = (await rowOf("select ctid from app.watch_state where viewer_id = $1", [viewer]))
    .ctid;
  for (let i = 1; i <= 100; i++) await one(1, now - i * 1000);
  await one(1, now);
  assert.equal(
    (await rowOf("select ctid from app.watch_state where viewer_id = $1", [viewer])).ctid,
    before,
    "not even written again",
  );
  await one(3, [now + 1, now + 3, now + 2]);
  assert.deepEqual(
    (await states(viewer)).map((/** @type {any} */ r) => r.seq),
    [now + 3],
  );
});

test("records from inside a pause, a clear or a removal are never saved, however late they come", async () => {
  const [viewer, a, b] = uuids(3);
  const now = Date.now();
  await span(viewer, "pause", [now - 50_000, now - 40_000]);
  await span(viewer, "pause", [now - 20_000, now - 10_000]);
  await span(viewer, "clear", [0, now - 80_000]);
  await span(viewer, "remove", [0, now - 5000, [b]]);
  const times = [90_000, 70_000, 45_000, 30_000, 15_000, 1000];
  for (const ago of times)
    await send(1, now - ago, { viewers: [viewer], episodes: [a] }).then(async () => {
      const [row] = await states(viewer);
      const open = ![90_000, 45_000, 15_000].includes(ago);
      assert.equal(row?.seq === now - ago, open, `${ago} ms ago`);
    });
  await send(1, now - 6000, { viewers: [viewer], episodes: [b] });
  assert.equal((await states(viewer)).length, 1, "the removed episode stays away");
  await send(1, now - 1000, { viewers: [viewer], episodes: [b] });
  assert.equal((await states(viewer)).length, 2, "and comes back when it is watched again");
});

test("a paused play is counted under a one-day code: the same all day, another tomorrow, and never the viewer", async () => {
  const viewers = uuids(100);
  const today = await indiaDay(0);
  const [now, before] = [Date.now(), Date.now() - 86_400_000];
  for (const day of [today, await indiaDay(1)]) await makeDay(day);
  for (const v of viewers) await span(v, "pause", [before - 1000, now + 60_000]);
  const from = (await rowOf("select clock_timestamp()::text t")).t;
  await send(100, now, { viewers });
  await send(100, now, { viewers });
  await send(100, before, { viewers });
  const rows = await rowsOf(
    "select (happened at time zone 'Asia/Kolkata')::date::text as day, viewer_id from app.watch_events where at >= $1::timestamptz",
    [from],
  );
  assert.equal(rows.length, 300);
  const kept = rows.map((/** @type {any} */ r) => String(r.viewer_id));
  assert.equal(new Set([...kept, ...viewers]).size, 300, "no viewer id in the raw rows");
  /** @param {boolean} d */
  const codes = (d) =>
    new Set(
      rows
        .filter((/** @type {any} */ r) => (r.day === today) === d)
        .map((/** @type {any} */ r) => r.viewer_id),
    );
  assert.equal(codes(true).size, 100);
  assert.equal(codes(false).size, 100);
  assert.ok(![...codes(true)].some((c) => codes(false).has(c)));
  assert.equal(
    (
      await rowOf("select count(*)::int n from app.watch_state where viewer_id = any($1)", [
        viewers,
      ])
    ).n,
    0,
  );
});

test("a record older than 7 days moves the place but is not counted", async () => {
  const [viewer, episode] = uuids(2);
  const before = await count("app.watch_events");
  await send(1, Date.now() - 7 * 86_400_000 - 60_000, { viewers: [viewer], episodes: [episode] });
  assert.equal(await count("app.watch_events"), before);
  assert.equal((await states(viewer)).length, 1);
});

test("a guest's records that arrive an hour after the sign-in go to the account, once; later ones stay the guest's", async () => {
  const [guest, account] = uuids(2);
  const now = Date.now();
  await admin.query("insert into app.accounts (id) values ($1)", [account]);
  await admin.query(
    "insert into app.watch_joins (guest_id, account_id, joined_ms) values ($1, $2, $3)",
    [guest, account, now - 3_600_000],
  );
  const episodes = uuids(20);
  const late = () => send(20, now - 3_700_000, { viewers: Array(20).fill(guest), episodes });
  await late();
  const kept = await states(account);
  assert.equal(kept.length, 20);
  await late();
  assert.deepEqual(await states(account), kept);
  assert.equal((await states(guest)).length, 0);
  await send(1, now, { viewers: [guest] });
  assert.equal((await states(guest)).length, 1);
});
