// VD-101.03: two worktrees of one repository on one cluster, each with a migration the other lacks. Neither names a
// template, because a rule that must be remembered is not a guard. Both clone 20 times at the same time.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { test } from "node:test";
import { promisify } from "node:util";
import pg from "pg";
import { dropDb, urls } from "../testdb.mjs";
import { clusterOnly, worktrees } from "./worktrees.ts";

const run = promisify(execFile);
const env = clusterOnly();
// Ten at a time, so that two worktrees leave the cluster's 50 connections to the other test layers.
const CLONE = `const m = await import("./db/testdb.mjs"); const { template } = await m.ensureTemplate(); const names = [];
  for (const round of [1, 2]) names.push(...await Promise.all(Array.from({ length: 10 }, () => m.cloneDb("lanes" + round))));
  console.log(JSON.stringify({ template, names: names.map((d) => d.name) }));`;

/** @param {string} cwd @returns {Promise<{ template: string, names: string[] }>} */
async function cloneIn(cwd) {
  const args = ["--input-type=module", "-e", CLONE];
  return JSON.parse((await run(process.execPath, args, { cwd, env })).stdout);
}

/** @param {string} url @param {string} sql @param {unknown[]} [values] */
async function ask(url, sql, values = []) {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    return await c.query(sql, values);
  } finally {
    await c.end();
  }
}
const provisioner = urls("postgres").provisioner;
/** For every clone the lane whose table it holds, one after the other. @param {string[]} names */
async function holds(names) {
  const sql = "select string_agg(tablename, ',') as lane from pg_tables where tablename ~ '^lane_'";
  const held = [];
  for (const name of names) held.push((await ask(urls(name).migrator, sql)).rows[0].lane);
  return held;
}
/** How many of these databases are there. @param {string[]} names */
const present = async (names) =>
  (await ask(provisioner, "select from pg_database where datname = any($1)", [names])).rowCount;

test("two worktrees clone at the same time: 40 right clones, and a sweep in one leaves the other's 20", async (t) => {
  const { paths, remove } = worktrees(["a", "b"]);
  /** @type {{ template: string, names: string[] }[]} */
  const lanes = [];
  t.after(async () => {
    for (const { template, names } of lanes) {
      await Promise.all(names.slice(0, 10).map(dropDb));
      await Promise.all(names.slice(10).map(dropDb));
      await ask(provisioner, `drop database if exists ${template}`);
    }
    remove();
  });
  const ended = await Promise.allSettled(paths.map(cloneIn));
  lanes.push(...ended.flatMap((end) => (end.status === "fulfilled" ? [end.value] : [])));
  assert.equal(lanes.length, 2, "a worktree lost its template while it was cloning");
  const [a, b] = lanes;
  assert.ok(a !== undefined && b !== undefined);
  assert.deepEqual(await holds(a.names), Array(20).fill("lane_a"));
  assert.deepEqual(await holds(b.names), Array(20).fill("lane_b"));

  const swept = await run(process.execPath, ["db/testdb.mjs", "sweep"], { cwd: paths[0], env });
  assert.deepEqual(JSON.parse(swept.stdout), { dropped: 20 });
  assert.deepEqual([await present(a.names), await present(b.names)], [0, 20]);
});
