// P004 H–M, P, S, T (REQ-1307..1311, 1314, 1316, 1317, 1321): the outbox engine. Workers claim bounded batches with
// FOR UPDATE SKIP LOCKED, re-read the subject before acting, make remote calls outside any transaction (after a crash
// they reconcile first), apply the effect under the deterministic op key, and retry with backoff plus jitter into `dead`.
import { setTimeout as sleep } from "node:timers/promises";
import type { Pool, PoolClient } from "pg";
import { type Clock, inScope, outbound } from "@tribe/policy";

export type Job = { id: string; topic: string; payload: Record<string, unknown>; op_key: string; subject_id: string | null; actor_id: string | null; attempts: number; lease_until: Date };
export type Handler = {
  /** In a transaction: is the subject still eligible? false → `skipped_stale`, no effect. */
  reread?: (c: PoolClient, job: Job) => Promise<boolean>;
  /** After a crash (attempts > 1): ask the provider whether the remote effect already happened. */
  reconcile?: (job: Job, signal?: AbortSignal) => Promise<unknown | null>;
  /** The remote call, outside every transaction. */
  remote?: (job: Job, signal?: AbortSignal) => Promise<unknown>;
  /** In a transaction: write the local effect (unique by op key) and anything it implies. */
  apply: (c: PoolClient, job: Job, remote: unknown) => Promise<void>;
  /** In the transaction that ends the job without `apply`: clear what only `apply` would have cleared. With attempts > 1 the remote
   *  call of an earlier try may have happened. */
  dropped?: (c: PoolClient, job: Job, as: "skipped_stale" | "dead") => Promise<void>;
  /** VD-307: never `dead`: a takedown is tried again, at most a minute and a half apart, until it is done. */
  persistent?: boolean;
};
const PERSISTENT_DELAY_MS = 60_000;
export type Log = (msg: string, fields?: Record<string, unknown>) => void;
/** `batch`: how many jobs of ONE topic a worker has in hand at once. Keep it under the pool's size: a slow `apply` holds a connection. */
export type OutboxOptions = { leaseMs: number; batch: number; maxAttempts: number; backoffMs: number; crashAfterRemote?: boolean; random?: () => number;
  /** P005 E: a remote call (or reconcile) that has not answered after this long fails the attempt, so a hung provider costs one backoff, not a lease. */
  remoteTimeoutMs?: number };
export const codeOf = (e: unknown): string => (e as { code?: string }).code ?? "error";
/** A claim takes milliseconds. One that takes this long has lost its server or waits for a lock: the next one gets another
 *  connection, and the one given up rolls back when it is let through at last. */
const CLAIM_MS = 5000;
/** `begin` takes no lock and a living server answers at once: no answer means a silent connection, which is then thrown away. */
export const BEGIN = { text: "begin", query_timeout: 2000 };
export const ROLLBACK = { text: "rollback", query_timeout: 1000 };  // on a silent connection it would wait in line for good
const KEEP_MS = 7 * 86_400_000;  // 0029 holds the same week: the database refuses an earlier deletion

export class Outbox {
  private readonly pool: Pool; private readonly clock: Clock; private readonly workerId: string;
  private readonly handlers: Record<string, Handler>; private readonly o: OutboxOptions;
  private get remoteMs(): number { return this.o.remoteTimeoutMs ?? 10_000; }
  constructor(pool: Pool, clock: Clock, workerId: string, handlers: Record<string, Handler>, o: OutboxOptions) {
    this.pool = pool; this.clock = clock; this.workerId = workerId; this.handlers = handlers; this.o = o;
  }

  /** A worker transaction: worker id (and job kind) bound transaction-locally, remote calls refused inside. */
  async tx<T>(kind: string | null, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const c = await this.pool.connect(); let discard = false;
    try {
      await c.query(BEGIN);
      await c.query("select set_config('try.worker_id', $1, true), set_config('try.job_kind', $2, true)", [this.workerId, kind ?? ""]);
      return await inScope(async () => { const r = await fn(c); await c.query("commit"); return r; });
    } catch (e) { await c.query(ROLLBACK).catch(() => { discard = true; }); throw e; } finally { c.release(discard); }
  }

  /**
   * Up to `n` due jobs of each of `topics`, each topic read in order on its own index. A topic without a consumer here is left
   * for a worker that has one (a new topic during a roll-out). What a dead worker held goes back to the queue first. This clock
   * counts whole milliseconds and the database thousandths of them, so all of the present millisecond is due.
   * What `beforeCommit` throws undoes the claim: `run` gives up a slow one with it, the tests hold two open at a barrier.
   */
  claim(n = this.o.batch, beforeCommit?: (rows: Job[]) => Promise<void>, topics = Object.keys(this.handlers)): Promise<Job[]> {
    const now = this.clock.now();
    return this.tx(null, async (c) => {
      await c.query(`update app.outbox_events set state = 'queued', leased_by = null, lease_until = null
        where id = any(array(select id from app.outbox_events where state = 'leased' and lease_until < $1 for update skip locked))`, [now]);
      // array(…) runs once and gives the planner a handful of ids; as a join it would guess a tenth of the queue and scan the table.
      const rows = (await c.query(
        `update app.outbox_events set state = 'leased', leased_by = $1, lease_until = $2, attempts = attempts + 1
          where id = any(array(select j.id from unnest($5::text[]) t (topic) cross join lateral (
            select id from app.outbox_events where state = 'queued' and topic = t.topic and run_after < $3
             order by run_after, id limit $4 for update skip locked) j))
          returning id, topic, payload, op_key, subject_id, actor_id, attempts, lease_until, txid_current() as txid`,
        [this.workerId, new Date(now.getTime() + this.o.leaseMs), new Date(now.getTime() + 1), n, topics])).rows;
      if (beforeCommit) await beforeCommit(rows);
      return rows;
    });
  }

  /**
   * Claims and works until `stop`, then lets the jobs in hand finish. Every topic has its own room of `batch` jobs, so a topic with
   * ten thousand slow ones holds back no other, as long as the pool has connections left: what may never wait gets an engine on a
   * pool of its own (main.ts). Inside one topic the order is `run_after`.
   */
  async run(stop: AbortSignal, pollMs: number, log: Log): Promise<void> {
    const inHand = new Map(Object.keys(this.handlers).map((topic) => [topic, new Set<Promise<void>>()]));
    while (!stop.aborted) {
      const open = [...inHand].filter(([, jobs]) => jobs.size < this.o.batch);
      const room = Math.min(...open.map(([, jobs]) => this.o.batch - jobs.size));  // one number for all keeps the claim's plan simple
      const claimed = open.length ? await this.timed("claim", (sig) => this.claim(room, async () => sig.throwIfAborted(), open.map(([topic]) => topic)), CLAIM_MS).catch((e) => { log("outbox_claim_error", { code: codeOf(e) }); return []; }) : [];
      for (const job of claimed) {
        const jobs = inHand.get(job.topic)!;
        const work: Promise<void> = this.work(job, log).finally(() => jobs.delete(work));
        jobs.add(work);
      }
      if (!claimed.length) await Promise.race([sleep(pollMs, undefined, { signal: stop }).catch(() => undefined), ...[...inHand.values()].flatMap((jobs) => [...jobs])]);
    }
    await Promise.all([...inHand.values()].flatMap((jobs) => [...jobs]));
  }
  /** Never rejects: when even the failure cannot be written, the lease ends and the job is taken again. */
  private async work(job: Job, log: Log): Promise<void> {
    const result = await this.process(job).catch((e) => { log("outbox_job_error", { job: job.id, code: codeOf(e) }); return "lost"; });
    if (result !== "done") log("outbox_job", { job: job.id, topic: job.topic, result });
  }

  /** False: the job is no longer this worker's, and nothing was written. `leased_by` is set only while a job is leased. The state is
   *  not named, or the planner reads the lease index, which grows with every job while an old snapshot is open. */
  private async finish(c: PoolClient, job: Job, state: "done" | "skipped_stale"): Promise<boolean> {
    const r = await c.query("update app.outbox_events set state = $3, done_at = $4, leased_by = null, lease_until = null where id = $1 and leased_by = $2 and attempts = $5", [job.id, this.workerId, state, this.clock.now(), job.attempts]);
    return r.rowCount === 1;
  }
  async process(job: Job): Promise<"done" | "skipped_stale" | "retry" | "dead" | "lost"> {
    const h = this.handlers[job.topic];
    try {
      if (!h) throw new Error(`no handler for ${job.topic}`);
      let remote: unknown = null;
      // An earlier try may have reached the supplier. An effect that happened is recorded, also when the subject has closed since.
      if (h.remote && h.reconcile && job.attempts > 1) remote = await this.timed("reconcile", (sig) => h.reconcile!(job, sig));
      const happened = remote !== null && remote !== undefined;
      if (!happened && h.reread && !(await this.tx(job.topic, (c) => h.reread!(c, job)))) {
        const mine = await this.tx(job.topic, async (c) => { const ok = await this.finish(c, job, "skipped_stale"); if (ok) await h.dropped?.(c, job, "skipped_stale"); return ok; });
        return mine ? "skipped_stale" : "lost";
      }
      if (h.remote) {
        if (!happened) {
          // A worker that stood still past its lease no longer owns the job, and a call must not outlive the lease either: another
          // worker may be making the same one by then.
          const left = job.lease_until.getTime() - this.clock.now().getTime();
          if (left <= 0) return "lost";
          remote = await outbound(job.topic, () => this.timed("remote call", (sig) => h.remote!(job, sig), Math.min(this.remoteMs, left)));
        }
        if (this.o.crashAfterRemote) process.exit(86);  // test-only crash point between the remote call and the commit
      }
      const ok = await this.tx(job.topic, async (c) => {
        const mine = (await c.query("select 1 from app.outbox_events where id = $1 and leased_by = $2 and attempts = $3 for update", [job.id, this.workerId, job.attempts])).rowCount === 1;
        if (!mine) return false;
        await h.apply(c, job, remote); await this.finish(c, job, "done"); return true;
      });
      return ok ? "done" : "lost";
    } catch (e) { return this.fail(job, e instanceof Error ? e.message : String(e)); }
  }
  /** Wall-clock timeout for network calls (the injected clock governs scheduling, not sockets). */
  private timed<T>(what: string, fn: (signal: AbortSignal) => Promise<T>, ms = this.remoteMs): Promise<T> {
    const ac = new AbortController(); let timer: NodeJS.Timeout | undefined;
    const t = new Promise<never>((_, no) => { timer = setTimeout(() => { ac.abort(); no(new Error(`${what} timeout after ${ms} ms`)); }, ms); });
    return Promise.race([(async () => fn(ac.signal))(), t])  // async: a throw before the call must also clear the timer
      .finally(() => clearTimeout(timer));
  }
  /** Exponential backoff with jitter (0.5×–1.5×); after maxAttempts the job is `dead` with its reason. `attempts` is the fence: a job
   *  that was taken again since, by this worker or another, is `lost` and stays as it is. */
  async fail(job: Job, reason: string): Promise<"retry" | "dead" | "lost"> {
    const persistent = this.handlers[job.topic]?.persistent === true;
    const dead = !persistent && job.attempts >= this.o.maxAttempts;
    const step = this.o.backoffMs * 2 ** (job.attempts - 1);
    const delay = Math.round((persistent ? Math.min(step, PERSISTENT_DELAY_MS) : step) * (0.5 + (this.o.random ?? Math.random)()));
    const written = await this.tx(job.topic, async (c) => {
      const r = await c.query(
        "update app.outbox_events set state = $3, run_after = $4, last_error = $5, leased_by = null, lease_until = null where id = $1 and leased_by = $2 and attempts = $6",
        [job.id, this.workerId, dead ? "dead" : "queued", new Date(this.clock.now().getTime() + (dead ? 0 : delay)), reason.slice(0, 500), job.attempts]);
      if (dead && r.rowCount === 1) await this.handlers[job.topic]?.dropped?.(c, job, "dead");
      return r.rowCount === 1;
    });
    if (!written) return "lost";
    return dead ? "dead" : "retry";
  }
  /**
   * Deletes up to `n` events that finished more than a week ago and says how many went; dead ones stay until a person looked.
   * The row's op_key stops a double for that week. A resend that can come later needs a row of its own that stays: a supplier's
   * event has app.provider_inbox, a command its receipt (24 hours), and each effect its own unique op_key.
   * It gives way to everything else: after 40 ms the database ends the deletion (57014) and the next round tries again, and the
   * commit waits for no disk, because a deletion that a crash undoes is simply done again.
   */
  sweep(n: number): Promise<number> {
    return this.tx(null, async (c) => {
      await c.query("select set_config('statement_timeout', '40', true), set_config('synchronous_commit', 'off', true)");
      return (await c.query(
        `delete from app.outbox_events where id = any(array(select id from app.outbox_events
          where state in ('done', 'skipped_stale') and done_at < $1 order by done_at limit $2 for update skip locked))`,
        [new Date(this.clock.now().getTime() - KEEP_MS), n])).rowCount ?? 0;
    });
  }
  /** The audited replay command: a dead job is queued again and the operator and reason are recorded. It keeps one attempt, so the
   *  next one asks the supplier first whether an earlier call went through. */
  replay(jobId: string, operator: string, reason: string): Promise<boolean> {
    return this.tx("ops.replay", async (c) => {
      const r = await c.query("update app.outbox_events set state = 'queued', attempts = 1, run_after = $2, last_error = null where id = $1 and state = 'dead'", [jobId, this.clock.now()]);
      if (r.rowCount !== 1) return false;
      await c.query("insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('operator', $1, 'outbox.replay', $2, $3)", [operator, jobId, JSON.stringify({ reason })]);
      return true;
    });
  }
  /**
   * REQ-1321: outbox age, queue depth, retries and dead letters, from a few index rows however long the backlog is. A count stops at
   * 1,001, which reads "more than a thousand". `retries` are events waiting for another try. `waiting` has every topic with an
   * event that is due, also one no worker here knows, and how long its most overdue event has been due, the longest first. The
   * oldest lease that is over counts too, from its end: nobody works on that job. The two `oldest` fields are the first of them.
   */
  metrics(): Promise<{ queued: number; leased: number; dead: number; retries: number; oldest_queued_age_s: number; oldest_queued_topic: string | null; waiting: { topic: string; age_s: number }[] }> {
    const upTo = (where: string, order: string) => `(select count(*)::int from (select 1 from app.outbox_events where ${where} order by ${order} limit 1001) q)`;
    return this.tx(null, async (c) => (await c.query(
      `with recursive first (topic, due) as (
         (select topic, run_after from app.outbox_events where state = 'queued' order by topic, run_after limit 1)
         union all
         select n.topic, n.run_after from first f cross join lateral (
           select topic, run_after from app.outbox_events where state = 'queued' and topic > f.topic order by topic, run_after limit 1) n
       ), waiting as (
         select topic, extract(epoch from $1 - min(due))::float age_s from (
           select topic, due from first
           union all (select topic, lease_until from app.outbox_events where state = 'leased' order by lease_until limit 1)) every
          where due <= $1 group by topic)
       select ${upTo("state = 'queued'", "topic, run_after")} queued, ${upTo("state = 'leased'", "lease_until")} leased,
         ${upTo("state = 'dead'", "run_after")} dead, ${upTo("state = 'queued' and attempts > 0", "run_after")} retries,
         coalesce((select max(age_s) from waiting), 0) oldest_queued_age_s, (select topic from waiting order by age_s desc limit 1) oldest_queued_topic,
         (select coalesce(json_agg(waiting order by age_s desc), '[]') from waiting) waiting`, [this.clock.now()])).rows[0]);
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
