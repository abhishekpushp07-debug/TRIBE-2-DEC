// VD-304.10: the rules of the edge (apps/edge/check.ts) go out under a number, and one command brings the last good ones back. Each
// act is written into our store before it is done: who, what, when, why, and the bytes, so every version stays ready.
//   node scripts/drama/edge-publish.ts publish <who> <why>
//   node scripts/drama/edge-publish.ts back <who> <why>
//   node scripts/drama/edge-publish.ts log
// Settings: the worker's STORE_ ones and its EDGE_LIST_TARGET; EDGE_PUBLISH_TARGET, the function's name; EDGE_PUBLISH_KEY_ID and
// EDGE_PUBLISH_SECRET, a login that no server of ours has: it may describe, update and publish this one function and nothing else.
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { loadConfig } from "@tribe/policy";
import { openStore } from "@tribe/store";
import { read, type Shelf } from "../../apps/worker/dist/src/safety/outside.js";
import { signV4 } from "../../apps/worker/dist/src/watch/edge.js";
import { packed, sha256 } from "./edge-rules.ts";
import type { Settings } from "./purge-double.ts";

const LOG = "edge/rules/";
const CALL_MS = 10_000;
const LIVE = "/describe?Stage=LIVE";
const ACT = z.object({
  did: z.enum(["publish", "back"]),
  version: z.number(),
  /** The version that ran before; 0 before the first. */
  left: z.number(),
  who: z.string(),
  why: z.string(),
  at: z.string(),
  sha256: z.string(),
  code: z.string(),
  /** False until the supplier has taken it. */
  live: z.boolean(),
});
type Act = z.output<typeof ACT>;
type Said = Pick<Act, "who" | "why">;
/** The version that runs, and the state that a change has to name: whoever was slower than somebody else changes nothing. */
interface Now {
  version: number;
  state: string;
}
/** Our function at the supplier. */
export interface Rules {
  look: () => Promise<Now>;
  put: (next: Pick<Act, "version" | "code">, state: string) => Promise<void>;
}
export interface Site {
  shelf: Shelf;
  rules: Rules;
}
interface More {
  body?: string;
  headers?: Record<string, string>;
}

/** The document of an update, as the supplier's reference shows it in December 2026. The number stands in the comment. */
const updateOf = (version: number, code: string, list: string): string =>
  '<?xml version="1.0" encoding="UTF-8"?><UpdateFunctionRequest xmlns="http://cloudfront.amazonaws.com/doc/2020-05-31/">' +
  `<FunctionCode>${Buffer.from(code).toString("base64")}</FunctionCode><FunctionConfig><Comment>version ${version}</Comment>` +
  `<KeyValueStoreAssociations><Items><KeyValueStoreAssociation><KeyValueStoreARN>${list}</KeyValueStoreARN>` +
  "</KeyValueStoreAssociation></Items><Quantity>1</Quantity></KeyValueStoreAssociations>" +
  "<Runtime>cloudfront-js-2.0</Runtime></FunctionConfig></UpdateFunctionRequest>";
const REFUSED: Record<number, string> = { 412: "somebody else was faster: read the log first" };

export function openRules(env: Settings): Rules {
  const setting = (name: string): string => {
    const value = env[name] ?? "";
    if (value === "") throw new Error(`Invalid ${name}`);
    return value;
  };
  const host = env.EDGE_PUBLISH_URL ?? "https://cloudfront.amazonaws.com";
  const url = `${host}/2020-05-31/function/${setting("EDGE_PUBLISH_TARGET")}`;
  const [id, secret] = [setting("EDGE_PUBLISH_KEY_ID"), setting("EDGE_PUBLISH_SECRET")];
  const login = { id, secret, region: "us-east-1", service: "cloudfront" };
  const list = setting("EDGE_LIST_TARGET");

  const call = async (method: "GET" | "PUT" | "POST", path: string, more: More = {}) => {
    const ask = { method, url: url + path, type: "text/xml", body: more.body ?? "" };
    const answer = await fetch(ask.url, {
      method,
      headers: { ...signV4(ask, login, new Date()), ...more.headers },
      signal: AbortSignal.timeout(CALL_MS),
      ...(more.body !== undefined && { body: more.body }),
    });
    const never = path === LIVE && answer.status === 404; // a new function that has not gone out yet
    if (!answer.ok && !never)
      throw new Error(REFUSED[answer.status] ?? `the edge answered ${answer.status}`);
    return { text: await answer.text(), state: String(answer.headers.get("etag")) };
  };
  return {
    look: async () => {
      const { state } = await call("GET", "/describe?Stage=DEVELOPMENT");
      const { text } = await call("GET", LIVE);
      return { state, version: Number(/<Comment>version (\d+)</u.exec(text)?.[1] ?? 0) };
    },
    put: async ({ version, code }, state) => {
      const body = updateOf(version, code, list);
      const taken = await call("PUT", "", { body, headers: { "if-match": state } });
      await call("POST", "/publish", { headers: { "if-match": taken.state } });
    },
  };
}

async function acts(shelf: Shelf): Promise<Act[]> {
  const keys = (await shelf.list(LOG)).map(({ key }) => key).toSorted();
  const texts = await Promise.all(keys.map((key) => read(shelf, key)));
  return texts.map((text) => ACT.parse(JSON.parse(text)));
}
/** Written down, done, and marked as done. */
async function bring(
  { shelf, rules }: Site,
  now: Now,
  next: Said & Pick<Act, "did" | "version" | "code">,
): Promise<void> {
  const at = new Date();
  const act = { ...next, left: now.version, at: at.toISOString(), sha256: sha256(next.code) };
  const key = `${LOG}${at.getTime()}-${randomUUID()}.json`;
  await shelf.putJson(key, JSON.stringify({ ...act, live: false }), 0);
  await rules.put(next, now.state);
  await shelf.putJson(key, JSON.stringify({ ...act, live: true }), 0);
}

export async function publish(site: Site, said: Said, code: string): Promise<void> {
  const now = await site.rules.look();
  const used = (await acts(site.shelf)).map(({ version }) => version);
  const version = Math.max(now.version, ...used) + 1;
  await bring(site, now, { ...said, did: "publish", version, code });
}
/** The newest version that ran once, runs no more, and that nobody went back from. */
export async function back(site: Site, said: Said): Promise<void> {
  const now = await site.rules.look();
  const ran = (await acts(site.shelf)).filter(({ live }) => live);
  const bad = new Set(ran.filter(({ did }) => did === "back").map(({ left }) => left));
  const good = ran.findLast(({ version }) => version !== now.version && !bad.has(version));
  if (!good) throw new Error("no earlier version is known to be good");
  await bring(site, now, { ...said, did: "back", version: good.version, code: good.code });
}

const USAGE = "usage: edge-publish.ts publish|back <who> <why>, or edge-publish.ts log";
async function change(site: Site, [did, who = "", why = ""]: readonly string[]): Promise<void> {
  if (who === "" || why === "") throw new Error(USAGE);
  if (did === "publish") return publish(site, { who, why }, await packed());
  if (did === "back") return back(site, { who, why });
  throw new Error(USAGE);
}
if (import.meta.main) {
  const words = process.argv.slice(2);
  // The registry asks every program for its database; this one has none.
  const shelf = openStore(loadConfig("worker", { ...process.env, DATABASE_URL: "none" }));
  if (!shelf) throw new Error("a STORE_ setting is missing");
  if (words[0] !== "log") await change({ shelf, rules: openRules(process.env) }, words);
  const line = (key: string, value: unknown) => (key === "code" ? undefined : value);
  for (const act of await acts(shelf)) console.log(JSON.stringify(act, line));
}
