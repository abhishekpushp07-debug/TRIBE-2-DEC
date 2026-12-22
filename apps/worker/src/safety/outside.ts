// The list outside the database (VD-704, VD-719). A restored copy knows nothing of what was removed or deleted after it was
// made; these lines in the store tell it. Objects are only added, never changed.
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { HeldList } from "../edge/list";
import { LIST_SECONDS } from "../watch/edge-purge";
import type { Outbox } from "./tx";

/** The three calls of the store that are needed here. */
export interface Shelf {
  get: (key: string, file: string) => Promise<void>;
  /** A text that every cache asks for again after `seconds`. */
  putJson: (key: string, text: string, seconds: number) => Promise<void>;
  list: (prefix: string) => Promise<{ key: string }[]>;
}
const LIST = "outside/";
const URGENT = "outside/urgent/";
/** The play lane's file: what the edge refuses, each with the Unix second its line ends. */
const EDGE = "edge/";
const BLOCKED = "edge/blocked.json";

async function withFile<T>(work: (file: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "outside-"));
  try {
    return await work(join(dir, "part"));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
export const read = (shelf: Shelf, key: string): Promise<string> =>
  withFile(async (file) => {
    await shelf.get(key, file);
    return readFile(file, "utf8");
  });

interface Line {
  id: string;
  seq: string;
  kind: string;
  body: object;
}
const OPEN =
  "select id, seq, kind, body from app.outside_lines where sent_at is null order by seq limit 500";
/** A worker that dies between the store and the mark writes the same lines twice; a replay takes each once. */
export async function sendOutside(outbox: Outbox, shelf: Shelf): Promise<void> {
  const { rows } = await outbox.tx("safety.outside", (c) => c.query<Line>(OPEN));
  const [first] = rows;
  if (first === undefined) return;
  const text = rows.map(({ kind, body }) => JSON.stringify({ kind, body })).join("\n");
  await shelf.putJson(
    `${LIST}${first.seq.padStart(16, "0")}-${randomUUID()}.jsonl`,
    `${text}\n`,
    LIST_SECONDS,
  );
  await outbox.tx("safety.outside", (c) =>
    c.query("select app.outside_sent($1)", [rows.map((r) => r.id)]),
  );
}

const keysOf = async (shelf: Shelf, prefix: string): Promise<string[]> =>
  (await shelf.list(prefix)).map((o) => o.key).toSorted((a, b) => (a < b ? -1 : 1));

type Tally = Record<"applied" | "known" | "gone", number>;
const REPLAY = "select app.replay_line($1::jsonb ->> 'kind', $1::jsonb -> 'body') as did";
/** The operator runs it once after a restore, before the API is let in. */
export async function replayOutside(outbox: Outbox, shelf: Shelf): Promise<Tally> {
  const tally: Tally = { applied: 0, known: 0, gone: 0 };
  const keys = (await keysOf(shelf, LIST)).filter((key) => !key.startsWith(URGENT));
  for (const key of keys)
    for (const line of (await read(shelf, key)).trim().split("\n")) {
      const { rows } = await outbox.tx("safety.replay", (c) =>
        c.query<{ did: keyof Tally }>(REPLAY, [line]),
      );
      for (const { did } of rows) tally[did]++;
    }
  await takeUrgent(outbox, shelf);
  // The copy cannot know what the supplier's block list holds today: every line goes there once more (VD-304.04).
  await outbox.tx("safety.replay", (c) => c.query("delete from app.edge_held"));
  return tally;
}

// The table belongs to the play lane; without it nothing is taken and the lines wait.
const THERE = "select to_regclass('app.edge_blocks') is not null as yes";
const TAKE = `insert into app.edge_blocks (kind, name, until) select b ->> 'kind', b ->> 'name', (b ->> 'until')::timestamptz
    from (select $2::jsonb as b) x where app.urgent_new($1, b)
  on conflict (kind, name) do update set until = greatest(app.edge_blocks.until, excluded.until)`;
/** What was blocked by hand while the database was away; each line is taken once. */
export async function takeUrgent(outbox: Outbox, shelf: Shelf): Promise<void> {
  const open = (await keysOf(shelf, URGENT))
    .map((key) => ({ key, name: /(\d+)-([0-9a-f-]{36})\.json$/u.exec(key) }))
    .filter(({ name }) => name !== null && Number(name[1]) > Date.now());
  if (open.length === 0) return;
  const there = await outbox.tx("safety.urgent", (c) => c.query<{ yes: boolean }>(THERE));
  if (there.rows[0]?.yes !== true) return;
  for (const { key, name } of open) {
    const line = await read(shelf, key);
    await outbox.tx("safety.urgent", (c) => c.query(TAKE, [name?.[2], line]));
  }
}

interface Block {
  kind: "drama" | "package" | "pass" | "free";
  name: string;
  /** At most four weeks; by then a person has made it a removal. */
  hours: number;
  by: string;
  why: string;
}
/** An emergency removal without a database: the edge refuses the thing as soon as it reads its list again. `held` is the supplier's own. */
export async function blockNow(shelf: Shelf, block: Block, held?: HeldList | null): Promise<void> {
  const { kind, name, hours, by, why } = block;
  if (!(hours > 0 && hours <= 672)) throw new Error("between 1 and 672 hours");
  const until = Date.now() + hours * 3_600_000;
  const there = (await keysOf(shelf, EDGE)).includes(BLOCKED);
  const list: unknown = there ? JSON.parse(await read(shelf, BLOCKED)) : {};
  const lines = Object.entries(list instanceof Object ? list : {});
  const next = Object.fromEntries([...lines, [`${kind}:${name}`, Math.floor(until / 1000)]]);
  const line = { kind, name, until: new Date(until).toISOString(), by, why };
  await shelf.putJson(
    `${URGENT}${String(until)}-${randomUUID()}.json`,
    JSON.stringify(line),
    LIST_SECONDS,
  );
  await shelf.putJson(BLOCKED, JSON.stringify(next), LIST_SECONDS);
  while (held && !(await held.change("Puts", [`${kind}:${name}`])));
}
