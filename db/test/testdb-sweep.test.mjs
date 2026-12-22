// VD-103: every lane shares one cluster, so `testdb.mjs sweep` drops only the databases of the caller's own template.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { test } from "node:test";
import pg from "pg";
import { dropDb, urls } from "../testdb.mjs";

const TOOL = join(import.meta.dirname, "..", "testdb.mjs");
const MAKE = `import(${JSON.stringify(TOOL)}).then((m) => m.emptyDb("sweep")).then((d) => console.log(d.name))`;

/** @param {string} template @param {string[]} args */
const run = (template, args) =>
  execFileSync(process.execPath, args, {
    encoding: "utf8",
    env: { ...process.env, TESTDB_TEMPLATE: template },
  }).trim();

/** @param {string} name the template a database was made for, or undefined when it is gone */
async function madeFor(name) {
  const c = new pg.Client({ connectionString: urls("postgres").provisioner });
  await c.connect();
  try {
    const sql =
      "select shobj_description(oid, 'pg_database') as d from pg_database where datname = $1";
    /** @type {pg.QueryResult<{ d: string | null }>} */
    const result = await c.query(sql, [name]);
    return result.rows[0]?.d;
  } finally {
    await c.end();
  }
}

test("sweep drops the databases of its own template and leaves another lane's", async (t) => {
  const id = randomBytes(4).toString("hex");
  const mine = `tribe_template_a${id}`;
  const other = `tribe_template_b${id}`;
  const names = [mine, other].map((template) => run(template, ["-e", MAKE]));
  t.after(() => Promise.all(names.map((name) => dropDb(name))));
  const [own, theirs] = names;
  assert.ok(own !== undefined && theirs !== undefined);
  // First: a sweep that cannot tell the two apart must never run here, it would drop every lane's databases.
  assert.deepEqual([await madeFor(own), await madeFor(theirs)], [mine, other]);
  assert.deepEqual(JSON.parse(run(mine, [TOOL, "sweep"])), { dropped: 1 });
  assert.deepEqual([await madeFor(own), await madeFor(theirs)], [undefined, other]);
});
