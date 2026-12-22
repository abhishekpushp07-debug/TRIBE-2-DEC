// D-181. One timer for the whole API process. PostgreSQL owns expiry, locks and audit.
const hour = 3_600_000;
const retry = 60_000;
const betweenBatches = 25;
const betweenEvents = 5_000;
const batchSize = 500;
const query = "select app.sweep_expired_commands() as removed";
type Recovery = () => Promise<"applied" | "pending" | "empty" | "retry">;
interface Database {
  query(sql: string): Promise<{ rows: readonly { removed: unknown }[] }>;
}
interface Options {
  now: () => number;
  report: (event: string, fields: Record<string, unknown>) => void;
  recoveries?: readonly Recovery[];
}
interface Maintenance {
  stop(): void;
  readonly busy: boolean;
}

function validCount(n: unknown): n is number {
  if (typeof n !== "number" || !Number.isInteger(n)) return false;
  return n >= 0 && n <= batchSize;
}

async function sweep(pool: Database, options: Options): Promise<number> {
  try {
    const { rows } = await pool.query(query);
    const n = rows[0]?.removed;
    if (rows.length !== 1 || !validCount(n)) throw new Error("Invalid sweep count");
    if (n > 0) options.report("maintenance_sweep", { removed: n });
    return n === batchSize ? betweenBatches : hour;
  } catch {
    options.report("maintenance_failed", { task: "sweep" });
    return retry;
  }
}

async function recover(job: Recovery, options: Options): Promise<void> {
  let result;
  try {
    result = await job();
  } catch {
    result = "retry";
  }
  if (result === "pending") options.report("maintenance_pending", {});
  if (result === "retry") options.report("maintenance_failed", { task: "recover" });
}

/** Start after listen. Cancel the next attempt before draining the pool. */
export function startMaintenance(pool: Database, options: Options): Maintenance {
  const jobs = [...(options.recoveries ?? [])];
  let nextSweep = 0;
  let nextEvent = jobs.length === 0 ? Infinity : 0;
  let cursor = 0;
  let stopped = false;
  let busy = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function turn(): Promise<void> {
    busy = true;
    if (options.now() >= nextSweep) {
      const delay = await sweep(pool, options);
      nextSweep = options.now() + delay;
    }
    const job = jobs[cursor];
    if (!stopped && job && options.now() >= nextEvent) {
      cursor = (cursor + 1) % jobs.length;
      await recover(job, options);
      nextEvent = options.now() + betweenEvents;
    }
    busy = false;
    if (stopped) return;
    const wait = Math.max(1, Math.min(nextSweep, nextEvent) - options.now());
    timer = setTimeout(() => void turn(), wait);
    timer.unref();
  }
  void turn();
  return {
    get busy() {
      return busy;
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
