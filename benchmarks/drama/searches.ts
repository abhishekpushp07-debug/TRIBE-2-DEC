// Saving what people typed while others search, on the catalogue of search-fill.ts (VD-418.08, VD-419.07).
//   node benchmarks/drama/searches.ts <database> [seconds of saving] [searches a second beside it]
// 1,700 finished searches a second come in batches of ten from 2,000 phones, one phone in a hundred clears its list instead, and
// ten members clear 10,000 words each. All of them type the same few hundred words, so the counting meets itself as often as it
// can. The same searches run before, during and after it; two processes of the API share everything evenly.
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { asker } from "../../db/test/search-app.ts";
import { inRoman, mixed, titleOf } from "../../db/test/search-titles.ts";
import { adminClient, urls } from "../../db/testdb.mjs";
import { WORDS } from "./search-fill.ts";
import { steady } from "./search-rate.ts";

const [database = "", many = "60", beside = "10"] = process.argv.slice(2);
const [seconds, searches] = [Number(many), Number(beside)];
const [PHONES, FULL, BATCH, FINISHED] = [2_000, 10, 10, 1_700];
const print = (value: object) => {
  console.log(JSON.stringify(value));
};
const admin = await adminClient(database);
const limits = { RATE_LIMIT_IP_PER_MIN: "10000000", TRUST_PROXY_HOPS: "1" };
const start = () => startApi({ DATABASE_URL: urls(database).app_user, ...limits });
const apis = [await start(), await start()];
const url = (n: number) => apis[n % apis.length]?.url ?? "";

const tokens = Array.from({ length: PHONES + FULL }, () => randomUUID());
const hashes = tokens.map((token) => createHash("sha256").update(token).digest());
await admin.query(
  "select app.sign_in('https://issuer.test', gen_random_uuid()::text, null, hash, false, 86400) from unnest($1::bytea[]) hash",
  [hashes],
);
await admin.query(
  `update app.accounts a set created_at = now() - interval '30 days' from app.sessions s
   where s.account_id = a.id and s.token_hash = any ($1::bytea[])`,
  [hashes],
);
await admin.query(
  `insert into app.searches (account_id, sign, word, at)
   select s.account_id, sha256(convert_to('sign ' || n, 'UTF8')), 'shabd ' || n, now() - n * interval '1 second'
   from app.sessions s, generate_series(1, 10000) n where s.token_hash = any ($1::bytea[])`,
  [hashes.slice(PHONES)],
);

let sent = 0;
async function post(token: string, path: string, body: object): Promise<boolean> {
  sent += 1;
  const response = await fetch(`${url(sent)}/api/v1/me/searches${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": randomUUID(),
    },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  if (response.status !== 200) throw new Error(`${response.status} ${text}`);
  return true;
}
const all = { range: "all" };
const some = (n: number) => inRoman([mixed(n) % 300]);
const batch = (n: number) => ({
  language: "hi",
  searches: Array.from({ length: BATCH }, (_, i) => ({
    word: some(n * BATCH + i),
    ago: i,
    empty: false,
  })),
});
const save = (n: number) => {
  const token = tokens[mixed(n) % PHONES] ?? "";
  return n % 100 === 0 ? post(token, "/clear", all) : post(token, "", batch(n));
};
/** The members with 10,000 words clear them one after the other, spread over the run; the longest it took. */
async function clears(): Promise<number> {
  let longest = 0;
  for (const token of tokens.slice(PHONES)) {
    await sleep((seconds * 1000) / (FULL + 1));
    const from = performance.now();
    await post(token, "/clear", all);
    longest = Math.max(longest, performance.now() - from);
  }
  return Math.round(longest);
}

let asked = 0;
const ask = asker(() => url((asked += 1)));
const search = async (n: number) => {
  const { status, text } = await ask(inRoman(titleOf(mixed(n) % 1_000_000, WORDS).slice(0, 2)));
  if (status !== 200) throw new Error(`${status} ${text.slice(0, 300)}`);
  return true;
};
const found = (length: number) => steady({ rate: searches, seconds: length }, search);

/** The longest any statement of this database has waited for a lock, looked at every 10 ms until `stop` is called. */
function waits(): { stop: () => Promise<number> } {
  let [longest, isOver] = [0, false];
  const look = async () => {
    while (!isOver) {
      const { rows } = await admin.query<{ ms: number }>(
        `select coalesce(max(extract(epoch from clock_timestamp() - waitstart) * 1000), 0)::float8 as ms from pg_locks
         where not granted and database = (select oid from pg_database where datname = current_database())`,
      );
      longest = Math.max(longest, rows[0]?.ms ?? 0);
      await sleep(10);
    }
    return Math.round(longest);
  };
  const looking = look();
  return {
    stop: () => {
      isOver = true;
      return looking;
    },
  };
}

try {
  print({ phones: PHONES, seconds, searches_a_second: searches });
  // A new connection plans its first searches for most of a second: each one of both processes has done that before.
  for (let round = 0; round < 12; round += 1)
    await Promise.allSettled(Array.from({ length: 40 }, (_, n) => search(5e6 + round * 40 + n)));
  print({ group: "search alone, before", ...(await found(seconds / 2)) });
  const watch = waits();
  const [during, saved, cleared] = await Promise.all([
    found(seconds),
    steady({ rate: FINISHED / BATCH, seconds }, save),
    clears(),
  ]);
  print({ group: "search while saving", ...during });
  print({ group: "batches of ten and clears", ...saved });
  print({ longest_clear_of_10000_ms: cleared, longest_lock_wait_ms: await watch.stop() });
  print({ group: "search alone, after", ...(await found(seconds / 2)) });
} finally {
  await Promise.all([...apis.map((api) => api.stop()), admin.end()]);
}
