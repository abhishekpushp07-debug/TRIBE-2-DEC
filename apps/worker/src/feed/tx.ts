// One transaction of the feed's jobs, bound to this worker for row security.
import type { Pool, PoolClient } from "pg";

export interface Desk {
  readonly pool: Pool;
  readonly worker: string;
}

export async function inWorker<T>(
  { pool, worker }: Desk,
  run: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  let broken = false;
  // A connection that drops while it is held says so here too; unheard, that would end the worker. The query itself rejects.
  const dropped = () => {
    broken = true;
  };
  client.on("error", dropped);
  try {
    await client.query("begin");
    await client.query("select set_config('try.worker_id', $1, true)", [worker]);
    const value = await run(client);
    await client.query("commit");
    return value;
  } catch (error) {
    await client.query("rollback").catch(dropped);
    throw error;
  } finally {
    client.off("error", dropped);
    client.release(broken);
  }
}

const INDIA_MS = 330 * 60_000; // one offset, no summer time
/** The clock of India as if it were UTC: its date is the India day. */
export const inIndia = (now: Date): Date => new Date(now.getTime() + INDIA_MS);
export const indiaDay = (now: Date): string => inIndia(now).toISOString().slice(0, 10);
