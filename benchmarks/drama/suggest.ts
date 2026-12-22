// Suggestions on the catalogue of search-fill.ts: how long the worker needs for the lists, how long the API for a start nobody
// asked lately (VD-416.03), and how many of the calls of people who type reach the API behind an edge (VD-416.08).
//   node benchmarks/drama/suggest.ts <database> [seconds of typing]
import pg from "pg";
import { LANGUAGES } from "../../packages/validators/dist/index.js";
import { buildWords } from "../../apps/worker/dist/src/feed/trending-words.js";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { wire } from "../../db/test/wire.ts";
import { adminClient, urls } from "../../db/testdb.mjs";
import { steady } from "./search-rate.ts";
import { path, text, typing } from "./search-typing.ts";

const [database = "", seconds = "60"] = process.argv.slice(2);
const print = (value: object) => {
  console.log(JSON.stringify(value));
};
const pool = new pg.Pool({ connectionString: urls(database).app_worker, max: 2 });
const line = await wire(urls(database).app_user, "");
const limits = { RATE_LIMIT_IP_PER_MIN: "10000000", TRUST_PROXY_HOPS: "1" };
const api = await startApi({ DATABASE_URL: line.url, ...limits });
const admin = await adminClient(database);

async function get(at: string): Promise<boolean> {
  const response = await fetch(api.url + at);
  await response.arrayBuffer();
  return response.status === 200;
}
const scans = async () => {
  const { rows } = await admin.query<{ scans: string }>(
    "select coalesce(sum(seq_scan), 0) as scans from pg_stat_user_tables where relname in ('dramas', 'search_dramas')",
  );
  return Number(rows[0]?.scans);
};

try {
  const before = performance.now();
  const lists = await buildWords({ pool, worker: "benchmark" }, new Date());
  print({ lists, built_ms: Math.round(performance.now() - before) });
  await Promise.all(LANGUAGES.map((language) => get(path("ka", language))));

  const starts = new Set<string>();
  for (let n = 0; starts.size < 10_000; n += 1) {
    const { language, letters } = text(n);
    starts.add(path(letters.slice(0, 1 + (n % 8)).join(""), language));
  }
  const [asked, sent, scanned] = [[...starts], line.sent(), await scans()];
  const alone = await steady({ rate: 100, seconds: 100 }, (n) => get(asked[n] ?? asked[0] ?? ""));
  const messages = line.sent() - sent;
  await new Promise((done) => setTimeout(done, 2_000));
  print({ group: "10,000 starts", ...alone, messages, scans: (await scans()) - scanned });

  print({ group: "typing", seconds, ...(await typing(8_500, Number(seconds), get)) });
} finally {
  await Promise.all([api.stop(), pool.end(), admin.end()]);
  line.close();
}
