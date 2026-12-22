// VD-307: the worker's side of a takedown. The database already gave the files a new folder name (0024); here they move, the
// old folder goes, and the edge forgets it. Every step may run twice. The block list of viewers is written the same way.
import type { Pool, PoolClient } from "pg";
import type { Handler, Job } from "../outbox";
import type { Purge } from "./edge";

/** The store of finished packages. A key is "p/<drama>/<package>/<file>". */
export interface PackageStore {
  list(prefix: string): Promise<string[]>;
  copy(from: string, to: string): Promise<void>;
  remove(prefix: string): Promise<void>;
  put(key: string, text: string): Promise<void>;
}
interface Parts {
  purge: Purge | null;
  store: PackageStore | null;
  pool: Pool;
}

const AT_ONCE = 32;
const PACKAGE = /^[0-9a-f]{32}$/u;
const isPackage = (name: unknown): name is string => typeof name === "string" && PACKAGE.test(name);
/** The block list, at the edge function's fixed address: { "<pass id>": <Unix second when the block ends> }. */
const BLOCKED = "edge/blocked.json";

function movesOf(job: Job): [string, string | null][] {
  const moves: [string, unknown][] = Object.entries(job.payload.moves ?? {});
  return moves.map(([from, to]) => {
    const target = isPackage(to) ? to : null;
    if (!isPackage(from) || target !== to) throw new Error("bad purge event");
    return [from, target];
  });
}

async function move(
  store: PackageStore,
  drama: string,
  [from, to]: [string, string | null],
): Promise<string> {
  const old = `p/${drama}/${from}/`;
  if (to !== null) {
    const names = await store.list(old);
    for (let i = 0; i < names.length; i += AT_ONCE) {
      const some = names.slice(i, i + AT_ONCE);
      await Promise.all(
        some.map((name) => store.copy(name, `p/${drama}/${to}/${name.slice(old.length)}`)),
      );
    }
  }
  await store.remove(old);
  return old;
}

/** A file that was on its way into the cache during the purge is caught by one more, half a minute later. */
async function again(c: PoolClient, job: Job): Promise<void> {
  if (job.op_key.endsWith(":again")) return;
  const moves = Object.fromEntries(movesOf(job).map(([from]) => [from, null]));
  await c.query(
    `insert into app.outbox_events (topic, op_key, subject_id, payload, run_after)
     values ($1, $2, $3, $4, now() + interval '30 seconds') on conflict (op_key) do nothing`,
    [job.topic, `${job.op_key}:again`, job.subject_id, JSON.stringify({ moves })],
  );
}

// No pass lives longer than 7 days, and the API makes none for a blocked viewer, so an older block needs no line.
const LIST = `select coalesce(jsonb_object_agg(app.pass_id(viewer_id), extract(epoch from ends)::bigint), '{}')::text as list
  from (select viewer_id, least(until, created_at + interval '8 days') as ends from app.pass_blocks) b where ends > now()`;
async function blockList(pool: Pool): Promise<string> {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("select set_config('try.worker_id', 'edge-block', true)");
    const { rows } = await c.query<{ list: string }>(LIST);
    await c.query("commit");
    return rows[0]?.list ?? "{}";
  } finally {
    c.release();
  }
}

export function edgeHandlers({ purge, store, pool }: Parts): Record<string, Handler> {
  const ready = (): PackageStore => {
    if (!store) throw new Error("no package store");
    return store;
  };
  return {
    "edge.purge": {
      persistent: true,
      remote: async (job, signal) => {
        if (!purge) return;
        const old: string[] = [];
        for (const one of movesOf(job)) {
          signal?.throwIfAborted();
          old.push(await move(ready(), job.subject_id ?? "", one));
        }
        await purge(old, job.op_key, signal);
      },
      apply: again,
    },
    "edge.block": {
      persistent: true,
      // Two workers may write at once: whoever writes last looks again, so the file ends as the database says.
      remote: async () => {
        if (!purge) return;
        for (
          let list = await blockList(pool), last = "";
          list !== last;
          list = await blockList(pool)
        ) {
          await ready().put(BLOCKED, list);
          last = list;
        }
      },
      apply: () => Promise.resolve(),
    },
  };
}
