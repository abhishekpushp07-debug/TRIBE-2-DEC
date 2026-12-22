// VD-711.03. New uploads of 90 seconds against many stored episodes, with the machine's load beside the times.
//   node scripts/drama/copy-load.ts <stored episodes> <uploads>
// The worker must be built. It works in a database of its own and drops it. Every second of a stored episode has words that
// no other second has, so the index is as large as it can get. Every other upload is a mirrored copy of one of the works
// that a creator uploads after them.
import { loadavg } from "node:os";
import { printOf } from "../../apps/worker/dist/src/safety/print.js";
import { adminClient } from "../../db/testdb.mjs";
import { stills } from "../../db/test/clips.ts";
import { compared } from "../../db/test/copies.ts";
import { lab } from "../../db/test/safety-kit.ts";
import { plain } from "../../db/test/songs.ts";

const [stored = 100_000, uploads = 100] = process.argv.slice(2).map(Number);
const SECONDS = 90;
const OWNERS = 200;
const db = await lab("copyload");
const print = (value: object): void => {
  console.log(JSON.stringify(value));
};
const took = async <T>(work: () => Promise<T>): Promise<[T, number]> => {
  const from = performance.now();
  const made = await work();
  return [made, Math.round(performance.now() - from)];
};

/** Numbers behind each other become bytes that never come twice. */
const BYTES = (times: number, kind: string) =>
  `(select string_agg(sha256((n || '${kind}' || i)::bytea), '') from generate_series(1, ${String(times)}) i)`;
async function fill(): Promise<void> {
  for (let i = 0; i < OWNERS; i++) await db.drama(0, 0);
  await db.admin("set session_replication_role = replica"); // seeds only: no trigger looks at them
  await db.admin("set maintenance_work_mem = '1GB'");
  await db.admin("drop index app.fingerprints_keys_idx");
  await db.admin(
    `with d as (select id, owner_id, row_number() over () - 1 as k from app.dramas),
       m as (insert into app.media_assets (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256)
         select uuidv7(), d.owner_id, d.id, gen_random_uuid(), 'episode', n, '{x}', 'm/' || n, 'processing', encode(sha256(n::text::bytea), 'hex')
           from generate_series(1, $1::int) n join d on d.k = n % $2 returning id, sha256, bytes as n)
     insert into app.fingerprints (media_id, sha256, seconds, hashes, sound)
       select id, sha256, ${String(SECONDS)}, substring(${BYTES(68, "p")} from 1 for 2160), ${BYTES(45, "s")} from m`,
    [stored, OWNERS],
  );
  await db.admin(
    "create index fingerprints_keys_idx on app.fingerprints using gin (app.print_keys(hashes, sound)) with (fastupdate = off)",
  );
  await db.admin("set session_replication_role = origin");
  await db.admin("vacuum analyze app.fingerprints, app.media_assets");
}

/** The same pictures as in a mirror. */
function mirror(pictures: Buffer): Buffer {
  const rows = Array.from({ length: pictures.length / 64 }, (_, i) =>
    pictures.subarray(i * 64, (i + 1) * 64).toReversed(),
  );
  return Buffer.concat(rows);
}
/** The plan of the lookup inside app.print_near, as the worker's own login gets it. */
async function plan(keys: number[], media: string): Promise<string[]> {
  const c = await adminClient(new URL(db.urls.app_worker).pathname.slice(1));
  const lines: string[] = [];
  c.on("notice", ({ message = "" }) =>
    lines.push(...message.split("\n").filter((line) => line.includes(" Scan "))),
  );
  await c.query("load 'auto_explain'");
  await c.query(
    "set auto_explain.log_min_duration = 0; set auto_explain.log_nested_statements = on; set auto_explain.log_level = notice",
  );
  await c.query("set session authorization app_worker");
  await c.query("select set_config('try.worker_id', 'plan', false)");
  await c.query("select count(*) from app.print_near($1, 1, $2)", [media, keys]);
  await c.end();
  return lines.map((line) => line.trim());
}
/** How often the table was read whole and through an index so far. */
async function scans() {
  await db.admin("select pg_stat_force_next_flush()");
  const [row] = await db.admin(
    "select seq_scan::int as whole, idx_scan::int as by_index from pg_stat_user_tables where relid = 'app.fingerprints'::regclass",
  );
  return { whole: Number(row?.whole), byIndex: Number(row?.by_index) };
}

try {
  const [, seeded] = await took(fill);
  const [size] = await db.admin(
    "select count(*)::int as prints, pg_size_pretty(pg_table_size('app.fingerprints')) as table, pg_size_pretty(pg_relation_size('app.fingerprints_keys_idx')) as index from app.fingerprints",
  );
  print({ ...size, seededIn: `${String(seeded)} ms`, load: loadavg()[0] });
  const [creator, thief] = [await db.drama(0, 0), await db.drama(0, 0)];
  const film = (seed: number) => ({ pictures: stills(seed, SECONDS), sound: plain(seed, SECONDS) });
  for (let i = 0; i < uploads / 2; i++) {
    const { pictures, sound } = film(700_000 + i);
    await compared(db, { drama: creator.id, print: printOf(pictures, sound) });
  }
  print({ before: await scans() });
  const times: number[] = [];
  const [found, wrong] = [[0], [0]];
  for (let n = 0; n < uploads; n++) {
    const copy = n % 2 === 0;
    const { pictures, sound } = film(copy ? 700_000 + n / 2 : 800_000 + n);
    const made = printOf(copy ? mirror(pictures) : pictures, sound);
    const [{ matches }, ms] = await took(() => compared(db, { drama: thief.id, print: made }));
    times.push(ms);
    (copy ? found : wrong).push(matches.length);
  }
  const sorted = times.toSorted((a, b) => a - b);
  const at = (share: number) => sorted[Math.ceil(share * sorted.length) - 1];
  print({ uploads, p50: at(0.5), p95: at(0.95), most: at(1), load: loadavg()[0] });
  print({
    copies: found.reduce((a, b) => a + b),
    of: uploads / 2,
    wrong: wrong.reduce((a, b) => a + b),
  });
  print({ after: await scans() });
  const last = printOf(stills(900_000, SECONDS), plain(900_000, SECONDS));
  const { media } = await compared(db, { drama: thief.id, print: last });
  const keys = [...last.places.keys(), ...last.sound.places.keys()];
  print({ keys: keys.length });
  for (const line of new Set(await plan(keys, media))) console.log(line);
} finally {
  await db.close();
}
