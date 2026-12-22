// VD-206. One row per unit of heavy work. A claim raises `attempt` and holds a lease; every later write names the attempt,
// the worker, a live lease and the file's generation, so a late result changes nothing. The database's clock decides.
import type { PoolClient, QueryResultRow } from "pg";

// Three ways an attempt ends early on purpose. Anything else that is thrown is our own fault and is tried again.

/** The file cannot be used, whatever we try. The creator sees the reason, and the second of the film where it shows. */
export class Refused extends Error {
  readonly reason: string;
  readonly notes: string[];
  constructor(reason: string, at?: number) {
    super(reason);
    this.reason = reason;
    this.notes = at === undefined ? [] : [`${reason} ${Math.round(at * 10) / 10}`];
  }
}
/** The job belongs to someone else now, or its owner took the file back. */
export class Lost extends Error {}
/** The disk is promised to other files. The job waits in the line and loses nothing. */
export class NoRoom extends Error {}

/** One worker transaction (Outbox.tx): the worker id is bound and remote calls are refused inside. */
export type Tx = <T>(work: (c: PoolClient) => Promise<T>) => Promise<T>;
export type Step = "download" | "inspect" | "judge" | "convert" | "pack" | "verify";
export interface Asset {
  id: string;
  /** Its drama, or the post whose picture it is (0150). */
  home: string;
  post_id: string | null;
  episode_id: string | null;
  kind: "episode" | "trailer" | "cover";
  bytes: number;
  checksums: string[];
  object_key: string;
  /** What the drama says about itself, null for a post; a mark inside the file can still set it. */
  ai_made: boolean | null;
}
export interface Job {
  id: string;
  attempt: number;
  generation: number;
  /** The package an earlier attempt began and never finished. */
  stray: string | null;
  asset: Asset;
}
type Held = Omit<Job, "asset"> & { asset_id: string; kind: string };
/** Two lines in one table: covers take a second, videos take minutes. */
export type Line = "quick" | "long";

const LEASE = "interval '60 seconds'";
const ATTEMPTS = 3;
const MINE = `j.id = $1 and j.attempt = $2 and j.leased_by = $3 and j.state = 'leased' and j.lease_until > now()
  and exists (select from app.media_assets m where m.id = j.asset_id and m.generation = j.generation and m.state = 'processing')`;
// Creators take turns: the one who waited longest for a turn goes next, with the lowest episode number first. The first
// part steps from creator to creator in the index; `materialized` keeps the order, so that one row is locked, not one each.
const WAITING = `with recursive who as (
    (select owner_id from app.media_jobs where state = 'queued' and line = $2 order by owner_id limit 1)
    union all
    select (select n.owner_id from app.media_jobs n where n.state = 'queued' and n.line = $2 and n.owner_id > who.owner_id
      order by n.owner_id limit 1) from who where who.owner_id is not null),
  turn as materialized (
    select owner_id from who where owner_id is not null
    order by (select max(claimed_at) from app.media_jobs s where s.owner_id = who.owner_id) nulls first, owner_id)
  select j.id from turn cross join lateral (
    select id from app.media_jobs q where q.state = 'queued' and q.line = $2 and q.owner_id = turn.owner_id and q.run_after <= now()
    order by q.place, q.id limit 1 for update skip locked) j limit 1`;
const EXPIRED = `select id from app.media_jobs where state = 'leased' and lease_until < now() and line = $2
  order by lease_until, id limit 1 for update skip locked`;

async function first<T extends QueryResultRow>(c: PoolClient, sql: string, args: unknown[]) {
  const { rows } = await c.query<T>(sql, args);
  return rows[0];
}

/** A file whose worker died goes first: behind a line that never runs empty it would wait for ever. The limit of attempts
 * means that a file which kills its workers goes first three times at most. */
async function take(c: PoolClient, me: string, line: Line): Promise<Held | undefined> {
  for (const next of [EXPIRED, WAITING]) {
    const held = await first<Held>(
      c,
      `update app.media_jobs set state = 'leased', leased_by = $1, lease_until = now() + ${LEASE}, claimed_at = clock_timestamp(),
         attempt = attempt + 1, step = 'download', preview = false
       where id = (${next}) returning id, asset_id, kind, generation, attempt, package as stray`,
      [me, line],
    );
    if (held) return held;
  }
  return undefined;
}

const end = (c: PoolClient, id: string, state: "done" | "dead") =>
  c.query(
    `update app.media_jobs set state = $2, preview = false, step = case $2 when 'done' then 'finished' else step end,
       percent = case $2 when 'done' then 100 else percent end, leased_by = null, lease_until = null where id = $1`,
    [id, state],
  );
const close = (
  c: PoolClient,
  held: Pick<Held, "asset_id" | "generation">,
  { state, reason, notes }: { state: "rejected" | "failed"; reason: string; notes: string[] },
) =>
  c.query(
    `update app.media_assets set state = $3, reason = $4, notes = $5, updated_at = now()
     where id = $1 and generation = $2 and state = 'processing'`,
    [held.asset_id, held.generation, state, reason, notes],
  );
/** Ends a job without a result. Its file fails with it, unless the owner took it back meanwhile. */
async function bury(c: PoolClient, held: Pick<Held, "id" | "asset_id" | "generation">) {
  await end(c, held.id, "dead");
  await close(c, held, { state: "failed", reason: "CONVERSION_FAILED", notes: [] });
}
/** Moves the file along with its job. Nothing comes back when the owner took it back or the job is of another kind. */
const open = (c: PoolClient, held: Held) =>
  first<Asset>(
    c,
    `update app.media_assets m set state = 'processing', reason = null, updated_at = now()
     where m.id = $1 and m.generation = $2 and m.kind = $3 and m.state in ('queued', 'processing')
     returning m.id, coalesce(m.drama_id, m.post_id) as home, m.post_id, m.episode_id, m.kind,
       m.bytes::float8 as bytes, m.checksums, m.object_key, (select d.ai_made from app.dramas d where d.id = m.drama_id) as ai_made`,
    [held.asset_id, held.generation, held.kind],
  );
const KINDS = /^(episode|trailer|cover)$/u;

export class Jobs {
  private readonly tx: Tx;
  private readonly me: string;
  constructor(tx: Tx, me: string) {
    this.tx = tx;
    this.me = me;
  }

  /** The next file of one line, or null. A file that already took three workers down is closed here. */
  claim(line: Line): Promise<Job | null> {
    return this.tx(async (c) => {
      const held = await take(c, this.me, line);
      if (!held) return null;
      if (!KINDS.test(held.kind))
        await c.query("update app.media_jobs set last_error = $2 where id = $1", [
          held.id,
          `no handler for ${held.kind}`,
        ]);
      const asset = await open(c, held);
      if (asset && held.attempt <= ATTEMPTS) return { ...held, asset };
      await bury(c, held);
      return null;
    });
  }

  /** Renews the lease and writes the progress. False: the job belongs to someone else now. */
  beat(job: Job, step: Step, percent: number): Promise<boolean> {
    return this.tx(async (c) => {
      const kept = await c.query(
        `update app.media_jobs j set lease_until = now() + ${LEASE}, step = $4, percent = greatest(percent, $5) where ${MINE}`,
        [job.id, job.attempt, this.me, step, percent],
      );
      return kept.rowCount === 1;
    });
  }

  /** Runs `write` in the transaction that proves this attempt still owns the job. False: nothing was written. */
  hold(job: Job, write: (c: PoolClient) => Promise<unknown>): Promise<boolean> {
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
  refuse(job: Job, reason: string, notes: string[] = []): Promise<boolean> {
    const held = { asset_id: job.asset.id, generation: job.generation };
    return this.finish(job, (c) => close(c, held, { state: "rejected", reason, notes }));
  }

  /** Something on our side went wrong: wait 30 s, then 2 minutes, then give up. */
  fail(job: Job, why: string): Promise<boolean> {
    return this.hold(job, async (c) => {
      await c.query(
        `update app.media_jobs set state = 'queued', preview = false, leased_by = null, lease_until = null, last_error = $2,
           run_after = now() + interval '30 seconds' * 4 ^ (attempt - 1) where id = $1`,
        [job.id, why.slice(0, 500)],
      );
      if (job.attempt >= ATTEMPTS) await bury(c, { ...job, asset_id: job.asset.id });
    });
  }

  /** A shutdown or a full disk is not the file's fault: the attempt is given back. Only after all work on it has stopped. */
  release(job: Job, waitS = 0): Promise<boolean> {
    return this.hold(job, (c) =>
      c.query(
        `update app.media_jobs set state = 'queued', preview = false, leased_by = null, lease_until = null, attempt = attempt - 1,
           run_after = now() + make_interval(secs => $2) where id = $1`,
        [job.id, waitS],
      ),
    );
  }
}

export interface Lease {
  /** Aborts when the job is lost. */
  signal: AbortSignal;
  report: (step: Step, percent: number) => void;
  stop: () => void;
}

/** Writes news once a second at most, and renews the lease every 5 s without any: a file taken back frees its worker within 10 s. */
export function keepLease(jobs: Pick<Jobs, "beat">, job: Job): Lease {
  const lost = new AbortController();
  let now: [Step, number] = ["download", 0];
  let written = now;
  let quiet = 0;
  let busy = false;
  async function turn(): Promise<void> {
    quiet++;
    if (busy || (now === written && quiet < 5)) return;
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
