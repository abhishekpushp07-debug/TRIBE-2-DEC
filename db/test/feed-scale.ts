// A large catalogue for the feed's measured tests: half of it Hindi, one to three genres, one drama in twenty UA16, ten dramas
// to a channel, five episodes to a drama, spread over a year. The same rows for the same size.
import { fork } from "node:child_process";
import { once } from "node:events";
import { loadavg } from "node:os";
import type { Stage } from "./drama.ts";

const LANGUAGES =
  "hi hi hi hi hi hi hi hi hi hi hi hi hi en bn te mr ta ur gu kn or ml pa as bho".split(" ");
const GENRES =
  "romance family revenge thriller crime mystery comedy horror fantasy action youth history devotional social".split(
    " ",
  );
const array = (values: readonly string[]) => `array['${values.join("', '")}']`;

export async function fillCatalogue(s: Stage, dramas: number): Promise<void> {
  const steps = [
    "set session_replication_role = replica",
    "set synchronous_commit = off",
    "set work_mem = '256MB'",
    `insert into app.accounts (id) select gen_random_uuid() from generate_series(1, ${Math.ceil(dramas / 10)})`,
    "insert into app.channels (owner_id, name) select id, 'Rang' from app.accounts where id not in (select owner_id from app.channels)",
    `insert into app.handles (handle, channel_id) select 'c' || regexp_replace(translate((row_number() over (order by id))::text,
       '0123456789', 'abcdefghij'), '(.)', '\\1x', 'g'), id from app.channels where id not in (select channel_id from app.handles) -- no two look the same`,
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, descriptors, ai_made, state, published_at, cover_id)
     select c.id, c.owner_id, 'D' || n, (${array(LANGUAGES)})[1 + n % ${LANGUAGES.length}],
       array(select distinct (${array(GENRES)})[1 + (n * k * 7 + n / 14) % 14] from generate_series(1, 1 + n % 3) k),
       case when n % 20 = 0 then 'UA16' else 'U' end, '{themes}', false, 'published', now() - n * interval '1 year' / ${dramas}, uuidv7()
     from (select id, owner_id, row_number() over (order by id) as k from app.channels) c
     join generate_series(0, ${dramas - 1}) n on 1 + n % ${Math.ceil(dramas / 10)} = c.k`,
    `insert into app.episodes (drama_id, owner_id, number, state, published_at, media_id)
     select id, owner_id, k, 'published', published_at, uuidv7() from app.dramas, generate_series(1, 5) k`,
    `insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256,
       duration_ms, package, digest, manifest)
     select f.id, f.owner_id, f.drama_id, f.episode_id, f.kind, 1, '{x}', f.id::text, 'ready', encode(sha256(f.id::text::bytea), 'hex'), 90000,
       replace(gen_random_uuid()::text, '-', ''), repeat('b', 64), '{"card":"card.jpg"}'
     from (select media_id as id, owner_id, drama_id, id as episode_id, 'episode' as kind from app.episodes where number = 1
       union all select cover_id, owner_id, id, null, 'cover' from app.dramas) f`,
    "vacuum analyze app.dramas, app.episodes, app.media_assets, app.channels, app.handles",
    "set session_replication_role = origin",
  ];
  for (const step of steps) await s.seed(step);
}

/** The worker's builder of the lists in a process of its own. `build` answers how many ms it took, some minutes from now. */
export function startBuilder(url: string): {
  build: (minute: number) => Promise<number>;
  stop: () => void;
} {
  const env = { ...process.env, DATABASE_URL: url };
  const child = fork(new URL("feed-builder.mjs", import.meta.url), { env });
  const build = async (minute: number) => {
    const done = once(child, "message");
    child.send(minute);
    const [took]: unknown[] = await done;
    return Number(took);
  };
  return { build, stop: () => void child.kill() };
}

/** How often anybody read one of these tables from end to end. A connection tells it within ten seconds. */
export async function wholeReads(s: Stage, tables: readonly string[]): Promise<number> {
  await new Promise((done) => setTimeout(done, 11_000));
  const [row] = await s.seed(
    "select sum(seq_scan)::int as n from pg_stat_user_tables where schemaname = 'app' and relname = any ($1)",
    [tables],
  );
  return row?.n ?? 0;
}

export interface Node {
  "Node Type": string;
  "Relation Name"?: string;
  Plans?: Node[];
}
/** The tables a plan reads from end to end. */
export const scans = (node: Node): string[] => [
  ...(node["Node Type"] === "Seq Scan" ? [String(node["Relation Name"])] : []),
  ...(node.Plans ?? []).flatMap(scans),
];

/** The value below which 95 of 100 lie. */
export function p95(values: readonly number[]): number {
  return values.toSorted((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1] ?? 0;
}

/** What was measured, with the load of the machine it was measured on. */
export function timing(took: readonly number[]): string {
  const middle = took.toSorted((a, b) => a - b)[Math.floor(took.length / 2)] ?? 0;
  const load = loadavg().map((n) => n.toFixed(1));
  return `p95 ${p95(took).toFixed(1)} ms, middle ${middle.toFixed(1)} ms, load ${load.join(" ")}`;
}
