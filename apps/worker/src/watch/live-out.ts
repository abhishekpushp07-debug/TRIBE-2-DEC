// VD-913.09: the picture of the live page also goes to a watcher at another supplier, so that staff can read the last minute while
// our database or API is away.
import { createHmac } from "node:crypto";
import { type Config, isLoopback } from "@tribe/policy";
import type { Keeper } from "./days";
import { asWorker } from "./tx";

const WAIT_MS = 5_000;
export interface Outside {
  url: string;
  key: string;
}
/** An origin without a path, over TLS unless it is this machine. */
function isSafe(text: string): boolean {
  const url = URL.parse(text);
  if (url?.origin !== text) return false;
  return url.protocol === "https:" || isLoopback(url.hostname);
}
/** Null: there is no watcher. A bad setting throws by its name, never its value. */
export function openOutside({ WATCHER_URL: url, WATCHER_KEY: key }: Config): Outside | null {
  if (url === "") return null;
  if (!isSafe(url)) throw new Error("Invalid WATCHER_URL");
  if (key.length < 32) throw new Error("Invalid WATCHER_KEY");
  return { url, key };
}

export async function tellOutside({ pool, worker }: Keeper, { url, key }: Outside): Promise<void> {
  const sql = "select app.live_picture('hour')::text as body";
  const { rows } = await asWorker(pool, worker, (c) => c.query<{ body: string }>(sql));
  for (const { body } of rows) {
    const signature = createHmac("sha256", key).update(body).digest("hex");
    const headers = { "content-type": "application/json", "x-signature": signature };
    const signal = AbortSignal.timeout(WAIT_MS);
    const answer = await fetch(`${url}/picture`, { method: "PUT", body, headers, signal });
    await answer.body?.cancel();
    if (!answer.ok) throw new Error(`the watcher answered ${answer.status}`);
  }
}
