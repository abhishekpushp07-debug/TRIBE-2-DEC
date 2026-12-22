// VD-707.01: five kinds of decision, each open to one appeal: strikes for 6 months, everything else for a year.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import {
  another,
  appeal,
  appealed,
  judged,
  noticeOf,
  noticesOf,
  removed,
  taken,
} from "../../../db/test/appeal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned, removal } from "../../../db/test/safety-kit.ts";

const world = await served("kinds");
const { db, call } = world;
after(world.close);
const words = { text: "please look again" };

/** One decision of each kind against a creator of its own; how long it is open. */
const decisions = {
  strike: {
    open: "6 months",
    make: async () => {
      const { d, owner } = await judged(db, true); // the warning before it
      await removal(db, { strike: true, drama: await another(db, d) });
      return owner;
    },
  },
  held: {
    open: "1 year",
    make: async () => {
      const { d, owner } = await owned(db);
      await db.report(d.id, "intimate_image");
      return owner;
    },
  },
  removed: { open: "1 year", make: async () => (await judged(db)).owner },
  rated: {
    open: "1 year",
    make: async () => {
      const { d, owner } = await owned(db);
      const rating = { rating: "UA16", descriptors: ["violence"] };
      const staff = await db.staff("reviewer");
      assert.equal((await call(`POST /staff/dramas/${d.id}/rating`, rating, staff)).status, 200);
      return owner;
    },
  },
  channel_ended: {
    open: "1 year",
    make: async () => {
      const { d, owner } = await owned(db);
      const staff = await db.staff("senior");
      await removed(db, staff, await taken(db, staff, ["channel", d.channel, "channel_end"]));
      return owner;
    },
  },
};
/** The first day in India whose decisions are open today, and the last day of what was decided a day before it. */
const EDGE = `select d::date::text as first, ((d - interval '1 day') + $1::interval)::date::text as over
  from (select (now() at time zone 'Asia/Kolkata')::date as today) t
  cross join lateral generate_series(t.today - 370, t.today, interval '1 day') d
  where (d + $1::interval)::date >= t.today order by d limit 1`;
/** The mark in a video's own file that says how it was made. */
const MARKED = `update app.media_assets set ai_marks = '{"ai": "yes"}' where drama_id = $1`;
/** Decided at half past eleven at night in India, `before` days before that first day. */
const MOVE = `update app.notices set created_at = ($2::date - $3::int + time '23:30') at time zone 'Asia/Kolkata' where id = $1`;

test("five kinds of decision: an appeal on the last day is taken, one on the day after is refused and names the day", async () => {
  for (const [kind, { open, make }] of Object.entries(decisions)) {
    const [edge] = await db.admin(EDGE, [open]);
    for (const late of [0, 1]) {
      const owner = await make();
      const notice = await noticeOf(world, owner, kind);
      assert.equal(notice.appeal, "possible", kind);
      await db.admin(MOVE, [notice.id, edge?.first, late]);
      const now = (await noticesOf(world, owner)).find((n) => n.id === notice.id);
      const answer = await appeal(world, owner, notice);
      const rows = await db.admin("select from app.appeals where notice_id = $1", [notice.id]);
      if (late === 0) {
        assert.deepEqual([now?.appeal, answer.status, rows.length], ["possible", 201, 1], kind);
        continue;
      }
      assert.deepEqual([now?.appeal, answer.status, rows.length], [null, 409, 0], kind);
      assert.equal(answer.body.code, "MOVE_REFUSED");
      assert.deepEqual(answer.body.issues, [
        { path: "notice", code: "too_late", last: edge?.over },
      ]);
    }
  }
});

test("two phones at once make one appeal; the other hears 409, and so does everybody who may not", async () => {
  const { owner } = await judged(db);
  const notice = await noticeOf(world, owner, "removed");
  const send = `POST /me/notices/${String(notice.id)}/appeal`;
  const gone = await db.person();
  await db.admin("update app.sessions set revoked_at = now() where account_id = $1", [gone.id]);
  assert.equal((await call(send, words)).status, 401, "no session");
  assert.equal((await call(send, words, gone)).status, 401, "an ended one");
  assert.equal((await call(send, words, await db.person())).status, 404, "somebody else");
  const both = await Promise.all([appeal(world, owner, notice), appeal(world, owner, notice)]);
  assert.deepEqual(both.map((a) => a.status).sort(), [201, 409]);
  const rows = await db.admin("select outcome from app.appeals where notice_id = $1", [notice.id]);
  assert.deepEqual(rows, [{ outcome: null }]);
  assert.equal((await appeal(world, owner, notice)).status, 409, "and never a second one");
});

test("an AI label has its appeal too: a won one takes the label off, and never a mark of the file itself", async () => {
  const label = { ai: true, reason: "own_look" };
  for (const marked of [false, true]) {
    const [{ d, owner }, staff] = [await owned(db), await db.staff("reviewer")];
    assert.equal((await call(`POST /staff/dramas/${d.id}/label`, label, staff)).status, 200);
    if (marked) await db.admin(MARKED, [d.id]);
    const id = await appealed(world, owner, "labelled");
    const decide = `POST /staff/appeals/${id}/decide`;
    assert.equal((await call(decide, { outcome: "overturned" }, staff)).status, 403, "the first");
    const answer = await call(decide, { outcome: "overturned" }, await db.staff("reviewer"));
    assert.equal(answer.status, marked ? 409 : 200);
    const [now] = await db.admin("select ai_made, ai_locked from app.dramas where id = $1", [d.id]);
    assert.deepEqual(now, { ai_made: marked, ai_locked: marked });
    const kinds = (await noticesOf(world, owner)).map((n) => n.kind);
    assert.equal(kinds.includes("label_removed"), !marked);
  }
});

test("what tells of a good end, or was taken back already, has no appeal", async () => {
  const { d, owner } = await owned(db);
  const [senior, c] = [await db.staff("senior"), await db.report(d.id, "intimate_image")];
  const [hold] = await db.admin("select id from app.restrictions where case_id = $1", [c.id]);
  const lift = `POST /staff/restrictions/${String(hold?.id)}/lift`;
  assert.equal((await call(lift, { why: "CLEARED" }, senior)).status, 200);
  for (const kind of ["held", "lifted"]) {
    const notice = await noticeOf(world, owner, kind);
    assert.equal(notice.appeal, null, kind);
    assert.equal((await appeal(world, owner, notice)).status, 409, kind);
  }
});
