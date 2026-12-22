// How late does a case call a person while 5,000 are open, the API is busy and one of two workers is killed (VD-705.10)?
//   node scripts/drama/alert-lag.ts [open cases] [seconds]
// The API and the worker must be built. The clock of the database and of both workers is moved and runs at its own speed. At half
// time a fifth of the cases want a call at once; the first worker that has some of them in its hand is killed, and they are lost.
import { type ChildProcess, fork } from "node:child_process";
import { once } from "node:events";
import { loadavg } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import type { Served } from "../../db/test/safety-api.ts";
import { inIndia } from "../../db/test/safety-clock.ts";
import { Phones } from "../../db/test/safety-phones.ts";

const MINUTE = 60_000;
/** The minutes after which a hidden case of two hours calls: by hand, from VD-705.04. */
const CALLS = { unowned: 5, half: 60, three_quarters: 90, last: 105, late: 120 };
const START = inIndia("2027-03-05 12:00").getTime();
const PEOPLE = 20;
/** The readers of this machine share an address, and only the entry for tests lets its limit be changed. */
const NO_LIMIT = {
  API_ENABLE_TEST_PROBE: "1",
  RATE_LIMIT_PER_MIN: "1000000",
  RATE_LIMIT_IP_PER_MIN: "1000000",
  TRUST_PROXY_HOPS: "1",
};

/** When each case came: a fifth so that its third call falls on half time, the others evenly over two hours and five minutes. */
const arrivals = (cases: number, seconds: number): Date[] =>
  Array.from({ length: cases }, (_, i) => {
    const together = START + seconds * 500 - CALLS.three_quarters * MINUTE;
    return new Date(i % 5 === 0 ? together : START - (i / cases) * 125 * MINUTE);
  });
/** A hidden drama with its case for each of them, and the calls of the time before the run. No trigger runs. */
async function fill({ db }: Served, came: Date[]): Promise<void> {
  const { owner, channel } = await db.drama();
  const steps: [sql: string, args: unknown[]][] = [
    [
      `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, held, published_at)
       select $1, $2, 'T' || n, 'hi', '{family}', 'U', false, 'published', true, now() from generate_series(1, $3::int) n`,
      [channel, owner, came.length],
    ],
    [
      `insert into app.cases (target_kind, target_id, category, clock_version, rank, sealed, opened_at, acknowledge_by, due_at)
       select 'drama', d.id, 'impersonation', 1, 2, false, t.at, t.at + interval '24 hours', t.at + interval '2 hours'
         from (select id, row_number() over () as n from app.dramas where held) d
           join unnest($1::timestamptz[]) with ordinality t (at, n) using (n)`,
      [came],
    ],
    [
      `insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, created_at)
       select 'drama', target_id, $1, 'hold', 'report', category, id, opened_at from app.cases`,
      [owner],
    ],
    [
      `insert into app.case_alerts (case_id, kind, at, sent_at) select c.id, k.kind, x.at, x.at from app.cases c
         cross join jsonb_each_text($1) k (kind, minutes)
         cross join lateral (select c.opened_at + k.minutes::int * interval '1 minute' as at) x where x.at <= $2`,
      [JSON.stringify(CALLS), new Date(START)],
    ],
  ];
  await db.admin("set session_replication_role = replica");
  for (const [sql, args] of steps) await db.admin(sql, args);
  await db.admin("reset session_replication_role");
  await db.admin("analyze");
}
/** Every call that comes after the start, by hand, and its moment. */
async function table({ db }: Served): Promise<Map<string, number>> {
  const cases = await db.admin("select id, opened_at from app.cases");
  const calls = cases.flatMap(({ id, opened_at }) =>
    Object.entries(CALLS).map(([alert, minutes]): [string, number] => [
      `${String(id)} ${alert}`,
      Number(opened_at) + minutes * MINUTE,
    ]),
  );
  return new Map(calls.filter(([, at]) => at > START));
}

/** People who never pause: half look through the list of cases, half report dramas. Answers how many calls the API took. */
async function crowd(served: Served, staff: { token: string }[], end: number): Promise<number> {
  const doors = [served.call, (await served.twin()).call];
  const drama = (await served.db.drama()).id;
  let asked = 0;
  const one = async (_: unknown, i: number): Promise<void> => {
    const ask = doors[i % 2] ?? served.call;
    while (Date.now() < end) {
      const address = `10.${[asked >> 16, asked >> 8, asked].map((n) => n & 255).join(".")}`;
      asked++;
      const { status } = await (i < PEOPLE / 2
        ? ask("GET /staff/cases", null, { token: String(staff[i % staff.length]?.token) })
        : ask("POST /public/reports", { kind: "drama", id: drama, category: "spam" }, { address }));
      if (status >= 300) throw new Error(`the crowd got ${String(status)}`);
    }
  };
  await Promise.all(Array.from({ length: PEOPLE }, one));
  return asked;
}

interface Heard {
  /** The first time that each call arrived. */
  calls: Map<string, number>;
  twice: number;
  /** Calls that the killed worker had in its hand. */
  lost: number;
}
type Called = { case_id: string; alert: string }[];
/** Starts two workers and is their supplier. */
function crew(env: Record<string, string>, ahead: number, fatal: number) {
  const heard: Heard = { calls: new Map(), twice: 0, lost: 0 };
  const hear = (worker: ChildProcess, called: Called): void => {
    const at = Date.now() + ahead;
    if (at >= fatal && heard.lost === 0) {
      heard.lost = called.length;
      worker.kill("SIGKILL");
      return;
    }
    for (const { case_id, alert } of called) {
      const call = `${case_id} ${alert}`;
      if (heard.calls.has(call)) heard.twice++;
      else heard.calls.set(call, at);
    }
    worker.send("taken");
  };
  const workers = ["a", "b"].map(() => {
    const file = join(import.meta.dirname, "alert-worker.ts");
    const worker = fork(file, { env: { ...process.env, ...env, AHEAD_MS: String(ahead) } });
    return worker.on("message", (called: Called) => {
      hear(worker, called);
    });
  });
  const stop = async (): Promise<void> => {
    const running = workers.filter((w) => w.exitCode === null && w.signalCode === null);
    const gone = running.map((w) => once(w, "exit"));
    for (const worker of running) worker.kill("SIGTERM");
    await Promise.all(gone);
  };
  return { heard, stop };
}

export interface Lag {
  due: number;
  sent: number;
  /** Calls before their time, or of no case and step that the table has. */
  wrong: number;
  /** Messages that came again under the tag of their case. */
  twice: number;
  /** Calls in the hand of the worker that was killed. */
  lost: number;
  worst_ms: number;
  p95_ms: number;
  requests: number;
}
function measure(due: Map<string, number>, { calls, twice, lost }: Heard, end: number) {
  const wanted = [...due].filter(([, at]) => at <= end);
  const late = wanted.flatMap(([call, at]) => (calls.get(call) ?? Infinity) - at);
  const sent = late.filter((ms) => ms < Infinity).toSorted((a, b) => a - b);
  const wrong = [...calls].filter(([call, at]) => at < (due.get(call) ?? Infinity)).length;
  const at = (part: number): number => sent[Math.ceil(sent.length * part) - 1] ?? Infinity;
  return {
    due: wanted.length,
    sent: sent.length,
    wrong,
    twice,
    lost,
    worst_ms: at(1),
    p95_ms: at(0.95),
  };
}
export async function lag(cases: number, seconds: number): Promise<Lag> {
  const phones = new Phones();
  const { served, clock } = await phones.open("lag", NO_LIMIT);
  let stop = (): Promise<void> => Promise.resolve();
  try {
    await clock.set(new Date(START - 10 * MINUTE)); // the staff are there before the run
    const staff = [];
    for (let i = 0; i < 8; i++) staff.push(await phones.staff("reviewer"));
    await fill(served, arrivals(cases, seconds));
    const due = await table(served);
    await clock.set(new Date(START));
    const [begin, end] = [Date.now(), START + seconds * 1000];
    const env = { DATABASE_URL: served.db.urls.app_worker, PUSH_TOKEN_KEYS: phones.keys };
    const workers = crew(env, START - begin, START + seconds * 500);
    stop = workers.stop;
    const requests = await crowd(served, staff, begin + seconds * 1000);
    const open = () => measure(due, workers.heard, end);
    for (let i = 0; i < 120 && open().sent < open().due; i++) await sleep(500);
    return { ...open(), requests };
  } finally {
    await stop();
    await served.close();
  }
}

if (import.meta.main) {
  const [cases = 5_000, seconds = 240] = process.argv.slice(2).map(Number);
  const before = loadavg()[0];
  const found = await lag(cases, seconds);
  console.log(JSON.stringify({ cases, seconds, ...found, before, after: loadavg()[0] }));
  process.exitCode = found.sent === found.due && found.worst_ms < MINUTE ? 0 : 1;
}
