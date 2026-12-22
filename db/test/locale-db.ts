// A database with the same migrations as the template but the locale C.UTF-8, where the cluster's own is C (VD-414.02).
import { randomBytes } from "node:crypto";
import pg from "pg";
import { type cloneDb, dropDb, migrate, urls } from "../testdb.mjs";

async function asOwner(database: string, statements: readonly string[]): Promise<void> {
  const client = new pg.Client({ connectionString: urls(database).provisioner });
  await client.connect();
  try {
    for (const sql of statements) await client.query(sql);
  } finally {
    await client.end();
  }
}

export async function utf8Db(tag: string): Promise<Awaited<ReturnType<typeof cloneDb>>> {
  const name = `t_${tag}_${randomBytes(4).toString("hex")}`;
  await asOwner("postgres", [
    `create database ${name} template template0 encoding 'UTF8' locale_provider builtin builtin_locale 'C.UTF-8' locale 'C.UTF-8'`,
    `comment on database ${name} is '${String(process.env.TESTDB_TEMPLATE)}'`, // the sweep knows its own by this
    `grant create on database ${name} to owner_migrator`,
  ]);
  await asOwner(name, ["grant create on schema public to owner_migrator"]);
  migrate(name, ["up", "--with-test"]);
  return { name, urls: urls(name), drop: () => dropDb(name) };
}
