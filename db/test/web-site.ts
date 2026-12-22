// One address that is web host, API and video edge together, as on the internet (ruling 37). Test data only.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Api } from "../../apps/api/dist/test/harness.js";
import { freePort } from "../../apps/api/dist/test/harness.js";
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
  /** The store behind the edge, as a folder. */
  folder: string;
}
interface Wanted {
  supplier?: Supplier;
  /** The clock of the edge. */
  now?: () => number;
  /** The pages stand at a host of their own beside that of the files. */
  apart?: boolean;
  more?: Record<string, string>;
}
type Handle = (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;
/** A web host with one answer for everything; it closes with the test file. */
export async function host(url: string, handle: Handle): Promise<void> {
  const server = createServer((req, res) => {
    Promise.resolve(handle(req, res)).catch((error: unknown) => {
      res.writeHead(502).end(String(error));
    });
  });
  await new Promise<void>((ok) => server.listen(Number(new URL(url).port), "127.0.0.1", ok));
  atEnd(() => {
    server.closeAllConnections();
    server.close();
  });
}
export const freeUrl = async (): Promise<string> => `http://127.0.0.1:${await freePort()}`;

export async function openSite(wanted: Wanted = {}): Promise<Site> {
  const env = await edgeEnv(wanted.supplier ?? "cloudfront");
  const url = wanted.apart === true ? await freeUrl() : (env.EDGE_BASE_URL ?? "");
  const api = await webApi(env, { WEB_ORIGIN: url, ...wanted.more });
  const pages = pagesOf(api.url, wanted.now);
  const files = { ...env, WEB_ORIGIN: url };
  const edge = await startEdge(files, folder, wanted.apart === true ? undefined : pages.handle);
  atEnd(() => edge.close());
  if (wanted.apart === true) await host(url, pages.handle);
  return { url, env, api, edge, pages, folder };
}
