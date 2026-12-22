// VD-404 (plan 07): what counts as a show of a drama in its trial, from the phone's call through the intake and the rollup.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { beacon, call, send, ticket } from "./beacon-lab.ts";
import { counts, countNow, creator, ep, now, rollAll } from "./roll-lab.ts";
import {
  admin,
  indiaDay,
  makeDay,
  newAccount,
  read,
  rowOf,
  rowsOf,
  uuid,
  uuids,
} from "./drama-lab.ts";

await makeDay(await indiaDay(0));
/** The drama of the test is in its trial, for this part of the viewers. @param {string} drama @param {number} most */
const trial = (drama, most = 1) =>
  admin.query(
    "insert into app.trials (drama_id, state, share, most) values ($1, 'open', $2, $2) on conflict (drama_id) do update set most = $2",
    [drama, most],
  );
beforeEach(() => trial(now.drama.id));
/** @param {readonly string[]} dramas */
const cards = (dramas) => ({
  id: uuid(),
  at: Date.now(),
  list: "home",
  shown: dramas.map((drama, place) => ({ drama, place, cover: place % 3 })),
});
const shows = () => counts("trial");
const strange = async () =>
  (await rowOf("select sum(unknown)::int as n from app.watch_rolls", [])).n;

test("VD-404.01 a visit of the home screen sends its 20 cards as one row inside a call it makes anyway", async () => {
  const viewer = uuid();
  const dramas = [now.drama.id, ...uuids(19)];
  const said = await read(await send(ticket(viewer), [beacon()], { cards: cards(dramas) }));
  assert.deepEqual([said.accepted, said.dropped, said.reasons], [2, 0, {}]);
  const rows = await rowsOf("select dramas, places from app.watch_cards where viewer_id = $1", [
    viewer,
  ]);
  assert.deepEqual(rows, [{ dramas, places: dramas.map((_, place) => place) }]);
});

test("VD-404.01 a row of 31 cards and a card without an id are dropped and counted; unknown dramas count for nobody", async () => {
  const before = await strange();
  /** @param {readonly string[]} dramas */
  const told = async (dramas) => {
    const { accepted, dropped, reasons } = await read(
      await send(ticket(), [], { cards: cards(dramas) }),
    );
    return [accepted, dropped, reasons];
  };
  assert.deepEqual(await told(uuids(31)), [0, 1, { shown: 1 }]);
  assert.deepEqual(await told([now.drama.id, "no id"]), [1, 0, { shown: 1 }]);
  assert.deepEqual(await told([now.drama.id, ...uuids(3)]), [1, 0, {}]);
  await countNow();
  assert.equal((await strange()) - before, 3);
  const numbers = await rowsOf("select distinct drama_id as id from app.day_counts");
  assert.deepEqual(numbers, [{ id: now.drama.id }]);
});

test("VD-404.02 one batch sent three times and five visits of one viewer are one show, and a day counted anew gives the same rows", async () => {
  const [viewer, member] = [uuid(), await newAccount()];
  const text = ticket(viewer);
  const batch = cards([now.drama.id]);
  for (let sent = 0; sent < 3; sent += 1) await send(text, [], { cards: batch });
  for (let visit = 0; visit < 5; visit += 1) await send(text, [], { cards: cards([now.drama.id]) });
  for (let visit = 0; visit < 5; visit += 1)
    await send(ticket(member.id, { member: true }), [], { cards: cards([now.drama.id]) });
  await send(ticket(creator.id, { member: true }), [], { cards: cards([now.drama.id]) });
  await countNow();
  assert.deepEqual(await shows(), [["", 2, 2]], "the guest and the member, and never the creator");
  const day = () =>
    Promise.all([
      rowsOf("select * from app.watch_viewers order by day, viewer_id, subject_id, kind, key"),
      rowsOf("select * from app.day_counts order by day, drama_id, kind, key"),
    ]);
  const first = await day();
  await rollAll();
  assert.deepEqual(await day(), first, "read again");
  await admin.query("truncate app.watch_viewers, app.day_counts");
  await rollAll();
  const sorted = (/** @type {typeof first} */ all) =>
    all.map((rows) =>
      rows.map((/** @type {any} */ row) => ({ ...row, seen: row.seen?.toSorted() })),
    );
  assert.deepEqual(sorted(await day()), sorted(first), "made anew");
});

test("VD-404.02 a guest who signs in stays one person: what he sends again, and what he sees as a member, is no second show", async () => {
  const [who, text] = [await newAccount(), ticket()];
  const batch = cards([now.drama.id]);
  await send(text, [], { cards: batch });
  await countNow();
  await call("POST merge", { who, ticket: text });
  await send(text, [], { cards: batch });
  await send(ticket(who.id, { member: true }), [], { cards: cards([now.drama.id]) });
  await countNow();
  assert.deepEqual(await shows(), [["", 1, 1]]);
});

test("VD-404.09 10,000 opens and 10,000 made-up rows from one address move the trial by one", async () => {
  const drama = now.drama.id;
  for (let sent = 0; sent < 10_000; sent += 200)
    await Promise.all(
      Array.from({ length: 200 }, () =>
        send(ticket(), [beacon({ episode: ep(1), outcome: "finished" })], {
          cards: cards([drama]),
        }),
      ),
    );
  await countNow();
  const stored = await rowOf("select count(distinct viewer_id)::int as n from app.watch_cards", []);
  assert.equal(stored.n, 10_000);
  assert.deepEqual(await shows(), [["", 1, 1]]);
});

test("VD-404.09 a show counts only for a viewer the trial was for, and no address stands in a row", async () => {
  const drama = now.drama.id;
  const who = [];
  for (let i = 0; i < 40; i += 1) who.push(await newAccount());
  await trial(drama, 0.3);
  for (const { id } of who) await send(ticket(id, { member: true }), [], { cards: cards([drama]) });
  await countNow();
  const drawn = await rowOf(
    "select count(*)::int as n from unnest($1::uuid[]) v where app.trial_draw(v, $2) < 0.3",
    [who.map(({ id }) => id), drama],
  );
  assert.ok(drawn.n > 3 && drawn.n < 25);
  assert.deepEqual(await shows(), [["", drawn.n, drawn.n]]);
  await send(ticket(), [], { cards: cards([drama]) });
  const [row] = await rowsOf(
    "select to_jsonb(c)::text as all from app.watch_cards c where source is not null",
  );
  assert.doesNotMatch(row.all, /127\.0\.0|::1/u);
});

test("VD-403.04 the id of a new guest and of a new account tells when it was made, so the ranking knows who is new", async () => {
  const { ticket: text } = await read(await call("POST ticket", {}));
  const guest = Buffer.from(text, "base64url").toString("hex", 2, 18);
  const { id } = await newAccount();
  const made = await rowsOf(
    "select abs(extract(epoch from now() - uuid_extract_timestamp(id)))::int < 60 as now from unnest($1::uuid[]) id",
    [[guest, id]],
  );
  assert.deepEqual(made, [{ now: true }, { now: true }]);
});
