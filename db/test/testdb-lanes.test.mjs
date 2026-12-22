// VD-101.03: two worktrees of one repository on one cluster, one with migration 0017 and one with 0020. Neither names a
// template, because a rule that must be remembered is not a guard. Both clone 20 times at once: 40 connections, so this
// test has a cluster of its own and leaves the others their 50.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import pg from "pg";
import { bootstrapped } from "./clusters.ts";
import { worktrees } from "./worktrees.ts";

const run = promisify(execFile);
const CLONE = `const m = await import("./db/testdb.mjs"); const { template } = await m.ensureTemplate();
  const made = await Promise.all(Array.from({ length: 20 }, () => m.cloneDb("lanes")));
  console.log(JSON.stringify({ template, names: made.map((d) => d.name) }));`;

/** @param {import("node:test").TestContext} t */
async function setup(t) {
  const { paths, remove } = worktrees(["0017", "0020"]);
  t.after(remove);
  const cluster = await bootstrapped(t);
  await run("bash", [join(import.meta.dirname, "../../scripts/test-db.sh")], { env: cluster.env });
  const env = { ...cluster.env, TESTDB_TEMPLATE: undefined };
  /** One row of this database. @param {string} name @param {string} sql @param {unknown[]} [values] */
  const ask = async (name, sql, values = []) => {
    const address = new URL(cluster.url("owner_migrator"));
    address.pathname = `/${name}`;
    const c = new pg.Client({ connectionString: address.href });
    await c.connect();
    try {
      return (await c.query(sql, values)).rows[0].said;
    } finally {
      await c.end();
    }
  };
  /** @param {string | undefined} cwd @param {string[]} args */
  const node = async (cwd, ...args) =>
    JSON.parse((await run(process.execPath, args, { cwd, env })).stdout);
  return { paths, ask, node };
}

test("VD-101.03 one worktree has 0017 and one has 0020, both clone 20 times at once: 40 right clones, and a sweep in the first leaves the other's 20", async (t) => {
  const { paths, ask, node } = await setup(t);
  const cloning = paths.map((path) => node(path, "--input-type=module", "-e", CLONE));
  const ended = await Promise.allSettled(cloning);
  const lanes = ended.flatMap((end) => (end.status === "fulfilled" ? [end.value] : []));
  assert.equal(lanes.length, 2, "a worktree lost its template while it was cloning");
  const [a, b] = lanes;
  assert.notEqual(a.template, b.template);

  /** The last migration of every clone, one after the other. @param {string[]} names */
  const last = async (names) => {
    const sql =
      "select left(max(version), 4) as said from public.schema_migrations where version < '9'";
    const held = [];
    for (const name of names) held.push(await ask(name, sql));
    return held;
  };
  assert.deepEqual(await last(a.names), Array(20).fill("0017"));
  assert.deepEqual(await last(b.names), Array(20).fill("0020"));

  /** How many of these databases are there. @param {string[]} names */
  const present = (names) =>
    ask("postgres", "select count(*)::int as said from pg_database where datname = any($1)", [
      names,
    ]);
  assert.deepEqual(await node(paths[0], "db/testdb.mjs", "sweep"), { dropped: 20 });
  assert.deepEqual([await present(a.names), await present(b.names)], [0, 20]);
});
