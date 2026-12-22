// How a client asks an edge: the address goes out byte for byte, as fetch would never send a path with dots.
import * as http from "node:http";
import * as https from "node:https";
import { text } from "node:stream/consumers";
import type { Signed } from "../../apps/api/dist/src/drama/playback/edge.js";

/** Where a client goes for a file under an address of ours: the path and what stands behind the "?". */
export function targetOf({ base, query }: Signed, file: string): string {
  const path = base.slice(new URL(base).origin.length);
  return `${path}${file}${query === "" ? "" : `?${query}`}`;
}

export interface Ask {
  target: string;
  method?: string;
  headers?: Record<string, string>;
}
export interface Answer {
  status: number;
  tag: string;
  body: string;
}
export async function ask(base: string, { target, method, headers }: Ask): Promise<Answer> {
  const { protocol, hostname, port } = new URL(base);
  const { request } = protocol === "https:" ? https : http;
  const answer = await new Promise<http.IncomingMessage>((ok, no) => {
    const how = { hostname, port, path: target, method: method ?? "GET", headers: headers ?? {} };
    request(how, ok).on("error", no).end();
  });
  const { statusCode: status = 0, headers: head } = answer;
  return { status, tag: head.etag ?? "", body: await text(answer) };
}
