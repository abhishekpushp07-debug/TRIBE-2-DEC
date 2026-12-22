// TEST-DOUBLE(provider=remote-delivery, paid=yes): stands in for a paid delivery provider (SMS, email, push).
// TEST-ONLY outbox handlers for the P004 probes (loaded when OUTBOX_PROBE_HANDLERS=1). The remote side is a test-double
// provider at PROBE_PROVIDER_URL that records calls by op key, so a crash between the call and the commit can reconcile.
import type { Handler } from "../outbox";
const effect = (kind: string) => async (c: import("pg").PoolClient, job: { op_key: string; subject_id: string | null }) => {
  if (!(await c.query("select to_regclass('_spine_probe.effects') t")).rows[0].t) return;  // preview database: no probe tables
  await c.query("insert into _spine_probe.effects (op_key, kind, subject_id) values ($1, $2, $3) on conflict (op_key) do nothing", [job.op_key, kind, job.subject_id]);
};
export function probeHandlers(providerUrl: string): Record<string, Handler> {
  const deliver: Handler = {
    reread: async (c, job) => (await c.query("select 1 from _spine_probe.notes where id = $1 and state = 'open'", [job.subject_id])).rowCount === 1,
    apply: effect("delivered"),
  };
  if (providerUrl) {
    deliver.remote = async (job, signal) => (await fetch(`${providerUrl}/charge`, { method: "POST", signal, headers: { "content-type": "application/json" }, body: JSON.stringify({ op_key: job.op_key }) })).json();
    deliver.reconcile = async (job, signal) => { const r = await fetch(`${providerUrl}/status/${encodeURIComponent(job.op_key)}`, { signal }); return r.status === 200 ? r.json() : null; };
  }
  /** Holds its connection for three seconds, as a big write or a wait for a lock does. */
  const slow: Handler = { apply: async (c) => { await c.query("select pg_sleep(3)"); } };
  return {
    "probe.slow.a": slow, "probe.slow.b": slow, "probe.slow.c": slow,
    "edge.purge": { apply: () => Promise.resolve() },  // where a worker has the real consumer, that one runs
    "probe.deliver": deliver,
    "probe.fail": { apply: async () => { throw new Error("probe consumer failure (planned)"); } },
  };
}
