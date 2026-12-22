// Twenty reviewers take the next appeal out of 10,000 open ones, over two API processes (VD-707.10).
//   node scripts/drama/appeal-load.ts [open appeals] [taken]
// The API must be built. The database is a fresh one. Each reviewer decided a twentieth of the cases first, and asked for a
// second person's yes in as many others.
import { loadavg } from "node:os";
import { served } from "../../db/test/safety-api.ts";
import type { Row, Staff } from "../../db/test/safety-kit.ts";

const [open = 10_000, wanted = 2_000] = process.argv.slice(2).map(Number);
const REVIEWERS = 20;
/** Every reviewer here comes from one address, and only the entry for tests lets its limit be changed. */
const NO_LIMIT = {
  API_ENABLE_TEST_PROBE: "1",
  RATE_LIMIT_PER_MIN: "1000000",
  RATE_LIMIT_IP_PER_MIN: "1000000",
};

const { db, call, twin, close } = await served("appealload", NO_LIMIT);
const reviewers: Staff[] = [];
for (let i = 0; i < REVIEWERS; i++) reviewers.push(await db.staff("reviewer"));

/** Removed dramas with their cases, notices and appeals, as the functions of 0036 and 0212 leave them. No trigger runs. */
async function fill(): Promise<void> {
  const { owner, channel } = await db.drama();
  const part = (n: string) => `($2::uuid[])[(${n}) % ${String(REVIEWERS)} + 1]`;
  const steps = [
    `insert into app.dramas (channel_id, owner_id, title, language, genres, rating, ai_made, state, held, published_at)
     select $1, $2, 'T' || n, 'hi', '{family}', 'U', false, 'published', true, now() from generate_series(1, $3::int) n`,
    `insert into app.cases (target_kind, target_id, category, clock_version, rank, sealed, state, owner_id, acknowledge_by, due_at, acknowledged_at, decided_at, decided_by, second_by, decision)
     select 'drama', d.id, 'violence', 1, 4, false, 'appealed', ${part("n")}, now(), now(), now(), now(), ${part("n")}, ${part("n + 7")}, 'remove'
       from (select id, row_number() over (order by id) as n from app.dramas where channel_id = $1 and held) d`,
    `insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id)
     select 'drama', c.target_id, $1, 'removal', 'staff', c.category, c.id, c.decided_by from app.cases c`,
    `insert into app.notices (owner_id, kind, rule, target_kind, target_id, restriction_id)
     select r.owner_id, 'removed', r.rule, r.target_kind, r.target_id, r.id from app.restrictions r`,
    `insert into app.appeals (notice_id, restriction_id, case_id, owner_id, first_by, also_by, text, due_at)
     select n.id, r.id, r.case_id, r.owner_id, r.by_id, c.second_by, 'please look again', now() + random() * interval '7 days'
       from app.notices n join app.restrictions r on r.id = n.restriction_id join app.cases c on c.id = r.case_id`,
  ];
  const args = [[channel, owner, open], [channel, reviewers.map((r) => r.id)], [owner], [], []];
  await db.admin("set session_replication_role = replica");
  for (const [i, sql] of steps.entries()) await db.admin(sql, args[i]);
  await db.admin("reset session_replication_role");
  await db.admin("analyze");
}

interface Taken {
  id: string;
  by: string;
}
/** All reviewers ask at once, half of them each process, until `wanted` appeals are given. */
async function take(waits: number[]): Promise<Taken[]> {
  const doors = [call, (await twin()).call];
  const taken: Taken[] = [];
  let asked = 0;
  await Promise.all(
    reviewers.map(async (who, i) => {
      const ask = doors[i % doors.length] ?? call;
      while (asked++ < wanted) {
        const start = performance.now();
        const answer = await ask("POST /staff/appeals/next", {}, who);
        waits.push(performance.now() - start);
        if (answer.status !== 200) throw new Error(`an answer ${String(answer.status)}`);
        taken.push({ id: String(answer.body.id), by: who.id });
      }
    }),
  );
  return taken;
}
async function run(): Promise<void> {
  await fill();
  const before = loadavg()[0] ?? 0;
  const waits: number[] = [];
  const taken = await take(waits);
  const wrong =
    "select from app.appeals where id = $1 and $2::uuid in (first_by, also_by, owner_id)";
  const matches: Row[] = [];
  for (const { id, by } of taken) matches.push(...(await db.admin(wrong, [id, by])));
  const sorted = waits.toSorted((a, b) => a - b);
  const at = (part: number): number => Math.round(sorted[Math.floor(sorted.length * part)] ?? 0);
  console.log(
    JSON.stringify({
      open,
      taken: taken.length,
      p50_ms: at(0.5),
      p95_ms: at(0.95),
      slowest_ms: at(0.9999),
      wrong_matches: matches.length,
      given_twice: taken.length - new Set(taken.map((t) => t.id)).size,
      load_before: before,
      load_after: loadavg()[0],
    }),
  );
}

try {
  await run();
} finally {
  await close();
}
