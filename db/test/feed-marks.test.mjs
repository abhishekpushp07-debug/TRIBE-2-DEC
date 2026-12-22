// VD-420.06 (plan 07): what people really did reaches the ranking: once through every table its three views read.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { lab } from "./safety-kit.ts";
import { refreshInputs } from "../../apps/worker/dist/src/feed/inputs.js";

const db = await lab("feed_marks");
after(() => db.close());

const LIKE = "insert into app.marks (account_id, target_id, kind) values ($1, $2, 'like')";
const FOLLOW =
  "insert into app.marks (account_id, target_id, kind, alerts) values ($1, $2, 'follow', 'all')";
const SHARE = "select app.share(array[$1::uuid], $2, $3, '192.0.2.7')";
const HIDE =
  "insert into app.hides (account_id, target_id, kind, reason) values ($1, $2, 'drama', $3)";
const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
const link = (/** @type {number} */ n) => `aaaaaaaaa${n}`;

test("VD-420.06 likes, follows, shares, hides and reports of a drama reach the ranking, each from its own table", async () => {
  const d = await db.drama();
  const people = await Promise.all(Array.from({ length: 6 }, async () => (await db.person()).id));
  const [liker = "", fan = "", sharer = "", hider = "", knower = "", reporter = ""] = people;
  await db.as(liker, LIKE, [liker, d.id]);
  await db.as(liker, LIKE, [liker, d.episodes[1]]);
  await db.as(fan, FOLLOW, [fan, d.id]);
  await db.as(fan, FOLLOW, [fan, d.channel]); // a word on the channel, not on the drama
  await db.as(sharer, SHARE, [sharer, d.id, link(1)]);
  await db.as(sharer, SHARE, [sharer, d.episodes[0], link(2)]);
  await db.as(hider, HIDE, [hider, d.id, "kind"]);
  await db.as(knower, HIDE, [knower, d.id, "seen"]);
  await db.report(d.id, "violence", { who: reporter });
  const marks = await db.worker(
    `select viewer_id as id, kind, count(*)::int as n, bool_and((made_at at time zone 'Asia/Kolkata')::date = ${TODAY}) as today
     from app.viewer_marks where drama_id = $1 group by 1, 2 order by 2`,
    [d.id],
  );
  assert.deepEqual(marks, [
    { id: fan, kind: "follow", n: 1, today: true },
    { id: hider, kind: "hide", n: 1, today: true },
    { id: liker, kind: "like", n: 2, today: true },
    { id: reporter, kind: "report", n: 1, today: true },
    { id: sharer, kind: "share", n: 2, today: true },
  ]);
  assert.deepEqual(
    await db.worker("select from app.viewer_marks where drama_id <> $1", [d.id]),
    [],
  );
});

test("VD-403.09, VD-420.06 watching, hearts, hides and shows of the real tables become one day of a drama", async () => {
  const d = await db.drama();
  const people = await Promise.all(Array.from({ length: 5 }, async () => (await db.person()).id));
  const [one = "", two = "", three = ""] = people;
  await db.admin("update app.media_assets set duration_ms = 90000 where drama_id = $1", [d.id]);
  // Known since yesterday, so they count in full.
  await db.admin(
    `insert into app.watch_viewers (day, kind, subject_id, viewer_id, n, watched_ms, played_ms)
     select ${TODAY} - back, 'play', $1, v, 1, 60000, 45000 from unnest($2::uuid[]) v, generate_series(0, 1) back`,
    [d.episodes[0], people],
  );
  await db.admin(
    `insert into app.watch_viewers (day, kind, subject_id, viewer_id, n) select ${TODAY}, 'shown', $1, v, 1 from unnest($2::uuid[]) v`,
    [d.id, people],
  );
  await db.admin(
    "insert into app.feed_lists (kind, language, genre, version, built_at, dramas) values ('trial', 'hi', '', 1, now(), array[$1::uuid])",
    [d.id],
  );
  await db.as(one, LIKE, [one, d.id]);
  await db.as(two, SHARE, [two, d.id, link(3)]);
  await db.report(d.id, "violence", { who: three });
  const stranger = (await db.person()).id;
  await db.as(stranger, LIKE, [stranger, d.id]); // he never watched it
  await refreshInputs({ pool: db.workers, worker: "w-1" }, new Date());
  const day = await db.admin(
    `select viewers::float8, shares::float8, hearts::float8, hides::float8, shows from app.rank_days where drama_id = $1 and day = ${TODAY}`,
    [d.id],
  );
  assert.deepEqual(day, [{ viewers: 5, shares: 2.5, hearts: 2, hides: 1, shows: 5 }]);
});
