// Saving what people typed while others search, on the catalogue of search-fill.ts (VD-418.08, VD-419.07).
//   node benchmarks/drama/searches.ts <database> [seconds of each run] [searches a second beside it]
// 1,700 finished searches a second come in batches of ten from 2,000 phones, and one phone in a hundred clears its list. All of
// them type the same few hundred words, so the counting meets itself as often as it can.
import { createHash, randomUUID } from "node:crypto";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { times } from "../../db/test/feed-world.ts";
import { asker } from "../../db/test/search-app.ts";
import { inRoman, mixed, titleOf } from "../../db/test/search-titles.ts";
import { adminClient, urls } from "../../db/testdb.mjs";
import { WORDS } from "./search-fill.ts";
import { steady } from "./search-rate.ts";

const [database = "", many = "60", beside = "10"] = process.argv.slice(2);
const [seconds, searches] = [Number(many), Number(beside)];
const [PHONES, BATCH, FINISHED] = [2_000, 10, 1_700];
const print = (value: object) => {
  console.log(JSON.stringify(value));
};
const admin = await adminClient(database);
const limits = { RATE_LIMIT_IP_PER_MIN: "10000000", TRUST_PROXY_HOPS: "1" };
const api = await startApi({ DATABASE_URL: urls(database).app_user, ...limits });
const ask = asker(() => api.url);

const tokens = times(PHONES, () => randomUUID());
const hashes = tokens.map((token) => createHash("sha256").update(token).digest());
await admin.query(
  "select app.sign_in('https://issuer.test', gen_random_uuid()::text, null, hash, false, 86400) from unnest($1::bytea[]) hash",
  [hashes],
);
const { rows: accounts } = await admin.query<{ id: string }>(
  `update app.accounts a set created_at = now() - interval '30 days' from app.sessions s
   where s.account_id = a.id and s.token_hash = any ($1::bytea[]) returning a.id`,
  [hashes],
);

async function post(token: string, path: string, body: object): Promise<boolean> {
  const response = await fetch(`${api.url}/api/v1/me/searches${path}`, {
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
const some = (n: number) => inRoman([mixed(n) % 300]);
const batch = (n: number) => ({
  language: "hi",
  searches: times(BATCH, (i) => ({ word: some(n * BATCH + i), ago: i, empty: false })),
});
const save = (n: number) => {
  const token = tokens[mixed(n) % PHONES] ?? "";
  return n % 100 === 0 ? post(token, "/clear", { range: "all" }) : post(token, "", batch(n));
};
const search = async (n: number) =>
  (await ask(inRoman(titleOf(mixed(n) % 1_000_000, WORDS).slice(0, 2)))).status === 200;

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
      await new Promise((done) => setTimeout(done, 10));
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
  print({ phones: accounts.length, seconds, searches_a_second: searches });
  await steady({ rate: searches, seconds: 10 }, search);
  print({ group: "search alone", ...(await steady({ rate: searches, seconds }, search)) });
  const watch = waits();
  const [found, saved] = await Promise.all([
    steady({ rate: searches, seconds }, (n) => search(n + 1e6)),
    steady({ rate: FINISHED / BATCH, seconds }, save),
  ]);
  print({ group: "search while saving", ...found });
  print({ group: "batches of ten and clears", ...saved, longest_lock_wait_ms: await watch.stop() });

  await admin.query(
    `insert into app.searches (account_id, sign, word, at)
     select $1, sha256(convert_to('sign ' || n, 'UTF8')), 'shabd ' || n, now() - n * interval '1 second' from generate_series(1, 10000) n`,
    [accounts[0]?.id],
  );
  const { rows: owner } = await admin.query<{ hash: Buffer }>(
    "select token_hash as hash from app.sessions where account_id = $1",
    [accounts[0]?.id],
  );
  const place = hashes.findIndex((hash) => owner[0]?.hash.equals(hash) === true);
  const start = performance.now();
  const isCleared = await post(tokens[place] ?? "", "/clear", { range: "all" });
  print({ group: "clear of 10,000", isCleared, ms: Math.round(performance.now() - start) });
} finally {
  await Promise.all([api.stop(), admin.end()]);
}
