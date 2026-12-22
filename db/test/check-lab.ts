// VD-304: an edge of either supplier with one drama behind it, an episode that is free and one that is locked, and requests
// whose target goes out byte for byte, as no client library sends it.
import { randomBytes, randomUUID } from "node:crypto";
import { connect } from "node:net";
import type { Edge, Options } from "../../scripts/drama/edge-double.ts";
import { built } from "./drama-lab.ts";
import {
  type EdgeEnv,
  edgeEnv,
  openDouble,
  type Signed,
  store,
  type Supplier,
} from "./edge-lab.ts";

const { openEdge } = await built("apps/api/dist/src/drama/playback/edge.js");

/** The eight kinds of file an episode has: both playlists, header, segment, sound, caption, picture strip, whole file. */
export const KINDS = [
  "master.m3u8",
  "360/index.m3u8",
  "360/init.mp4",
  "360/000.m4s",
  "sound-hi/000.m4s",
  "captions/hi.vtt",
  "strip-01.jpg",
  "360.mp4",
];
export const pack = (): string => randomBytes(16).toString("hex");
export const number = (): string => randomBytes(8).toString("hex");
export const soon = (seconds = 3600): number => Math.floor(Date.now() / 1000) + seconds;

interface Told {
  method?: string;
  headers?: Record<string, string>;
}
export interface Raw {
  status: number;
  head: string;
  body: Buffer;
}
/** One request as it is written here. HTTP/1.0, so the answer has no pieces and ends with the connection. */
export async function raw(base: string, target: string, told: Told = {}): Promise<Raw> {
  const { hostname, port } = new URL(base);
  const socket = connect(Number(port), hostname);
  const more = Object.entries(told.headers ?? {}).map(([name, value]) => `${name}: ${value}\r\n`);
  socket.write(`${told.method ?? "GET"} ${target} HTTP/1.0\r\nhost: edge\r\n${more.join("")}\r\n`);
  const parts: Buffer[] = [];
  for await (const part of socket) parts.push(Buffer.from(part));
  const all = Buffer.concat(parts);
  const end = all.indexOf("\r\n\r\n");
  const head = all.subarray(0, end).toString("latin1");
  return { status: Number(head.split(" ")[1]), head, body: all.subarray(end + 4) };
}
/** Where a client goes for a file under an address of ours: the path and what stands behind the "?". */
export function targetOf(signed: Signed, file: string): string {
  const path = signed.base.slice(new URL(signed.base).origin.length);
  return `${path}${file}${signed.query === "" ? "" : `?${signed.query}`}`;
}

export interface CheckSite {
  env: EdgeEnv;
  edge: Edge;
  drama: string;
  free: string;
  locked: string;
  /** An address for a whole drama with a number of its own, as a pass is. */
  pass: (until?: number, name?: string, drama?: string) => Signed;
  /** The shared address of one package. */
  open: (name: string, until?: number) => Signed;
  ask: (target: string, told?: Told) => Promise<Raw>;
}
/** Every file of the drama is there; its text says which one it is. */
export async function checkSite(supplier: Supplier, options: Options = {}): Promise<CheckSite> {
  const env = await edgeEnv(supplier);
  const edge = await openDouble(env, options);
  const [drama, free, locked] = [randomUUID(), pack(), pack()];
  for (const name of [free, locked])
    for (const kind of KINDS) await store.putJson(`p/${drama}/${name}/${kind}`, `${name}:${kind}`);
  const sign = openEdge(env);
  return {
    env,
    edge,
    drama,
    free,
    locked,
    pass: (until = soon(), name = number(), of = drama) => sign(`p/${of}/`, until, name),
    open: (name, until = soon()) => sign(`p/${drama}/${name}/`, until),
    ask: (target, told) => raw(edge.url, target, told),
  };
}
