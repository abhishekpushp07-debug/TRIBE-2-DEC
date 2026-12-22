// The honest rate of watch calls through one API process, with the machine's load beside it.
//   node scripts/drama/beacon-load.ts <seconds> <phones at once> <records a call>
// The API must be built. A phone that reports every 30 seconds sends one record a call; one that was offline sends 20.
import { randomBytes } from "node:crypto";
import { type Api, startApi } from "../../apps/api/dist/test/harness.js";
import { line, phones } from "../../benchmarks/drama/watch-phones.ts";
import { backends, open, print, processor, round, type Site } from "./load-site.ts";

/** Processor seconds of the API and of its database connections since this was made. */
async function meter(site: Site, api: Api): Promise<() => { api: number; base: number }> {
  const own = [api.proc.pid ?? 0];
  const base = await backends(site.admin, "app_user");
  const [first, start] = [processor(own), processor(base)];
  return () => ({ api: processor(own) - first, base: processor(base) - start });
}

/** Every phone here comes from one address, and only the entry for tests lets its limit be changed. */
const NO_LIMIT = {
  API_ENABLE_TEST_PROBE: "1",
  RATE_LIMIT_PER_MIN: "10000000",
  RATE_LIMIT_IP_PER_MIN: "10000000",
};
async function run([seconds = 10, many = 64, records = 20]: number[]): Promise<void> {
  const site = await open();
  const key = randomBytes(32).toString("hex");
  const api = await startApi({
    DATABASE_URL: site.links.app_user,
    VIEWER_TICKET_KEYS: key,
    ...NO_LIMIT,
  });
  const [make, { send, close }] = [phones(key, site), line(api.url, many)];
  await Promise.all(Array.from({ length: many }, () => send(make(1))));
  const used = await meter(site, api);
  const waits: number[] = [];
  const count = { good: 0, refused: 0 };
  const from = performance.now();
  const phone = async () => {
    while (performance.now() < from + seconds * 1000) {
      const { status, ms } = await send(make(records));
      count[status === 200 ? "good" : "refused"]++;
      waits.push(ms);
    }
  };
  await Promise.all(Array.from({ length: many }, phone));
  const took = (performance.now() - from) / 1000;
  const spent = used();
  print("VD-501.14 one API process", {
    phones: many,
    records_a_call: records,
    calls_per_second: round(count.good / took),
    records_per_second: round((count.good * records) / took),
    refused: count.refused,
    p95_ms: round(waits.toSorted((a, b) => a - b)[Math.floor(waits.length * 0.95)] ?? 0),
    api_processor_us_per_call: round((spent.api * 1e6) / count.good),
    calls_per_second_of_a_whole_processor: round(count.good / spent.api),
    database_processor_us_per_record: round((spent.base * 1e6) / (count.good * records), 1),
  });
  close();
  await api.stop();
  await site.close();
}

await run(process.argv.slice(2).map(Number));
