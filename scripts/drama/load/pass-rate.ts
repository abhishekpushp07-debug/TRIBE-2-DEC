// VD-303.09: one API process carries its share of the pass calls of a million viewers while watch records come in.
//   node scripts/drama/load/pass-rate.ts <seconds> <passes a second> <records a second>
// A million viewers ask for 2,000 passes a second and send 33,300 records, one a call: a phone reports every 30 seconds. The run
// takes a twentieth of both through one process. The API must be built.
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { ticketDesk } from "../../../apps/api/dist/src/drama/watch/ticket.js";
import { backends, open, print, processor, round, type Site } from "../load-site.ts";
import * as lab from "./pass-site.ts";

/** The passes a second of the whole platform, and the part of a processor that a process may use in a busy hour. */
const PLATFORM = 2_000;
const BUSY = 0.6;
const HOLDERS = 2_000;

interface Holder extends lab.Person {
  drama: string;
}
/** People with a grant for one whole drama each. */
async function holders({ links, admin }: Site): Promise<Holder[]> {
  const { rows } = await admin.query<{ id: string }>("select id from app.dramas");
  const all = (await lab.people(links.app_user, HOLDERS)).map((person) => ({
    ...person,
    drama: rows[randomInt(rows.length)]?.id ?? "",
  }));
  await admin.query(
    `insert into app.grants (account_id, drama_id, source, source_key)
     select a, d, 'promo', gen_random_uuid()::text from unnest($1::uuid[], $2::uuid[]) g (a, d)`,
    [all.map((h) => h.account), all.map((h) => h.drama)],
  );
  await admin.query("analyze app.accounts, app.sessions, app.session_epochs, app.grants");
  return all;
}

const count = { passes: 0, wrong: 0, refused: 0 };
/** One pass call of a random holder. Right is a pass for the own drama with the last of its 100 episodes in it. */
const passCalls = (send: lab.Send, all: readonly Holder[]) => async () => {
  const holder = all[randomInt(all.length)];
  if (!holder) return;
  const headers = { authorization: `Bearer ${lab.tokenOf(holder)}` };
  const { status, text } = await send(`POST /api/v1/dramas/${holder.drama}/pass`, { headers });
  const own = text.includes(`/p/${holder.drama}/`) && text.includes('"number":100,');
  count[status === 200 && own ? "passes" : "wrong"]++;
};
/** One call of a random phone with the one record of its last half minute. */
function recordCalls(send: lab.Send, site: Site, key: string): () => Promise<void> {
  const desk = ticketDesk(key);
  const about = { member: false, grown: false, beacons: 8000 };
  const call = { app: "1.4.0", net: "4g", phone: "mid", supplier: "cloudfront" };
  const said = { watched: 30_000, played: 30_000, from: 0, start: 400, stall: 0, quality: 540 };
  const kind = { cover: 1, source: "feed", first: "share", outcome: "playing" };
  return async () => {
    const [now, viewer] = [Date.now(), site.viewer()];
    const ticket = desk.make({ ...about, viewer, expires: Math.floor(now / 1000) + 3600 });
    const play = { id: randomUUID(), episode: site.episode(), play: randomInt(2 ** 47), at: now };
    const beacons = [{ ...play, ...said, ...kind, to: randomInt(90_000) }];
    const headers = { "content-type": "application/json", "x-viewer-ticket": ticket };
    const body = JSON.stringify({ sent: now, ...call, beacons });
    const { status } = await send("POST /api/v1/viewer/beacons", { headers, body });
    if (status !== 200) count.refused++;
  };
}

/** Since the last look: the statements of the API's login, the pass calls among them, and their time in the database. */
async function statements({ admin }: Site): Promise<{ all: number; passes: number; ms: number }> {
  const { rows } = await admin.query<{ all: number; passes: number; ms: number }>(
    `with s as (select calls, total_exec_time, query like '%app.give_pass(%' as pass from pg_stat_statements
       where toplevel and userid = 'app_user'::regrole and dbid = (select oid from pg_database where datname = current_database()))
     select coalesce(sum(calls), 0)::float8 as all, coalesce(sum(calls) filter (where pass), 0)::float8 as passes,
       coalesce(sum(total_exec_time) filter (where pass), 0)::float8 as ms from s`,
  );
  await admin.query("select pg_stat_statements_reset()");
  return rows[0] ?? { all: 0, passes: 0, ms: 0 };
}
/** What this process and its database connections have used since, in processor seconds, and the passes given. */
async function meter(site: Site, pid: number) {
  const base = await backends(site.admin, "app_user");
  const now = () => ({ api: processor([pid]), base: processor(base), passes: count.passes });
  const [first, from] = [now(), performance.now()];
  return () => {
    const last = now();
    const seconds = (performance.now() - from) / 1000;
    const [api, database] = [last.api - first.api, last.base - first.base];
    return { seconds, api, database, passes: last.passes - first.passes };
  };
}
interface Work {
  site: Site;
  pid: number;
  ask: () => Promise<void>;
  tell: () => Promise<void>;
}

/** Passes and nothing else, as many as 16 phones can ask for in ten seconds: what one costs. */
async function alone({ site, pid, ask }: Work): Promise<void> {
  await Promise.all(Array.from({ length: 200 }, ask));
  await statements(site);
  const used = await meter(site, pid);
  const end = performance.now() + 10_000;
  const phone = async () => {
    while (performance.now() < end) await ask();
  };
  await Promise.all(Array.from({ length: 16 }, phone));
  const [{ api, passes }, said] = [used(), await statements(site)];
  const cost = api / passes;
  print("VD-303.09 passes alone", {
    passes,
    pass_statements: said.passes,
    other_statements: said.all - said.passes,
    api_processor_us_a_pass: round(cost * 1e6),
    database_us_a_pass: round((said.ms * 1000) / said.passes),
    passes_a_second_of_one_process: round(BUSY / cost),
    processes_for_2000_a_second: round((PLATFORM * cost) / BUSY, 1),
  });
}
async function beside({ site, pid, ask, tell }: Work, [seconds = 0, ...rates]: number[]) {
  const [passes = 0, records = 0] = rates;
  await Promise.all(Array.from({ length: lab.LINES }, tell));
  await statements(site);
  const used = await meter(site, pid);
  const at = (rate: number) => (i: number) => (i * 1000) / rate;
  const [waited, sent] = await Promise.all([
    lab.byClock(passes * seconds, at(passes), ask),
    lab.byClock(records * seconds, at(records), tell),
  ]);
  const [spent, said] = [used(), await statements(site)];
  print("VD-303.09 beside the record intake", {
    seconds: round(spent.seconds),
    passes: spent.passes,
    pass_statements: said.passes,
    passes_a_second: round(spent.passes / spent.seconds, 1),
    records_a_second: round((sent.length - count.refused) / spent.seconds),
    wrong: count.wrong,
    records_refused: count.refused,
    p50_ms: round(lab.share(waited, 0.5), 1),
    p95_ms: round(lab.share(waited, 0.95), 1),
    p99_ms: round(lab.share(waited, 0.99), 1),
    records_p95_ms: round(lab.share(sent, 0.95)),
    api_processor_percent: round((spent.api * 100) / spent.seconds),
    database_processor_percent: round((spent.database * 100) / spent.seconds),
  });
}
async function run([seconds = 600, passes = 100, records = 1_665]: number[]): Promise<void> {
  const site = await open();
  await site.admin.query("create extension if not exists pg_stat_statements");
  const all = await holders(site);
  const key = randomBytes(32).toString("hex");
  const env = { ...(await lab.edgeEnv()), VIEWER_TICKET_KEYS: key };
  const api = await lab.openApi({ ...env, DATABASE_URL: site.links.app_user });
  const send = lab.sender(api.url);
  const calls = { ask: passCalls(send, all), tell: recordCalls(send, site, key) };
  const work = { site, pid: api.proc.pid ?? 0, ...calls };
  await alone(work);
  await beside(work, [seconds, passes, records]);
  await api.stop();
  await site.close();
}

await run(process.argv.slice(2).map(Number));
