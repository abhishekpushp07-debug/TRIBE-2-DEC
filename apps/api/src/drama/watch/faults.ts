// VD-824.22: what ended the app on a phone, told with its next records. It is rare, so it is written beside the batches and at once,
// and nothing in the row leads to the phone or the person.
import { db } from "../../db";
import type { Fault } from "./parse";

const KEEP = `insert into app.app_faults (id, happened, app, kind, place)
  select id, to_timestamp(ms / 1000.0), app, kind, place
  from unnest($1::uuid[], $2::bigint[], $3::text[], $4::text[], $5::text[]) as f (id, ms, app, kind, place)
  on conflict do nothing`;

export async function keepFaults(faults: readonly Fault[]): Promise<void> {
  await db().query(KEEP, [
    faults.map((f) => f.said.id),
    faults.map((f) => f.ms),
    faults.map((f) => f.said.app),
    faults.map((f) => f.said.kind),
    faults.map((f) => f.said.place ?? null),
  ]);
}
