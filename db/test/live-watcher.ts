// The watcher at another supplier, in the tests of the live page (VD-913.09).
import { createHmac } from "node:crypto";
import type { TestContext } from "node:test";
import { freePort } from "../../apps/api/dist/test/harness.js";
import { type Outside, openOutsidePage } from "../../scripts/drama/outside-page.ts";
import { WATCHER_KEY } from "./live-lab.ts";

const signed = (words: string, key: string) => createHmac("sha256", key).update(words);
/** What it serves and watches. Without a page to watch, nobody is there. */
interface Watching {
  port?: number;
  origin?: string;
  page?: string;
  everyMs?: number;
}
/** A watcher that ends with the test. Answers with its address. */
export async function startWatcher(t: TestContext, own: Watching = {}): Promise<string> {
  const port = own.port ?? (await freePort());
  const nobody = { origin: "https://staff.example", page: "http://127.0.0.1:1/episodes" };
  t.after(await openOutsidePage({ ...nobody, ...own, key: WATCHER_KEY }, port));
  return `http://127.0.0.1:${port}`;
}
/** Gives it a picture as our worker does. Answers with the status. */
export async function givePicture(url: string, now: string, key = WATCHER_KEY): Promise<number> {
  const body = JSON.stringify({ now, figures: [] });
  const headers = { "x-signature": signed(body, key).digest("hex") };
  return (await fetch(`${url}/picture`, { method: "PUT", body, headers })).status;
}
/** A pass as our API makes one, good for so many seconds. */
export function passFor(seconds: number, key = WATCHER_KEY): string {
  const until = String(Math.floor(Date.now() / 1000) + seconds);
  return `${until}.${signed(`pass.${until}`, key).digest("base64url")}`;
}
/** What it tells whoever shows this pass, and the origin whose pages may read that. */
export async function askWatcher(
  url: string,
  pass: string,
): Promise<{ said: Outside; origin: string | null }> {
  const asked = { method: "POST", body: JSON.stringify({ pass }) };
  const answer = await fetch(`${url}/live`, asked);
  const said = JSON.parse(await answer.text());
  return { said, origin: answer.headers.get("access-control-allow-origin") };
}
