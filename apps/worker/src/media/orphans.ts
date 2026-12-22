// VD-205.05. Once a day: masters and open uploads that no row knows leave the store when they are two days old. A row comes
// before its file, so an unknown file is the rest of an erased or swept upload. Only names of our own form are touched.
import type { Pool } from "pg";

interface Seen {
  key: string;
  at: Date;
}
interface Masters {
  list: (prefix: string) => Promise<Seen[]>;
  openUploads: (prefix: string) => Promise<Seen[]>;
  /** Removes the files and every open upload of these keys, a few at a time. */
  abandonAll: (keys: string[]) => Promise<void>;
}

const TWO_DAYS = 2 * 86_400_000;
const OURS = /^m\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/u;
/** A run that would delete more than 5 percent of the masters, and more than this, is a fault of ours. */
const FEW = 25;

async function unknownOf(pool: Pool, keys: string[]): Promise<string[]> {
  const c = await pool.connect();
  try {
    await c.query("begin read only");
    await c.query("select set_config('try.worker_id', 'orphans', true)");
    const { rows } = await c.query<{ key: string }>(
      `select key from unnest($1::text[]) key where not exists
         (select from app.media_assets m where m.object_key = key and m.cleared_at is null)
         and not exists (select from app.ticket_files f where f.sent_key = key or f.clean_key = key)`,
      [keys],
    );
    return rows.map(({ key }) => key);
  } finally {
    await c.query("rollback");
    c.release();
  }
}

/** `removed` is 0 while `found` is not: the run stopped itself, and a person must look. */
export async function clearOrphans(
  pool: Pool,
  store: Masters,
  now: Date,
): Promise<{ found: number; removed: number }> {
  const seen = (await Promise.all([store.list("m/"), store.openUploads("m/")])).flat();
  const old = seen.filter(
    ({ key, at }) => OURS.test(key) && now.getTime() - at.getTime() > TWO_DAYS,
  );
  const keys = [...new Set(old.map(({ key }) => key))];
  const found = await unknownOf(pool, keys);
  // Not one known file among the old ones: this is another database, or a login that cannot see the rows.
  const blind = found.length === keys.length;
  if (blind || found.length > Math.max(FEW, seen.length / 20)) {
    return { found: found.length, removed: 0 };
  }
  await store.abandonAll(found);
  return { found: found.length, removed: found.length };
}
