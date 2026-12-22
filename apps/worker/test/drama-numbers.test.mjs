// VD-316, VD-317, VD-508: how well it played, where viewers came from, signals and cards, and who may read it.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  creator,
  now,
  ep,
  event,
  days,
  counts,
  rollAll,
  shareCode,
} from "../../../db/test/roll-lab.ts";
import {
  links,
  user,
  admin,
  newAccount,
  newDrama,
  wait,
  uuid,
  rowOf,
  asActor,
} from "../../../db/test/drama-lab.ts";

test("the start time is that of the plays that started, failures are counted beside it, and a stall is in the numbers", async () => {
  for (let i = 1; i <= 90; i++) await event({ start: i * 10 });
  for (let i = 0; i < 10; i++) await event({ start: null, watched: 0, to: 0, outcome: "failed" });
  await event({ stall: 7000 });
  await rollAll();
  const [row] = await days();
  assert.equal(row.failures, 10);
  assert.equal(row.start_p50_ms, 500);
  assert.equal(row.start_p95_ms, 900, "a tap that never became a picture has no start time");
  assert.equal(row.starts, 101);
  assert.equal(row.stall_ms, 7000);
});

test("sources, the curve of who is still there, and the breakdowns", async () => {
  const at = [0, 10_000, 20_000, 40_000];
  const share = await shareCode();
  for (const [i, to] of at.entries())
    await event({
      to,
      ...(i === 0
        ? { source: "share", cover: 1, share }
        : { source: "feed", cover: 2, region: "UP" }),
      first: "share",
    });
  await rollAll();
  const [row] = await days();
  assert.deepEqual(row.sources, { feed: 3, share: 1 });
  assert.equal(row.curve.length, 100);
  assert.deepEqual(
    [row.curve[0], row.curve[24], row.curve[25], row.curve[49], row.curve[50], row.curve[99]],
    [4, 3, 2, 2, 1, 1],
  );
  assert.deepEqual(await counts("region"), [["UP", 3, 3]]);
  assert.deepEqual(await counts("cover"), [
    ["1", 1, 1],
    ["2", 3, 3],
  ]);
  assert.deepEqual(await counts("share"), [[share, 1, 1]]);
  assert.deepEqual(
    await counts("first"),
    [["share", 4, 4]],
    "what brought the viewer, beside where each episode was opened",
  );
});

test("rare signals: how often and how many people, resends and strange dramas removed", async () => {
  const [a, b] = [uuid(), uuid()];
  /** @type {(kind: string, viewer: string, more?: any) => Promise<unknown>} */
  const signal = (kind, viewer, more = {}) =>
    admin.query(
      `insert into app.watch_signals (day, happened, at, id, viewer_id, drama_id, episode_id, kind)
    values ((now() at time zone 'Asia/Kolkata')::date, now() - interval '1 hour', now() - interval '1 hour', $1, $2, $3, $4, $5)`,
      [more.id ?? uuid(), viewer, more.drama ?? now.drama.id, more.episode ?? null, kind],
    );
  const twice = uuid();
  await signal("wall_seen", a, { episode: ep(6), id: twice });
  await signal("wall_seen", a, { episode: ep(6), id: twice });
  await signal("wall_seen", a, { episode: ep(6) });
  await signal("wall_seen", b, { episode: ep(6) });
  await signal("card_seen", a);
  await signal("comments_opened", b);
  await signal("card_seen", creator.id);
  await signal("card_tapped", a, { drama: uuid() });
  await rollAll();
  await rollAll();
  assert.deepEqual(await counts("wall_seen"), [["", 3, 2]]);
  assert.deepEqual(await counts("card_seen"), [["", 1, 1]]);
  assert.deepEqual(await counts("card_tapped"), []);
  assert.deepEqual(await counts("comments_opened"), [["", 1, 1]]);
});

test("cards shown: how often and to how many, by cover; one call sent twice counts once", async () => {
  const [a, b] = [uuid(), uuid()];
  const other = await newDrama(creator.id, { released: 6 });
  const cards = (/** @type {string} */ viewer, id = uuid()) =>
    admin.query(
      `insert into app.watch_cards (day, happened, at, id, viewer_id, list, dramas, places, covers)
    values ((now() at time zone 'Asia/Kolkata')::date, now() - interval '1 hour', now() - interval '1 hour', $1, $2, 'v7', $3, '{0,1,2}', '{1,null,3}')`,
      [id, viewer, [now.drama.id, other.id, uuid()]],
    );
  const twice = uuid();
  await cards(a, twice);
  await cards(a, twice);
  await cards(a);
  await cards(b);
  await cards(creator.id);
  await rollAll();
  await rollAll();
  assert.deepEqual(await counts("shown"), [
    ["", 3, 2],
    ["1", 3, 2],
  ]);
});

test("share links made up by the thousand get no line, and take no line away from a real one", async () => {
  await admin.query(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, outcome, share)
    select (now() at time zone 'Asia/Kolkata')::date, now(), now() - interval '1 hour', gen_random_uuid(), gen_random_uuid(), $1, n, 5000, 5000, 0, 5000, 100, 0, 'share', 'playing', 'x' || n from generate_series(1, 1500) n`,
    [ep(1)],
  );
  await rollAll();
  const share = await shareCode(ep(1));
  await event({ share });
  await rollAll();
  assert.deepEqual(await counts("share"), [[share, 1, 1]]);
  assert.equal((await days())[0].starts, 1501, "the plays themselves count");
});

test("a flood from one viewer can neither overflow a number nor stop the rollup", async () => {
  const viewer = uuid();
  await admin.query(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, outcome)
    select (now() at time zone 'Asia/Kolkata')::date, now(), now() - interval '1 hour', gen_random_uuid(), $1, $2, n, 900000, 900000, 0, 2147483647, 0, 900000, 'feed', 'finished' from generate_series(1, 6000) n`,
    [viewer, ep(1)],
  );
  await event({ watched: 4000 });
  await rollAll();
  await event({ viewer, ago: 60_000 * 20, watched: 900_000 });
  await rollAll();
  const [row] = await days();
  assert.equal(row.views, 2);
  assert.equal(row.starts, 11);
  assert.equal(row.watched_ms, 10 * 40_000 + 4000, "at most ten times the episode");
  assert.equal(row.finishes, 10);
});

test("a creator sees the numbers of the own dramas only", async () => {
  await event();
  await rollAll();
  const other = await newAccount();
  /** @param {string} who */
  const seenBy = async (who) => {
    const [row] = await asActor(
      who,
      "select (select count(*)::int from app.episode_days) as days, (select count(*)::int from app.day_counts) as counts",
    );
    return [row?.days, row?.counts];
  };
  await event({ region: "UP" });
  await rollAll();
  assert.deepEqual(
    await seenBy(creator.id),
    [1, 2],
    "one episode day, and its state and first source",
  );
  assert.deepEqual(await seenBy(other.id), [0, 0]);
  const [start] = await asActor(
    creator.id,
    "select app.quantile_ms(start_hist[1:210], 0.95) as p95 from app.episode_days",
  );
  assert.equal(start?.p95, 400, "worked out when somebody reads it");
  await assert.rejects(user.query("select * from app.watch_viewers"), { code: "42501" });
});

test("the worker makes 8 days of partitions at its start and says so when the default partition holds rows", async () => {
  await admin.query(`insert into app.watch_events (day, happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, stall_ms, source, outcome)
    values ('2020-01-01', '2020-01-01', gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 1, 1, 1, 0, 1, 0, 'feed', 'playing')`);
  await event({ ago: 60_000 });
  const p = spawn(
    process.execPath,
    [fileURLToPath(new URL("../dist/src/main.js", import.meta.url))],
    {
      env: { ...process.env, DATABASE_URL: links.app_worker, WORKER_ID: "w-days" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  /** @type {string[]} */
  const lines = [];
  for (const pipe of [p.stdout, p.stderr]) pipe.on("data", (b) => lines.push(String(b)));
  const until = Date.now() + 15_000;
  while (!lines.join("").includes("watch_rest_holds") && Date.now() < until) await wait(50);
  p.kill("SIGTERM");
  const exit = await new Promise((r) => p.on("exit", r));
  assert.equal(exit, 0, lines.join(""));
  assert.match(lines.join(""), /"msg":"watch_rest_holds".*"rows":1/u);
  const { n } = await rowOf(
    "select count(*)::int n from generate_series(0, 7) i where to_regclass('app.watch_events_' || to_char((now() at time zone 'Asia/Kolkata')::date + i, 'YYYYMMDD')) is not null",
  );
  assert.equal(n, 8);
  assert.equal(
    (await rowOf("select count(*)::int n from app.watch_events_rest where day > '2020-01-01'")).n,
    0,
  );
});
