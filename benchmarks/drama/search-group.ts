// The API on a filled database, and groups of searches asked of it one after the other.
import { loadavg } from "node:os";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { p95 } from "../../db/test/feed-scale.ts";
import { type Page, asker } from "../../db/test/search-app.ts";
import { urls } from "../../db/testdb.mjs";

export interface Asked {
  query: Record<string, string | number>;
  /** Whether the answer is the right one. */
  right?: (page: Page) => boolean;
}
export interface Running {
  url: string;
  ask: ReturnType<typeof asker>;
  /** Prints how many answers were right and how long they took. */
  group: (name: string, asked: readonly Asked[]) => Promise<void>;
  stop: () => Promise<void>;
}

const statement = (value: object) => {
  console.log(JSON.stringify(value));
};
interface Took {
  ms: number;
  query: object;
}
function times(took: readonly Took[]): object {
  const sorted = took.toSorted((a, b) => a.ms - b.ms);
  const [middle, slowest] = [sorted[Math.floor(sorted.length / 2)], sorted.at(-1)];
  return {
    p50_ms: Math.round(middle?.ms ?? 0),
    p95_ms: Math.round(p95(took.map((one) => one.ms))),
    slowest_ms: Math.round(slowest?.ms ?? 0),
    slowest: slowest?.query,
    load: loadavg()[0]?.toFixed(1),
  };
}
export async function running(database: string): Promise<Running> {
  const limits = { RATE_LIMIT_IP_PER_MIN: "1000000", TRUST_PROXY_HOPS: "1" };
  const api = await startApi({ DATABASE_URL: urls(database).app_user, ...limits });
  const ask = asker(() => api.url);
  const group: Running["group"] = async (name, asked) => {
    const took: Took[] = [];
    const counts = { right: 0, failed: 0 };
    for (const { query, right = () => true } of asked) {
      const start = performance.now();
      const page = await ask(query);
      took.push({ ms: performance.now() - start, query });
      if (page.status !== 200) counts.failed += 1;
      else if (right(page)) counts.right += 1;
    }
    statement({ group: name, searches: asked.length, ...counts, ...times(took) });
  };
  return { url: api.url, ask, group, stop: () => api.stop() };
}
