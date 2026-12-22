// VD-509.08: counts that stand still wake somebody before creators write in. A change waits some seconds; when the oldest has
// waited five minutes nobody counts. More than one process looks, and not only the one that counts: the row 'still' of
// count_passes, with the time of that change, makes one message of all of them, and one more when it is over.
import type { Work } from "./counts";

const LOOK = `with oldest as (select coalesce(min(made_at), 'infinity') as at from app.count_deltas),
  begun as (insert into app.count_passes (name, passed_at) select 'still', at from oldest where at <= now() - interval '5 minutes'
    on conflict do nothing returning 'counts_still' as message, passed_at),
  over as (delete from app.count_passes where name = 'still' and (select at from oldest) > now() - interval '5 minutes'
    returning 'counts_moving' as message, passed_at)
  select message, extract(epoch from now() - passed_at)::int as seconds from (table begun union all table over) x`;

export async function tellStill(
  work: Work,
  report: (message: string, fields: { seconds: number }) => void,
): Promise<void> {
  const { rows } = await work((c) => c.query<{ message: string; seconds: number }>(LOOK));
  for (const { message, seconds } of rows) report(message, { seconds });
}
