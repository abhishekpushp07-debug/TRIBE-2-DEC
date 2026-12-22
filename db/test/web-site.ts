// One address that is web host, API and video edge together, as on the internet. Test data only.
import type { Page } from "playwright";
import type { Api } from "../../apps/api/dist/test/harness.js";
import { type Edge, startEdge } from "../../scripts/drama/edge-double.ts";
import { type Pages, pagesOf } from "../../scripts/drama/load/page-edge.ts";
import { atEnd } from "./drama-lab.ts";
import { edgeEnv, type EdgeEnv, folder, type Supplier } from "./edge-lab.ts";
import { webApi } from "./web-lab.ts";

export interface Site {
  url: string;
  env: EdgeEnv;
  api: Api;
  edge: Edge;
  pages: Pages;
}
/** `now` is the clock of the edge. */
export async function openSite(
  supplier: Supplier = "cloudfront",
  now?: () => number,
): Promise<Site> {
  const env = await edgeEnv(supplier);
  const url = env.EDGE_BASE_URL ?? "";
  const api = await webApi(env, { WEB_ORIGIN: url });
  const pages = pagesOf(api.url, now);
  const edge = await startEdge({ ...env, WEB_ORIGIN: url }, folder, pages.handle);
  atEnd(() => edge.close());
  return { url, env, api, edge, pages };
}

/** Everything a page asked the network for: "200 GET /path". */
export function logOf(page: Page): string[] {
  const seen: string[] = [];
  page.on("response", (answer) => {
    const { pathname, search } = new URL(answer.url());
    seen.push(`${answer.status()} ${answer.request().method()} ${pathname}${search}`);
  });
  return seen;
}
