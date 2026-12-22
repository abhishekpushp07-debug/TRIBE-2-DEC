// VD-206. One row per unit of heavy work. A claim raises `attempt` and holds a lease; every later write names the attempt,
// the worker, a live lease and the file's generation, so a late result changes nothing. The database's clock decides.
import type { PoolClient, QueryResultRow } from "pg";

/** One worker transaction (Outbox.tx): the worker id is bound and remote calls are refused inside. */
export type Tx = <T>(work: (c: PoolClient) => Promise<T>) => Promise<T>;
export type Step = "download" | "inspect" | "judge" | "convert" | "pack" | "verify";
export interface Asset {
  id: string;
  drama_id: string;
  kind: "episode" | "trailer" | "cover";
  bytes: number;
  checksums: string[];
  object_key: string;
}
export interface Job {
  id: string;
  attempt: number;
  generation: number;
  asset: Asset;
}
type Held = Omit<Job, "asset"> & { asset_id: string };

const LEASE = "interval '60 seconds'";
const ATTEMPTS = 3;
const MINE = `j.id = $1 and j.attempt = $2 and j.leased_by = $3 and j.state = 'leased' and j.lease_until > now()
  and exists (select from app.media_assets m where m.id = j.asset_id and m.generation = j.generation)`;
// Two statements, waiting files first: one OR over both states could use neither index.
const NEXT = [
  "state = 'queued' and run_after <= now() order by run_after, id",
  "state = 'leased' and lease_until < now() order by lease_until, id",
];

async function first<T extends QueryResultRow>(c: PoolClient, sql: string, args: unknown[]) {
  const { rows } = await c.query<T>(sql, args);
  return rows[0];
}

async function take(c: PoolClient, me: string): Promise<Held | undefined> {
  for (const next of NEXT) {
    const held = await first<Held>(
      c,
      `update app.media_jobs set state = 'leased', leased_by = $1, lease_until = now() + ${LEASE},
         attempt = attempt + 1, step = 'download', percent = 0
       where id = (select id from app.media_jobs where ${next} limit 1 for update skip locked)
       returning id, asset_id, generation, attempt`,
      [me],
    );
    if (held) return held;
  }
  return undefined;
}

const end = (c: PoolClient, id: string, state: "done" | "dead") =>
  c.query(
    `update app.media_jobs set state = $2, step = case $2 when 'done' then 'finished' else step end,
       percent = case $2 when 'done' then 100 else percent end, leased_by = null, lease_until = null where id = $1`,
    [id, state],
  );
const close = (c: PoolClient, held: Omit<Held, "id" | "attempt">, [state, reason]: string[]) =>
  c.query(
    `update app.media_assets set state = $3, reason = $4, updated_at = now() where id = $1 and generation = $2`,
    [held.asset_id, held.generation, state, reason],
  );
async function bury(c: PoolClient, held: Omit<Held, "attempt">): Promise<void> {
  await end(c, held.id, "dead");
  await close(c, held, ["failed", "CONVERSION_FAILED"]);
}

export class Jobs {
  private readonly tx: Tx;
  private readonly me: string;
  constructor(tx: Tx, me: string) {
    this.tx = tx;
    this.me = me;
  }

  /** The next file to work on, or null. A file that already took three workers down is closed here. */
  claim(): Promise<Job | null> {
    return this.tx(async (c) => {
      const held = await take(c, this.me);
      if (!held) return null;
      const asset =
        held.attempt > ATTEMPTS
          ? undefined
          : await first<Asset>(
              c,
              `update app.media_assets set state = 'processing', reason = null, updated_at = now()
               where id = $1 and generation = $2 and state in ('queued', 'processing')
               returning id, drama_id, kind, bytes::float8 as bytes, checksums, object_key`,
              [held.asset_id, held.generation],
            );
      if (asset) return { ...held, asset };
      await bury(c, held);
      return null;
    });
  }

  /** Renews the lease and writes the progress. False: the job belongs to someone else now. */
  beat(job: Job, step: Step, percent: number): Promise<boolean> {
    return this.tx(async (c) => {
      const kept = await c.query(
        `update app.media_jobs j set lease_until = now() + ${LEASE}, step = $4, percent = $5 where ${MINE}`,
        [job.id, job.attempt, this.me, step, percent],
      );
      return kept.rowCount === 1;
    });
  }

  /** Runs `write` in the transaction that proves this attempt still owns the job. False: nothing was written. */
  private hold(job: Job, write: (c: PoolClient) => Promise<unknown>): Promise<boolean> {
    return this.tx(async (c) => {
      const sql = `select 1 from app.media_jobs j where ${MINE} for update`;
      if (!(await first(c, sql, [job.id, job.attempt, this.me]))) return false;
      await write(c);
      return true;
    });
  }

  finish(job: Job, write: (c: PoolClient) => Promise<unknown>): Promise<boolean> {
    return this.hold(job, async (c) => {
      await write(c);
      await end(c, job.id, "done");
    });
  }

  /** The file itself is not usable. Trying again would change nothing, so the creator gets the reason now. */
  refuse(job: Job, reason: string): Promise<boolean> {
    return this.finish(job, (c) =>
      close(c, { asset_id: job.asset.id, generation: job.generation }, ["rejected", reason]),
    );
  }

  /** Something on our side went wrong: wait 30 s, then 2 minutes, then give up. */
  fail(job: Job, why: string): Promise<boolean> {
    return this.hold(job, async (c) => {
      await c.query(
        `update app.media_jobs set state = 'queued', leased_by = null, lease_until = null, last_error = $2,
           run_after = now() + interval '30 seconds' * 4 ^ (attempt - 1) where id = $1`,
        [job.id, why.slice(0, 500)],
      );
      if (job.attempt >= ATTEMPTS) await bury(c, { ...job, asset_id: job.asset.id });
    });
  }

  /** A shutdown is not the file's fault: the attempt is given back. Only after all work on it has stopped. */
  release(job: Job): Promise<boolean> {
    return this.hold(job, (c) =>
      c.query(
        `update app.media_jobs set state = 'queued', leased_by = null, lease_until = null, attempt = attempt - 1,
           run_after = now() where id = $1`,
        [job.id],
      ),
    );
  }
}

export interface Lease {
  /** Aborts when the job is lost. */
  signal: AbortSignal;
  report(step: Step, percent: number): void;
  stop(): void;
}

/** Writes news once a second at most, and renews the lease every 15 s without any. */
export function keepLease(jobs: Pick<Jobs, "beat">, job: Job): Lease {
  const lost = new AbortController();
  let now: [Step, number] = ["download", 0];
  let written = now;
  let quiet = 0;
  let busy = false;
  async function turn(): Promise<void> {
    quiet++;
    if (busy || (now === written && quiet < 15)) return;
    busy = true;
    written = now;
    quiet = 0;
    try {
      if (!(await jobs.beat(job, ...now))) lost.abort(new Error("the lease was lost"));
    } catch {
      written = ["download", -1]; // the database is away: try again next second, the lease decides
    }
    busy = false;
  }
  const timer = setInterval(() => void turn(), 1000);
  return {
    signal: lost.signal,
    report: (step, percent) => {
      now = [step, Math.min(99, Math.floor(percent))];
    },
    stop: () => {
      clearInterval(timer);
    },
  };
}
