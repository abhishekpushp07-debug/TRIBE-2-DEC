// P004 H–M, P, S, T (REQ-1307..1311, 1314, 1316, 1317, 1321): the outbox engine. Workers claim bounded batches with
// FOR UPDATE SKIP LOCKED, re-read the subject before acting, make remote calls outside any transaction (after a crash
// they reconcile first), apply the effect under the deterministic op key, and retry with backoff plus jitter into `dead`.
import type { Pool, PoolClient } from "pg";
import { type Clock, inScope, outbound } from "@tribe/policy";

export type Job = { id: string; topic: string; payload: Record<string, unknown>; op_key: string; subject_id: string | null; actor_id: string | null; attempts: number };
export type Handler = {
  /** In a transaction: is the subject still eligible? false → `skipped_stale`, no effect. */
  reread?: (c: PoolClient, job: Job) => Promise<boolean>;
  /** After a crash (attempts > 1): ask the provider whether the remote effect already happened. */
  reconcile?: (job: Job, signal?: AbortSignal) => Promise<unknown | null>;
  /** The remote call, outside every transaction. */
  remote?: (job: Job, signal?: AbortSignal) => Promise<unknown>;
  /** In a transaction: write the local effect (unique by op key) and anything it implies. */
  apply: (c: PoolClient, job: Job, remote: unknown) => Promise<void>;
};
export type OutboxOptions = { leaseMs: number; batch: number; maxAttempts: number; backoffMs: number; crashAfterRemote?: boolean; random?: () => number;
  /** P005 E: a remote call (or reconcile) that has not answered after this long fails the attempt, so a hung provider costs one backoff, not a lease. */
  remoteTimeoutMs?: number };

export class Outbox {
  /** The injected clock's time (P004 F): jobs outside this class read time through here, never the system time directly. */
  now(): Date { return this.clock.now(); }
  constructor(private pool: Pool, private clock: Clock, private workerId: string, private handlers: Record<string, Handler>, private o: OutboxOptions) {}

  /** A worker transaction: worker id (and job kind) bound transaction-locally, remote calls refused inside. */
  async tx<T>(kind: string | null, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect(); let discard = false;
    try {
      await c.query("begin");
      await c.query("select set_config('try.worker_id', $1, true), set_config('try.job_kind', $2, true)", [this.workerId, kind ?? ""]);
      return await inScope(async () => { const r = await fn(c); await c.query("commit"); return r; });
    } catch (e) { await c.query("rollback").catch(() => { discard = true; }); throw e; } finally { c.release(discard); }
  }

  /** `beforeCommit` lets the concurrency harness hold the claim transaction open at a barrier (tests only). */
  claim(n = this.o.batch, beforeCommit?: (rows: Job[]) => Promise<void>): Promise<Job[]> {
    const now = this.clock.now();
    return this.tx(null, async (c) => { const rows = (await c.query(
      `update app.outbox_events set state = 'leased', leased_by = $1, lease_until = $2, attempts = attempts + 1
        where id in (select id from app.outbox_events where (state = 'queued' and run_after <= $3) or (state = 'leased' and lease_until < $3)
                     order by run_after, id for update skip locked limit $4)
        returning id, topic, payload, op_key, subject_id, actor_id, attempts, txid_current() as txid`,
      [this.workerId, new Date(now.getTime() + this.o.leaseMs), now, n])).rows; if (beforeCommit) await beforeCommit(rows); return rows; });
  }

  private finish(c: PoolClient, job: Job, state: "done" | "skipped_stale") {
    return c.query("update app.outbox_events set state = $3, done_at = $4, leased_by = null, lease_until = null where id = $1 and leased_by = $2 and state = 'leased'", [job.id, this.workerId, state, this.clock.now()]);
  }
  async process(job: Job): Promise<"done" | "skipped_stale" | "retry" | "dead" | "lost"> {
    const h = this.handlers[job.topic];
    try {
      if (!h) throw new Error(`no handler for ${job.topic}`);
      if (h.reread && !(await this.tx(job.topic, (c) => h.reread!(c, job)))) { await this.tx(job.topic, (c) => this.finish(c, job, "skipped_stale")); return "skipped_stale"; }
      let remote: unknown = null;
      if (h.remote) {
        if (job.attempts > 1 && h.reconcile) remote = await this.timed("reconcile", (sig) => h.reconcile!(job, sig));
        if (remote === null || remote === undefined) remote = await outbound(job.topic, () => this.timed("remote call", (sig) => h.remote!(job, sig)));
        if (this.o.crashAfterRemote) process.exit(86);  // test-only crash point between the remote call and the commit
      }
      const ok = await this.tx(job.topic, async (c) => {
        const mine = (await c.query("select 1 from app.outbox_events where id = $1 and leased_by = $2 and state = 'leased' for update", [job.id, this.workerId])).rowCount === 1;
        if (!mine) return false;
        await h.apply(c, job, remote); await this.finish(c, job, "done"); return true;
      });
      return ok ? "done" : "lost";
    } catch (e) { return this.fail(job, e instanceof Error ? e.message : String(e)); }
  }
  /** Wall-clock timeout for network calls (the injected clock governs scheduling, not sockets). */
  private timed<T>(what: string, fn: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const ms = this.o.remoteTimeoutMs ?? 10_000; const ac = new AbortController(); let timer: NodeJS.Timeout | undefined;
    const t = new Promise<never>((_, no) => { timer = setTimeout(() => { ac.abort(); no(new Error(`${what} timeout after ${ms} ms`)); }, ms); });
    return Promise.race([fn(ac.signal), t]).finally(() => clearTimeout(timer));
  }
  /** Exponential backoff with jitter (0.5×–1.5×); after maxAttempts the job is `dead` with its reason. */
  async fail(job: Job, reason: string): Promise<"retry" | "dead"> {
    const dead = job.attempts >= this.o.maxAttempts;
    const delay = Math.round(this.o.backoffMs * 2 ** (job.attempts - 1) * (0.5 + (this.o.random ?? Math.random)()));
    await this.tx(null, (c) => c.query(
      "update app.outbox_events set state = $3, run_after = $4, last_error = $5, leased_by = null, lease_until = null where id = $1 and leased_by = $2",
      [job.id, this.workerId, dead ? "dead" : "queued", new Date(this.clock.now().getTime() + (dead ? 0 : delay)), reason.slice(0, 500)]));
    return dead ? "dead" : "retry";
  }
  /** Drain: hand claimed-but-unstarted jobs back. */
  release(jobs: Job[]): Promise<unknown> {
    return jobs.length ? this.tx(null, (c) => c.query("update app.outbox_events set state = 'queued', leased_by = null, lease_until = null, attempts = greatest(attempts - 1, 0) where id = any($1) and leased_by = $2 and state = 'leased'", [jobs.map((j) => j.id), this.workerId])) : Promise.resolve();
  }
  /** The audited replay command: a dead job is queued again and the operator and reason are recorded. */
  replay(jobId: string, operator: string, reason: string): Promise<boolean> {
    return this.tx("ops.replay", async (c) => {
      const r = await c.query("update app.outbox_events set state = 'queued', attempts = 0, run_after = $2, last_error = null where id = $1 and state = 'dead'", [jobId, this.clock.now()]);
      if (r.rowCount !== 1) return false;
      await c.query("insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('operator', $1, 'outbox.replay', $2, $3)", [operator, jobId, JSON.stringify({ reason })]);
      return true;
    });
  }
  /** REQ-1321: outbox age, queue depth, retries and dead letters. */
  metrics(): Promise<{ queued: number; leased: number; dead: number; done: number; retries: number; oldest_queued_age_s: number }> {
    return this.tx(null, async (c) => {
      const r = (await c.query(`select count(*) filter (where state = 'queued')::int queued, count(*) filter (where state = 'leased')::int leased,
          count(*) filter (where state = 'dead')::int dead, count(*) filter (where state = 'done')::int done, coalesce(sum(greatest(attempts - 1, 0)), 0)::int retries,
          coalesce(extract(epoch from ($1 - min(created_at) filter (where state = 'queued'))), 0)::float oldest_queued_age_s from app.outbox_events`, [this.clock.now()])).rows[0];
      return r;
    });
  }
}

/** D-144 (REQ-1317): a backfill as a worker job: small batches, each row re-read under its lock, one audit row per batch. */
export async function runBackfill(ob: Outbox, kind: string, batch: number): Promise<{ batches: number; rows: number }> {
  let batches = 0, rows = 0;
  for (;;) {
    const n = await ob.tx(kind, async (c) => {
      const ids = (await c.query("select id from _spine_probe.notes where body_chars is null order by id limit $1 for update skip locked", [batch])).rows.map((r) => r.id);
      if (!ids.length) return 0;
      const u = await c.query("update _spine_probe.notes set body_chars = length(body) where id = any($1) and body_chars is null", [ids]);
      await c.query("insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('worker', $1, 'backfill.batch', $2, $3)", [(await c.query("select app.worker_id() w")).rows[0].w, kind, JSON.stringify({ batch: batches + 1, rows: u.rowCount })]);
      return u.rowCount ?? 0;
    });
    if (!n) return { batches, rows };
    batches++; rows += n;
  }
}

/** D-146 (V-32): delete expired idempotency keys in small batches, oldest first, one audit row per batch. The cutoff is the
 *  earlier of the injected clock and the database clock, and the policy only exposes expired rows to app_worker anyway. */
export async function sweepExpiredKeys(ob: Outbox, batch: number): Promise<{ batches: number; rows: number }> {
  let batches = 0, rows = 0;
  for (;;) {
    const n = await ob.tx("idempotency.sweep", async (c) => {
      // No FOR UPDATE: that needs UPDATE rights the worker must not have. A second sweeper racing on the same rows just deletes 0.
      const d = await c.query("delete from app.idempotency_keys where id in (select id from app.idempotency_keys where expires_at < least($1::timestamptz, now()) order by expires_at limit $2)", [ob.now().toISOString(), batch]);
      if (!d.rowCount) return 0;
      await c.query("insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('worker', $1, 'idempotency.sweep', 'idempotency_keys', $2)", [(await c.query("select app.worker_id() w")).rows[0].w, JSON.stringify({ batch: batches + 1, rows: d.rowCount })]);
      return d.rowCount ?? 0;
    });
    if (!n) return { batches, rows };
    batches++; rows += n;
  }
}
