// VD-824.22: when a version of the app crashes, hangs or is killed for one in a hundred of the phones that play with it, a line in the
// log names the version, the kind and the place it happened most. The phones tell it with their next records.
import type { Keeper } from "./days";
import { asWorker } from "./tx";

interface Bad {
  app: string;
  kind: string;
  faults: number;
  phones: number;
  place: string | null;
}
// A phone that plays sends a record at least once a minute, so one minute of raw rows holds them all. Under five notes in ten
// minutes nothing is said: a handful of phones is no share of anything.
const LOOK = `
with told as (
    select app, kind, count(*)::int as faults, mode() within group (order by place) as place
    from app.app_faults where at > now() - interval '10 minutes' group by app, kind having count(*) >= 5),
  seen as (
    select app, count(distinct viewer_id)::int as phones from app.watch_events
    where at > now() - interval '1 minute' and day >= ((now() - interval '1 minute') at time zone 'Asia/Kolkata')::date
      and app in (select app from told) group by app)
select app, kind, faults, coalesce(phones, 0) as phones, place from told left join seen using (app)
  where faults * 100 >= coalesce(phones, 0) order by app, kind`;

export async function tellFaults({ pool, worker, log }: Keeper): Promise<void> {
  const { rows } = await asWorker(pool, worker, (c) => c.query<Bad>(LOOK));
  for (const bad of rows) log("app_version_faults", { ...bad });
}
