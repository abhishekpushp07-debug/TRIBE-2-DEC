// VD-307: the worker's side of a takedown. The database already gave the files a new folder name (0024); here they move, the
// old folder goes, and the edge forgets it. Every step may run twice. The block list of viewers is written the same way.
import type { Pool, PoolClient } from "pg";
import type { Purge } from "./edge";
import { asWorker } from "./tx";

/** What this file reads of an outbox event, and one handler of it (../outbox). */
interface Job {
  topic: string;
  op_key: string;
  subject_id: string | null;
  payload: Record<string, unknown>;
}
interface Handler {
  persistent: boolean;
  remote?: (job: Job, signal?: AbortSignal) => Promise<unknown>;
  apply: (c: PoolClient, job: Job) => Promise<void>;
}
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
/** The block list, at the edge function's fixed address: { "<kind>:<name>": <Unix second when the line ends> }, see 0024. */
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

/**
 * A file that was on its way into the cache during the purge is caught by one more, half a minute later. After that nothing is
 * left at the old address, and its line leaves the block list.
 */
async function again(c: PoolClient, job: Job): Promise<void> {
  const old = movesOf(job).map(([from]) => from);
  if (job.op_key.endsWith(":again")) {
    await c.query("delete from app.edge_blocks where kind = 'package' and name = any($1)", [old]);
    return;
  }
  const moves = Object.fromEntries(old.map((from) => [from, null]));
  await c.query(
    `insert into app.outbox_events (topic, op_key, subject_id, payload, run_after)
     values ($1, $2, $3, $4, now() + interval '30 seconds') on conflict (op_key) do nothing`,
    [job.topic, `${job.op_key}:again`, job.subject_id, JSON.stringify({ moves })],
  );
}

const LINES = `with old as (delete from app.edge_blocks where until <= now())
  select coalesce(jsonb_object_agg(kind || ':' || name, extract(epoch from until)::bigint), '{}')::text as list from app.edge_blocks where until > now()`;
const blockList = (pool: Pool): Promise<string> =>
  asWorker(pool, "edge-block", async (c) => {
    const { rows } = await c.query<{ list: string }>(LINES);
    return rows[0]?.list ?? "{}";
  });

// A drama that is hidden, shown and hidden again has two events: the files of the later one are still on their way until the
// earlier one is done, whichever a worker takes first.
const EARLIER = `select exists (select from app.outbox_events o, jsonb_each_text(o.payload -> 'moves') m
  where o.topic = 'edge.purge' and o.subject_id = $1 and o.state <> 'done' and m.value = any ($2)) as moving`;
async function waitTurn(pool: Pool, job: Job, from: readonly string[]): Promise<void> {
  const { rows } = await asWorker(pool, "edge-purge", (c) =>
    c.query<{ moving: boolean }>(EARLIER, [job.subject_id, from]),
  );
  if (rows[0]?.moving !== false) throw new Error("an earlier move of these files is not done");
}

/** Two workers may write at once: whoever writes last looks again, so the file ends as the database says. */
async function writeBlocks(store: PackageStore, pool: Pool, signal?: AbortSignal): Promise<void> {
  let list = await blockList(pool);
  for (let last = ""; list !== last; list = await blockList(pool)) {
    signal?.throwIfAborted(); // a change that is missed here has an event of its own
    await store.put(BLOCKED, list);
    last = list;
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
        if (!purge && !store) return; // no files and no edge: nothing was ever public
        const moves = movesOf(job);
        if (purge) await writeBlocks(ready(), pool, signal); // the order counts: refused at the edge, closed in the store, then out of the cache
        await waitTurn(
          pool,
          job,
          moves.map(([from]) => from),
        );
        const old: string[] = [];
        for (const one of moves) {
          signal?.throwIfAborted();
          old.push(await move(ready(), job.subject_id ?? "", one));
        }
        await purge?.(old, job.op_key, signal);
      },
      apply: again,
    },
    "edge.block": {
      persistent: true,
      remote: async (_job, signal) => {
        if (purge) await writeBlocks(ready(), pool, signal);
      },
      apply: () => Promise.resolve(),
    },
  };
}
