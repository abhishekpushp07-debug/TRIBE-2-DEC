// One of the two workers of alert-lag.ts: the safety loops as the worker runs them, on a clock that stands ahead. Its supplier is
// the process that started it: a call counts as taken when that one answers. No address of a phone leaves this process.
import { once } from "node:events";
import pg from "pg";
import { Outbox } from "../../apps/worker/dist/src/outbox.js";
import { startSafety } from "../../apps/worker/dist/src/safety/index.js";
import type { PushSender } from "../../apps/worker/dist/src/social/sender.js";

const { DATABASE_URL, PUSH_TOKEN_KEYS: keys = "", AHEAD_MS } = process.env;
const clock = { now: () => new Date(Date.now() + Number(AHEAD_MS)) };
const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 10 });
const options = { leaseMs: 30_000, batch: 5, maxAttempts: 1, backoffMs: 1 };
const send: PushSender = async (messages, signal) => {
  process.send?.(messages.map(({ data }) => data));
  await once(process, "message", { signal });
  return { dead: [] };
};
const log = (msg: string, fields: object): void => {
  if (msg.endsWith("_error") || msg.endsWith("_nobody")) console.error(msg, fields);
};
const outbox = new Outbox(pool, clock, `w-${String(process.pid)}`, {}, options);
const stop = startSafety(outbox, clock, { log, rings: { send, keys } });
async function end(): Promise<void> {
  await stop();
  await pool.end();
  process.disconnect();
}
process.once("SIGTERM", () => void end());
process.once("disconnect", () => process.exit()); // also when the run was killed
