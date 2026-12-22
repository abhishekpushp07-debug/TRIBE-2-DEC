// VD-506.09: guests who sign in beside the watch records of a million viewers.
//   node benchmarks/drama/guest-joins.ts <seconds> [<joins a second> [<records a second>]]
// First the records alone, then the same with the joins. A join goes over HTTP through one API process: 100 places of the guest,
// 50 of them also the account's, and a list of 10. The records come in batches of 1,000, as the API processes of such a crowd
// write them: a million pairs of viewer and episode, each told again after 30 seconds and moved on after 90. A phone waits for its
// records before it joins; here one person in twenty does not. The batch of that moment holds a record of the guest and one of the
// account, the pair that could wait in a circle; what comes too late for the join is brought in by a second call.
// The database, the API and this program share one machine. The API must be built. The database is its own and is dropped.
import { createHash, randomBytes, randomInt } from "node:crypto";
import pg from "pg";
import { ticketDesk } from "../../apps/api/dist/src/drama/watch/ticket.js";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { ids, open } from "../../scripts/drama/load-site.ts";
import { steady } from "./search-rate.ts";

const [seconds = 60, joins = 200, records = 33_300] = process.argv.slice(2).map(Number);
const [ROWS, BATCHES, PLACES, SHARED, SAVED] = [1000, 1000, 100, 50, 10];
const TOGETHER = Math.ceil((joins * ROWS) / records);
const key = randomBytes(32).toString("hex");
const array = (values: readonly (string | number)[]) => `{${values.join(",")}}`;
const print = (what: string, value: object) => {
  console.log(JSON.stringify({ what, ...value }));
};

const site = await open();
const api = await startApi({
  DATABASE_URL: site.links.app_user,
  VIEWER_TICKET_KEYS: key,
  API_ENABLE_TEST_PROBE: "0",
});
const pool = new pg.Pool({ connectionString: site.links.app_user, max: 10 });

interface Person {
  guest: string;
  account: string;
  token: string;
  ticket: string;
}
/** The first episode that guest `n` and his account both have: the guest's are a hundred from 7n on, the account's begin fifty later. */
const both = (n: number) => site.episodes[(7 * n + PLACES - SHARED) % site.episodes.length] ?? "";
const SIGNED = `select s.account_id as id from unnest($1::bytea[]) with ordinality as t(hash, n)
  cross join lateral app.sign_in('https://issuer.test', gen_random_uuid()::text, null, t.hash, false, 36000) s order by t.n`;
const WATCHED = `insert into app.watch_state (viewer_id, episode_id, position_ms, seq)
  select viewer, ($2::uuid[])[1 + (7 * ($3::int + n::int - 1) + place) % cardinality($2::uuid[])], 45000, $4::bigint - (random() * 1e9)::bigint
    from unnest($1::uuid[]) with ordinality as v(viewer, n), generate_series($5::int, $5::int + ${PLACES - 1}) place`;
/** So many guests, each with his account, and what both have watched. */
async function people(n: number): Promise<Person[]> {
  const desk = ticketDesk(key);
  const claims = {
    member: false,
    grown: false,
    beacons: 8000,
    expires: Math.floor(Date.now() / 1000) + 36_000,
  };
  const all: Person[] = [];
  while (all.length < n) {
    const guests = ids(500);
    const tokens = guests.map(() => randomBytes(32).toString("base64url"));
    const hashes = tokens.map((token) => createHash("sha256").update(token).digest());
    const { rows } = await pool.query<{ id: string }>(SIGNED, [hashes]);
    const accounts = rows.map((row) => row.id);
    const watched = (who: string[], from: number) =>
      site.admin.query(WATCHED, [who, site.episodes, all.length, Date.now(), from]);
    await watched(guests, 0);
    await watched(accounts, PLACES - SHARED);
    all.push(
      ...guests.map((guest, i) => ({
        guest,
        account: accounts[i] ?? "",
        token: tokens[i] ?? "",
        ticket: desk.make({ viewer: guest, ...claims }),
      })),
    );
  }
  return all;
}
const signing = await people(joins * seconds);

/** What each record of these batches says beside who, what and when. */
const SAME = [
  ...["30000", "30000", "0", "45000", "400", "0"].map((v) => `${v}::integer`),
  ...["540", "1"].map((v) => `${v}::smallint`),
  ...["feed", "share", "playing", "Ab3dEf7h", "UP", "1.4.0", "4g", "mid", "cloudfront"].map(
    (v) => `'${v}'::text`,
  ),
  "true",
].map((v) => `array_fill(${v}, array[${ROWS}])`);
const BATCH = `select app.beacons($1::uuid[], $2::uuid[], $3::uuid[], $4::bigint[], $5::bigint[], ${SAME.join(", ")})`;
const CROWD = ROWS - 2 * TOGETHER;
const crowd = (value: () => string) =>
  Array.from({ length: BATCHES }, () => Array.from({ length: CROWD }, value).join(","));
const [viewers, episodes] = [crowd(site.viewer), crowd(site.episode)];
let told = 0;
/** Batch `n` of a run: the crowd's, and one record on each side of those who sign in while it is written. */
async function tell(n: number): Promise<boolean> {
  const [turn, now] = [told++, Date.now()];
  const first = Math.floor((n * joins * ROWS) / records);
  const numbers = Array.from({ length: TOGETHER }, (_, i) => (first + i) % signing.length);
  const theirs = numbers.flatMap((one) => [both(one), both(one)]);
  const who = numbers.flatMap((one) => {
    const person = one % 20 === 0 ? signing[one] : undefined;
    return [person?.guest ?? site.viewer(), person?.account ?? site.viewer()];
  });
  const next = turn + Math.floor(turn / (3 * BATCHES));
  await pool.query({
    name: "batch",
    text: BATCH,
    values: [
      `{${viewers[turn % BATCHES] ?? ""},${who.join(",")}}`,
      `{${episodes[next % BATCHES] ?? ""},${theirs.join(",")}}`,
      array(ids(ROWS)),
      array(Array.from({ length: ROWS }, () => now - randomInt(1000))),
      array(Array.from({ length: ROWS }, () => turn)),
    ],
  });
  return true;
}

const { rows: shelf } = await site.admin.query<{ id: string }>("select id from app.dramas");
const DONE = JSON.stringify({ moved: PLACES, state: "joined", listed: SAVED });
async function signIn(n: number): Promise<boolean> {
  const { token = "", ticket = "" } = signing[n] ?? {};
  const at = Date.now();
  const list = shelf.slice(n % SAVED, (n % SAVED) + SAVED).map(({ id }) => ({ drama: id, at }));
  const headers = {
    authorization: `Bearer ${token}`,
    "x-viewer-ticket": ticket,
    "content-type": "application/json",
  };
  const body = JSON.stringify({ sent: at, list });
  const answer = await fetch(`${api.url}/api/v1/viewer/merge`, { method: "POST", headers, body });
  return (await answer.text()) === DONE;
}

/** Guests who still have a place from before their join. */
async function late(): Promise<string[]> {
  const { rows } = await site.admin.query<{ id: string }>(
    "select distinct guest_id as id from app.watch_joins j join app.watch_state w on w.viewer_id = j.guest_id and w.seq <= j.joined_ms",
  );
  return rows.map((row) => row.id);
}
const AFTER = `select (select deadlocks::int from pg_stat_database where datname = current_database()) as deadlocks, count(*)::int as guests_joined,
  count(*) filter (where (select count(*) from app.watch_state where viewer_id = j.account_id) <> $1)::int as accounts_with_another_number_of_places from app.watch_joins j`;
try {
  await site.admin.query("vacuum analyze app.watch_state");
  const rate = records / ROWS;
  await steady({ rate, seconds: 30 }, tell);
  const alone = await steady({ rate, seconds }, tell);
  print(`${records} records a second, in batches`, alone);
  const [beside, joined] = await Promise.all([
    steady({ rate, seconds }, tell),
    steady({ rate: joins, seconds }, signIn),
  ]);
  print("the same beside the joins", beside);
  print(`${joins} joins a second`, joined);
  const again = await late();
  for (const id of again) await signIn(signing.findIndex(({ guest }) => guest === id));
  const { rows } = await site.admin.query<object>(AFTER, [2 * PLACES - SHARED]);
  print("after both", {
    records_p99_percent_slower: Math.round((beside.p99_ms / alone.p99_ms - 1) * 1000) / 10,
    ...rows[0],
    guests_with_a_record_under_way: again.length,
    guests_with_a_place_left_after_a_second_call: (await late()).length,
  });
} finally {
  await pool.end();
  await api.stop();
  await site.close();
}
