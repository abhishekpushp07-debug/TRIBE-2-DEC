// What a dead worker leaves behind: packages nobody points at, and work folders of attempts that no longer live. Safe to
// run beside working attempts and on many machines at once.
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Asset, Tx } from "./jobs.ts";
import type { Store } from "./store.ts";
import { folderOf } from "./task.ts";

interface Yard {
  tx: Tx;
  store: Store;
  root: string;
}
type Stray = Pick<Asset, "kind" | "drama_id"> & { id: string; package: string };

const STRAYS = `select j.id, j.package, m.drama_id, m.kind from app.media_jobs j join app.media_assets m on m.id = j.asset_id
  where j.package is not null and j.state <> 'leased' and not exists (select from app.media_assets a where a.package = j.package)
  order by j.id limit 50`;

async function packages({ tx, store }: Yard): Promise<void> {
  const strays = await tx(async (c) => (await c.query<Stray>(STRAYS)).rows);
  for (const stray of strays) {
    await store.remove(folderOf(stray, stray.package));
    await tx((c) =>
      c.query(
        "update app.media_jobs set package = null, preview = false where id = $1 and package = $2 and state <> 'leased'",
        [stray.id, stray.package],
      ),
    );
  }
}

/** A folder is named after its job, or a ticket's file, and the attempt. It stays only while that very attempt holds a live lease. */
async function folders({ tx, root }: Yard): Promise<void> {
  const names = (await readdir(root)).filter((name) => /^[0-9a-f-]{36}-\d+$/u.test(name));
  if (names.length === 0) return;
  const sql = `select id || '-' || attempt as name from app.media_jobs
    where state = 'leased' and lease_until > now() and id || '-' || attempt = any ($1)
    union all select id || '-' || tries from app.ticket_files where sent_key is not null and lease_until > now() and id || '-' || tries = any ($1)`;
  const alive = await tx(async (c) => (await c.query<{ name: string }>(sql, [names])).rows);
  const kept = new Set(alive.map(({ name }) => name));
  const dead = names.filter((name) => !kept.has(name));
  await Promise.all(dead.map((name) => rm(join(root, name), { recursive: true, force: true })));
}

export async function sweep(yard: Yard): Promise<void> {
  await folders(yard);
  await packages(yard);
}
