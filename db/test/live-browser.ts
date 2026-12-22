// The live page in a real browser (VD-913): the built API, the built pages before it, and phones of 360 by 800 dp.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { openPages } from "../../scripts/drama/live-site.ts";
import { liveLab, WATCHER_KEY } from "./live-lab.ts";
import { type Steps, workerByHand } from "./live-worker.ts";
import type { Served } from "./safety-api.ts";

/** Playwright's own build, or the one this machine has. */
function openBrowser(): Promise<Browser> {
  const installed = join(process.env.PLAYWRIGHT_BROWSERS_PATH ?? "/opt/pw-browsers", "chromium");
  if (existsSync(chromium.executablePath()) || !existsSync(installed)) return chromium.launch();
  return chromium.launch({ executablePath: installed });
}
const PHONE = {
  viewport: { width: 360, height: 800 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: "en-IN",
};

export interface PageLab extends Served, Steps {
  origin: string;
  /** A new phone on which the holder of this token is signed in, with nothing open yet. */
  phone: (token?: string) => Promise<Page>;
  /** The staff page on a new phone, or anew on this one, with its first picture drawn. */
  open: (who: string | Page) => Promise<Page>;
}
/** The pages stand at `port` and send /api to `api.url`, wherever that is at the moment. `watcher` is where they ask without it. */
export async function pageLab(
  tag: string,
  port: number,
  { env = {}, watcher = "" }: { env?: Record<string, string>; watcher?: string } = {},
): Promise<PageLab> {
  const lab = await liveLab(tag, { WATCHER_KEY, ...env });
  const pages = await openPages(port, lab.api, watcher);
  const browser = await openBrowser();
  const phone = async (token = "") => {
    const context = await browser.newContext(PHONE);
    await context.addInitScript(`sessionStorage.staff ??= ${JSON.stringify(token)}`);
    return context.newPage();
  };
  const open = async (who: string | Page) => {
    const page = typeof who === "string" ? await phone(who) : who;
    await page.goto(`${pages.origin}/staff/`);
    await page.locator("h1[data-verdict]").waitFor();
    return page;
  };
  const close = async () => {
    await browser.close();
    await pages.close();
    await lab.close();
  };
  return { ...lab, ...workerByHand(lab.db, watcher), origin: pages.origin, phone, open, close };
}
