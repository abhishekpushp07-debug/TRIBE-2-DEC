// VD-714.08: one channel among 2,000,000 gets the verified mark. Its five older look-alikes must stand on the staff's list
// within a minute, while ten creators ask for 1,000 names beside it.
//   node scripts/drama/names.mjs 2000000      prints the rows of benchmarks/drama/names.csv; its database is dropped at the end
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { setTimeout as pause } from "node:timers/promises";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { MarkApp } from "../../db/test/mark-app.ts";
import { rowsOf } from "../../db/test/safety-kit.ts";
import { inHindi, inRoman, titleOf } from "../../db/test/search-titles.ts";

const CHANNELS = Number(process.argv[2]);
const [WORDS, BATCH, WRITERS, CHECKS] = [20_000, 100_000, 10, 1000];
const REAL = "Chitrakoot Pictures";
const OLD = [
  "चित्रकूट पिक्चर्स",
  "Chitrakut Pictures",
  "Chitrakoot Pictures Official",
  "Ch1trakoot P1ctures",
  "Chitrakoot.Pictures",
];

const FILL = [
  "set session_replication_role = replica",
  `create temp table word as select n - 1 as n, w, app.name_sound(w) as sound
     from unnest($1::text[]) with ordinality as t (w, n)`,
  "alter table word add primary key (n)",
];
// The sound of two words is their two sounds in one piece. Every hundredth channel is verified.
const ADD = `insert into app.channels (owner_id, name, sound, look, verified)
  select gen_random_uuid(), a.w || ' ' || b.w, a.sound || b.sound, app.name_look(a.sound || b.sound), t.i % 100 = 0
    from unnest($1::int[], $2::int[]) with ordinality as t (a, b, i) join word a on a.n = t.a join word b on b.n = t.b`;
const DONE = [
  `insert into app.protected_names (name, sound, look, channel_id)
     select name, sound, look, id from app.channels where verified`,
  "set session_replication_role = origin",
  "vacuum analyze app.channels, app.protected_names",
];
/** Two words of name `n`, every other name in Hindi letters. @param {number} n */
const wordsOf = (n) =>
  titleOf(n, WORDS)
    .map((word) => word + (n % 2) * WORDS)
    .slice(0, 2);

/** Puts in the other channels, with what the trigger would have written. @param {MarkApp["app"]["s"]} s */
async function fill(s) {
  const words = Array.from({ length: WORDS * 2 }, (_, i) =>
    i < WORDS ? inRoman([i]) : inHindi([i - WORDS]),
  );
  for (const step of FILL) await s.seed(step, step.includes("$1") ? [words] : []);
  for (let from = 0; from < CHANNELS; from += BATCH) {
    const names = Array.from({ length: Math.min(BATCH, CHANNELS - from) }, (_, i) =>
      wordsOf(from + i),
    );
    await s.seed(ADD, [names.map(([a]) => a), names.map(([, b]) => b)]);
  }
  for (const step of DONE) await s.seed(step);
  const [wrong] = await s.seed(
    `select count(*)::int as n from (select name, sound from app.channels order by id desc limit 2000) c
      where sound <> app.name_sound(name)`,
  );
  assert.equal(wrong?.n, 0, "a sound that the database would not write");
}

const READS = `select seq_scan::int as n, (select sum(idx_scan)::int from pg_stat_user_indexes
    where indexrelname in ('channels_look_idx', 'protected_names_look_idx')) as number
  from pg_stat_user_tables where relid = 'app.channels'::regclass`;
const load = () => (loadavg()[0] ?? 0).toFixed(1);

const desk = await MarkApp.open("names", startApi, buildFeed);
const { s } = desk.app;
try {
  const real = await desk.channel(REAL);
  const old = [];
  for (const name of OLD) old.push(await desk.channel(name));
  const writers = [];
  for (let n = 0; n < WRITERS; n++) writers.push(await desk.channel(`Naya ${n}`));
  await fill(s);
  const [before] = await s.seed(READS);
  const calm = load();

  /** The writers side by side, each with one name after another; milliseconds of each. @type {number[]} */
  const took = [];
  /** @param {(typeof writers)[number]} writer @param {number} w */
  const write = async ({ account }, w) => {
    for (let n = 0; n < CHECKS / WRITERS; n++)
      took.push(
        await desk.timed(account, inRoman(titleOf(CHANNELS + w * CHECKS + n, WORDS).slice(0, 2))),
      );
  };
  const checks = Promise.all(writers.map(write));
  await desk.mark(desk.ann, real.id);
  const start = performance.now();
  const given = await desk.mark(desk.ben, real.id);
  const { items } = (await desk.ask("GET /api/v1/staff/names", desk.ann)).body;
  const seconds = ((performance.now() - start) / 1000).toFixed(2);
  await checks;
  assert.deepEqual(given.body, { verified: true, waits: false });

  await pause(12_000); // a session tells what it read after ten idle seconds at the latest
  const [after] = await s.seed(READS);
  const listed = rowsOf(items).filter((n) => n.like === REAL).length;
  const ids = old.map(({ id }) => id);
  const [kept] = await s.seed(
    "select count(*)::int as n from app.channels where id = any($1) and name = any($2) and state = 'active'",
    [ids, OLD],
  );
  const index = Number(after?.number) - Number(before?.number);
  const whole = Number(after?.n) - Number(before?.n);
  const p95 = took.toSorted((a, b) => a - b)[Math.ceil(took.length * 0.95) - 1] ?? 0;
  /** @param {[name: string, what: string, measured: string, limit: string]} told @param {boolean} ok */
  const row = ([name, what, measured, limit], ok) => {
    const cells = [name, "VD-714.08", what, measured, limit, `${calm} to ${load()}`];
    console.log([...cells.map((cell) => `"${cell}"`), ok ? "ok" : "over"].join());
  };
  console.log("name,pocket,what,measured,limit,load,result");
  row(
    [
      "old look-alikes listed",
      `${CHANNELS} stored names, from the second yes to the staff's list`,
      `${listed} of 5 after ${seconds} s`,
      "5 within 60 s",
    ],
    listed === 5 && Number(seconds) < 60,
  );
  row(
    [
      "old look-alikes left in place",
      "channels with their name afterwards",
      `${kept?.n ?? 0} of 5`,
      "5",
    ],
    kept?.n === 5,
  );
  row(
    [
      "single names beside it",
      `${took.length} renames over the API, ${WRITERS} at once; ${index} reads of the indexes, ${whole} of the whole table`,
      `${p95.toFixed(0)} ms p95`,
      "under 200 ms",
    ],
    p95 < 200 && whole === 0,
  );
} finally {
  await desk.app.close();
}
