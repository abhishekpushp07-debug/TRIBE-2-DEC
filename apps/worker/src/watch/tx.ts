// One transaction under the worker's name, which row security asks for.
import type { Pool, PoolClient } from "pg";
import { BEGIN, ROLLBACK } from "../outbox";

export async function asWorker<T>(
  pool: Pool,
  worker: string,
  fn: (c: PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool.connect();
  let broken = false;
  try {
    await c.query(BEGIN);
    await c.query("select set_config('try.worker_id', $1, true)", [worker]);
    const out = await fn(c);
    await c.query("commit");
    return out;
  } catch (e) {
    await c.query(ROLLBACK).catch(() => {
      broken = true;
    });
    throw e;
  } finally {
    c.release(broken);
  }
}
