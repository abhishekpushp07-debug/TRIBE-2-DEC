// Two settings of the web pages, read once at boot.
import type { Config } from "@tribe/policy";

interface Settings {
  /** https://<web host>: links and pictures in a chat need whole addresses. Empty only on a developer's machine. */
  origin: string;
  /** The app's name in the phone's store. Empty: it is not there yet, so no page offers it. */
  app: string;
}
const kept: { now: Settings } = { now: { origin: "", app: "" } };
export const web = (): Settings => kept.now;

export function openWeb({ WEB_ORIGIN, APP_ID }: Pick<Config, "WEB_ORIGIN" | "APP_ID">): void {
  if (WEB_ORIGIN !== "" && URL.parse(WEB_ORIGIN)?.origin !== WEB_ORIGIN)
    throw new Error("Invalid WEB_ORIGIN");
  if (!/^(?:[a-z]\w*(?:\.[a-z]\w*)+)?$/iu.test(APP_ID)) throw new Error("Invalid APP_ID");
  kept.now = { origin: WEB_ORIGIN, app: APP_ID };
}
