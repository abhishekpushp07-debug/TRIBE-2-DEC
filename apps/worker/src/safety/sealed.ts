// What was removed stays sealed for 180 days, longer under a legal hold, and is then taken out of the store (VD-704).
import type { Clock } from "@tribe/policy";
import type { Outbox } from "../outbox";

/** Deletes every object under a prefix; answers only when they are gone, and deleting nothing is fine. */
export type Remove = (prefix: string) => Promise<void>;

export interface Sealed {
  id: string;
  object_key: string;
  package: string | null;
  drama_id: string;
}
const DUE = `select a.id, a.object_key, a.package, a.drama_id
    from app.media_assets a join app.dramas d on d.id = a.drama_id
   where a.state <> 'expired' and a.created_at < $1::timestamptz - interval '180 days'
     and exists (select from app.restrictions r where r.effect = 'removal' and r.created_at < $1::timestamptz - interval '180 days'
       and (r.target_kind, r.target_id) in (('episode', a.episode_id), ('drama', a.drama_id), ('channel', d.channel_id), ('account', a.owner_id))
       and not exists (select from app.restriction_lifts l where l.restriction_id = r.id))
     and not app.kept_by_law(a.owner_id, a.drama_id, a.episode_id)
   order by a.id limit 100`;
const GONE = `update app.media_assets set state = 'expired', package = null, digest = null, manifest = null, updated_at = now()
   where id = $1`;

export async function eraseSealed(outbox: Outbox, clock: Clock, remove: Remove): Promise<void> {
  const { rows: due } = await outbox.tx("safety.sealed", (c) =>
    c.query<Sealed>(DUE, [clock.now()]),
  );
  await removeFiles(outbox, remove, due);
}
/** The store first, then the row: a file that could not be removed is met again by the next round. */
export async function removeFiles(
  outbox: Outbox,
  remove: Remove,
  files: readonly Sealed[],
): Promise<void> {
  for (const a of files) {
    await remove(a.object_key);
    if (a.package !== null) await remove(`p/${a.drama_id}/${a.package}/`);
    await outbox.tx("safety.sealed", (c) => c.query(GONE, [a.id]));
  }
}
