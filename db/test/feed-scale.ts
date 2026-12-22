// A large catalogue for the feed's measured tests: half of it Hindi, one to three genres, one drama in twenty UA16, ten dramas
// to a channel, five episodes to a drama, spread over a year. The same rows for the same size.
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
    `insert into app.accounts (issuer, subject) select 'https://issuer.test', 's' || n from generate_series(1, ${Math.ceil(dramas / 10)}) n`,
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
