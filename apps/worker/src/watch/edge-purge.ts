// VD-307: the worker's side of a takedown. The database already gave the files a new folder name (0024); here they move, the
// old folder goes, and the edge forgets it. Every step may run twice. The block list of viewers is written the same way.
import type { Pool, PoolClient } from "pg";
import { each, type Store } from "@tribe/store";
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
/** The store of finished packages. A key is "p/<drama>/<package>/<file>", and that of a cover "c/<drama>/<package>/<file>". */
type PackageStore = Pick<Store, "copy" | "putJson" | "remove"> & {
  list: (prefix: string) => Promise<{ key: string }[]>;
};
/** The supplier, the store and the connections of the takedowns. Without both of the first two nothing was ever public. */
export interface Edge {
  purge: Purge | null;
  store: PackageStore | null;
  pool: Pool;
}

/** Folders side by side; with eight files of each that is 32 calls, and the store takes 40. */
const FOLDERS_AT_ONCE = 4;
export const LIST_SECONDS = 5;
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

/** A folder that a try before this one has moved is empty and costs one call. */
async function move(store: PackageStore, old: string, to: string | null): Promise<void> {
  const files = await store.list(old);
  if (files.length === 0) return;
  if (to !== null) {
    const target = old.replace(/[^/]+\/$/u, `${to}/`);
    await each(files, ({ key }) => store.copy(key, target + key.slice(old.length)));
  }
  await store.remove(old);
}

/** Moves one name of a drama: its package, and its picture when it is a cover. Which are covers is asked once for all. */
async function moverOf(store: PackageStore, drama: string) {
  const covers = await store.list(`c/${drama}/`);
  return async ([name, to]: [string, string | null]): Promise<void> => {
    const cover = `c/${drama}/${name}/`;
    if (covers.some(({ key }) => key.startsWith(cover))) await move(store, cover, to);
    await move(store, `p/${drama}/${name}/`, to);
  };
}

const AGAIN = ":again";
/**
 * A file that was on its way into the cache during the purge is caught by one more, half a minute later. That one is done only
 * when the supplier says so; then nothing is left at the old address, and its line leaves the block list.
 */
async function again(c: PoolClient, job: Job): Promise<void> {
  const old = movesOf(job).map(([from]) => from);
  if (job.op_key.endsWith(AGAIN)) {
    await c.query("delete from app.edge_blocks where kind = 'package' and name = any($1)", [old]);
    return;
  }
  const moves = Object.fromEntries(old.map((from) => [from, null]));
  await c.query(
    `insert into app.outbox_events (topic, op_key, subject_id, payload, run_after)
     values ($1, $2, $3, $4, now() + interval '30 seconds') on conflict (op_key) do nothing`,
    [job.topic, `${job.op_key}${AGAIN}`, job.subject_id, JSON.stringify({ moves })],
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
const EARLIER = `select exists (select from (
    select payload from app.outbox_events where state = 'queued' and topic = 'edge.purge' and subject_id = $1
    union all select payload from app.outbox_events where state = 'leased' and topic = 'edge.purge' and subject_id = $1) o,
  jsonb_each_text(o.payload -> 'moves') m where m.value = any ($2)) as moving`;
async function waitTurn(pool: Pool, job: Job, from: readonly string[]): Promise<void> {
  const { rows } = await asWorker(pool, "edge-purge", (c) =>
    c.query<{ moving: boolean }>(EARLIER, [job.subject_id, from]),
  );
  if (rows[0]?.moving !== false) throw new Error("an earlier move of these files is not done");
}

/** Two workers may write at once: whoever writes last looks again, so the file ends as the database says. */
export async function writeBlocks(
  store: PackageStore,
  pool: Pool,
  signal?: AbortSignal,
): Promise<void> {
  let list = await blockList(pool);
  for (let last = ""; list !== last; list = await blockList(pool)) {
    signal?.throwIfAborted(); // a change that is missed here has an event of its own
    await store.putJson(BLOCKED, list, LIST_SECONDS);
    last = list;
  }
}

/**
 * One episode and the videos it had last week are a few folders. More are the whole drama, and its new ones are in no cache yet:
 * one purge for all of it. The covers are named every time: whether one of them is a cover is known only until its files have moved.
 */
const foldersOf = (drama: string, moves: [string, string | null][]): string[] => {
  const few = moves.length > FOLDERS_AT_ONCE ? [] : moves.map(([name]) => `${name}/`);
  const folders = few.length > 0 ? few : [""];
  return ["c", "p"].flatMap((root) => folders.map((folder) => `${root}/${drama}/${folder}`));
};

export function edgeHandlers({ purge, store, pool }: Edge): Record<string, Handler> {
  const ready = (): PackageStore => {
    if (!store) throw new Error("no package store");
    return store;
  };
  const block = async (signal?: AbortSignal) => {
    if (purge) await writeBlocks(ready(), pool, signal);
  };
  /** The order counts: refused at the edge, closed in the store, then out of the cache. */
  const takeDown = async (job: Job, signal?: AbortSignal): Promise<boolean> => {
    const moves = movesOf(job);
    const drama = job.subject_id ?? "";
    await block(signal);
    const from = moves.map(([name]) => name);
    await waitTurn(pool, job, from);
    const mover = await moverOf(ready(), drama);
    const work = async (one: [string, string | null]) => {
      signal?.throwIfAborted();
      await mover(one);
    };
    await each(moves, work, FOLDERS_AT_ONCE);
    return purge ? purge(foldersOf(drama, moves), job.op_key, signal) : true;
  };
  return {
    "edge.purge": {
      persistent: true,
      remote: async (job, signal) => {
        if (!purge && !store) return; // no files and no edge: nothing was ever public
        const done = await takeDown(job, signal);
        if (!done && job.op_key.endsWith(AGAIN))
          throw new Error("the edge still works on the purge");
      },
      apply: again,
    },
    "edge.block": {
      persistent: true,
      remote: (_job, signal) => block(signal),
      apply: () => Promise.resolve(),
    },
  };
}
