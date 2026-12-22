// VD-520: what a page of sends says, to which phones, and what became of it.
import type { PoolClient } from "pg";
import type { Phone } from "./sender";

// Every live phone of a person, except those that have it already and those whose own zone has night now. A page of one release
// is one text for all, so it is worded once.
const PHONES = `with s as materialized (select * from app.push_sends where id = any ($1::uuid[])),
  x as materialized (select d.items, app.push_data(d.items, $3) as data from (select distinct items from s) d)
  select d.id, d.key_id, d.token_sealed as sealed, s.id as send, s.tag, x.data, s.ends_at
  from s join x using (items) join app.devices d on d.account_id = s.account_id and app.phone_live(d) and not d.id = any (s.took)
  where s.loud or not app.is_quiet(app.alert_choice(s.account_id), ($2::timestamptz at time zone d.zone)::time)`;
/** The messages of these sends. `edge` is where the pictures lie; without it they have none. */
export async function phones(
  c: PoolClient,
  ids: string[],
  [now, edge]: [Date, string],
): Promise<Phone[]> {
  const { rows } = await c.query<Phone>(PHONES, [ids, now, edge]);
  return rows;
}

/** What a page did: its sends, the phones that took it, and those that did not. */
export interface Outcome {
  sends: string[];
  took: Phone[];
  dead: Phone[];
  later: Phone[];
}
const DONE = "delete from app.push_sends where id = any ($1::uuid[]) and not id = any ($2::uuid[])";
const PARTLY = `update app.push_sends s set took = s.took || x.phones
  from (select send, array_agg(phone) as phones from unnest($1::uuid[], $2::uuid[]) u(send, phone) group by send) x where s.id = x.send`;
const DEAD = "delete from app.devices where id = any ($1::uuid[])";
/** A send ends when each of its phones took it or is dead; else the others get it at the next try. */
export async function settle(c: PoolClient, page: Outcome, now: Date): Promise<void> {
  const open = page.later.map((phone) => phone.send);
  await c.query(DONE, [page.sends, open]);
  if (open.length > 0) {
    const had = [...page.took, ...page.dead].filter((phone) => open.includes(phone.send));
    await c.query(PARTLY, [had.map((phone) => phone.send), had.map((phone) => phone.id)]);
  }
  await c.query(DEAD, [page.dead.map((phone) => phone.id)]);
  await tally(c, now, { sent: page.took.length, refused: page.dead.length });
}

const TALLY = `insert into app.push_days as d (day, sent, refused, dropped) values (($1::timestamptz at time zone 'Asia/Kolkata')::date, $2, $3, $4)
  on conflict (day) do update set sent = d.sent + excluded.sent, refused = d.refused + excluded.refused, dropped = d.dropped + excluded.dropped`;
/** Adds to the numbers of the day that staff see. */
export async function tally(
  c: PoolClient,
  now: Date,
  { sent = 0, refused = 0, dropped = 0 }: { sent?: number; refused?: number; dropped?: number },
): Promise<void> {
  if (sent + refused + dropped > 0) await c.query(TALLY, [now, sent, refused, dropped]);
}
