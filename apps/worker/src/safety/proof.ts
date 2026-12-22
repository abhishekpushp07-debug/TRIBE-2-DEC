// VD-705.07: when a decision is carried out everywhere. A case is proved once no purge of its dramas is left to do; the second one,
// half a minute after the first, is done only when the supplier says that nothing is left at the edge (../watch/edge-purge).
import type { Clock } from "@tribe/policy";
import type { Outbox } from "./tx";

const PROVE = `with held as (select d.id, d.channel_id, d.owner_id from app.dramas d where d.id in (
      select o.subject_id from app.outbox_events o where o.state = 'queued' and o.topic = 'edge.purge'
      union select o.subject_id from app.outbox_events o where o.state in ('leased', 'dead') and o.topic = 'edge.purge')),
  over as (select c.id from app.cases c where c.decided_at is not null and c.proved_at is null
      and not exists (select from held d where c.target_id in (d.id, d.channel_id, d.owner_id)
        or (c.target_kind = 'episode' and d.id = (select e.drama_id from app.episodes e where e.id = c.target_id)))
    order by c.decided_at limit 1000 for update skip locked)
  update app.cases c set proved_at = greatest(c.decided_at, $1) from over where c.id = over.id`;
export async function proveCases(outbox: Outbox, clock: Clock): Promise<void> {
  await outbox.tx("safety.prove", (c) => c.query(PROVE, [clock.now()]));
}
