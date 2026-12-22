// VD-518, VD-519: my inbox and my alerts. Entries are kinds and ids that the phone words; the text of a comment is read from
// the comment itself, so what is hidden, deleted or blocked is gone here too. A release has one row for all its followers.
import { Body, Controller, Get, Put, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { InboxView, ReadAt } from "@tribe/validators";
import { db, withActor } from "../../db";
import { LINES } from "./followed-posts";
import { caller, cursor, paged, reply, sentBody } from "./input";
import { FRESH } from "./mine";

const PAGE = 30;
/** The bell narrowed to what people say to me, or to what the platform tells me about my channel and my account. */
const VIEWS = {
  replies: ["reply", "mention", "heart"],
  channel: ["strike", "decision", "live", "held", "failed", "sign_in"],
} as const;
const ENTRIES = `app.inbox i left join app.comments c on c.id = i.comment_id and c.state = 'shown'
    left join app.episodes e on e.id = i.episode_id
  where i.account_id = $1 and i.created_at > now() - interval '90 days' and (i.comment_id is null or c.id is not null)
    and ($2::text[] is null or i.kind = any ($2))
    and not exists (select from app.blocks b where b.owner_id = $1 and b.account_id = case i.kind when 'heart' then c.owner_id else c.account_id end)`;
const LIST = `select i.id, i.kind, i.comment_id, c.parent_id, coalesce(c.episode_id, e.id) as episode_id, coalesce(c.drama_id, e.drama_id) as drama_id, c.body as text, i.note, ${FRESH("i.created_at")} as new, i.created_at,
    (select ch.name from app.channels ch where ch.owner_id = case i.kind when 'heart' then c.owner_id else c.account_id end and ch.state = 'active') as by,
    extract(epoch from i.created_at)::text as place
  from ${ENTRIES} and ($3::numeric is null or (i.created_at, i.id) < (to_timestamp($3::float8), $4::uuid))
  order by i.created_at desc, i.id desc limit ${String(PAGE)}`;
const UNREAD = `select count(*)::int as n from ${ENTRIES} and ${FRESH("i.created_at")}`;
// A phone without a network says it later: what came in between stays new, and an older word takes nothing back.
const READ = `insert into app.inbox_seen as s (account_id, seen_at) values ($1, least(now(), $2::timestamptz))
  on conflict (account_id) do update set seen_at = greatest(s.seen_at, excluded.seen_at)`;

// The bell of a drama counts before the bell of its channel; a drama in my list that I do not follow rings like "all" (VD-512.06).
// "all" tells what came out together (one hour), "some" one line a day. Nothing comes from a creator I blocked.
const unblocked =
  "not exists (select from app.blocks b where b.owner_id = $1 and b.account_id = d.owner_id)";
const ALERTS = `with bells as (select target_id, coalesce(max(alerts), 'all') as alerts, min(created_at) as created_at
      from app.marks where account_id = $1 and kind in ('follow', 'save') group by target_id),
    mine as (select d.id, d.title, b.alerts, b.created_at from bells b join app.dramas d on d.id = b.target_id where ${unblocked}
      union all select d.id, d.title, b.alerts, b.created_at from bells b join app.dramas d on d.channel_id = b.target_id
        where not exists (select from bells own where own.target_id = d.id) and ${unblocked})
  select m.id as drama_id, m.title, (array_agg(e.id order by e.number))[1] as episode_id, min(e.number) as first, max(e.number) as last,
    count(*)::int as count, max(r.released_at) as released_at, ${FRESH("max(r.released_at)")} as new
  from mine m join app.releases r on r.drama_id = m.id and r.released_at > greatest(m.created_at, now() - interval '30 days')
    join app.episodes e on e.id = r.episode_id
  where m.alerts <> 'none'
  group by m.id, m.title, date_trunc(case m.alerts when 'all' then 'hour' else 'day' end, r.released_at at time zone 'Asia/Kolkata')
  order by released_at desc, m.id limit 50`;

@Controller("api/v1/me")
export class InboxController {
  @Get("inbox")
  async inbox(@Query() query: Record<string, unknown>, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const asked = session && sentBody(res, InboxView, { view: query.view });
    if (!asked) return;
    const mine = [session.accountId, asked.view === undefined ? null : VIEWS[asked.view]];
    const body = await withActor(db(), session.ctx, async (c) => {
      const values = [...mine, ...cursor(query.after, "time")];
      const page = await c.query<{ id: string; place: string }>(LIST, values);
      const unread = await c.query<{ n: number }>(UNREAD, mine);
      return { unread: unread.rows[0]?.n ?? 0, ...paged(page.rows, PAGE, (entry) => entry.id) };
    });
    reply(res, body);
  }

  @Put("inbox/seen")
  async seen(@Body() body: unknown, @Res() res: Response): Promise<void> {
    const session = caller(res);
    const sent = session && sentBody(res, ReadAt, body);
    if (!sent) return;
    const values = [session.accountId, sent.read_at ?? null];
    await withActor(db(), session.ctx, (c) => c.query(READ, values));
    reply(res, { on: true });
  }

  @Get("alerts")
  async alerts(@Res() res: Response): Promise<void> {
    const session = caller(res);
    if (!session) return;
    const body = await withActor(db(), session.ctx, async (c) => {
      const releases = await c.query(ALERTS, [session.accountId]);
      const posts = await c.query(LINES, [session.accountId]);
      return { items: releases.rows, posts: posts.rows };
    });
    reply(res, body);
  }
}
