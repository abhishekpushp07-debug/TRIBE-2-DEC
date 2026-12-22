// VD-117.11 (plan 07): while the grants cannot be read, whoever asks for them holds a connection until the database gives the
// statement up. So they never hold more than half of the pool, and the pages of the free episodes keep the other half.
import { db } from "../../db";
import { HashSlots as Slots } from "../../identity/api";

const pool: { half?: Slots } = {};

/** The rest wait a second in order. Then it is the pool's own answer: no connection was free in time. */
export async function readGrants<T>(work: () => Promise<T>): Promise<T> {
  pool.half ??= new Slots(Math.ceil(db().options.max / 2));
  const read = await pool.half.run(work);
  if (read === undefined) throw new Error("timeout expired");
  return read;
}
