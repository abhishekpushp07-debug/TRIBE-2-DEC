// The world of VD-110.10: a thousand released dramas that a title finds, and the stores of copies between a reader and the API.
import assert from "node:assert/strict";
import { edgeEnv } from "./edge-lab.ts";
import { FeedApp } from "./feed-app.ts";
import { times } from "./feed-world.ts";
import { word } from "./search-titles.ts";
import { release } from "./search-world.ts";

export const DRAMAS = 1000;
/** The first of them are in Punjabi, so that all of these stand on five pages of one feed. */
export const RAISED = 100;
const titles = times(DRAMAS, (i) => `${word(i).roman} ${word(i + DRAMAS).roman}`);

interface World {
  app: FeedApp;
  url: string;
  dramas: { id: string; title: string }[];
}
type Open = Parameters<typeof FeedApp.open>;
export async function openRaised(startApi: Open[1], buildFeed: Open[2]): Promise<World> {
  const edge = await edgeEnv("bunny");
  let url = "";
  const start: Open[1] = async (env) => {
    const api = await startApi({ ...env, ...edge, TRUST_PROXY_HOPS: "1" });
    ({ url } = api);
    return api;
  };
  const app = await FeedApp.open("raised", start, buildFeed);
  const ids = await release(
    app.s,
    titles.map((title, i) => ({ title, language: i < RAISED ? "pa" : "hi", rating: "UA13" })),
  );
  await app.build(0);
  return { app, url, dramas: ids.map((id, i) => ({ id, title: titles[i] ?? "" })) };
}

export interface Read {
  text: string;
  control: string;
}
export type Reader = (path: string) => Promise<Read>;

/** Reads at the API, each from an address of its own, as a crowd has them. */
export class Origin {
  reads = 0;
  private readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  readonly read: Reader = async (path) => {
    this.reads += 1;
    const from = [16, 8, 0].map((bits) => (this.reads >> bits) & 255).join(".");
    const answer = await fetch(this.url + path, { headers: { "x-forwarded-for": `10.${from}` } });
    const text = await answer.text();
    assert.equal(answer.status, 200, path);
    return { text, control: answer.headers.get("cache-control") ?? "" };
  };
}

const seconds = (control: string, name: string): number =>
  Number(new RegExp(`\\b${name}=(\\d+)`, "u").exec(control)?.[1] ?? 0);
interface Copy extends Read {
  until: number;
  old: number;
}
/**
 * A store of copies before `source`: a copy serves for the time its headers give it, and an old one while the next is fetched.
 * It starts to count when it gets the copy, as if the store behind it said nothing of its age: that is the worst case. `part`
 * is the part of its life a new copy still has: a crowd that has been here for a while left copies of any age.
 */
export function store(source: Reader, life: "max-age" | "s-maxage", part: () => number): Reader {
  const copies = new Map<string, Copy>();
  const coming = new Map<string, Promise<Read>>();
  const load: Reader = async (path) => {
    const read = await source(path);
    const until = performance.now() + seconds(read.control, life) * part() * 1000;
    const old = until + seconds(read.control, "stale-while-revalidate") * 1000;
    copies.set(path, { ...read, until, old });
    coming.delete(path);
    return read;
  };
  return async (path) => {
    const copy = copies.get(path);
    if (copy && performance.now() < copy.until) return copy;
    const next = coming.get(path) ?? load(path);
    coming.set(path, next);
    return copy && performance.now() < copy.old ? copy : next;
  };
}
