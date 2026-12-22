// A private copy of the migrated database with a connection of its owner. Both end with the test file.
import { after } from "node:test";
import pg from "pg";
import { cloneDb, ensureTemplate } from "../testdb.mjs";

export async function ownedDb(tag: string): Promise<{ name: string; owner: pg.Client }> {
  await ensureTemplate();
  const db = await cloneDb(tag);
  const owner = new pg.Client({ connectionString: db.urls.migrator });
  await owner.connect();
  after(async () => {
    await owner.end();
    await db.drop();
  });
  return { name: db.name, owner };
}
