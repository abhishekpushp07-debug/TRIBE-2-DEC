// What the safety rounds need of the worker's outbox: one transaction with the worker's name bound to it.
import type { PoolClient } from "pg";

export interface Outbox {
  tx: <T>(kind: string | null, fn: (c: PoolClient) => Promise<T>) => Promise<T>;
}
