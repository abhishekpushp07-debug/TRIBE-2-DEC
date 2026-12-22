// VD-521, VD-706: what a creator hears about a planned release that is held or failed, and about a decision or a strike. It
// stands outside the three pushes a day, and by night it rings only within two hours of the release. Who holds, fails or decides
// writes the inbox entry with ring_at; a crash before the last step sends it again under the same tag.
import type { PoolClient } from "pg";
import type { Phone } from "./sender";

// The hours of the phone the creator used last decide for all of them.
const RING = `with due as (select i.id, z.zone, case when i.due_at between $1::timestamptz - interval '2 hours' and $1::timestamptz + interval '2 hours'
        then null else app.quiet_until(z.zone, $1) end as quiet
      from app.inbox i left join lateral (select d.zone from app.devices d where d.account_id = i.account_id order by d.seen_at desc limit 1) z on true
      where i.ring_at <= $1 order by i.ring_at limit 20 for update of i skip locked)
  update app.inbox i set ring_at = case when due.zone is not null then coalesce(due.quiet, $1::timestamptz + interval '2 minutes') end
    from due where i.id = due.id returning i.id, due.zone is not null and due.quiet is null as now`;
const PHONES = `select d.id, d.key_id, d.token_sealed as sealed, 'notice:' || i.id as tag, case
      when i.kind in ('decision', 'strike') then jsonb_build_object('kind', i.kind, 'notice_id', i.id)
      else jsonb_build_object('kind', i.kind, 'drama_id', m.id, 'episode_id', e.id, 'title', m.title, 'number', e.number, 'note', i.note) end as data
  from app.inbox i join app.devices d on d.account_id = i.account_id and app.phone_live(d)
    left join app.episodes e on e.id = i.episode_id left join app.dramas m on m.id = e.drama_id
  where i.id = any ($1::uuid[]) and (e.id is not null or i.kind in ('decision', 'strike'))`;
const RUNG = "update app.inbox set ring_at = null where id = any ($1::uuid[])";

/** The notices that ring now, and the live phones of their creators. */
export async function ringing(
  c: PoolClient,
  now: Date,
): Promise<{ ids: string[]; phones: Phone[] }> {
  const { rows } = await c.query<{ id: string; now: boolean }>(RING, [now]);
  const ids = rows.filter((row) => row.now).map((row) => row.id);
  if (ids.length === 0) return { ids, phones: [] };
  const phones = await c.query<Phone>(PHONES, [ids]);
  return { ids, phones: phones.rows };
}
/** Marks them as rung. */
export async function rung(c: PoolClient, ids: string[]): Promise<void> {
  await c.query(RUNG, [ids]);
}
