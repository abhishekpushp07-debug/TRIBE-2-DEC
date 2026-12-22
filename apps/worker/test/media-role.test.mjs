// VD-206 and VD-207 with real processes: a killed worker loses nothing, a stopped one hands its file back, and a long
// line of videos never delays the quick jobs.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readdir, readlink } from "node:fs/promises";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import * as dbs from "../../../db/testdb.mjs";
import { clip, one, openShop } from "../dist/test/media/shop.js";

const { root, admin, url, shop, at: shelf, put } = await openShop("role", dbs);
const work = shop.root;
const main = new URL("../dist/src/main.js", import.meta.url).pathname;
/** @type {Set<import("node:child_process").ChildProcess>} */
const running = new Set();
after(() => {
  for (const child of running) child.kill("SIGKILL");
});
/** @param {string} id @param {Record<string, string>} env @param {string[]} under what runs the worker */
function start(id, env, ...under) {
  const [tool, ...args] = [...under, process.execPath, main];
  const child = spawn(tool, args, {
    env: {
      PATH: process.env.PATH,
      DATABASE_URL: url,
      WORKER_ID: id,
      WORKER_POLL_MS: "50",
      MEDIA_WORK_DIR: work,
      MEDIA_STORE_DIR: shelf,
      MEDIA_KEEP_FREE: "1",
      MEDIA_UNCAGED: process.getuid?.() === 0 ? "" : "1",
      ...env,
    },
  });
  running.add(child);
  const told = { text: "" };
  for (const pipe of [child.stdout, child.stderr])
    pipe.setEncoding("utf8").on("data", (/** @type {string} */ part) => (told.text += part));
  const ended = new Promise((ok) =>
    child.on("exit", (code) => {
      running.delete(child);
      ok(code);
    }),
  );
  return { child, told, ended };
}
/** @param {() => Promise<unknown>} check @param {string} what */
async function until(check, what) {
  const end = Date.now() + 40_000;
  while (Date.now() < end) {
    if ((await check()) === true) return;
    await pause(50);
  }
  const { rows } = await admin.query("select state, step, attempt, last_error from app.media_jobs");
  assert.fail(`never: ${what}; the jobs: ${JSON.stringify(rows.slice(0, 3))}`);
}
const film = await clip(`${root}/film.mp4`, { seconds: 6, size: "540x960" });
/** What a worker has said until now. @param {ReturnType<typeof start>} worker */
const tellsOf = (worker) => Promise.resolve(worker.told.text);
/** @param {string} job */
const row = (job) =>
  one(admin, "select state, step, attempt, leased_by, package from app.media_jobs where id = $1", [
    job,
  ]);
/** Tools that work in a folder of ours right now, whoever started them. */
async function tools() {
  const ids = (await readdir("/proc")).filter((name) => /^\d+$/u.test(name));
  const places = await Promise.allSettled(ids.map((id) => readlink(`/proc/${id}/cwd`)));
  return places.filter((p) => p.status === "fulfilled" && p.value.startsWith(`${work}/`)).length;
}
/** True while one worker has begun to upload this file and a tool of it runs. @param {string} job @param {string} by */
const inTheMiddle = (job, by) => async () => {
  const { leased_by: holder, package: id } = await row(job);
  return holder === by && id !== null && (await tools()) > 0;
};

test("VD-207 an unknown role or no store stops the start and names the setting", async () => {
  const [odd, bare] = [
    start("odd", { WORKER_ROLE: "foo" }),
    start("bare", { WORKER_ROLE: "media", MEDIA_STORE_DIR: "" }),
  ];
  assert.deepEqual([await odd.ended, await bare.ended], [78, 78]);
  assert.match(odd.told.text, /WORKER_ROLE/);
  assert.match(bare.told.text, /MEDIA_STORE_DIR/);
});

test("VD-209 a worker that cannot close the cage does not start, unless a setting for local work allows it", async () => {
  // Root without the right to make namespaces, as in many containers: the tools would keep their network.
  const under = ["setpriv", "--bounding-set=-sys_admin"];
  const refused = start("open", { WORKER_ROLE: "media" }, ...under);
  assert.equal(await refused.ended, 78);
  assert.match(refused.told.text, /media_uncaged.*network/);
  const local = start("local", { WORKER_ROLE: "media", MEDIA_UNCAGED: "1" }, ...under);
  await until(
    async () => (await tellsOf(local)).includes("media_uncaged"),
    "it says so and goes on",
  );
  local.child.kill("SIGTERM");
  assert.equal(await local.ended, 0);
});

test("VD-206 a worker told to stop gives its file back within 5 s, and it costs no attempt", async () => {
  const s = await put(film);
  const { child, ended } = start("first", { WORKER_ROLE: "media" });
  const converting = async () =>
    (await inTheMiddle(s.job, "first")()) && (await row(s.job)).step === "convert";
  await until(converting, "the first in the middle of a conversion");
  const asked = Date.now();
  child.kill("SIGTERM");
  assert.equal(await ended, 0);
  assert.ok(Date.now() - asked < 5000, `${Date.now() - asked} ms`);
  const back = await row(s.job);
  assert.deepEqual([back.state, back.attempt], ["queued", 0]);
  assert.deepEqual([await readdir(work), await tools()], [[], 0]);
  const other = start("other", { WORKER_ROLE: "media" });
  await until(async () => (await row(s.job)).leased_by === "other", "another worker has it");
  assert.ok(Date.now() - asked < 10_000, `taken after ${Date.now() - asked} ms`);
  assert.equal((await row(s.job)).attempt, 1, "still the first try");
  other.child.kill("SIGTERM");
  await other.ended;
  await admin.query("delete from app.media_jobs where id = $1", [s.job]);
});

test("VD-206 a worker killed in the middle: its tools end with it and the next worker makes the file", async () => {
  const s = await put(film);
  const second = start("second", { WORKER_ROLE: "media" });
  await until(inTheMiddle(s.job, "second"), "the second in the middle");
  second.child.kill("SIGKILL");
  await second.ended;
  await pause(300);
  assert.equal(await tools(), 0, "no tool outlives its worker");
  const { package: lost } = await row(s.job);
  assert.ok((await readdir(`${shelf}/p/${s.drama}`)).includes(String(lost)));
  await admin.query("update app.media_jobs set lease_until = now() where id = $1", [s.job]);
  const third = start("third", { WORKER_ROLE: "media" });
  await until(async () => (await row(s.job)).state === "done", "done by the third");
  const sql = "select state, reason, package from app.media_assets where id = $1";
  const asset = await one(admin, sql, [s.asset]);
  assert.deepEqual([asset.state, asset.reason], ["review", "JUDGE_AWAY"], "a person looks");
  const kept = await readdir(`${shelf}/p/${s.drama}`);
  assert.deepEqual(kept, [asset.package], `the half package ${String(lost)} is gone`);
  assert.equal(third.told.text.match(/media_judge_away/g)?.length, 1, "one alert");
  third.child.kill("SIGTERM");
  await third.ended;
  assert.deepEqual(await readdir(work), [], "the killed worker's folder is swept");
});

/** A worker that takes all the memory it may have when it is told to, as a broken file would make it do. */
const HUNGRY =
  "data:text/javascript,process.on('SIGUSR2',()=>{for(const%20all=[];;)all.push(Array(1e6).fill(0))})";
test(
  "VD-206 a file that takes a worker's last memory three times is dead, and the next file in the line is made",
  { timeout: 300_000 },
  async () => {
    const bad = await put(film);
    const good = await put(film, { beside: { ...bad, episode: null } }); // the next episode of the same line
    for (const name of ["one", "two", "three"]) {
      const { child, told, ended } = start(name, {
        WORKER_ROLE: "media",
        NODE_OPTIONS: `--max-old-space-size=100 --import=${HUNGRY}`,
      });
      await until(inTheMiddle(bad.job, name), `${name} in the middle`);
      child.kill("SIGUSR2");
      await ended;
      assert.match(told.text, /heap out of memory/, name);
      await admin.query("update app.media_jobs set lease_until = now() where id = $1", [bad.job]);
    }
    const last = start("last", { WORKER_ROLE: "media" });
    await until(async () => (await row(good.job)).state === "done", "the next file in the line");
    const sql = "select state, reason from app.media_assets where id = $1";
    const { state, reason } = await one(admin, sql, [bad.asset]);
    assert.deepEqual(
      [(await row(bad.job)).state, state, reason],
      ["dead", "failed", "CONVERSION_FAILED"],
    );
    last.child.kill("SIGTERM");
    await last.ended;
  },
);

test(
  "VD-221 with a wrong model file or none the worker runs, holds five of five episodes and tells it once",
  { timeout: 300_000 },
  async () => {
    const short = await clip(`${root}/short.mp4`, { seconds: 1 });
    for (const [name, model] of Object.entries({ wrong: short, none: "" })) {
      /** @type {string[]} */
      const five = [];
      while (five.length < 5) five.push((await put(short)).asset);
      const { child, told, ended } = start(name, { WORKER_ROLE: "media", JUDGE_MODEL_PATH: model });
      const sql =
        "select count(*)::int as n from app.media_assets where id = any($1) and state = 'review' and reason = 'JUDGE_AWAY'";
      await until(
        async () => (await one(admin, sql, [five])).n === 5,
        `${name}: five of five held`,
      );
      assert.equal(told.text.match(/media_judge_away/g)?.length, 1, name);
      child.kill("SIGTERM");
      assert.equal(await ended, 0);
    }
  },
);

/** How long one quick job takes from its insert to its end, in ms. */
async function quickJob() {
  const add =
    "insert into platform.jobs (kind, payload) values ('sleep', '{\"ms\": 1}') returning id";
  const { id } = await one(admin, add, []);
  const from = Date.now();
  const sql = "select state from platform.jobs where id = $1";
  await until(async () => (await one(admin, sql, [id])).state === "done", "the quick job");
  return Date.now() - from;
}

test("VD-207 a hundred videos in the line delay a quick job by under 5 s, and no role takes the other's work", async () => {
  for (let i = 0; i < 100; i++) await put(film);
  const quick = start("quick", {});
  const media = start("media", { WORKER_ROLE: "media" });
  await until(
    async () =>
      (
        await one(
          admin,
          "select count(*)::int as n from app.media_jobs where leased_by = 'media'",
          [],
        )
      ).n === 1,
    "media works",
  );
  const waits = [];
  for (let i = 0; i < 20; i++) waits.push(await quickJob());
  console.log(`quick jobs beside 100 waiting videos: slowest ${Math.max(...waits)} ms`);
  assert.ok(Math.max(...waits) < 5000);
  const crossed = await one(
    admin,
    "select (select count(*)::int from app.media_jobs where leased_by = 'quick') as quick, (select count(*)::int from platform.jobs where leased_by = 'media') as media",
    [],
  );
  assert.deepEqual(crossed, { quick: 0, media: 0 });
  assert.ok(!media.told.text.includes("job_done") && !quick.told.text.includes("media_job"));
  assert.equal(quick.told.text.match(/job_done/g)?.length, 20);
  for (const one of [quick, media]) one.child.kill("SIGTERM");
  await Promise.all([quick.ended, media.ended]);
});
